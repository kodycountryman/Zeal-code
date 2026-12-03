// Turns a GPS route into evenly spaced pace readings for the pace chart.
import type { RoutePoint } from '@/types/run';

export interface PacePoint {
  /** Meters from the start. */
  meters: number;
  /** Seconds per meter. */
  pace: number;
}

export interface PaceSeries {
  points: PacePoint[];
  /** Index of the fastest and slowest reading. */
  fastest: number;
  slowest: number;
  totalMeters: number;
}

const READINGS = 90;
/** Each reading covers this far either side, so GPS jitter doesn't draw spikes. */
const HALF_WINDOW_M = 80;
/** A stretch this many times slower than usual is a pause or a lost signal, not running. */
const STOPPED_FACTOR = 2.5;

function metersBetween(a: RoutePoint, b: RoutePoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function paceSeries(route: RoutePoint[]): PaceSeries | null {
  const legs: { meters: number; seconds: number }[] = [];
  for (let i = 1; i < route.length; i++) {
    const meters = metersBetween(route[i - 1], route[i]);
    const seconds = (route[i].timestamp - route[i - 1].timestamp) / 1000;
    if (meters > 0 && seconds > 0) legs.push({ meters, seconds });
  }
  if (legs.length < 3) return null;

  const paces = legs.map((l) => l.seconds / l.meters).sort((a, b) => a - b);
  const usual = paces[Math.floor(paces.length / 2)];

  // Distance and moving time at the end of each leg.
  const at = [{ meters: 0, seconds: 0 }];
  for (const leg of legs) {
    const last = at[at.length - 1];
    const seconds = leg.seconds / leg.meters > usual * STOPPED_FACTOR ? leg.meters * usual : leg.seconds;
    at.push({ meters: last.meters + leg.meters, seconds: last.seconds + seconds });
  }
  const totalMeters = at[at.length - 1].meters;
  if (totalMeters < HALF_WINDOW_M * 4) return null;

  const timeAt = (meters: number) => {
    let lo = 0;
    let hi = at.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (at[mid].meters <= meters) lo = mid;
      else hi = mid;
    }
    const share = (meters - at[lo].meters) / (at[hi].meters - at[lo].meters);
    return at[lo].seconds + share * (at[hi].seconds - at[lo].seconds);
  };

  const points = Array.from({ length: READINGS }, (_, i) => {
    const meters = (i / (READINGS - 1)) * totalMeters;
    const from = Math.max(0, meters - HALF_WINDOW_M);
    const to = Math.min(totalMeters, meters + HALF_WINDOW_M);
    return { meters, pace: (timeAt(to) - timeAt(from)) / (to - from) };
  });

  let fastest = 0;
  let slowest = 0;
  points.forEach((p, i) => {
    if (p.pace < points[fastest].pace) fastest = i;
    if (p.pace > points[slowest].pace) slowest = i;
  });
  return { points, fastest, slowest, totalMeters };
}
