// A lifting workout brought back after the app closed. No React here, so scripts/audit/workout-recovery-tests.js can run it.
//
// The workout in progress is written to the phone as it changes and read back on the next launch. What is kept is
// listed in SavedSession. The rules, the same as for a run (Phase 48):
//  • Time while the app was closed is not counted. The clock waits until the workout is opened again.
//  • A copy with no sets never replaces one that has them.
//  • The copy goes only once the finished workout is safely in the history, or it is discarded.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ExerciseLog, PersonalRecord, SetLog, WarmupLog } from '@/context/WorkoutTrackingContext';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import type { SessionCopy } from '@/services/midwayUndo';

export const SESSION_KEY = '@zeal_active_workout_v1';
/** The clock alone, written far more often than the workout. */
export const CLOCK_KEY = '@zeal_active_workout_clock_v1';

/** Where you were on the Train screen (services/sessionScreen). */
export interface SessionPlace {
  /** The workout as the screen shows it: swapped, reordered and added moves. */
  workout: GeneratedWorkout | null;
  warmupHidden: boolean;
  warmupTicks: number[];
  cooldownTicks: number[];
  recoveryTicks: number[];
  /** Moves ticked off as complete, and those ticked off without sets (mobility). */
  tracked: string[];
  done: string[];
  /** The open row. undefined: none picked yet; null: closed by hand. */
  open?: string | null;
  /** The guided warm-up or cool-down, and the move it was on. */
  prep: 'warmup' | 'cooldown' | null;
  prepMove: number;
  /** Focus mode was open, and the movement it was on. */
  focus: boolean;
  focusOn: string | null;
  coolOffered: boolean;
}

export const NO_PLACE: SessionPlace = {
  workout: null, warmupHidden: false, warmupTicks: [], cooldownTicks: [], recoveryTicks: [], tracked: [], done: [],
  prep: null, prepMove: 0, focus: false, focusOn: null, coolOffered: false,
};

/** When the app closed on it, and how far it was then. */
export interface ClosedAt {
  at: number;
  elapsed: number;
  /** progressMark at that moment. */
  mark: string;
}

export interface SavedSession {
  v: 1;
  /** Also the id of the finished workout in the history, so the same one can't be saved twice. */
  id: string;
  /** The account it belongs to. null: nobody was signed in. */
  owner: string | null;
  startedAt: number;
  /** The last moment it was known to be going (ms). */
  lastActive: number;
  /** Seconds on the workout clock at that moment. */
  elapsed: number;
  /** Paused by hand. */
  paused: boolean;
  workout: GeneratedWorkout;
  title: string;
  logs: Record<string, ExerciseLog>;
  prs: PersonalRecord[];
  expanded: string | null;
  rest: { endsAt: number; total: number } | null;
  partnerRest: { endsAt: number; total: number } | null;
  autoRest: boolean;
  /** Adjust's way back (services/midwayUndo). */
  undo: { before: SessionCopy | null; original: GeneratedWorkout | null };
  /** Carried when it was brought back before and nothing has been done since. */
  closed: ClosedAt | null;
  place: SessionPlace;
}

interface SavedClock { id: string; at: number; elapsed: number }

/** Gaps between sets logged on the Lock Screen longer than this are time away, not training. */
export const LONGEST_REST_MS = 20 * 60 * 1000;
/** Opened only to finish it: up to this many seconds on the clock since it came back. */
export const JUST_OPENED_SEC = 5 * 60;

export function dayOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const doneSets = (log: ExerciseLog) => [...log.sets, ...(log.warmups ?? [])].filter((s) => s.done).length;

/** Changes whenever something is logged, ticked off or taken back. */
export function progressMark(logs: Record<string, ExerciseLog>, place: Pick<SessionPlace, 'done'>): string {
  return JSON.stringify([
    Object.values(logs).filter((l) => doneSets(l) > 0 || l.completed || l.duration || l.distance || l.scoreRounds)
      .map((l) => [l.exerciseId, [...l.sets, ...(l.warmups ?? [])].filter((s) => s.done).map((s) => [s.weight, s.reps]), l.completed, l.duration, l.distance, l.scoreRounds]),
    place.done,
  ]);
}

/** When it ended, for the history. Finished without doing more, it ended when the app closed, not when it was opened again. */
export function sessionEnd(closed: ClosedAt | null, now: { at: number; elapsed: number; mark: string }): { at: number; elapsed: number } {
  if (closed && closed.mark === now.mark && now.elapsed - closed.elapsed < JUST_OPENED_SEC) return { at: closed.at, elapsed: closed.elapsed };
  return { at: now.at, elapsed: now.elapsed };
}

/** Seconds of training a string of Lock Screen sets proves after `from`, and the moment of the last one. All in ms but the seconds. */
export function trainedWhileClosed(from: number, loggedAt: number[]): { seconds: number; until: number } {
  let until = from;
  let ms = 0;
  for (const at of [...loggedAt].sort((a, b) => a - b)) {
    if (!(at > until)) continue;
    if (at - until <= LONGEST_REST_MS) ms += at - until;
    until = at;
  }
  return { seconds: Math.round(ms / 1000), until };
}

export interface StoredCopy { id: string; sets: Record<string, string> }

const copyOf = (s: Pick<SavedSession, 'id' | 'logs'>): StoredCopy => ({
  id: s.id,
  sets: Object.fromEntries(Object.values(s.logs).filter((l) => doneSets(l) > 0).map((l) => [l.exerciseId, l.exerciseName])),
});

const exercisesOf = (w: GeneratedWorkout): WorkoutExercise[] => [...w.workout, ...(w.coreFinisher ?? [])];

/** True when saving `next` would replace logged sets with nothing, though their moves are still in the workout. */
export function losesTheSets(stored: StoredCopy | null, next: Pick<SavedSession, 'id' | 'logs' | 'workout'>): boolean {
  if (!stored || stored.id !== next.id || Object.keys(next.logs).length > 0) return false;
  return exercisesOf(next.workout).some((e) => stored.sets[e.id] === e.name);
}

// ── Reading a copy back ───────────────────────────────────────────────────

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = <T>(v: unknown, ok: (x: any) => boolean): T[] => (Array.isArray(v) ? v.filter(ok) : []);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function readWorkout(v: unknown): GeneratedWorkout | null {
  if (!isObj(v) || !Array.isArray(v.workout)) return null;
  const isMove = (e: any) => isObj(e) && isStr(e.id) && isStr(e.name);
  return {
    ...v,
    workout: v.workout.filter(isMove),
    ...(Array.isArray(v.coreFinisher) ? { coreFinisher: v.coreFinisher.filter(isMove) } : {}),
    warmup: list(v.warmup, isObj), cooldown: list(v.cooldown, isObj), cardio: list(v.cardio, isObj), recovery: list(v.recovery, isObj),
    style: isStr(v.style) ? v.style : 'Strength',
    split: typeof v.split === 'string' ? v.split : '',
  } as GeneratedWorkout;
}

function readSets<T extends SetLog>(v: unknown): T[] {
  return list<any>(v, isObj).map((s, i) => ({
    ...s, setNumber: i + 1, weight: isNum(s.weight) ? s.weight : 0, reps: isNum(s.reps) ? s.reps : 0, done: s.done === true,
  }));
}

function readLogs(v: unknown): Record<string, ExerciseLog> {
  const out: Record<string, ExerciseLog> = {};
  if (!isObj(v)) return out;
  for (const [id, raw] of Object.entries(v)) {
    if (!isObj(raw) || !Array.isArray(raw.sets) || !isStr(raw.exerciseName)) continue;
    const sets = readSets<SetLog>(raw.sets);
    out[id] = {
      ...raw,
      exerciseId: id,
      exerciseName: raw.exerciseName,
      muscleGroup: typeof raw.muscleGroup === 'string' ? raw.muscleGroup : '',
      sets,
      ...(Array.isArray(raw.warmups) ? { warmups: readSets<WarmupLog>(raw.warmups) } : {}),
      // A move is marked complete a moment after its last set, which the app may not have lived to do.
      completed: raw.completed === true || (sets.length > 0 && sets.every((s) => s.done)),
      prHit: raw.prHit === true,
    };
  }
  return out;
}

function readTimer(v: unknown): { endsAt: number; total: number } | null {
  return isObj(v) && isNum(v.endsAt) && isNum(v.total) ? { endsAt: v.endsAt, total: v.total } : null;
}

function readPlace(v: unknown): SessionPlace {
  if (!isObj(v)) return NO_PLACE;
  return {
    workout: null, // The saved workout is the one the screen showed.
    warmupHidden: v.warmupHidden === true,
    warmupTicks: list(v.warmupTicks, isNum), cooldownTicks: list(v.cooldownTicks, isNum), recoveryTicks: list(v.recoveryTicks, isNum),
    tracked: list(v.tracked, isStr), done: list(v.done, isStr),
    open: v.open === null || isStr(v.open) ? v.open : undefined,
    prep: v.prep === 'warmup' || v.prep === 'cooldown' ? v.prep : null,
    prepMove: isNum(v.prepMove) ? v.prepMove : 0,
    focus: v.focus === true,
    focusOn: isStr(v.focusOn) ? v.focusOn : null,
    coolOffered: v.coolOffered === true,
  };
}

function parse(raw: string | null): any {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

/**
 * The saved workout, or null when there is none that can be used. Anything missing or damaged falls back to a plain
 * default, so one bad piece (or a copy written by another version) doesn't cost the sets.
 */
export function readSession(raw: string | null, clockRaw: string | null = null, now = Date.now()): SavedSession | null {
  const v = parse(raw);
  if (!isObj(v) || !isStr(v.id)) return null;
  const workout = readWorkout(v.workout);
  if (!workout) return null;
  const logs = readLogs(v.logs);
  const empty = exercisesOf(workout).length === 0 && !workout.sessions75Hard?.length;
  if (empty && Object.keys(logs).length === 0 && workout.style !== 'Freestyle') return null;

  const elapsed = isNum(v.elapsed) ? Math.max(0, v.elapsed) : 0;
  const lastActive = isNum(v.lastActive) ? Math.min(now, v.lastActive) : now;
  const clock = parse(clockRaw);
  const later = isObj(clock) && clock.id === v.id && isNum(clock.at) && isNum(clock.elapsed) && clock.at > lastActive && clock.at <= now && clock.elapsed >= elapsed;
  const c = v.closed;
  const place = readPlace(v.place);
  const undo = isObj(v.undo) ? v.undo : {};
  const before = isObj(undo.before) ? readWorkout(undo.before.workout) : null;
  const session: SavedSession = {
    v: 1,
    id: v.id,
    owner: isStr(v.owner) ? v.owner : null,
    startedAt: isNum(v.startedAt) ? Math.min(lastActive, v.startedAt) : lastActive - elapsed * 1000,
    lastActive: later ? clock.at : lastActive,
    elapsed: later ? clock.elapsed : elapsed,
    paused: v.paused === true,
    workout,
    title: typeof v.title === 'string' ? v.title : '',
    logs,
    prs: list(v.prs, (p) => isObj(p) && isStr(p.exerciseName) && isStr(p.type) && isNum(p.value)),
    expanded: isStr(v.expanded) ? v.expanded : null,
    rest: readTimer(v.rest),
    partnerRest: readTimer(v.partnerRest),
    autoRest: v.autoRest !== false,
    undo: { before: before ? { workout: before, logs: readLogs(undo.before.logs) } : null, original: readWorkout(undo.original) },
    closed: null,
    place: { ...place, tracked: [...new Set([...place.tracked, ...Object.values(logs).filter((l) => l.completed).map((l) => l.exerciseId)])] },
  };
  const mark = progressMark(logs, place);
  // Opened and closed again without doing anything: it still ended the first time.
  const carried = isObj(c) && isNum(c.at) && isNum(c.elapsed) && c.mark === mark && session.elapsed - c.elapsed < JUST_OPENED_SEC;
  session.closed = carried ? { at: c.at, elapsed: c.elapsed, mark } : { at: session.lastActive, elapsed: session.elapsed, mark };
  return session;
}

// ── Writing it ────────────────────────────────────────────────────────────

const WRITE_WAIT_MS = 300;

/** Writes the workout in progress to the phone, one copy at a time. */
export class SessionKeeper {
  private id: string | null = null;
  private stored: StoredCopy | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Keep `id` from here on. `copy` is what the phone already holds of it. */
  begin(id: string, copy: SavedSession | null = null): void {
    this.stop();
    this.id = id;
    this.stored = copy ? copyOf(copy) : null;
  }

  /** Save soon; several changes in a row become one write. */
  soon(build: () => SavedSession | null): void {
    if (!this.id || this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.now(build); }, WRITE_WAIT_MS);
  }

  /** Save at once: a set was logged, or the app is leaving the screen. */
  async now(build: () => SavedSession | null): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const next = this.id ? build() : null;
    if (!next || next.id !== this.id || losesTheSets(this.stored, next)) return;
    this.stored = copyOf(next);
    try {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch (e) {
      __DEV__ && console.warn('[Workout] Not saved:', e);
    }
  }

  tick(clock: Omit<SavedClock, 'id'>): void {
    if (this.id) AsyncStorage.setItem(CLOCK_KEY, JSON.stringify({ id: this.id, ...clock })).catch(() => {});
  }

  /** It is over. `saved` settles once the history holds it: if that fails, the copy stays and comes back next time. */
  async end(saved: Promise<unknown> = Promise.resolve()): Promise<void> {
    this.stop();
    this.id = null;
    this.stored = null;
    try {
      await saved;
      // The next workout already writes over it.
      if (!this.id) await forgetSession();
    } catch (e) {
      __DEV__ && console.warn('[Workout] Copy kept:', e);
    }
  }

  private stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

export function forgetSession(): Promise<void> {
  return AsyncStorage.multiRemove([SESSION_KEY, CLOCK_KEY]);
}
