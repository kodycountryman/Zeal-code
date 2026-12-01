import { SPLIT_TO_MUSCLES } from '@/services/engineConstants';
import { normalizeMuscleGroup } from '@/utils/muscleGroups';

/**
 * Smart Auto split: picks Push, Pull or Legs from how recovered each group is.
 * Readiness is a map of broad muscle name ("Chest", "Back", ...) to 0-100.
 */

export type PPL = 'Push' | 'Pull' | 'Legs';
const CYCLE: PPL[] = ['Push', 'Pull', 'Legs'];

/** Broad readiness muscles that each group trains (Back counts for Pull, Shoulders for Push). */
const GROUP_MUSCLES: Record<PPL, string[]> = {
  Push: ['Chest', 'Shoulders', 'Triceps'],
  Pull: ['Back', 'Biceps'],
  Legs: ['Quads', 'Hamstrings', 'Glutes', 'Calves'],
};

export interface SplitRecommendation {
  split: PPL;
  /** Short human reason, e.g. "Chest is still recovering". */
  reason: string;
  scores: Record<PPL, number>;
}

export function groupReadiness(readiness: Record<string, number> | undefined): Record<PPL, number> {
  const out = {} as Record<PPL, number>;
  for (const g of CYCLE) {
    const vals = GROUP_MUSCLES[g].map((m) => readiness?.[m]).filter((v): v is number => typeof v === 'number');
    out[g] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 100;
  }
  return out;
}

/** The most recovered group; if everything is fresh, the one after the most-used-looking group, else Push. */
export function recommendSplit(readiness: Record<string, number> | undefined): SplitRecommendation {
  const scores = groupReadiness(readiness);
  const fatigued = [...CYCLE].sort((a, b) => scores[a] - scores[b])[0];
  const max = Math.max(...CYCLE.map((g) => scores[g]));

  // Everyone is (nearly) fresh: start the cycle.
  if (scores[fatigued] >= 95) {
    return { split: 'Push', reason: 'Everything is recovered', scores };
  }

  // Among groups within 5 points of the best, pick the first one after the most fatigued group in the cycle.
  const ready = CYCLE.filter((g) => scores[g] >= max - 5);
  const start = CYCLE.indexOf(fatigued);
  let pick: PPL = ready[0];
  for (let i = 1; i <= CYCLE.length; i++) {
    const g = CYCLE[(start + i) % CYCLE.length];
    if (ready.includes(g)) { pick = g; break; }
  }

  const worstMuscle = GROUP_MUSCLES[fatigued]
    .map((m) => ({ m, v: readiness?.[m] ?? 100 }))
    .sort((a, b) => a.v - b.v)[0].m;
  return { split: pick, reason: `${worstMuscle} needs more recovery`, scores };
}

/** Exercise-level muscles for a resolved Push/Pull/Legs split (used by callers that need them). */
export function musclesForSplit(split: PPL): string[] {
  return SPLIT_TO_MUSCLES[split] ?? [];
}

export { normalizeMuscleGroup };
