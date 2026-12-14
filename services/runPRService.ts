/**
 * Run PR Detection — analyses a completed run against the existing PR history
 * and returns any new personal records that were set.
 *
 * Distance PRs (fastest_5k etc.) are detected by scanning the run's GPS route
 * for the fastest contiguous segment matching the target distance. This means
 * a 10K run can also set a new fastest 5K PR if the runner ran a fast 5K split.
 */

import { isWalkRun } from '@/services/runWalk';
import {
  RunLog,
  RunPR,
  RunPRType,
  RoutePoint,
  METERS_PER_MILE,
} from '@/types/run';

/** The smallest distance the app shows: 0.01 mi. */
const HUNDREDTH_MILE = METERS_PER_MILE / 100;
const FIVE_K_METERS = 5000;
const TEN_K_METERS = 10000;
const HALF_MARATHON_METERS = 21097.5;
const MARATHON_METERS = 42195;

/** Minimum total distance required for a run to be eligible for a given PR type. */
const PR_MINIMUM_DISTANCE: Record<RunPRType, number> = {
  fastest_mile: METERS_PER_MILE,
  fastest_5k: FIVE_K_METERS,
  fastest_10k: TEN_K_METERS,
  fastest_half_marathon: HALF_MARATHON_METERS,
  fastest_marathon: MARATHON_METERS,
  longest_distance: 0,
  longest_duration: 0,
  highest_elevation_gain: 0,
};

/**
 * Find the fastest contiguous route segment of at least `targetMeters` distance.
 * Returns the duration in seconds, or null if the route is too short.
 *
 * Uses a two-pointer sliding window over the route polyline. Because GPS
 * samples are irregular, we accumulate distance between consecutive points
 * and find the shortest time window that covers >= targetMeters.
 */
function fastestSegmentSeconds(route: RoutePoint[], targetMeters: number, runMeters?: number): number | null {
  if (route.length < 2) return null;

  // Pre-compute cumulative distance between consecutive points
  const cumDistance: number[] = [0];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    // Reuse haversine math inline to avoid circular import
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const φ1 = toRad(a.latitude);
    const φ2 = toRad(b.latitude);
    const Δφ = toRad(b.latitude - a.latitude);
    const Δλ = toRad(b.longitude - a.longitude);
    const ha = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(ha), Math.sqrt(1 - ha));
    cumDistance.push(cumDistance[i - 1] + 6371000 * c);
  }

  let totalDistance = cumDistance[cumDistance.length - 1];
  // The saved distance is what the run list shows, but the (thinned) line is often a few metres
  // shorter. A 3.11 mi run whose line measures 4,990 m must still count as a 5K, so stretch the
  // line to the saved distance when the two agree within 10%.
  if (runMeters && totalDistance > 0 && totalDistance < runMeters && runMeters / totalDistance <= 1.1) {
    const k = runMeters / totalDistance;
    for (let i = 0; i < cumDistance.length; i++) cumDistance[i] *= k;
    totalDistance = runMeters;
  }
  if (totalDistance < targetMeters) return null;

  let bestSeconds = Infinity;
  let left = 0;

  for (let right = 1; right < route.length; right++) {
    while (left < right && cumDistance[right] - cumDistance[left + 1] >= targetMeters) {
      left++;
    }
    const distInWindow = cumDistance[right] - cumDistance[left];
    if (distInWindow >= targetMeters) {
      const timeMs = route[right].timestamp - route[left].timestamp;
      if (timeMs > 0) {
        // Pro-rate: if window covers more than targetMeters, scale time down
        const scaledTimeMs = timeMs * (targetMeters / distInWindow);
        const seconds = scaledTimeMs / 1000;
        if (seconds < bestSeconds) bestSeconds = seconds;
      }
    }
  }

  return isFinite(bestSeconds) ? bestSeconds : null;
}

/**
 * Compute candidate PR values for a finished run.
 * Returns a partial record — only includes types where the run has data.
 */
export function computeRunPRCandidates(run: RunLog): Partial<Record<RunPRType, number>> {
  // No route (typed in, Apple Health, treadmill): only the distance can be trusted for a record,
  // plus the time for a run that is itself the record distance (up to 10% over): its average pace is
  // then the best the run can show.
  if (!run.route || run.route.length < 2) return { ...wholeRunTimes(run), longest_distance: run.distanceMeters };

  return {
    ...fastestTimes(run),
    longest_distance: run.distanceMeters,
    longest_duration: run.durationSeconds,
    highest_elevation_gain: run.elevationGainMeters,
  };
}

/** Fastest-time records for a run with no route that is (nearly) exactly a record distance. */
function wholeRunTimes(run: RunLog): Partial<Record<RunPRType, number>> {
  const times: Partial<Record<RunPRType, number>> = {};
  if (!(run.durationSeconds > 0)) return times;
  for (const type of Object.keys(PR_MINIMUM_DISTANCE) as RunPRType[]) {
    const target = PR_MINIMUM_DISTANCE[type];
    if (!type.startsWith('fastest_') || run.distanceMeters < target || run.distanceMeters > target * 1.1) continue;
    times[type] = (run.durationSeconds * target) / run.distanceMeters;
  }
  return times;
}

/** Best time over each record distance found anywhere inside the run's route. */
export function fastestTimes(run: RunLog): Partial<Record<RunPRType, number>> {
  const times: Partial<Record<RunPRType, number>> = {};
  for (const type of Object.keys(PR_MINIMUM_DISTANCE) as RunPRType[]) {
    const target = PR_MINIMUM_DISTANCE[type];
    if (!type.startsWith('fastest_') || run.distanceMeters < target) continue;
    const t = run.bests?.[type] ?? fastestSegmentSeconds(run.route, target, run.distanceMeters);
    if (t !== null) times[type] = t;
  }
  return times;
}

/** Every record, worked out from the whole history. A tie stays with the earlier run, except longest distance, where a tie at the shown distance goes to the newer run. */
export function computeAllPRs(history: RunLog[]): RunPR[] {
  return history
    .filter((r) => !r.isTentative && !isWalkRun(r))
    .sort((a, b) => (a.startTime < b.startTime ? -1 : a.startTime > b.startTime ? 1 : 0))
    .reduce<RunPR[]>((prs, run) => mergePRs(prs, detectNewPRs(run, prs)), []);
}

/**
 * Compare a run's candidate PRs against the existing PR history.
 * Returns an array of new PR objects (only the ones that beat existing records,
 * or set a record where none existed before).
 *
 * For "fastest_*" types, lower is better. For "longest_*" / "highest_*", higher is better.
 */
export function detectNewPRs(run: RunLog, existingPRs: RunPR[]): RunPR[] {
  if (isWalkRun(run)) return [];
  const candidates = computeRunPRCandidates(run);
  const newPRs: RunPR[] = [];

  const existingByType = new Map<RunPRType, RunPR>();
  for (const pr of existingPRs) {
    existingByType.set(pr.type, pr);
  }

  const isFasterIsBetter = (type: RunPRType) => type.startsWith('fastest_');

  for (const [typeKey, value] of Object.entries(candidates)) {
    const type = typeKey as RunPRType;
    if (value === undefined || value === null) continue;
    if (value <= 0) continue;

    // Skip distance-based PRs that don't meet the minimum total distance threshold
    if (run.distanceMeters < PR_MINIMUM_DISTANCE[type] && PR_MINIMUM_DISTANCE[type] > 0) continue;

    const existing = existingByType.get(type);
    let isBetter = false;
    if (!existing) {
      isBetter = true;
    } else if (isFasterIsBetter(type)) {
      isBetter = value < existing.value;
    } else if (type === 'longest_distance') {
      // Two runs that show the same distance (to 0.01 mi) are a tie, and the newer one holds it:
      // a GPS 5.996 mi must not lose to a typed-in 6.00 mi.
      isBetter = Math.round(value / HUNDREDTH_MILE) >= Math.round(existing.value / HUNDREDTH_MILE);
    } else {
      isBetter = value > existing.value;
    }

    if (isBetter) {
      newPRs.push({
        type,
        value,
        unit: isFasterIsBetter(type) ? 'seconds' : (type === 'longest_duration' ? 'seconds' : 'meters'),
        runId: run.id,
        date: run.date,
      });
    }
  }

  return newPRs;
}

/**
 * Merge new PRs into the existing PR list, replacing any same-type entries.
 * Returns a new sorted array (most recent PRs first).
 */
export function mergePRs(existing: RunPR[], newOnes: RunPR[]): RunPR[] {
  if (newOnes.length === 0) return existing;
  const newTypes = new Set(newOnes.map(p => p.type));
  const filtered = existing.filter(p => !newTypes.has(p.type));
  return [...newOnes, ...filtered];
}

/**
 * Human-readable label for a PR type.
 */
export function prTypeLabel(type: RunPRType): string {
  switch (type) {
    case 'fastest_mile': return 'Fastest Mile';
    case 'fastest_5k': return 'Fastest 5K';
    case 'fastest_10k': return 'Fastest 10K';
    case 'fastest_half_marathon': return 'Fastest Half Marathon';
    case 'fastest_marathon': return 'Fastest Marathon';
    case 'longest_distance': return 'Longest Distance';
    case 'longest_duration': return 'Longest Duration';
    case 'highest_elevation_gain': return 'Most Elevation Gain';
  }
}
