// What the iPhone and the Apple Watch send each other. Pure (no React Native imports) so
// scripts/audit/watch-link-tests.js can run it. The Swift side is targets/watch/Link/WatchFormats.swift:
// the names here are the names there.
//
// Both directions send the whole state, never a change to it, so a message that is lost, late, repeated or out of
// order does no harm:
//   down  WatchPlan   today, the workout's sets (done or not), the rest, and how far each log has been taken in
//   up    WatchLog[]  every session the iPhone hasn't closed yet, each with a revision that only goes up
//
// The iPhone keeps the workout while it has it open. A mark from the watch with a revision above `acks[log.id]` hasn't
// been taken in yet, so the watch lays it over what the iPhone sent. At or below it, the iPhone's word stands.
import type { Side } from '@/constants/sides';
import type { SessionPlan, SessionStep, StepMetric } from '@/services/workoutSession';
import type { IntervalSegment } from '@/services/intervalEngine';
import type { LiftState, RunState, TodayBlock } from '@/services/todayLayout';
import type { IntervalSplit, RoutePoint, RunLog, RunType, RunUnits, RunWalkSettings, Split } from '@/types/run';
import { repFeel, type RepFeel } from '@/services/repFeel';
import { lbUnit } from '@/services/dumbbells';
import { runWalkSegment } from '@/services/runWalk';

export const WATCH_FORMAT = 1;

/** All times are seconds since 1970. */
export interface TimeWindow { start: number; end: number }

// ── Down ──────────────────────────────────────────────────────────

export interface WatchStep {
  key: string;
  exerciseId: string;
  /** Negative for a warm-up, as in services/warmupSets. */
  setIndex: number;
  setCount: number;
  name: string;
  muscleGroup: string;
  metric: StepMetric;
  /** "lb", "lb ea", or null when the lift has no weight. */
  unit: string | null;
  weight: number;
  reps: number;
  /** What one click of the crown changes. */
  weightStep: number;
  repsStep: number;
  restAfterSec: number;
  warmup: boolean;
  done: boolean;
  /** Superset or circuit: "A", "B"… and who it is paired with. */
  letter: string | null;
  partner: string | null;
  /** How the watch can count this one's reps, or null when it can't (services/repFeel). */
  feel: RepFeel | null;
  /** Steps of the same group and round count as one stretch of the ring. */
  group: string;
}

export interface WatchLift {
  state: LiftState;
  title: string;
  /** "60 min · 6 exercises" */
  line: string;
  /** The one-line version, when lifting isn't today's main thing. */
  small: string;
  /** The iPhone has this workout open since then. */
  startedAt: number | null;
  steps: WatchStep[];
  rest: TimeWindow | null;
  autoRest: boolean;
}

export interface WatchSegment {
  kind: 'warmup' | 'work' | 'recovery' | 'cooldown';
  /** "Run", "Walk", "Warm-up", "Rep", "Easy jog", "Cool-down" */
  name: string;
  seconds: number | null;
  meters: number | null;
  rep: number | null;
  reps: number | null;
  /** Seconds per meter. */
  targetPace: number | null;
}

export interface WatchRun {
  state: RunState;
  title: string;
  line: string;
  small: string;
  runType: RunType;
  /** What the ring fills toward: a distance, or a time when there is no distance. */
  meters: number | null;
  seconds: number | null;
  segments: WatchSegment[];
  /** The segments repeat until the run ends. */
  openEnded: boolean;
  planId: string | null;
  planDayId: string | null;
}

export interface WatchPlan {
  v: number;
  sentAt: number;
  /** YYYY-MM-DD, the day this is about. */
  date: string;
  side: Side;
  accentHex: string;
  units: RunUnits;
  maxHeartRate: number | null;
  /** Today's page in order, as Home arranges it. */
  blocks: TodayBlock[];
  /** Under "Rest day": "Tomorrow: Push, 60 min". */
  restLine: string;
  lift: WatchLift | null;
  run: WatchRun | null;
  /** The last revision of each watch session the iPhone has taken in. */
  acks: Record<string, number>;
  /** Sessions the iPhone is done with, saved or thrown away. The watch can forget them. */
  closed: string[];
}

// ── Up ────────────────────────────────────────────────────────────

/** What a set is now. A set that was undone stays here as done: false. */
export interface WatchMark {
  rev: number;
  key: string;
  exerciseId: string;
  setIndex: number;
  name: string;
  muscleGroup: string;
  done: boolean;
  weight: number;
  reps: number;
  at: number;
}

export interface WatchRunResult {
  runType: RunType;
  indoor: boolean;
  meters: number;
  splits: { meters: number; seconds: number; heartRate: number | null }[];
  segments: { name: string; round: number | null; seconds: number; meters: number }[];
  /** [latitude, longitude, altitude, seconds since 1970, meters of accuracy], thinned. */
  route: [number, number, number, number, number][];
  climb: number;
  drop: number;
  planId: string | null;
  planDayId: string | null;
}

export interface WatchLog {
  v: number;
  id: string;
  kind: 'lift' | 'run';
  title: string;
  /** YYYY-MM-DD on the watch when it started. */
  date: string;
  startedAt: number;
  endedAt: number | null;
  /** Null while it is going. */
  ending: 'finished' | 'discarded' | null;
  /** Goes up with every change. */
  rev: number;
  pausedSeconds: number;
  marks: WatchMark[];
  rest: TimeWindow | null;
  heartAverage: number | null;
  heartMax: number | null;
  calories: number | null;
  /** The watch is saving this one to Apple Health, so the iPhone must not. */
  inHealth: boolean;
  run: WatchRunResult | null;
}

// ── Building the plan ─────────────────────────────────────────────

const LETTERS = 'ABCDEFGH';

/** One click: 2.5 lb a dumbbell and 5 lb on everything else, as on the iPhone's wheels. */
const weightStep = (step: SessionStep) => ((step.exercise.equipment ?? '').toLowerCase().includes('dumbbell') ? 2.5 : 5);
const REPS_STEP: Record<StepMetric, number> = { reps: 1, cals: 1, hold: 5, dist: 5 };

export function watchSteps(plan: SessionPlan): WatchStep[] {
  return plan.allSteps.map((step) => {
    const paired = step.group.exercises.length > 1;
    const at = step.group.exercises.findIndex((e) => e.id === step.exercise.id);
    return {
      key: step.key,
      exerciseId: step.exercise.id,
      setIndex: step.setIndex,
      setCount: step.setCount,
      name: step.exercise.name,
      muscleGroup: step.exercise.muscleGroup,
      metric: step.metric,
      unit: step.showWeight ? lbUnit(step.exercise) : null,
      weight: step.weight,
      reps: step.reps,
      weightStep: weightStep(step),
      repsStep: REPS_STEP[step.metric],
      restAfterSec: step.restAfterSec,
      warmup: !!step.warmup,
      done: step.done,
      letter: paired ? LETTERS[at] ?? null : null,
      partner: paired ? step.group.exercises[(at + 1) % step.group.exercises.length].name : null,
      feel: repFeel({ name: step.exercise.name, equipment: step.exercise.equipment, muscleGroup: step.exercise.muscleGroup, metric: step.metric }),
      group: step.group.key,
    };
  });
}

const PER_MILE = 1609.344;
const SEGMENT_NAMES = { warmup: 'Warm-up', work: 'Rep', recovery: 'Easy jog', cooldown: 'Cool-down' } as const;

export const watchSegment = (s: IntervalSegment): WatchSegment => ({
  kind: s.type,
  name: s.name ?? SEGMENT_NAMES[s.type],
  seconds: s.mode === 'time' ? s.durationSeconds ?? 60 : null,
  meters: s.mode === 'distance' ? s.distanceMeters ?? 400 : null,
  rep: s.repNumber ?? null,
  reps: s.totalReps ?? null,
  targetPace: s.targetPaceSecPerMile ? s.targetPaceSecPerMile / PER_MILE : null,
});

/** Run and walk: every round when the count is set, one round to repeat when it isn't. */
export function runWalkSegments(walk: RunWalkSettings, units: RunUnits): { segments: WatchSegment[]; openEnded: boolean } {
  const rounds = walk.rounds ?? 1;
  return {
    segments: Array.from({ length: rounds * 2 }, (_, i) => watchSegment(runWalkSegment(walk, i, units))),
    openEnded: walk.rounds === null,
  };
}

/**
 * The same plan to someone looking at the watch. The time it was sent is left out, so the iPhone only sends when
 * something changed.
 */
export const planFingerprint = ({ sentAt: _, ...plan }: WatchPlan): string => JSON.stringify(plan);

// ── Taking logs in ────────────────────────────────────────────────

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (num(v) ? v : null);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const readWindow = (v: any): TimeWindow | null => (num(v?.start) && num(v?.end) && v.end > v.start ? { start: v.start, end: v.end } : null);

function readMark(v: any): WatchMark | null {
  if (!num(v?.rev) || !text(v.exerciseId) || !Number.isInteger(v.setIndex) || typeof v.done !== 'boolean') return null;
  return {
    rev: v.rev, key: text(v.key), exerciseId: v.exerciseId, setIndex: v.setIndex, name: text(v.name), muscleGroup: text(v.muscleGroup),
    done: v.done, weight: Math.max(0, numOrNull(v.weight) ?? 0), reps: Math.max(0, numOrNull(v.reps) ?? 0), at: numOrNull(v.at) ?? 0,
  };
}

function readRun(v: any): WatchRunResult | null {
  if (!num(v?.meters)) return null;
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  return {
    runType: (text(v.runType) || 'free') as RunType,
    indoor: v.indoor === true,
    meters: Math.max(0, v.meters),
    splits: list(v.splits).filter((s) => num(s?.meters) && num(s?.seconds) && s.meters > 0 && s.seconds > 0)
      .map((s) => ({ meters: s.meters, seconds: s.seconds, heartRate: numOrNull(s.heartRate) })),
    segments: list(v.segments).filter((s) => num(s?.seconds) && num(s?.meters))
      .map((s) => ({ name: text(s.name), round: numOrNull(s.round), seconds: s.seconds, meters: s.meters })),
    route: list(v.route).filter((p) => Array.isArray(p) && p.length === 5 && p.every(num)) as WatchRunResult['route'],
    climb: numOrNull(v.climb) ?? 0,
    drop: numOrNull(v.drop) ?? 0,
    planId: text(v.planId) || null,
    planDayId: text(v.planDayId) || null,
  };
}

/** A log the iPhone can use, or null. A newer format than this app knows is left alone, never guessed at. */
export function readWatchLog(raw: unknown): WatchLog | null {
  const v = raw as any;
  if (!v || typeof v !== 'object' || v.v !== WATCH_FORMAT || !text(v.id) || !num(v.rev) || !num(v.startedAt)) return null;
  if (v.kind !== 'lift' && v.kind !== 'run') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text(v.date))) return null;
  const ending = v.ending === 'finished' || v.ending === 'discarded' ? v.ending : null;
  const endedAt = numOrNull(v.endedAt);
  const run = v.kind === 'run' ? readRun(v.run) : null;
  if (v.kind === 'run' && ending === 'finished' && !run) return null;
  return {
    v: WATCH_FORMAT, id: v.id, kind: v.kind, title: text(v.title), date: v.date, startedAt: v.startedAt,
    endedAt: endedAt !== null && endedAt >= v.startedAt ? endedAt : null, ending, rev: v.rev,
    pausedSeconds: Math.max(0, numOrNull(v.pausedSeconds) ?? 0),
    marks: (Array.isArray(v.marks) ? v.marks : []).map(readMark).filter((m: WatchMark | null): m is WatchMark => !!m).sort((a: WatchMark, b: WatchMark) => a.rev - b.rev),
    rest: readWindow(v.rest),
    heartAverage: numOrNull(v.heartAverage), heartMax: numOrNull(v.heartMax), calories: numOrNull(v.calories),
    inHealth: v.inHealth === true, run,
  };
}

/** Marks the workout doesn't have yet, one for each set. */
export function newMarks(log: WatchLog, applied: number): WatchMark[] {
  const latest = new Map<string, WatchMark>();
  for (const mark of log.marks) if (mark.rev > applied) latest.set(`${mark.exerciseId}:${mark.setIndex}`, mark);
  return [...latest.values()].sort((a, b) => a.rev - b.rev);
}

interface HasExercises { workout: { id: string; name: string }[]; coreFinisher?: { id: string; name: string }[] | null }

/**
 * Every set was for a movement this workout still has. A swap on the iPhone keeps the id and changes the name, so both
 * have to match: a set of rows must never land on the pulldown that replaced them.
 */
export function fitsWorkout(log: WatchLog, workout: HasExercises | null | undefined): boolean {
  if (!workout) return false;
  const names = new Map([...workout.workout, ...(workout.coreFinisher ?? [])].map((e) => [e.id, e.name]));
  return log.marks.every((m) => names.get(m.exerciseId) === m.name);
}

export interface PhoneSide {
  today: string;
  /** The workout open on the iPhone. */
  active: HasExercises | null;
  /** The watch session that workout belongs to, if any. */
  boundTo: string | null;
  /** Today's workout, when it hasn't been done yet. */
  ready: HasExercises | null;
  closed: string[];
}

/**
 * What to do with a lifting log:
 *   ignore   nothing to do, or nothing yet
 *   apply    put its sets on the workout that is open
 *   start    open today's workout on the iPhone with it, so both show the same place
 *   save     it ended without the iPhone: save it as its own workout
 *   close    thrown away, or ended with nothing in it
 */
export type LiftMove = 'ignore' | 'apply' | 'start' | 'save' | 'close';

export function placeLift(log: WatchLog, phone: PhoneSide): LiftMove {
  if (log.kind !== 'lift' || phone.closed.includes(log.id)) return 'ignore';
  const mine = phone.active && (phone.boundTo === log.id || (phone.boundTo === null && fitsWorkout(log, phone.active)));
  const anyDone = log.marks.some((m) => m.done);
  if (log.ending === 'discarded') return 'close';
  if (log.ending === 'finished') return mine ? 'apply' : anyDone ? 'save' : 'close';
  if (mine) return 'apply';
  if (phone.active || !anyDone) return 'ignore';
  return log.date === phone.today && fitsWorkout(log, phone.ready) ? 'start' : 'ignore';
}

/** The sets of a finished log by exercise, in the order they were first logged. */
export function setsByExercise(log: WatchLog): { exerciseId: string; name: string; muscleGroup: string; sets: { weight: number; reps: number; warmup: boolean }[] }[] {
  const out = new Map<string, { exerciseId: string; name: string; muscleGroup: string; marks: WatchMark[] }>();
  for (const m of newMarks(log, -1)) {
    if (!m.done) continue;
    const row = out.get(m.exerciseId) ?? { exerciseId: m.exerciseId, name: m.name, muscleGroup: m.muscleGroup, marks: [] };
    row.marks.push(m);
    out.set(m.exerciseId, row);
  }
  // Warm-ups count down from -1, so the first one is the highest.
  const order = (m: WatchMark) => (m.setIndex < 0 ? -1000 - m.setIndex : m.setIndex);
  return [...out.values()].map(({ marks, ...e }) => ({
    ...e,
    sets: marks.sort((a, b) => order(a) - order(b)).map((m) => ({ weight: m.weight, reps: m.reps, warmup: m.setIndex < 0 })),
  }));
}

/** Seconds the session ran, without pauses. */
export const activeSeconds = (log: WatchLog, now: number): number =>
  Math.max(0, Math.round((log.endedAt ?? now) - log.startedAt - log.pausedSeconds));

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** A finished run from the watch as the app stores runs, or null when there is nothing worth keeping. */
export function runFromWatch(log: WatchLog, units: RunUnits): RunLog | null {
  if (log.kind !== 'run' || log.ending !== 'finished' || !log.run || log.endedAt === null) return null;
  const { run } = log;
  const seconds = activeSeconds(log, log.endedAt);
  if (seconds < 1) return null;
  const pace = run.meters > 0 ? seconds / run.meters : 0;
  const whole = units === 'metric' ? 1000 : PER_MILE;
  const splits: Split[] = run.splits.map((s, i) => ({
    index: i + 1, unit: units, distanceMeters: s.meters, durationSeconds: s.seconds, paceSecondsPerMeter: s.seconds / s.meters,
    elevationChangeMeters: 0, averageHeartRate: s.heartRate,
  }));
  const full = splits.filter((s) => s.distanceMeters >= whole * 0.99);
  const route: RoutePoint[] = run.route.map(([latitude, longitude, altitude, at, accuracy]) => ({
    latitude, longitude, altitude, timestamp: at * 1000, accuracy, speed: null, pace: null,
  }));
  const intervalSplits: IntervalSplit[] = run.segments.map((s) => ({
    name: s.name, ...(s.round ? { round: s.round } : {}), durationSeconds: s.seconds, distanceMeters: s.meters,
  }));
  return {
    // The watch's own id, so the same run can only ever be saved once.
    id: `watch_${log.id}`,
    date: log.date, startTime: iso(log.startedAt), endTime: iso(log.endedAt),
    durationSeconds: seconds, pausedSeconds: Math.round(log.pausedSeconds), distanceMeters: run.meters,
    averagePaceSecondsPerMeter: pace, bestPaceSecondsPerMeter: full.length ? Math.min(...full.map((s) => s.paceSecondsPerMeter)) : pace,
    elevationGainMeters: run.climb, elevationLossMeters: run.drop,
    route, splits, splitUnit: units, ...(intervalSplits.length ? { intervalSplits } : {}),
    calories: log.calories, averageHeartRate: log.heartAverage, maxHeartRate: log.heartMax,
    runType: run.runType, source: run.indoor ? 'treadmill' : 'gps',
    rating: null, feelingLevel: null, notes: '',
    ...(run.planDayId ? { planDayId: run.planDayId } : {}), ...(run.planId ? { planId: run.planId } : {}),
    ...(log.heartAverage !== null ? { healthSource: 'Apple Watch' } : {}),
  };
}

/** Closed sessions to remember: enough that a late copy of an old one is never saved twice. */
export const CLOSED_KEPT = 60;
export const withClosed = (closed: string[], id: string): string[] => [...closed.filter((c) => c !== id), id].slice(-CLOSED_KEPT);
