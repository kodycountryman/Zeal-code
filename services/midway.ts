// Changing a workout that is already going (Phase 46): short on time, something hurts, equipment is
// taken. Only what is left changes: logged sets always stay. Pure (no React Native imports), so
// scripts/audit/midway-tests.js can run it.
import { getZealExerciseDatabase, type ZealExercise } from '@/mocks/exerciseDatabase';
import type { ExerciseLog, SetLog, WarmupLog } from '@/context/WorkoutTrackingContext';
import { DISTRACTION_FACTOR_BY_STYLE, TRANSITION_BUFFER_BY_STYLE } from '@/services/styleTables';
import { equipmentLabel, normalizeEquipment } from '@/services/equipment';
import { BODY_AREAS, formatHealthDetail, isExerciseSafe, isMoveNameSafe, type BodyArea, type SafetyProfile } from '@/services/safety';
import { calculateSetDuration, COOLDOWN_ITEM_SECONDS } from '@/services/sessionTime';
import { estimateCardioSeconds, safeStandIn, type GeneratedWorkout, type WorkoutExercise } from '@/services/workoutEngine';
import { planSession, type SessionGroup, type SessionStep } from '@/services/workoutSession';

export const SHORT_CHOICES = [10, 20, 30] as const;
/** How far the new length may land from the time asked for. */
const WITHIN = 0.1;
/** Below this, stretching gives its time to the lifting. */
const COOLDOWN_FROM_MINUTES = 20;
const SHORT_COOLDOWN = 2;
const MIN_CARDIO_MINUTES = 3;
/** One lighter set and its rest. */
const RAMP_SET_SECONDS = 100;
/** Low reps belong to the lift they were written for, not to its stand-in. */
const STAND_IN_MIN_REPS = 8;

type Logs = Record<string, ExerciseLog>;

/** Everything about the session the rules need. */
export interface MidwayState {
  workout: GeneratedWorkout;
  logs: Logs;
  setsFor: (exercise: WorkoutExercise) => SetLog[];
  warmupsFor: (exercise: WorkoutExercise) => WarmupLog[];
  restBetweenSets: number;
  /** The cool-down is on, and hasn't been done yet. */
  coolDown: boolean;
  /** The cardio block shows. */
  cardio: boolean;
  safety: SafetyProfile;
  /** The equipment picker's selection. */
  equipment: Record<string, number>;
}

export type MidwayRequest =
  | { kind: 'time'; minutes: number }
  | { kind: 'hurts'; area: BodyArea }
  | { kind: 'taken'; equipment: string };

export interface MidwayChange {
  /** The movement it is about. */
  name: string;
  /** What happens to it. */
  detail: string;
}

export interface MidwayPlan {
  workout: GeneratedWorkout;
  logs: Logs;
  changes: MidwayChange[];
  minutesBefore: number;
  minutesAfter: number;
}

export type MidwayResult = { ok: true; plan: MidwayPlan } | { ok: false; reason: string };

// ─── What is left ────────────────────────────────────────────────

const TIMED_STYLES = new Set(['crossfit', 'hiit', 'hyrox', 'cardio', 'mobility', 'pilates', '75_hard']);
const styleKey = (style: string) => style.trim().toLowerCase().replace(/[\s-]+/g, '_');

/** Rounds or a clock run these, so there is no set to take away. */
export const isTimed = (workout: GeneratedWorkout): boolean =>
  TIMED_STYLES.has(styleKey(workout.style)) || !!workout.metconFormat && !!workout.metconTimeCap;

const refOf = (e: WorkoutExercise): ZealExercise | null => {
  const id = (e.exerciseRef as { id?: string } | null)?.id;
  const db = getZealExerciseDatabase();
  return db.find((z) => z.id === id) ?? db.find((z) => z.name === e.name) ?? null;
};
const allOf = (w: GeneratedWorkout): WorkoutExercise[] => [...w.workout, ...(w.coreFinisher ?? [])];
const CONDITIONING = new Set(['cardio', 'plyometric', 'carry']);
const isConditioning = (e: WorkoutExercise) => CONDITIONING.has(refOf(e)?.movement_pattern ?? '');
/** The main lifts: the first two compound lifts, and any heavy one. Carries, jumps and cardio never are. */
export function mainLifts(w: GeneratedWorkout): Set<string> {
  const compound = w.workout.filter((e) => !isConditioning(e) && (refOf(e)?.is_compound ?? e.movementType !== 'isolation'));
  return new Set(compound.filter((e, i) => i < 2 || e.movementType === 'heavyCompound').map((e) => e.id));
}

type Step = SessionStep & { done: boolean };
interface Unit {
  group: SessionGroup;
  main: boolean;
  /** Working rounds already logged, in full or in part. */
  doneRounds: number;
  /** Rounds with a set still to do, in order. */
  open: { round: number; steps: { id: string; seconds: number; rest: number }[] }[];
  /** Seconds to get each movement ready. */
  setup: Map<string, number>;
  /** Lighter sets still to come, and the movement they are for. */
  ramps: number;
  rampsOf?: string;
}

function secondsOf(step: Step): number {
  const ref = refOf(step.exercise);
  return ref ? calculateSetDuration(ref, step.reps) : step.metric === 'hold' ? step.reps : step.reps * 4;
}

function unitsOf(state: MidwayState): Unit[] {
  const { workout } = state;
  const plan = planSession(workout, state.setsFor, state.restBetweenSets, state.warmupsFor);
  const mains = mainLifts(workout);
  const buffer = TRANSITION_BUFFER_BY_STYLE[styleKey(workout.style)] ?? 37;
  return plan.groups.map((group) => {
    const steps = plan.allSteps.filter((s) => s.group.key === group.key);
    const work = steps.filter((s) => !s.warmup);
    const rounds = [...new Set(work.map((s) => s.round))].sort((a, b) => a - b);
    const started = work.some((s) => s.done);
    return {
      group,
      main: group.exercises.some((e) => mains.has(e.id)),
      doneRounds: rounds.filter((r) => work.some((s) => s.round === r && s.done)).length,
      open: rounds.flatMap((round) => {
        const left = work.filter((s) => s.round === round && !s.done);
        return left.length === 0 ? [] : [{
          round,
          steps: left.map((s) => ({ id: s.exercise.id, seconds: secondsOf(s), rest: s.restAfterSec })),
        }];
      }),
      setup: new Map(group.exercises.map((e) => [e.id, started ? 0 : (refOf(e)?.setup_time_seconds ?? 0) + buffer])),
      ramps: started ? 0 : steps.filter((s) => s.warmup && !s.done).length,
      rampsOf: steps.find((s) => s.warmup)?.exercise.id,
    };
  });
}

const factorOf = (w: GeneratedWorkout) => DISTRACTION_FACTOR_BY_STYLE[styleKey(w.style)] ?? 0.875;

/** Seconds the first `rounds` open rounds take. The rest after a movement's last set is spent moving on. */
function unitSeconds(unit: Unit, rounds: number, ramps: number, factor: number, without?: Set<string>): number {
  if (rounds <= 0) return 0;
  let work = 0;
  let rest = 0;
  for (const round of unit.open.slice(0, rounds)) {
    const steps = round.steps.filter((x) => !without?.has(x.id));
    if (steps.length === 0) continue;
    work += rest + steps.reduce((n, x, i) => n + x.seconds + (i < steps.length - 1 ? x.rest : 0), 0);
    // Whatever closes the round is followed by the round's own rest.
    rest = round.steps[round.steps.length - 1].rest;
  }
  if (unit.doneRounds > 0) work += rest;
  const setup = [...unit.setup].reduce((n, [id, seconds]) => n + (without?.has(id) ? 0 : seconds), 0);
  const lighter = unit.rampsOf && without?.has(unit.rampsOf) ? 0 : ramps;
  return (work + setup) / factor + lighter * RAMP_SET_SECONDS;
}

function extrasSeconds(state: MidwayState): number {
  const { workout } = state;
  return (state.coolDown ? workout.cooldown.length * COOLDOWN_ITEM_SECONDS : 0)
    + (state.cardio ? estimateCardioSeconds(workout.cardio) : 0);
}

/** About how long the rest of the session takes, in minutes. */
export function minutesLeft(state: MidwayState): number {
  const factor = factorOf(state.workout);
  const lifting = unitsOf(state).reduce((n, u) => n + unitSeconds(u, u.open.length, u.ramps, factor), 0);
  return Math.round((lifting + extrasSeconds(state)) / 60);
}

export function setsLeft(state: MidwayState): number {
  return planSession(state.workout, state.setsFor, state.restBetweenSets).remaining.length;
}

/** The equipment the rest of the session needs, the next movement's first. */
export function equipmentLeft(state: MidwayState): { id: string; label: string }[] {
  const out: string[] = [];
  for (const step of planSession(state.workout, state.setsFor, state.restBetweenSets).remaining) {
    for (const id of refOf(step.exercise)?.equipment_required ?? []) {
      if (id !== 'bodyweight' && !out.includes(id)) out.push(id);
    }
  }
  return out.map((id) => {
    const label = equipmentLabel(id);
    return { id, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
}

// ─── Editing what is left ────────────────────────────────────────

const setWord = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

/** A group left with one movement is a plain exercise again. */
function dissolve(list: WorkoutExercise[]): WorkoutExercise[] {
  const count = new Map<string, number>();
  list.forEach((e) => { if (e.groupId) count.set(e.groupId, (count.get(e.groupId) ?? 0) + 1); });
  return list.map((e) => (e.groupId && (count.get(e.groupId) ?? 0) < 2 ? { ...e, groupId: null, groupType: null } : e));
}

/** The exercise and its log holding only the rows `keep` lets through. Null when none are left. */
function trimmed(e: WorkoutExercise, state: MidwayState, keep: (row: SetLog, round: number) => boolean): { exercise: WorkoutExercise; log?: ExerciseLog } | null {
  const rows = state.setsFor(e).filter((row, i) => row.done || keep(row, i)).map((row, i) => ({ ...row, setNumber: i + 1 }));
  if (rows.length === 0) return null;
  const log = state.logs[e.id];
  const finished = rows.every((r) => r.done);
  return {
    exercise: { ...e, sets: rows.length },
    ...(log && log.exerciseName === e.name ? { log: { ...log, sets: rows, plannedSets: rows.length, completed: finished } } : {}),
  };
}

function rebuild(state: MidwayState, edit: (e: WorkoutExercise) => { exercise: WorkoutExercise; log?: ExerciseLog }[]): { workout: GeneratedWorkout; logs: Logs } {
  const logs: Logs = { ...state.logs };
  const run = (list: WorkoutExercise[]) => dissolve(list.flatMap((e) => {
    delete logs[e.id];
    return edit(e).map(({ exercise, log }) => { if (log) logs[exercise.id] = log; return exercise; });
  }));
  const { workout, coreFinisher } = state.workout;
  return { workout: { ...state.workout, workout: run(workout), ...(coreFinisher ? { coreFinisher: run(coreFinisher) } : {}) }, logs };
}

// ─── Short on time ───────────────────────────────────────────────

/** What a round is worth, by how many the movement has had. Main lifts come before everything else. */
const MAIN_WORTH = [100, 90, 26, 14, 8];
/** The next main lift gets this many rounds before anything else does. */
const MAIN_ROUNDS = 2;
const MAIN_FIRST = 120;
const OVER_COST = 25;
const MOST_STATIONS = 7;
const SMALL_WORTH = [20, 16, 7, 4, 2];
const CONDITIONING_WORTH = [10, 7, 4, 3, 2];

function shorten(state: MidwayState, minutes: number): MidwayResult {
  if (isTimed(state.workout)) {
    return { ok: false, reason: 'This one runs on a clock or in rounds, so it can’t be cut down fairly. Stop when you need to: everything you logged is saved.' };
  }
  const before = minutesLeft(state);
  if (before <= minutes * (1 + WITHIN)) {
    return { ok: false, reason: `What’s left takes about ${before} min, so nothing has to go.` };
  }
  const target = minutes * 60;
  const factor = factorOf(state.workout);
  const units = unitsOf(state);
  let keptMoves = state.coolDown && minutes >= COOLDOWN_FROM_MINUTES ? Math.min(SHORT_COOLDOWN, state.workout.cooldown.length) : 0;
  const lifting = target - keptMoves * COOLDOWN_ITEM_SECONDS;

  // Each movement can keep any number of its open rounds. Of the mixes that fit, take the one worth most.
  const covered = new Set(units.filter((u) => u.main).flatMap((u) => u.group.exercises.flatMap((e) => refOf(e)?.primary_muscles ?? [])));
  interface Option { rounds: number; ramps: number; seconds: number; worth: number; without?: Set<string> }
  const optionsFor = (unit: Unit): Option[] => {
    const list: Option[] = [{ rounds: 0, ramps: 0, seconds: 0, worth: 0 }];
    const table = unit.main ? MAIN_WORTH
      : unit.group.exercises.every(isConditioning) ? CONDITIONING_WORTH : SMALL_WORTH;
    // A muscle nothing else has trained yet is worth a little more.
    const muscles = unit.group.exercises.flatMap((e) => refOf(e)?.primary_muscles.slice(0, 1) ?? []);
    const fresh = !unit.main && muscles.some((m) => !covered.has(m)) ? 1.25 : 1;
    muscles.forEach((m) => covered.add(m));
    // Of two main lifts, the one planned first goes first.
    const nextMain = units.find((u) => u.main && u.open.length > 0 && u.doneRounds < MAIN_ROUNDS) === unit;
    const each = unit.main ? (nextMain ? 1.2 : 1) : unit.group.exercises.length * fresh;
    // One lighter set is enough to get going when there is hardly any time.
    const ramps = minutes < COOLDOWN_FROM_MINUTES && unit.ramps > 1 ? [unit.ramps, 1] : [unit.ramps];
    let worth = 0;
    unit.open.forEach((_, i) => {
      const at = unit.doneRounds + i;
      worth += (table[at] ?? 1) * each;
      // A single set of something new is rarely worth setting up for.
      const lone = unit.doneRounds === 0 && i === 0 && unit.open.length > 1 ? (nextMain ? 0.6 : 0.2) : 1;
      ramps.forEach((r) => list.push({ rounds: i + 1, ramps: r, seconds: unitSeconds(unit, i + 1, r, factor), worth: worth * lone + (nextMain && at + 1 >= MAIN_ROUNDS ? MAIN_FIRST : 0) - (r < unit.ramps ? 5 : 0) }));
    });
    // A long circuit can also lose stations, down to two. The later ones go first when it makes no difference.
    const ids = unit.group.exercises.map((e) => e.id);
    const whole = list.slice(1);
    for (let mask = 1; ids.length > 2 && ids.length <= MOST_STATIONS && mask < 1 << ids.length; mask += 1) {
      const without = new Set(ids.filter((_, i) => mask & (1 << i)));
      const size = ids.length - without.size;
      if (size < 2) continue;
      const early = ids.reduce((n, id, i) => n + (without.has(id) ? ids.length - i : 0), 0) / 10;
      whole.forEach((o) => {
        const seconds = unitSeconds(unit, o.rounds, o.ramps, factor, without);
        if (seconds > 0) list.push({ ...o, without, seconds, worth: (o.worth * size) / ids.length - 1 - early });
      });
    }
    return list;
  };
  const GRAIN = 5;
  const most = Math.floor(lifting * (1 + WITHIN) / GRAIN);
  let table = new Map<number, { worth: number; picks: Option[] }>([[0, { worth: 0, picks: [] }]]);
  for (const unit of units) {
    const next = new Map<number, { worth: number; picks: Option[] }>();
    const options = optionsFor(unit);
    for (const [at, entry] of table) {
      for (const option of options) {
        const to = at + Math.ceil(option.seconds / GRAIN);
        const worth = entry.worth + option.worth;
        if (to > most || (next.get(to)?.worth ?? -1) >= worth) continue;
        next.set(to, { worth, picks: [...entry.picks, option] });
      }
    }
    table = next;
  }
  const outside = keptMoves * COOLDOWN_ITEM_SECONDS;
  // Landing on the time beats running a little over it.
  const inside = (from: number) => [...table.entries()]
    .map(([at, mix]) => ({ ...mix, seconds: at * GRAIN }))
    .filter(({ seconds }) => seconds + outside >= target * from && seconds + outside <= target * (1 + WITHIN))
    .map((mix) => ({ ...mix, worth: mix.worth - (mix.seconds + outside > target * 1.02 ? OVER_COST : 0) }))
    .sort((a, b) => b.worth - a.worth)[0];
  const best = inside(1 - WITHIN) ?? inside(0);
  if (!best) return { ok: false, reason: 'There isn’t a shorter version of what’s left. Finish when you’re ready: everything you logged is saved.' };

  const kept = new Map<string, { rounds: Set<number>; ramps: number; unit: Unit }>();
  units.forEach((unit, i) => {
    const pick = best.picks[i];
    unit.group.exercises.forEach((e) => kept.set(e.id, { rounds: new Set(pick.without?.has(e.id) ? [] : unit.open.slice(0, pick.rounds).map((r) => r.round)), ramps: pick.ramps, unit }));
  });
  const changes: MidwayChange[] = [];
  const next = rebuild(state, (e) => {
    const plan = kept.get(e.id)!;
    const had = state.setsFor(e);
    const done = had.filter((r) => r.done).length;
    const cut = trimmed(e, state, (_, round) => plan.rounds.has(round));
    if (!cut) { changes.push({ name: e.name, detail: 'Left out' }); return []; }
    if (cut.exercise.sets < had.length) {
      changes.push({ name: e.name, detail: cut.exercise.sets === done ? `Done after ${setWord(done)}` : `${had.length} sets, now ${cut.exercise.sets}` });
    }
    if (plan.ramps < plan.unit.ramps && done === 0 && plan.rounds.size > 0) {
      cut.exercise.warmupSets = Math.min(plan.ramps, e.warmupSets ?? 0) || undefined;
      if (cut.log?.warmups) cut.log = { ...cut.log, warmups: cut.log.warmups.filter((w) => w.done).concat(cut.log.warmups.filter((w) => !w.done).slice(-plan.ramps)).map((w, i) => ({ ...w, setNumber: i + 1 })) };
    }
    return [cut];
  });
  if (state.cardio && state.workout.cardio.length > 0) {
    // Time the lifting doesn't need goes to the cardio finish, cut to fit.
    let spare = target - best.seconds - keptMoves * COOLDOWN_ITEM_SECONDS;
    next.workout.cardio = state.workout.cardio.flatMap((c) => {
      const full = estimateCardioSeconds([c]);
      const minutesFor = Math.min(full, spare) / 60;
      const whole = full <= spare * (1 + WITHIN);
      if (!whole && (!c.goalFinish || minutesFor < MIN_CARDIO_MINUTES)) { changes.push({ name: c.name, detail: 'Left out' }); return []; }
      spare -= Math.min(full, spare);
      if (whole) return [c];
      const now = `${Math.round(minutesFor)} min`;
      changes.push({ name: c.name, detail: `${c.duration}, now ${now}` });
      return [{ ...c, duration: now }];
    });
  }
  // And what is still left over goes back to stretching.
  const used = best.seconds + (state.cardio ? estimateCardioSeconds(next.workout.cardio) : 0);
  if (state.coolDown) keptMoves = Math.min(state.workout.cooldown.length, Math.max(keptMoves, Math.floor((target - used) / COOLDOWN_ITEM_SECONDS)));
  if (state.coolDown && state.workout.cooldown.length > keptMoves) {
    changes.push({ name: 'Cool-down', detail: keptMoves > 0 ? `${keptMoves} ${keptMoves === 1 ? 'move' : 'moves'}` : 'Left out' });
    next.workout.cooldown = state.workout.cooldown.slice(0, keptMoves);
  }
  return finish(state, next, changes, before);
}

// ─── Something hurts, equipment is taken ─────────────────────────

const soreProfile = (area: BodyArea): SafetyProfile => ({
  specialLifeCase: 'injury',
  specialLifeCaseDetail: formatHealthDetail({ areas: [area], avoid: [area], mode: 'safer', seatedOnly: false, note: '' }),
});
const title = (s: string) => s.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** `to` in the place of `from`: the same sets and rest, with its own weight worked out from your history. */
function standInFor(from: WorkoutExercise, to: ZealExercise, sets: number, keepGroup: boolean): WorkoutExercise {
  const lowReps = parseInt(from.reps, 10) < STAND_IN_MIN_REPS && to.tracking_metric?.primary === 'reps';
  return {
    id: `mid_${to.id}_${Math.random().toString(36).slice(2, 8)}`,
    name: to.name,
    sets,
    reps: lowReps ? '8-12' : from.reps,
    rest: from.rest,
    restSec: from.restSec,
    muscleGroup: title(to.primary_muscles[0] ?? 'full_body'),
    equipment: to.equipment_required[0] ? title(to.equipment_required[0]) : 'Bodyweight',
    notes: `In place of ${from.name}`,
    type: from.type,
    movementType: !to.is_compound ? 'isolation' : from.movementType === 'isolation' ? 'moderateCompound' : from.movementType,
    groupType: keepGroup ? from.groupType : null,
    groupId: keepGroup ? from.groupId : null,
    suggestedWeight: '', lastSessionWeight: '', lastSessionReps: '',
    exerciseRef: to,
    trackingMetric: to.tracking_metric?.primary,
    executionLogic: to.execution_logic,
    mediaUrl: to.media_url ?? '',
    warmupSets: keepGroup && from.warmupSets && (to.weight_increment ?? 0) > 0 ? from.warmupSets : undefined,
  };
}

/** Swaps the movements `affects` picks out. Started ones stop where they are and hand their sets left to the stand-in. */
function swapOut(state: MidwayState, affects: (e: WorkoutExercise, ref: ZealExercise) => boolean, options: { gear: Record<string, number>; sore: BodyArea[] }) {
  const changes: MidwayChange[] = [];
  const used = new Set(allOf(state.workout).flatMap((e) => refOf(e)?.id ?? []));
  const profiles = options.sore.map(soreProfile);
  const after = new Map<string, WorkoutExercise[]>();
  const lastOf = (e: WorkoutExercise) => {
    const members = e.groupId ? allOf(state.workout).filter((o) => o.groupId === e.groupId) : [e];
    return members[members.length - 1].id;
  };
  const edits = new Map<string, ReturnType<typeof trimmed>[]>();
  for (const e of allOf(state.workout)) {
    const rows = state.setsFor(e);
    const left = rows.filter((r) => !r.done).length;
    const ref = refOf(e);
    if (left === 0 || !ref || !affects(e, ref)) continue;
    const done = rows.length - left;
    const to = safeStandIn(ref, used, state.safety, options.gear, (c) => profiles.every((p) => isExerciseSafe(c, p)));
    if (to) used.add(to.id);
    if (done === 0) {
      edits.set(e.id, to ? [{ exercise: standInFor(e, to, rows.length, true) }] : []);
      changes.push({ name: e.name, detail: to ? `Now ${to.name}, ${setWord(rows.length)}` : 'Left out, nothing close fits' });
      continue;
    }
    edits.set(e.id, [trimmed(e, state, () => false)]);
    if (to) after.set(lastOf(e), [...(after.get(lastOf(e)) ?? []), standInFor(e, to, left, false)]);
    changes.push({ name: e.name, detail: to ? `Stops after ${setWord(done)}, then ${to.name}, ${setWord(left)}` : `Stops after ${setWord(done)}` });
  }
  const next = rebuild(state, (e) => [
    ...((edits.has(e.id) ? edits.get(e.id)! : [{ exercise: e, log: state.logs[e.id] }]).filter((x): x is { exercise: WorkoutExercise; log?: ExerciseLog } => !!x)),
    ...(after.get(e.id) ?? []).map((exercise) => ({ exercise })),
  ]);
  return { next, changes };
}

const soreOf = (w: GeneratedWorkout) => (w.soreToday ?? []) as BodyArea[];
export const areaLabel = (area: BodyArea): string => BODY_AREAS.find((a) => a.id === area)!.label.toLowerCase();

function easeOff(state: MidwayState, area: BodyArea): MidwayResult {
  const profile = soreProfile(area);
  const sore = [...new Set([...soreOf(state.workout), area])];
  const { next, changes } = swapOut(state, (_, ref) => !isExerciseSafe(ref, profile), { gear: normalizeEquipment(state.equipment), sore });
  const db = getZealExerciseDatabase();
  const drop = <T extends { name: string }>(list: T[], show: boolean): T[] => list.filter((item) => {
    const fine = isMoveNameSafe(item.name, db, profile);
    if (!fine && show) changes.push({ name: item.name, detail: 'Left out' });
    return fine;
  });
  next.workout.cardio = drop(state.workout.cardio, state.cardio);
  next.workout.cooldown = drop(state.workout.cooldown, state.coolDown);
  next.workout.soreToday = sore;
  if (changes.length === 0) {
    return { ok: false, reason: `Nothing left in this workout loads your ${areaLabel(area)}. If it still hurts, stop here: everything you logged is saved.` };
  }
  return finish(state, next, changes, minutesLeft(state));
}

function goAround(state: MidwayState, equipment: string): MidwayResult {
  const gear = { ...normalizeEquipment(state.equipment), [equipment]: 0 };
  // Only the next movement that needs it: it may well be free again later.
  const first = planSession(state.workout, state.setsFor, state.restBetweenSets).remaining
    .find((s) => refOf(s.exercise)?.equipment_required.some((id) => id === equipment))?.exercise.id;
  const { next, changes } = swapOut(state, (e) => e.id === first, { gear, sore: soreOf(state.workout) });
  if (changes.length === 0) return { ok: false, reason: `Nothing left in this workout needs the ${equipmentLabel(equipment)}.` };
  return finish(state, next, changes, minutesLeft(state));
}

/** Moves just set to Never leave what's left of the workout, with a stand-in where one fits. Sets already done stay. */
export function dropNever(state: MidwayState, ids: ReadonlySet<string>): MidwayResult {
  const { next, changes } = swapOut(state, (_, ref) => ids.has(ref.id), { gear: normalizeEquipment(state.equipment), sore: soreOf(state.workout) });
  const off = new Set(getZealExerciseDatabase().filter((e) => ids.has(e.id)).map((e) => e.name.toLowerCase()));
  const drop = <T extends { name: string }>(list: T[]): T[] => list.filter((item) => {
    const gone = off.has(item.name.toLowerCase());
    if (gone) changes.push({ name: item.name, detail: 'Left out' });
    return !gone;
  });
  next.workout.warmup = drop(state.workout.warmup);
  next.workout.cooldown = drop(state.workout.cooldown);
  if (changes.length === 0) return { ok: false, reason: 'Not in this workout.' };
  return finish(state, next, changes, minutesLeft(state));
}

function finish(state: MidwayState, next: { workout: GeneratedWorkout; logs: Logs }, changes: MidwayChange[], minutesBefore: number): MidwayResult {
  const setsFor = (e: WorkoutExercise) => next.logs[e.id]?.sets ?? (allOf(state.workout).some((o) => o.id === e.id) ? state.setsFor(e).slice(0, e.sets) : freshSets(e));
  const warmupsFor = (e: WorkoutExercise) => {
    const rows = next.logs[e.id]?.warmups ?? state.warmupsFor(e);
    return e.warmupSets === undefined && !next.logs[e.id]?.warmups ? [] : rows.slice(-Math.max(e.warmupSets ?? rows.length, 0) || rows.length);
  };
  const minutesAfter = minutesLeft({ ...state, ...next, setsFor, warmupsFor });
  return { ok: true, plan: { ...next, changes, minutesBefore, minutesAfter } };
}

/** Rows for a movement that has no log yet, only for working out the time. */
function freshSets(e: WorkoutExercise): SetLog[] {
  const numbers = e.reps.match(/\d+/g)?.map(Number) ?? [10];
  const reps = Math.round(numbers.slice(0, 2).reduce((a, b) => a + b, 0) / Math.min(2, numbers.length));
  return Array.from({ length: e.sets }, (_, i) => ({ setNumber: i + 1, weight: 0, reps, done: false }));
}

/** 75 Hard sessions keep their own lists. */
export function planMidway(state: MidwayState, request: MidwayRequest): MidwayResult {
  if (state.workout.sessions75Hard?.length) {
    return { ok: false, reason: '75 Hard sessions have fixed rules, so they can’t be changed midway. You can still swap a single exercise.' };
  }
  if (setsLeft(state) === 0) return { ok: false, reason: 'Every set is logged, so there is nothing left to change.' };
  if (request.kind === 'time') return shorten(state, request.minutes);
  return request.kind === 'hurts' ? easeOff(state, request.area) : goAround(state, request.equipment);
}

// ─── Undo ────────────────────────────────────────────────────────

/** Back to the workout as it was before the change. Sets logged since then stay. */
export function undoMidway(before: { workout: GeneratedWorkout; logs: Logs }, now: { workout: GeneratedWorkout; logs: Logs }): { workout: GeneratedWorkout; logs: Logs } {
  const logs: Logs = { ...before.logs };
  const had = new Map(allOf(before.workout).map((e) => [e.id, e]));
  const extra: WorkoutExercise[] = [];
  for (const e of allOf(now.workout)) {
    const log = now.logs[e.id];
    if (!log?.sets.some((r) => r.done)) continue;
    if (!had.has(e.id)) {
      const sets = log.sets.filter((r) => r.done);
      extra.push({ ...e, sets: sets.length, groupId: null, groupType: null });
      logs[e.id] = { ...log, sets, plannedSets: sets.length, completed: true };
      continue;
    }
    const rows = before.logs[e.id]?.sets ?? [];
    // The rows that were cut come back behind the ones done since.
    const sets = [...log.sets, ...rows.slice(log.sets.length)].map((r, i) => ({ ...r, setNumber: i + 1 }));
    logs[e.id] = { ...log, sets, plannedSets: before.logs[e.id]?.plannedSets ?? log.sets.length, completed: sets.length >= had.get(e.id)!.sets && sets.every((r) => r.done) };
  }
  return { workout: { ...before.workout, workout: [...before.workout.workout, ...extra] }, logs };
}
