// The goal chosen on the Run tab's setup drawer for the next run: none, a distance, a time or a
// target pace. It is a choice for one run, so the tab resets it to a free run after starting.
import { METERS_PER_KM, METERS_PER_MILE, type RunUnits } from '@/types/run';
import { clock, distanceLabel, perUnit } from '@/services/runWalk';

export type RunGoalKind = 'free' | 'distance' | 'time' | 'pace';

export interface RunGoal {
  kind: RunGoalKind;
  /** Distance goal, in the runner's units (mi or km). */
  distance: number;
  /** Time goal, in minutes. */
  minutes: number;
  /** Target pace, in seconds per mile or per km. */
  paceSeconds: number;
}

export const DEFAULT_RUN_GOAL: RunGoal = { kind: 'free', distance: 3, minutes: 30, paceSeconds: 540 };

export const GOAL_LIMITS = {
  distance: { min: 0.5, max: { imperial: 26, metric: 42 }, step: 0.5 },
  minutes: { min: 5, max: 180, step: 5 },
  pace: { min: 180, max: 900, step: 5 },
};

export const GOAL_KINDS: { kind: RunGoalKind; title: string }[] = [
  { kind: 'free', title: 'Free run' },
  { kind: 'distance', title: 'Distance' },
  { kind: 'time', title: 'Time' },
  { kind: 'pace', title: 'Pace' },
];

/** What the run should be started with. */
export function goalTargets(goal: RunGoal, units: RunUnits): {
  targetDistanceMeters?: number;
  targetDurationSeconds?: number;
  targetPaceSecondsPerMeter?: number;
} {
  if (goal.kind === 'distance') return { targetDistanceMeters: Math.round(goal.distance * perUnit(units)) };
  if (goal.kind === 'time') return { targetDurationSeconds: goal.minutes * 60 };
  if (goal.kind === 'pace') {
    const meters = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
    return { targetPaceSecondsPerMeter: goal.paceSeconds / meters };
  }
  return {};
}

export function paceText(seconds: number, units: RunUnits): string {
  return `${clock(seconds)} /${units === 'metric' ? 'km' : 'mi'}`;
}

/** A short line for the start card, or null for a free run. */
export function goalSummary(goal: RunGoal, units: RunUnits): string | null {
  if (goal.kind === 'distance') return `Goal · ${distanceLabel(goal.distance * perUnit(units), units)}`;
  if (goal.kind === 'time') return `Goal · ${goal.minutes} min`;
  if (goal.kind === 'pace') return `Goal · ${paceText(goal.paceSeconds, units)}`;
  return null;
}
