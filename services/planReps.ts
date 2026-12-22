// Rep targets for lifting days in custom plans. Within a block the reps come down and the weight
// goes up (your suggested weight follows the reps); each new block starts a rep lower than the
// last. Pure, so scripts/audit/plan-engine-check.js can run it.
import type { ExperienceLevel, PhaseWeek, PlanPhase } from '@/services/planConstants';

export interface RepTargets {
  /** The day's main barbell, dumbbell or machine lifts. */
  main: number;
  /** Other lifts that work several joints. */
  second: number;
  accessory: number;
}

type ByPhase = Record<'foundation' | 'build' | 'intensify' | 'easy', RepTargets>;

const PLANS: Record<string, { reps: ByPhase; lowest: Record<ExperienceLevel, number>; beginnerExtra: number }> = {
  Strength: {
    reps: {
      foundation: { main: 6, second: 10, accessory: 12 },
      build: { main: 5, second: 8, accessory: 12 },
      intensify: { main: 4, second: 6, accessory: 10 },
      easy: { main: 5, second: 8, accessory: 12 },
    },
    lowest: { beginner: 5, intermediate: 3, advanced: 2 },
    beginnerExtra: 2,
  },
  Bodybuilding: {
    reps: {
      foundation: { main: 12, second: 12, accessory: 15 },
      build: { main: 10, second: 10, accessory: 12 },
      intensify: { main: 8, second: 9, accessory: 12 },
      easy: { main: 10, second: 12, accessory: 15 },
    },
    lowest: { beginner: 8, intermediate: 6, advanced: 6 },
    beginnerExtra: 0,
  },
};

const phaseKey = (phase: PlanPhase, isDeload: boolean): keyof ByPhase =>
  isDeload || phase === 'deload' || phase === 'taper' ? 'easy' : phase === 'foundation' || phase === 'build' ? phase : 'intensify';

/** One entry per week; undefined for styles that set their own reps (CrossFit, HIIT and so on). */
export function repTargetsByWeek(style: string, level: ExperienceLevel, weeks: Pick<PhaseWeek, 'phase' | 'is_deload'>[]): (RepTargets | undefined)[] {
  const plan = PLANS[style];
  if (!plan) return weeks.map(() => undefined);
  let block = 0;
  return weeks.map((w) => {
    const key = phaseKey(w.phase, w.is_deload);
    const base = plan.reps[key];
    const easy = key === 'easy';
    const extra = level === 'beginner' ? plan.beginnerExtra : 0;
    const main = easy ? base.main + extra : Math.max(plan.lowest[level], base.main + extra - block);
    if (w.is_deload) block += 1;
    return { main, second: base.second, accessory: base.accessory };
  });
}
