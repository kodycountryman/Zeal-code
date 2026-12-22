// What a plan week means for a lifting session: how heavy, how many sets, how long.
// Pure (no React Native imports) so scripts/audit/plan-check.js can run it.
//
// Your usual weight for the target reps is the base. Hard weeks go a little heavier; only
// deloads and tapers go lighter. This is read from the week's phase, not from the stored
// intensity_modifier, so plans saved before this rule follow it too.

interface PlanWeekDay {
  phase?: string;
  is_deload_week?: boolean;
  target_duration: number;
  /** The plan's normal session length. Easy days are expected to end before it. */
  session_minutes?: number;
}

export const HARD_WEEK_LOAD = 1.05;
export const EASY_WEEK_LOAD = 0.9;
/** Library plans only take one set off in a deload, so the weight comes down more. */
export const LIBRARY_DELOAD_LOAD = 0.8;
/** An easy week keeps this share of the sets. */
export const EASY_WEEK_SETS = 0.6;
/** What an easy day is shown as taking, as a share of a normal one. */
export const EASY_WEEK_DURATION = 0.7;

export function isEasyWeek(day: { phase?: string; is_deload_week?: boolean }): boolean {
  return !!day.is_deload_week || day.phase === 'deload' || day.phase === 'taper';
}

export function isHardWeek(day: { phase?: string; is_deload_week?: boolean }): boolean {
  return !isEasyWeek(day) && (day.phase === 'intensify' || day.phase === 'peak');
}

export function planLoadFactor(day: { phase?: string; is_deload_week?: boolean }): number {
  if (isEasyWeek(day)) return EASY_WEEK_LOAD;
  return isHardWeek(day) ? HARD_WEEK_LOAD : 1;
}

/** The length to build the session at, before an easy week takes sets out. */
export function sessionMinutes(day: PlanWeekDay): number {
  // Deload days saved before session_minutes existed stored the shortened length.
  return day.session_minutes
    ?? (day.is_deload_week ? Math.round(day.target_duration / EASY_WEEK_DURATION) : day.target_duration);
}

/** Changes when the plan rules or the add-on switches do, so a saved preview is built again. */
export function planStamp(addOns: { warmUp: boolean; coolDown: boolean; recovery: boolean; addCardio: boolean }): string {
  return `v3-${[addOns.warmUp, addOns.coolDown, addOns.recovery, addOns.addCardio].map(Number).join('')}`;
}

/** A set in a planned lift: its reps, and its weight as a share of the lift's heaviest set. */
export interface PlannedSet { reps: number; share: number }

const RM = (reps: number) => 1 + Math.max(1, reps) / 30;

/**
 * "75% of your max for 5 reps" as a multiple of the weight usually suggested for those reps, which
 * stops `rir` reps short of failure. Working in multiples means the plan follows your own numbers.
 */
export function percentLoadFactor(percent: number, targetReps: number, rir: number): number {
  return (percent / 100) * RM(targetReps + rir);
}

/** The weight `percentLoadFactor` multiplies: what your max gives for those reps, `rir` short of failure. */
export function percentBaseWeight(e1rm: number, targetReps: number, rir: number): number {
  return e1rm / RM(targetReps + rir);
}

const toStep = (weight: number, step: number) => Math.round(weight / step) * step;

/** A normal-week weight, moved to this week's. */
export function applyPlanLoad(weight: number, factor: number | undefined, step: number): number {
  return !factor || factor === 1 ? weight : toStep(weight * factor, step);
}

/**
 * A logged weight, moved back to what it would have been in a normal week, so a hard week
 * does not become the new normal and a deload does not pull it down.
 */
export function normalWeekWeight(weight: number, factor: number | undefined, step: number): number {
  return !factor || factor === 1 ? weight : toStep(weight / factor, step);
}

/** What a percent-of-max set asked for, and the reps its normal weight leaves in reserve. */
export interface PlannedReps { reps: number; baseReps: number; rir?: number }

/**
 * A logged set, as the normal-week set it stands for. A light week's set done as prescribed counts
 * as your normal weight, so an easy week never pulls it down. Beat the prescribed reps (an
 * all-you-can last set) and what you really lifted counts instead. Fall short and it counts less.
 * A planned percent set was never meant to be your limit, so its reserve reps count: without them,
 * your max would read a little lower after every week done exactly as written.
 */
export function normalWeekSet(
  set: { weight: number; reps: number },
  factor: number | undefined,
  step: number,
  planned?: PlannedReps,
): { weight: number; reps: number } {
  if (!factor || factor === 1) return set;
  const weight = toStep(set.weight / factor, step);
  if (!planned) return { weight, reps: set.reps };
  if (set.reps < planned.reps) return { weight, reps: Math.max(1, planned.baseReps - (planned.reps - set.reps)) };
  const asPlanned = { weight, reps: planned.baseReps + (planned.rir ?? 0) };
  if (set.reps === planned.reps) return asPlanned;
  return set.weight * RM(set.reps) > asPlanned.weight * RM(asPlanned.reps) ? set : asPlanned;
}

/** The factor and prescription for one logged set. */
export function plannedFor(
  log: { planLoadFactor?: number; planReps?: number; planRir?: number; plannedLoads?: PlannedSet[] },
  setIndex: number,
): { factor: number | undefined; planned?: PlannedReps } {
  const { planLoadFactor: factor, planReps: baseReps, plannedLoads } = log;
  if (!factor || !baseReps) return { factor };
  const set = plannedLoads?.length ? plannedLoads[Math.min(setIndex, plannedLoads.length - 1)] : undefined;
  return { factor: factor * (set?.share ?? 1), planned: { reps: set?.reps ?? baseReps, baseReps, rir: log.planRir } };
}
