// How long a session really takes, and fitting it to the time asked for (Phase 23E).
// Pure (no React Native imports) so the audit scripts can run it.
//
// The chosen time is the whole session: warm-up, ramp-up sets, working sets, rest, setup,
// water breaks, cardio, cool-down and recovery.

/** Styles whose sets are fitted to the clock. The others keep their own rules for now. */
export const FITTED_STYLES = new Set(['strength', 'bodybuilding', 'hybrid', 'low_impact', 'crossfit']);
const RAMP_STYLES = new Set(['strength', 'bodybuilding', 'hybrid']);

/** A lighter set with its short rest and the plate change. */
const WARMUP_SET_SECONDS = 100;
/** Lifts this heavy get a third lighter set. */
const HEAVY_REPS = 6;

export const WARMUP_ITEM_SECONDS = 45;
export const COOLDOWN_ITEM_SECONDS = 45;
export const RECOVERY_ITEM_SECONDS = 60;
/** Getting from the lifting into the timed block and writing the score after it. */
const BLOCK_CHANGEOVER_SECONDS = 120;
const MAX_SETS = 5;
const MIN_SETS = 2;

export interface TimedExercise {
  role: string;
  sets: number;
  loadLbs: number;
  restSeconds: number;
  setDurationSeconds: number;
  exerciseTotalSeconds: number;
  groupType: 'superset' | 'circuit' | 'rounds' | null;
  groupId: string | null;
  reps: number;
  /** Lighter sets that lead into this lift. */
  warmups?: number;
  exerciseRef: {
    id: string;
    setup_time_seconds: number;
    is_compound: boolean;
    equipment_required: readonly string[];
  };
}

/** At or under this, warm-up and cool-down are kept to their shortest. */
export const SHORT_SESSION_MINUTES = 30;
export const SHORT_WARMUP_ITEMS = 3;
export const SHORT_COOLDOWN_ITEMS = 2;

/** What stage 6 sets aside before the warm-up and the rest are actually written. */
export function expectedOutsideSeconds(addOns: { warmUp: boolean; coolDown: boolean; recovery: boolean }, cardioSeconds: number, minutes: number): number {
  const short = minutes <= SHORT_SESSION_MINUTES;
  return (addOns.warmUp ? (short ? SHORT_WARMUP_ITEMS : 4) * WARMUP_ITEM_SECONDS : 0)
    + (addOns.coolDown ? (short ? SHORT_COOLDOWN_ITEMS : 3) * COOLDOWN_ITEM_SECONDS : 0)
    + (addOns.recovery ? 150 : 0)
    + cardioSeconds;
}

/**
 * Gives the main lifts their lighter sets. The first ramps up from cold (two, or three
 * when the working sets are heavy); a second one needs only one. Short sessions ramp one lift.
 */
export function markRampLifts(style: string, exercises: TimedExercise[], minutes: number): void {
  if (!RAMP_STYLES.has(style)) return;
  const most = minutes <= SHORT_SESSION_MINUTES ? 1 : 2;
  let marked = 0;
  for (const e of exercises) {
    const loadable = e.exerciseRef.equipment_required.some((q) => q !== 'bodyweight');
    if (marked >= most || e.role !== 'primary' || !e.exerciseRef.is_compound || !loadable || e.loadLbs <= 0) continue;
    e.warmups = marked > 0 ? 1 : e.reps <= HEAVY_REPS ? 3 : 2;
    marked += 1;
  }
}

/** The same rule for a written workout: lighter sets for its first two loaded compound lifts. */
export function rampCounts(lifts: { compound: boolean; loaded: boolean; reps: number }[]): number[] {
  let marked = 0;
  return lifts.map((l) => {
    if (marked >= 2 || !l.compound || !l.loaded) return 0;
    marked += 1;
    return marked > 1 ? 1 : l.reps <= HEAVY_REPS ? 3 : 2;
  });
}

export function rampSeconds(exercises: { warmups?: number }[]): number {
  return exercises.reduce((sum, e) => sum + (e.warmups ?? 0), 0) * WARMUP_SET_SECONDS;
}

/** What an exercise has to say about itself for a set to be timed. */
export interface SetTimedMove {
  tracking_metric?: { primary?: string } | null;
  equipment_required: readonly string[];
  movement_pattern: string;
  default_tempo_seconds_per_rep: number;
  is_unilateral: boolean;
}

/** Seconds one set takes. `amount` is reps, seconds, calories or meters depending on the exercise's tracking metric. */
export function calculateSetDuration(exercise: SetTimedMove, amount: number): number {
  const metric = exercise.tracking_metric?.primary ?? 'reps';
  let dur: number;
  if (metric === 'time_seconds') {
    dur = amount; // the amount IS the hold time
  } else if (metric === 'calories') {
    dur = amount * 5; // ~12 kcal/min on an erg at working pace
  } else if (metric === 'distance_meters') {
    const isSled = exercise.equipment_required.includes('sled');
    const metersPerSec = isSled ? 0.8 : exercise.movement_pattern === 'carry' ? 1.0 : 2.5; // heavy sled vs loaded walk vs jog/row
    dur = amount / metersPerSec;
  } else {
    dur = amount * exercise.default_tempo_seconds_per_rep;
  }
  if (exercise.is_unilateral) {
    dur *= 2;
  }
  return Math.round(dur);
}

export interface SessionClock {
  /** Share of the time that is actually spent training; the rest is water and moving about. */
  factor: number;
  /** Seconds to change over between exercises. */
  buffer: number;
  /** Warm-up, cool-down, recovery and cardio. */
  outsideSeconds: number;
  /** Length of a timed block (CrossFit metcon), which its exercises then do not add to. */
  blockMinutes: number | null;
}

const inBlock = (e: TimedExercise, clock: SessionClock) => clock.blockMinutes !== null && e.groupType === 'circuit';

/** Within a superset only the last move rests, so only its rest takes time. */
function timeExercise(e: TimedExercise, list: TimedExercise[], clock: SessionClock): number {
  const partnerFollows = e.groupType === 'superset' && list.slice(list.indexOf(e) + 1).some((o) => o.groupId === e.groupId);
  const rest = partnerFollows ? 0 : e.restSeconds;
  return e.setDurationSeconds * e.sets + rest * (e.sets - 1) + e.exerciseRef.setup_time_seconds + clock.buffer;
}

function retimeAll(list: TimedExercise[], clock: SessionClock): void {
  for (const e of list) {
    if (e.groupType !== 'circuit') e.exerciseTotalSeconds = timeExercise(e, list, clock);
  }
}

export function sessionSeconds(list: TimedExercise[], clock: SessionClock): number {
  const work = list.filter((e) => !inBlock(e, clock)).reduce((sum, e) => sum + e.exerciseTotalSeconds, 0);
  const block = clock.blockMinutes !== null ? clock.blockMinutes * 60 + BLOCK_CHANGEOVER_SECONDS : 0;
  return Math.round(work / clock.factor + rampSeconds(list) + block + clock.outsideSeconds);
}

/** Single exercises on their own, grouped ones together. A timed block keeps its own rounds. */
function units(list: TimedExercise[], clock: SessionClock): TimedExercise[][] {
  const out: TimedExercise[][] = [];
  const groups = new Map<string, TimedExercise[]>();
  for (const e of list) {
    if (inBlock(e, clock)) continue;
    if (e.groupType && e.groupId) {
      const found = groups.get(e.groupId);
      if (found) { found.push(e); continue; }
      const unit = [e];
      groups.set(e.groupId, unit);
      out.push(unit);
    } else {
      out.push([e]);
    }
  }
  return out;
}

/**
 * Move sets until the session is about the time asked for. Short: add a set where there are
 * fewest. Long: take sets off the later, smaller work, then drop the last accessories. Main
 * lifts keep their rest and are never dropped. Changes `list` in place.
 */
export function fitSession(
  list: TimedExercise[],
  targetSeconds: number,
  clock: SessionClock,
  options: { requiredIds: Set<string>; prefers: (e: TimedExercise) => boolean; dropRequired: boolean },
): void {
  retimeAll(list, clock);
  const total = () => sessionSeconds(list, clock);
  const setSets = (unit: TimedExercise[], change: number) => {
    for (const e of unit) {
      e.sets += change;
      e.exerciseTotalSeconds = timeExercise(e, list, clock);
    }
  };
  const isMain = (unit: TimedExercise[]) => unit.some((e) => e.role === 'primary');

  const wanted = (unit: TimedExercise[]) => Number(unit.every(options.prefers));
  for (let guard = 0; guard < 40 && total() < targetSeconds * 0.97; guard++) {
    const open = units(list, clock)
      .filter((u) => u.every((e) => e.sets < MAX_SETS))
      .sort((a, b) => wanted(b) - wanted(a) || a[0].sets - b[0].sets);
    const grew = open.some((unit) => {
      setSets(unit, 1);
      if (total() <= targetSeconds * 1.04) return true;
      setSets(unit, -1);
      return false;
    });
    if (!grew) break;
  }

  for (let guard = 0; guard < 80 && total() > targetSeconds * 1.03; guard++) {
    const trimmable = units(list, clock).filter((u) => u.every((e) => e.sets > MIN_SETS));
    if (trimmable.length > 0) {
      const smaller = trimmable.filter((u) => !isMain(u));
      const from = smaller.length > 0 ? smaller : trimmable;
      const most = Math.max(...from.map((u) => u[0].sets));
      setSets(from.filter((u) => u[0].sets === most).pop()!, -1);
      continue;
    }
    const accessories = units(list, clock).filter((u) => !isMain(u));
    const optional = accessories.filter((u) => u.every((e) => !options.requiredIds.has(e.exerciseRef.id)));
    // Only a session too short for everything the split asks for gives up one of those.
    const droppable = optional.length > 0 || !options.dropRequired ? optional : accessories;
    const last = droppable[droppable.length - 1];
    if (!last || list.length - last.length < 3) break;
    for (const e of last) list.splice(list.indexOf(e), 1);
  }
}

/**
 * Gives up to `most` units more work: one extra set each, best match first. When the session is
 * full, the time comes from the units that match nothing and can spare a set. Returns whether
 * anything changed. Changes `list` in place.
 */
export function focusSession(
  list: TimedExercise[],
  targetSeconds: number,
  clock: SessionClock,
  /** How well a move matches, 0 for not at all. Null means leave it exactly as it is. */
  match: (e: TimedExercise) => number | null,
  /** Matches any focus area, so it never gives up a set. */
  keeps: (e: TimedExercise) => boolean,
  most = 2,
): boolean {
  const all = units(list, clock).filter((u) => u.every((e) => e.groupType !== 'circuit'));
  const limit = Math.max(targetSeconds * 1.04, sessionSeconds(list, clock));
  const setSets = (unit: TimedExercise[], change: number) => {
    for (const e of unit) {
      e.sets += change;
      e.exerciseTotalSeconds = timeExercise(e, list, clock);
    }
  };
  const score = (u: TimedExercise[]) => Math.max(...u.map((e) => match(e) ?? 0));
  const growing = all
    .filter((u) => score(u) > 0 && u.every((e) => match(e) !== null && e.sets < MAX_SETS))
    .sort((a, b) => score(b) - score(a) || a[0].sets - b[0].sets);
  let grown = 0;
  for (const unit of growing) {
    if (grown >= most) break;
    setSets(unit, 1);
    const taken: TimedExercise[][] = [];
    while (sessionSeconds(list, clock) > limit) {
      const from = all
        .filter((u) => u !== unit && !u.some(keeps) && u.every((e) => e.sets > (e.role === 'primary' ? MIN_SETS + 1 : MIN_SETS)))
        .sort((a, b) => a[0].sets - b[0].sets).pop();
      if (!from) break;
      setSets(from, -1);
      taken.push(from);
    }
    if (sessionSeconds(list, clock) > limit) {
      taken.forEach((u) => setSets(u, 1));
      setSets(unit, -1);
      continue;
    }
    grown += 1;
  }
  return grown > 0;
}
