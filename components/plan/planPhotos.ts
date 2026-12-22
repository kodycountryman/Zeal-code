// Which photo each plan wears (photos from Unsplash, in assets/plans). Every library plan has its own;
// plans you build yourself get one by style, from a separate set, so no picture repeats.
import { eventPlanFor } from '@/services/eventPlans';
import type { ImageSourcePropType } from 'react-native';

const BY_PLAN: Record<string, ImageSourcePropType> = {
  'strength-beginner-barbell': require('@/assets/plans/strength-beginner-barbell.jpg'),
  'strength-home-dumbbell': require('@/assets/plans/strength-home-dumbbell.jpg'),
  'strength-upper-lower': require('@/assets/plans/strength-upper-lower.jpg'),
  'strength-wave': require('@/assets/plans/strength-wave.jpg'),
  'strength-powerbuilding': require('@/assets/plans/strength-powerbuilding.jpg'),
  'strength-bodyweight': require('@/assets/plans/strength-bodyweight.jpg'),
  'bb-full-body': require('@/assets/plans/bb-full-body.jpg'),
  'bb-upper-lower': require('@/assets/plans/bb-upper-lower.jpg'),
  'bb-ppl': require('@/assets/plans/bb-ppl.jpg'),
  'bb-dumbbell-home': require('@/assets/plans/bb-dumbbell-home.jpg'),
  'bb-classic-split': require('@/assets/plans/bb-classic-split.jpg'),
  'hybrid-starter': require('@/assets/plans/hybrid-starter.jpg'),
  'hybrid-10k': require('@/assets/plans/hybrid-10k.jpg'),
  'hybrid-half': require('@/assets/plans/hybrid-half.jpg'),
  'hybrid-race-prep': require('@/assets/plans/hybrid-race-prep.jpg'),
  'hybrid-home': require('@/assets/plans/hybrid-home.jpg'),
  'run-couch-to-5k': require('@/assets/plans/run-couch-to-5k.jpg'),
  'run-5k-faster': require('@/assets/plans/run-5k-faster.jpg'),
  'run-10k-beginner': require('@/assets/plans/run-10k-beginner.jpg'),
  'run-10k-intermediate': require('@/assets/plans/run-10k-intermediate.jpg'),
  'run-half-beginner': require('@/assets/plans/run-half-beginner.jpg'),
  'run-half-intermediate': require('@/assets/plans/run-half-intermediate.jpg'),
  'run-marathon-beginner': require('@/assets/plans/run-marathon-beginner.jpg'),
  'run-marathon-intermediate': require('@/assets/plans/run-marathon-intermediate.jpg'),
  'tri-sprint-beginner': require('@/assets/plans/tri-sprint-beginner.jpg'),
  'tri-sprint-8wk': require('@/assets/plans/tri-sprint-8wk.jpg'),
  'tri-olympic': require('@/assets/plans/tri-olympic.jpg'),
  'tri-70-3': require('@/assets/plans/tri-70-3.jpg'),
  'tri-ironman': require('@/assets/plans/tri-ironman.jpg'),
  'swim-first-500': require('@/assets/plans/swim-first-500.jpg'),
  'swim-mile': require('@/assets/plans/swim-mile.jpg'),
  'swim-fitness': require('@/assets/plans/swim-fitness.jpg'),
  'swim-open-water': require('@/assets/plans/swim-open-water.jpg'),
  'bike-base': require('@/assets/plans/bike-base.jpg'),
  'bike-century': require('@/assets/plans/bike-century.jpg'),
  'bike-ftp': require('@/assets/plans/bike-ftp.jpg'),
  'bike-gran-fondo': require('@/assets/plans/bike-gran-fondo.jpg'),
  'walk-starter': require('@/assets/plans/walk-starter.jpg'),
  'walk-5k': require('@/assets/plans/walk-5k.jpg'),
  'walk-hike-ready': require('@/assets/plans/walk-hike-ready.jpg'),
  'walk-half': require('@/assets/plans/walk-half.jpg'),
};

const BY_STYLE: Record<string, ImageSourcePropType> = {
  Strength: require('@/assets/plans/style-strength.jpg'),
  Bodybuilding: require('@/assets/plans/style-bodybuilding.jpg'),
  CrossFit: require('@/assets/plans/style-crossfit.jpg'),
  HIIT: require('@/assets/plans/style-hiit.jpg'),
  Pilates: require('@/assets/plans/style-pilates.jpg'),
  Mobility: require('@/assets/plans/style-mobility.jpg'),
  'Low-Impact': require('@/assets/plans/style-low-impact.jpg'),
  Hyrox: require('@/assets/plans/style-hyrox.jpg'),
  Running: require('@/assets/plans/style-running.jpg'),
  Hybrid: require('@/assets/plans/style-hybrid.jpg'),
};

export function planPhoto(plan: { curatedPlanId?: string; style?: string; mode?: string; event?: string[] }): ImageSourcePropType {
  const own = plan.curatedPlanId ? BY_PLAN[plan.curatedPlanId] : undefined;
  if (own) return own;
  if (eventPlanFor(plan.event)?.isRace) return BY_STYLE.Running;
  if (plan.mode === 'hybrid') return BY_STYLE.Hybrid;
  return BY_STYLE[plan.style ?? ''] ?? BY_STYLE.Strength;
}
