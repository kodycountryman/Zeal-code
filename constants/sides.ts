// Which side of training someone does: lifting, running or both. Asked at sign-up, changed at the top of the profile.
// Home follows it (services/todayLayout.ts). Plans, history, score and streak never do.
import type { AppIconName } from '@/constants/iconMap';

export const SIDES = ['lift', 'run', 'both'] as const;
export type Side = typeof SIDES[number];

export const SIDE_LABEL: Record<Side, string> = { lift: 'Lift', run: 'Run', both: 'Both' };
/** Under each answer at sign-up. */
export const SIDE_NOTE: Record<Side, string> = {
  lift: 'Home leads with your workout',
  run: 'Home leads with your run',
  both: 'A workout and a run, side by side',
};
/** Under the switch in the profile. */
export const SIDE_LINE: Record<Side, string> = {
  lift: 'Home leads with your workout. Running is one line.',
  run: 'Home leads with your run. Lifting is one line.',
  both: 'Home shows your workout and your run, the same size.',
};
/** Under the name on the member card. */
export const SIDE_TITLE: Record<Side, string> = { lift: 'Lifter', run: 'Runner', both: 'Lifter and runner' };

/** Kept apart from the lifting goals (constants/fitnessGoals.ts): these shape the suggested run and the plans offered. */
export const RUNNING_GOAL_KEYS = ['Start Running', 'Run Farther', 'Get Faster', 'Train for a Race', 'Lose Weight'] as const;
export type RunningGoal = typeof RUNNING_GOAL_KEYS[number];

export const RUNNING_GOAL_NOTE: Record<RunningGoal, string> = {
  'Start Running': 'Short runs with walk breaks, until you can run the whole way.',
  'Run Farther': 'Easy miles, and a long run that grows.',
  'Get Faster': 'Easy miles, and one quicker run a week.',
  'Train for a Race': 'Easy miles now. Pick a race plan when you have a date.',
  'Lose Weight': 'Easy runs you can do often.',
};

export const RUNS_NOW = ['none', 'some', 'often'] as const;
/** How often someone ran when they signed up. It only sets the first run: after that their history does. */
export type RunsNow = typeof RUNS_NOW[number];
export const RUNS_NOW_LABEL: Record<RunsNow, string> = { none: 'Not yet', some: 'Once or twice a week', often: 'Three times or more' };
/** On the member card, where there is less room. */
export const RUNS_NOW_SHORT: Record<RunsNow, string> = { none: 'New to it', some: 'Twice a week', often: '3+ a week' };

export const SIDE_ICON: Record<'lift' | 'run', AppIconName> = { lift: 'dumbbell', run: 'footprints' };
