// The paywall's "Your first week on Pro": a real first week from the plan builder and the workout engine.
import { generateBuilderSchedule, type DayPrescription } from '@/services/planEngine';
import type { ExperienceLevel, PlanGoal } from '@/services/planConstants';
import { generateWorkout, type GenerateWorkoutParams, type GeneratedWorkout } from '@/services/workoutEngine';

/** Sign-up doesn't ask for training days, so everyone sees the same number. */
export const FIRST_WEEK_DAYS = 4;

/** Lifting plus running: the week shown when no style was tapped. */
export const DEFAULT_WEEK_STYLE = 'Hybrid';

const GOAL_FOR_STYLE: Record<string, PlanGoal> = {
  Hybrid: 'hybrid_lift_run',
  Bodybuilding: 'build_muscle',
  HIIT: 'lose_fat',
  Mobility: 'improve_mobility',
};

export function firstWeek(input: { style: string; level: ExperienceLevel; minutes: number; startDate: string }): DayPrescription[] {
  const schedule = generateBuilderSchedule({
    goal: GOAL_FOR_STYLE[input.style] ?? 'general_fitness',
    style: input.style,
    event: [],
    daysPerWeek: FIRST_WEEK_DAYS,
    sessionDuration: input.minutes,
    experienceLevel: input.level,
    planLength: 8,
    startDate: input.startDate,
  });
  return schedule.weeks.flatMap((w) => w.days).slice(0, 7).filter((d) => !d.is_rest);
}

export type FirstWeekPerson = Omit<GenerateWorkoutParams, 'style' | 'split' | 'targetDuration' | 'seedOffset' | 'specificMuscles'>;

/** `index` keeps two days of the same kind from getting the same workout. */
export function firstWeekWorkout(day: DayPrescription, index: number, person: FirstWeekPerson): GeneratedWorkout {
  return generateWorkout(
    { ...person, style: day.style, split: day.session_type, targetDuration: day.target_duration, specificMuscles: [], seedOffset: index },
    day,
  );
}

/** CrossFit days are planned as "Auto" and named by the workout they become. */
export function dayTitle(day: DayPrescription, workout?: GeneratedWorkout | null): string {
  if (day.session_type && day.session_type !== 'Auto') return day.session_type;
  return workout?.metconFormat || (workout?.split && workout.split !== 'Auto' ? workout.split : day.style);
}
