// The lighter sets that lead into a main lift (Phase 23E).
// Pure (no React Native imports) so scripts/audit/timing-check.js can run it.
import { roundLoad } from './loadSuggestion';

/** [share of the working weight, reps] for one, two or three lighter sets. */
const STEPS: [number, number][][] = [
  [[0.6, 6]],
  [[0.5, 8], [0.7, 5]],
  [[0.4, 8], [0.6, 5], [0.8, 3]],
];

/** A lighter set never needs the working sets' full rest. */
export const WARMUP_REST_SECONDS = 60;

export interface WarmupFit {
  step: number;
  /** The lightest the equipment goes (an empty barbell). */
  minWeight: number;
  dumbbell: boolean;
}

export interface WarmupRow {
  weight: number;
  reps: number;
  /** Share of the working weight. Cleared once you set the weight yourself. */
  share?: number;
}

export function warmupWeight(share: number, workingWeight: number, fit: WarmupFit): number {
  return Math.max(fit.minWeight, roundLoad(workingWeight * share, fit.step, fit.dumbbell));
}

/** Rising weights below the working weight. Steps that round to the same weight, or reach it, are left out. */
export function warmupRows(count: number, workingWeight: number, fit: WarmupFit): WarmupRow[] {
  const rows: WarmupRow[] = [];
  for (const [share, reps] of STEPS[Math.min(count, STEPS.length) - 1] ?? []) {
    const weight = warmupWeight(share, workingWeight, fit);
    if (weight >= workingWeight || weight <= (rows[rows.length - 1]?.weight ?? 0)) continue;
    rows.push({ weight, reps, share });
  }
  return rows;
}

/**
 * Lighter sets after the working weight changes. They follow it until one has been
 * ticked; a weight you set by hand (no share) stays where you put it.
 */
export function retargetWarmups<T extends { weight: number; share?: number; done: boolean }>(
  rows: T[], oldTop: number, newTop: number, fit: WarmupFit,
): T[] {
  if (newTop <= 0 || newTop === oldTop || rows.some((r) => r.done)) return rows;
  return rows.map((r) => (r.share ? { ...r, weight: warmupWeight(r.share, newTop, fit) } : r));
}

// Screens address a set by number. Lighter sets count down from -1 so they can't be
// mistaken for working sets, which start at 0.
export const warmupSetIndex = (slot: number): number => -(slot + 1);
export const isWarmupIndex = (setIndex: number): boolean => setIndex < 0;
export const warmupSlot = (setIndex: number): number => -setIndex - 1;
