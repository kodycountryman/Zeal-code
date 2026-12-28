import type { MuscleReadinessItem } from '@/context/AppContext';
import { recommendSplit, type SplitRecommendation } from '@/services/splitRecommender';
import { SPLIT_CYCLES, nextInCycle, type CycleLog } from '@/services/splitCycle';

function toMap(muscleReadiness: MuscleReadinessItem[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const m of muscleReadiness) map[m.name] = m.value;
  return map;
}

/**
 * Given current muscle readiness, returns which Push/Pull/Legs focus is the most
 * recovered, so the day's workout targets the freshest muscle group.
 */
export function resolvePushPullLegs(muscleReadiness: MuscleReadinessItem[]): 'Push' | 'Pull' | 'Legs' {
  return recommendSplit(toMap(muscleReadiness)).split;
}

/** The recommendation with its reason, for "Recommended today" hints. */
export function recommendTodaysSplit(muscleReadiness: MuscleReadinessItem[]): SplitRecommendation {
  return recommendSplit(toMap(muscleReadiness));
}

/**
 * True when the chosen split should be resolved from recovery: the combined
 * "Push, Pull, Legs" option, or "Auto" on the lifting styles.
 */
export function isAutoPPL(split: string | undefined | null, style: string | undefined | null): boolean {
  if (split === 'Push, Pull, Legs') return true;
  return split === 'Auto' && /^(strength|bodybuilding)$/i.test((style ?? '').trim());
}

/**
 * The day to train for a chosen split: the next one in "Push / Pull / Legs" or "Upper / Lower",
 * the most recovered one on Auto, and a day picked by name as it is.
 */
export function todaysSplit(split: string, style: string, muscleReadiness: MuscleReadinessItem[], history: CycleLog[]): string {
  const cycle = SPLIT_CYCLES[split];
  if (cycle) return nextInCycle(cycle, history);
  return isAutoPPL(split, style) ? resolvePushPullLegs(muscleReadiness) : split;
}
