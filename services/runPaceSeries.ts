// Turns a GPS route into pace readings over time for the pace chart.
import type { RoutePoint } from '@/types/run';

export interface PacePoint {
  /** Milliseconds since the run started, on the clock. */
  at: number;
  /** Meters from the start. */
  meters: number;
  /** Seconds per meter, never slower than the series' `slowest`. */
  pace: number;
}

export interface PaceSeries {
  /** Unbroken stretches; the line breaks where recording paused. */
  stretches: PacePoint[][];
  fastest: PacePoint;
  /** The slowest pace drawn. Standing still would be endlessly slow, so it never passes a floor. */
  slowest: number;
  duration: number;
  totalMeters: number;
}

/** Each reading covers this far either side: enough to settle GPS jitter, short enough to keep walk breaks. */
const HALF_WINDOW_MS = 8000;
/** This slow, against the usual pace, is drawn as the floor. A walk sits above it. */
const FLOOR_FACTOR = 2.6;

function metersBetween(a: RoutePoint, b: RoutePoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** `start` and `end` are the run's clock times, so the chart lines up with heart rate. */
export function paceOverTime(route: RoutePoint[], start: number, end: number): PaceSeries | null {
  const legs: { from: number; to: number; meters: number }[] = [];
  for (let i = 1; i < route.length; i++) {
    const from = route[i - 1].timestamp;
    const to = route[i].timestamp;
    if (to > from) legs.push({ from, to, meters: metersBetween(route[i - 1], route[i]) });
  }
  const totalMeters = legs.reduce((n, l) => n + l.meters, 0);
  if (legs.length < 3 || totalMeters < 200) return null;

  const first = Math.min(start || legs[0].from, legs[0].from);
  const last = Math.max(end || 0, legs[legs.length - 1].to);
  // A leg far longer than the usual gap between points is a pause or a lost signal.
  const gap = Math.max(30_000, median(legs.map((l) => l.to - l.from)) * 5);
  const moving = legs.filter((l) => l.meters > 0).map((l) => (l.to - l.from) / 1000 / l.meters);
  if (moving.length === 0) return null;
  const floor = median(moving) * FLOOR_FACTOR;

  const runs: (typeof legs)[] = [[]];
  for (const leg of legs) {
    if (leg.to - leg.from > gap) runs.push([]);
    else runs[runs.length - 1].push(leg);
  }

  let done = 0;
  const stretches = runs.filter((r) => r.length > 1).map((run) => run.map((leg, i) => {
    done += leg.meters;
    const mid = (leg.from + leg.to) / 2;
    let meters = leg.meters;
    let ms = leg.to - leg.from;
    for (const step of [-1, 1]) {
      for (let j = i + step; run[j] && Math.abs((run[j].from + run[j].to) / 2 - mid) <= HALF_WINDOW_MS; j += step) {
        meters += run[j].meters;
        ms += run[j].to - run[j].from;
      }
    }
    return { at: mid - first, meters: done, pace: meters > 0 ? Math.min(floor, ms / 1000 / meters) : floor };
  }));
  const all = stretches.flat();
  if (all.length < 3) return null;
  const fastest = all.reduce((best, p) => (p.pace < best.pace ? p : best), all[0]);
  const slowest = all.reduce((n, p) => Math.max(n, p.pace), 0);
  return { stretches, fastest, slowest, duration: last - first, totalMeters };
}
