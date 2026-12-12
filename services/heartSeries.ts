// Pure rules for drawing a session's heart rate from raw Apple Health readings: which readings to
// use, recovery after the finish, and the max heart rate behind the zones.
import type { HeartSample } from './healthMerge';

export const DEFAULT_MAX_HR = 190;
/** Fewer readings than this don't make a graph; the saved per-split values are shown instead. */
const MIN_READINGS = 10;
/** How close a reading must be to the 1 or 2 minute mark to count. */
const MARK_SLACK_MS = 20_000;

const plausible = (s: HeartSample) => s.bpm >= 30 && s.bpm <= 230;

/** 220 minus age; 190 when there is no usable age. */
export function maxHeartRateFor(age: number | null): number {
  return age !== null && age >= 10 && age <= 100 ? 220 - age : DEFAULT_MAX_HR;
}

/** Readings from the one source with the most of them, so two watches never zig-zag. */
export function mainSource(samples: HeartSample[]): HeartSample[] {
  const bySource = new Map<string, HeartSample[]>();
  for (const s of samples) {
    if (!plausible(s)) continue;
    const key = s.sourceName ?? '';
    const list = bySource.get(key);
    if (list) list.push(s);
    else bySource.set(key, [s]);
  }
  let best: HeartSample[] = [];
  for (const list of bySource.values()) if (list.length > best.length) best = list;
  return [...best].sort((a, b) => a.t - b.t);
}

export interface Recovery {
  atFinish: number;
  afterOne: number | null;
  afterTwo: number | null;
}

export interface SessionHeart {
  /** Readings during the session, oldest first. Empty when there are too few to draw. */
  samples: HeartSample[];
  average: number | null;
  max: number | null;
  recovery: Recovery | null;
}

export function sessionHeart(all: HeartSample[], start: number, end: number): SessionHeart {
  const readings = mainSource(all);
  const during = readings.filter((s) => s.t >= start && s.t <= end);
  // Background checks that cover little of the session are not a recording of it.
  const covers = during.length >= MIN_READINGS && during[during.length - 1].t - during[0].t >= (end - start) / 2;
  if (!covers) return { samples: [], average: null, max: null, recovery: null };
  return {
    samples: during,
    average: Math.round(during.reduce((n, s) => n + s.bpm, 0) / during.length),
    max: Math.round(Math.max(...during.map((s) => s.bpm))),
    recovery: recoveryAfter(readings, end),
  };
}

function nearest(samples: HeartSample[], t: number): number | null {
  let best: HeartSample | null = null;
  for (const s of samples) {
    if (Math.abs(s.t - t) <= MARK_SLACK_MS && (!best || Math.abs(s.t - t) < Math.abs(best.t - t))) best = s;
  }
  return best ? Math.round(best.bpm) : null;
}

/** Heart rate at the finish and 1 and 2 minutes later; null without readings for it. */
export function recoveryAfter(samples: HeartSample[], end: number): Recovery | null {
  const atFinish = nearest(samples.filter((s) => s.t <= end), end);
  if (atFinish === null) return null;
  const later = samples.filter((s) => s.t > end);
  const afterOne = nearest(later, end + 60_000);
  const afterTwo = nearest(later, end + 120_000);
  return afterOne === null && afterTwo === null ? null : { atFinish, afterOne, afterTwo };
}
