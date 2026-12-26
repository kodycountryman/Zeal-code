import type { AppIconName } from '@/constants/iconMap';

/**
 * Single source of truth for training goals.
 * Used by sign-up, About Me and the Home question.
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

export const GOAL_ICONS: Record<TrainingGoal, AppIconName> = {
  'Build Muscle': 'dumbbell',
  'Get Stronger': 'trending-up',
  'Tone Up': 'target',
  'Lose Weight': 'flame',
  'Better Conditioning': 'activity',
  'Improve Flexibility': 'leaf',
  'Sport Performance': 'trophy',
};
