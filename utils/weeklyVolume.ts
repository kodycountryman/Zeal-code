import type { WorkoutLog } from '@/context/WorkoutTrackingContext';
import { normalizeSetCounts } from '@/utils/muscleReadiness';

/** Hard sets per broad muscle over the last 7 days ("Chest": 9). Uses the stored per-log counts. */
export function weeklySetsByMuscle(history: WorkoutLog[], now: Date = new Date()): Record<string, number> {
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 6);
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  const out: Record<string, number> = {};
  for (const log of history) {
    if (log.date < cutoffKey) continue;
    const counts = log.muscleSetCounts ? normalizeSetCounts(log.muscleSetCounts) : {};
    for (const [m, n] of Object.entries(counts)) out[m] = (out[m] ?? 0) + n;
  }
  return out;
}
