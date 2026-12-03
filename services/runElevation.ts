// Elevation from a GPS route. Phone altitude wanders a few meters while you stand still, so
// adding up every change reads hundreds of feet on flat ground. Altitude is smoothed over
// time, and a climb or drop only counts once it passes a threshold.
import type { RoutePoint, RunLog, RunPR } from '@/types/run';

/** Seconds each side of a sample that are averaged. Time based, so a thinned route reads the same. */
const SMOOTH_SECONDS = 30;
/** Meters the smoothed altitude must move before it counts. */
const CLIMB_THRESHOLD_M = 3;

export interface ElevationSample {
  /** Meters along the route. */
  distance: number;
  /** Smoothed altitude in meters. */
  altitude: number;
}

function metersBetween(a: RoutePoint, b: RoutePoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function elevationProfile(route: RoutePoint[]): ElevationSample[] {
  const raw: { t: number; distance: number; altitude: number }[] = [];
  let distance = 0;
  for (let i = 0; i < route.length; i++) {
    if (i > 0) distance += metersBetween(route[i - 1], route[i]);
    const altitude = route[i].altitude;
    if (altitude !== null && Number.isFinite(altitude)) {
      raw.push({ t: route[i].timestamp / 1000, distance, altitude });
    }
  }

  let lo = 0;
  let hi = 0;
  let sum = 0;
  return raw.map((p) => {
    while (hi < raw.length && raw[hi].t <= p.t + SMOOTH_SECONDS) sum += raw[hi++].altitude;
    while (raw[lo].t < p.t - SMOOTH_SECONDS) sum -= raw[lo++].altitude;
    return { distance: p.distance, altitude: sum / (hi - lo) };
  });
}

/** Climbs and drops past the threshold, each with where it was reached. */
function steps(profile: ElevationSample[]): { distance: number; change: number }[] {
  const out: { distance: number; change: number }[] = [];
  if (profile.length === 0) return out;
  let ref = profile[0].altitude;
  for (const p of profile) {
    const change = p.altitude - ref;
    if (Math.abs(change) >= CLIMB_THRESHOLD_M) {
      out.push({ distance: p.distance, change });
      ref = p.altitude;
    }
  }
  return out;
}

/** The run with elevation worked out from its own route. Runs without altitude are returned as they are. */
export function withElevation(run: RunLog): RunLog {
  if (run.source !== 'gps' || run.importedFrom) return run;
  const profile = elevationProfile(run.route);
  if (profile.length < 2) return run;

  const changes = steps(profile);
  const gain = changes.reduce((n, s) => n + Math.max(0, s.change), 0);
  const loss = changes.reduce((n, s) => n + Math.max(0, -s.change), 0);

  let start = 0;
  const splits = run.splits.map((split) => {
    const end = start + split.distanceMeters;
    const climbed = changes.reduce((n, s) => (s.distance > start && s.distance <= end ? n + Math.max(0, s.change) : n), 0);
    start = end;
    return { ...split, elevationChangeMeters: climbed };
  });

  const same =
    gain === run.elevationGainMeters &&
    loss === run.elevationLossMeters &&
    splits.every((s, i) => s.elevationChangeMeters === run.splits[i].elevationChangeMeters);
  return same ? run : { ...run, elevationGainMeters: gain, elevationLossMeters: loss, splits };
}

/** Brings the "most elevation gain" record in line with the runs. Returns the same array when it already is. */
export function withElevationPR(prs: RunPR[], history: RunLog[]): RunPR[] {
  const current = prs.filter((p) => p.type === 'highest_elevation_gain');
  if (current.length === 0 || history.length === 0) return prs;
  const best = history.reduce((a, b) => (b.elevationGainMeters > a.elevationGainMeters ? b : a));
  const others = prs.filter((p) => p.type !== 'highest_elevation_gain');
  if (best.elevationGainMeters <= 0) return others;
  if (current.length === 1 && current[0].runId === best.id && current[0].value === best.elevationGainMeters) return prs;
  return [{ ...current[0], value: best.elevationGainMeters, runId: best.id, date: best.date }, ...others];
}
