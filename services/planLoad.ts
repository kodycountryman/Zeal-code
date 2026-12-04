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
  return `v2-${[addOns.warmUp, addOns.coolDown, addOns.recovery, addOns.addCardio].map(Number).join('')}`;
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
