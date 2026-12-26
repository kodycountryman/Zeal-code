/**
 * Single source of truth for training goals.
 * Used by sign-up, About Me, the Home question and the plan finder (icons are attached there).
 * What each goal does to a workout lives in services/goalRules.ts.
 */
export const TRAINING_GOAL_KEYS = [
  'Build Muscle',
  'Get Stronger',
  'Tone Up',
  'Lose Weight',
  'Better Conditioning',
  'Improve Flexibility',
  'Sport Performance',
] as const;

export type TrainingGoal = typeof TRAINING_GOAL_KEYS[number];
