// Pure rules for adding Apple Health data to sessions Zeal already has (heart rate, measured
// calories, source). Zeal's own distance, route and sets are never touched.
// No React, no storage, so they can be tested on their own.
import { isSameSession, isZealSource } from './healthDedupe';
import type { RoutePoint, Split } from '../types/run';

const RECENT_MS = 48 * 60 * 60 * 1000;
/** Fewer readings than this, or readings covering under half the session, are just background checks. */
const MIN_SAMPLES = 5;
const MIN_COVERAGE = 0.5;

export interface MergeTarget {
  id: string;
  start: number;
  end: number;
  averageHeartRate?: number | null;
  calories?: number | null;
  healthWorkoutId?: string;
  isManualLog?: boolean;
  importedFrom?: string;
}

export interface HealthSessionLike {
  id: string;
  startDate: Date;
  endDate: Date;
  calories?: number;
  sourceName?: string;
  sourceId?: string;
  userEntered?: boolean;
}

export interface HeartSample {
  t: number;
  bpm: number;
  sourceName?: string;
}

export interface HealthPatch {
  averageHeartRate?: number;
  maxHeartRate?: number;
  calories?: number;
  healthWorkoutId?: string;
  healthSource?: string;
}

/** Friendly source label for the tag on items that carry Health data. */
export function sourceLabel(name?: string): string {
  if (!name) return 'Apple Health';
  return /watch/i.test(name) ? 'Apple Watch' : name;
}

/** Missing heart rate, or recent enough that the watch's workout may still be on its way. */
export function needsMerge(target: MergeTarget, now: number): boolean {
  if (target.end > now) return false;
  if (!target.averageHeartRate) return true;
  return !target.healthWorkoutId && now - target.end < RECENT_MS;
}

/** A workout in Health that some device recorded, not one Zeal wrote or someone typed in. */
export function isRecorded(s: HealthSessionLike): boolean {
  return !s.userEntered && !isZealSource(s.sourceId, s.sourceName);
}

/** The recorded Health workout that overlaps this session the most, if any. */
export function matchSession<T extends HealthSessionLike>(span: { start: number; end: number }, sessions: T[], taken?: Set<string>): T | null {
  let best: T | null = null;
  let bestOverlap = 0;
  for (const s of sessions) {
    if (taken?.has(s.id) || !isRecorded(s)) continue;
    const other = { start: s.startDate.getTime(), end: s.endDate.getTime() };
    const overlap = Math.min(span.end, other.end) - Math.max(span.start, other.start);
    if (overlap > bestOverlap && isSameSession(span, other)) {
      best = s;
      bestOverlap = overlap;
    }
  }
  return best;
}

const usable = (s: HeartSample, start: number, end: number) => s.t >= start && s.t <= end && s.bpm >= 30 && s.bpm <= 230;

/** Average and highest heart rate across the session, or null when there are too few readings. */
export function heartStats(samples: HeartSample[], start: number, end: number): { avg: number; max: number } | null {
  const inside = samples.filter((s) => usable(s, start, end)).sort((a, b) => a.t - b.t);
  if (inside.length < MIN_SAMPLES) return null;
  if (inside[inside.length - 1].t - inside[0].t < (end - start) * MIN_COVERAGE) return null;
  const sum = inside.reduce((n, s) => n + s.bpm, 0);
  return { avg: Math.round(sum / inside.length), max: Math.round(Math.max(...inside.map((s) => s.bpm))) };
}

export function metersBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Splits with average heart rate filled in, using the route to find when each split happened. */
export function splitsWithHeartRate(splits: Split[], route: RoutePoint[], samples: HeartSample[]): Split[] {
  if (splits.length === 0 || route.length < 2) return splits;
  const at = [0];
  for (let i = 1; i < route.length; i++) at.push(at[i - 1] + metersBetween(route[i - 1], route[i]));
  const routeMeters = at[at.length - 1];
  const splitMeters = splits.reduce((n, s) => n + s.distanceMeters, 0);
  if (routeMeters <= 0 || splitMeters <= 0) return splits;
  // The saved distance and the (thinned) route differ a little.
  const scale = routeMeters / Math.max(splitMeters, routeMeters);

  const timeAt = (meters: number) => {
    let i = 1;
    while (i < at.length - 1 && at[i] < meters) i++;
    const span = at[i] - at[i - 1];
    const share = span > 0 ? Math.min(1, Math.max(0, (meters - at[i - 1]) / span)) : 1;
    return route[i - 1].timestamp + share * (route[i].timestamp - route[i - 1].timestamp);
  };

  let done = 0;
  return splits.map((split) => {
    const from = timeAt(done * scale);
    done += split.distanceMeters;
    const to = timeAt(done * scale);
    const inside = samples.filter((s) => usable(s, from, to));
    if (split.averageHeartRate || inside.length === 0) return split;
    return { ...split, averageHeartRate: Math.round(inside.reduce((n, s) => n + s.bpm, 0) / inside.length) };
  });
}

/**
 * What to add to a session. Heart rate only fills a gap. The watch's calories replace Zeal's
 * estimate, but never a number the user typed. Returns null when there is nothing new.
 */
export function mergePatch(
  target: MergeTarget,
  match: HealthSessionLike | null,
  stats: { avg: number; max: number } | null,
  sampleSource?: string,
): HealthPatch | null {
  const patch: HealthPatch = {};
  if (stats && !target.averageHeartRate) {
    patch.averageHeartRate = stats.avg;
    patch.maxHeartRate = stats.max;
  }
  if (match && !target.healthWorkoutId) {
    patch.healthWorkoutId = match.id;
    const typedByUser = target.isManualLog && !target.importedFrom && target.calories != null;
    if (match.calories && !typedByUser) patch.calories = match.calories;
  }
  if (Object.keys(patch).length === 0) return null;
  patch.healthSource = sourceLabel(match?.sourceName ?? sampleSource);
  return patch;
}
