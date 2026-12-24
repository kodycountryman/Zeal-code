// The Flyover: turns one saved run into everything the 3D light trail needs (the path, how fast each
// part was, the mile beams and the closing numbers). Pure, so it can be tested without a phone.
// The drawing itself is native: modules/zeal-flyover.
import { METERS_PER_KM, METERS_PER_MILE, type RunLog, type RunType } from '@/types/run';

export interface FlyoverPoint {
  lat: number;
  lon: number;
  /** Meters above sea level, smoothed. Null when the run has no height data. */
  alt: number | null;
  /** Meters run when the runner was here. */
  d: number;
  /** Seconds run (pauses left out). */
  t: number;
  /** Seconds per meter around here. */
  pace: number;
  /** 0 = this run's slow end, 1 = its fast end. */
  heat: number;
}

export interface FlyoverMark {
  d: number;
  title: string;
  detail: string;
  /** The fastest mile or km of the run: gold beam and a slow-motion moment. */
  best: boolean;
}

export interface FlyoverStat { label: string; value: string }

export interface FlyoverScript {
  points: FlyoverPoint[];
  marks: FlyoverMark[];
  metric: boolean;
  title: string;
  date: string;
  /** Local hour the run started, 0 to 24. Picks the sky. */
  startHour: number;
  distanceMeters: number;
  durationSeconds: number;
  stats: FlyoverStat[];
  /** "New record: Fastest 5K", when this run holds one. */
  badge: string | null;
}

export type FlyoverLength = 15 | 30 | 60;
export const FLYOVER_LENGTHS: FlyoverLength[] = [15, 30, 60];

/** How far from the first and last step a shared video stays when the ends are hidden (1/8 mile). */
export const HIDE_RADIUS_M = METERS_PER_MILE / 8;
/** Shorter than this there is nothing to fly over. */
const MIN_ROUTE_M = 200;
const MAX_POINTS = 1200;
const MIN_POINTS = 160;

const RAD = Math.PI / 180;
const TITLES: Record<RunType, string> = {
  easy: 'Easy run', tempo: 'Tempo run', interval: 'Intervals', long_run: 'Long run', race: 'Race',
  fartlek: 'Fartlek', recovery: 'Recovery run', hill_repeats: 'Hill repeats', progression: 'Progression run', walk: 'Walk', free: '',
};

type LL = { lat: number; lon: number };

export function metersBetween(a: LL, b: LL): number {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2
    + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Paces round and times drop the part second, like the run summary. */
const clock = (total: number): string => {
  const s = Math.max(0, Math.round(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** Moving average that shrinks at the ends, so the first and last values stay put. */
function smooth(values: number[], radius: number): number[] {
  const sums = [0];
  for (const v of values) sums.push(sums[sums.length - 1] + v);
  return values.map((_, i) => {
    const r = Math.min(radius, i, values.length - 1 - i);
    return (sums[i + r + 1] - sums[i - r]) / (2 * r + 1);
  });
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** Seconds run at each raw point. Time spent paused is taken out of the longest gaps first. */
function runningSeconds(times: number[], dists: number[], duration: number): number[] | null {
  const n = times.length;
  for (let i = 1; i < n; i++) if (!(times[i] >= times[i - 1])) return null;
  const span = (times[n - 1] - times[0]) / 1000;
  if (!(span > 0) || !(duration > 0)) return null;
  const steps = times.slice(1).map((t, i) => (t - times[i]) / 1000);
  const perMeter = duration / Math.max(1, dists[n - 1]);
  let extra = span - duration;
  if (extra > 1) {
    const order = steps.map((_, i) => i).sort((a, b) => steps[b] - steps[a]);
    for (const i of order) {
      if (extra <= 0) break;
      const cut = Math.min(extra, Math.max(0, steps[i] - (dists[i + 1] - dists[i]) * perMeter));
      steps[i] -= cut;
      extra -= cut;
    }
  }
  const out = [0];
  for (const s of steps) out.push(out[out.length - 1] + s);
  const scale = duration / Math.max(0.001, out[n - 1]);
  return out.map((v) => v * scale);
}

/** True when a run has a route worth flying over. */
export function canFlyover(log: Pick<RunLog, 'route' | 'distanceMeters'>): boolean {
  return log.route.length >= 8 && log.distanceMeters >= MIN_ROUTE_M;
}

/**
 * Cuts the first and last stretch, up to where the path first leaves (and last re-enters) a circle
 * around each end. Null when too little of the run would be left to show.
 */
export function hideEnds(points: FlyoverPoint[]): FlyoverPoint[] | null {
  if (points.length < 8) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const from = points.findIndex((p) => metersBetween(first, p) > HIDE_RADIUS_M && metersBetween(last, p) > HIDE_RADIUS_M);
  let to = points.length - 1;
  while (to > from && (metersBetween(last, points[to]) <= HIDE_RADIUS_M || metersBetween(first, points[to]) <= HIDE_RADIUS_M)) to--;
  if (from < 0) return null;
  const kept = points.slice(from, to + 1);
  // Laps that keep passing home would still give it away, so those cannot be hidden either.
  if (kept.some((p) => metersBetween(first, p) <= HIDE_RADIUS_M || metersBetween(last, p) <= HIDE_RADIUS_M)) return null;
  const total = points[points.length - 1].d - points[0].d;
  if (kept.length < 24 || kept[kept.length - 1].d - kept[0].d < total * 0.3) return null;
  return kept;
}

function buildPoints(log: RunLog): FlyoverPoint[] | null {
  const raw = log.route.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
    && Math.abs(p.latitude) <= 85 && Math.abs(p.longitude) <= 180 && !(p.latitude === 0 && p.longitude === 0));
  if (raw.length < 8) return null;

  const dists = [0];
  for (let i = 1; i < raw.length; i++) {
    dists.push(dists[i - 1] + metersBetween({ lat: raw[i - 1].latitude, lon: raw[i - 1].longitude }, { lat: raw[i].latitude, lon: raw[i].longitude }));
  }
  const measured = dists[dists.length - 1];
  if (measured < MIN_ROUTE_M) return null;
  // The thinned route is a little shorter than the run; the numbers on screen must end on the run's own.
  const stretch = log.distanceMeters / measured;
  const times = runningSeconds(raw.map((p) => p.timestamp), dists, log.durationSeconds);
  const hasAlt = raw.filter((p) => p.altitude !== null && Number.isFinite(p.altitude)).length >= raw.length * 0.6;
  const alts: number[] = [];
  if (hasAlt) {
    let lastAlt = raw.find((p) => p.altitude !== null)!.altitude as number;
    for (const p of raw) { if (p.altitude !== null && Number.isFinite(p.altitude)) lastAlt = p.altitude; alts.push(lastAlt); }
  }

  const count = Math.round(Math.min(MAX_POINTS, Math.max(MIN_POINTS, measured / 8)));
  const lat: number[] = [], lon: number[] = [], alt: number[] = [], sec: number[] = [];
  let j = 1;
  for (let i = 0; i < count; i++) {
    const at = (measured * i) / (count - 1);
    while (j < raw.length - 1 && dists[j] < at) j++;
    const seg = dists[j] - dists[j - 1];
    const f = seg > 0 ? Math.min(1, Math.max(0, (at - dists[j - 1]) / seg)) : 0;
    const mix = (a: number, b: number) => a + (b - a) * f;
    lat.push(mix(raw[j - 1].latitude, raw[j].latitude));
    lon.push(mix(raw[j - 1].longitude, raw[j].longitude));
    if (hasAlt) alt.push(mix(alts[j - 1], alts[j]));
    sec.push(times ? mix(times[j - 1], times[j]) : (log.durationSeconds * i) / (count - 1));
  }

  const step = measured / (count - 1);
  const near = (meters: number) => Math.max(1, Math.round(meters / step));
  const sLat = smooth(lat, near(10));
  const sLon = smooth(lon, near(10));
  const sAlt = hasAlt ? smooth(smooth(alt, near(40)), near(40)) : null;

  // Pace over a window long enough that one odd GPS point cannot flash a color.
  const half = near(Math.max(40, measured * 0.008));
  const pace = sec.map((_, i) => {
    const a = Math.max(0, i - half);
    const b = Math.min(count - 1, i + half);
    return (sec[b] - sec[a]) / Math.max(0.1, (b - a) * step * stretch);
  });
  const sPace = smooth(pace, half);
  const sorted = [...sPace].sort((a, b) => a - b);
  const median = quantile(sorted, 0.5);
  // A steady run stays near the middle color; it is not stretched to look dramatic.
  const spread = Math.max(quantile(sorted, 0.95) - quantile(sorted, 0.05), median * 0.2);

  return sLat.map((la, i) => ({
    lat: la,
    lon: sLon[i],
    alt: sAlt ? sAlt[i] : null,
    d: i * step * stretch,
    t: sec[i],
    pace: sPace[i],
    heat: times ? Math.min(1, Math.max(0, 0.5 + (median - sPace[i]) / spread)) : 0.5,
  }));
}

function buildMarks(log: RunLog): FlyoverMark[] {
  const metric = log.splitUnit === 'metric';
  const unit = metric ? METERS_PER_KM : METERS_PER_MILE;
  // Only whole miles; the leftover at the end is not one.
  const whole = log.splits.filter((s) => s.paceSecondsPerMeter > 0 && s.distanceMeters >= unit * 0.98);
  const best = whole.length >= 2 ? Math.min(...whole.map((s) => s.paceSecondsPerMeter)) : -1;
  let crowned = false;
  return whole
    .map((s) => {
      const isBest = !crowned && s.paceSecondsPerMeter === best;
      if (isBest) crowned = true;
      return { d: s.index * unit, title: `${metric ? 'Km' : 'Mile'} ${s.index}`, detail: clock(s.paceSecondsPerMeter * unit), best: isBest };
    })
    .filter((m) => m.d <= log.distanceMeters + unit * 0.02);
}

export interface FlyoverOptions {
  hideEnds?: boolean;
  /** The record this run holds, already in words ("Fastest 5K"). */
  record?: string | null;
}

/** Everything the native scene needs, or null when the run has no route (or its ends cannot be hidden). */
export function buildFlyover(log: RunLog, options: FlyoverOptions = {}): FlyoverScript | null {
  if (!canFlyover(log)) return null;
  const all = buildPoints(log);
  if (!all) return null;
  const points = options.hideEnds ? hideEnds(all) : all;
  if (!points) return null;

  const metric = log.splitUnit === 'metric';
  const unit = metric ? METERS_PER_KM : METERS_PER_MILE;
  const start = new Date(log.startTime);
  const hour = start.getHours() + start.getMinutes() / 60;
  const from = points[0].d;
  const to = points[points.length - 1].d;
  const climb = metric ? log.elevationGainMeters : log.elevationGainMeters * 3.28084;
  const stats: FlyoverStat[] = [
    { label: 'Time', value: clock(Math.floor(log.durationSeconds)) },
    { label: metric ? 'Pace /km' : 'Pace /mi', value: clock(log.averagePaceSecondsPerMeter * unit) },
  ];
  if (points[0].alt !== null && climb >= (metric ? 5 : 15)) stats.push({ label: 'Climb', value: `${Math.round(climb)} ${metric ? 'm' : 'ft'}` });
  else if (log.averageHeartRate) stats.push({ label: 'Heart rate', value: `${Math.round(log.averageHeartRate)}` });
  else if (log.calories) stats.push({ label: 'Calories', value: `${Math.round(log.calories)}` });

  const kind = log.runType === 'walk' ? 'walk' : 'run';
  return {
    points,
    marks: buildMarks(log).filter((m) => m.d >= from && m.d <= to + 1),
    metric,
    title: TITLES[log.runType] || (hour < 12 ? `Morning ${kind}` : hour < 17 ? `Afternoon ${kind}` : `Evening ${kind}`),
    date: start.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    startHour: hour,
    distanceMeters: log.distanceMeters,
    durationSeconds: log.durationSeconds,
    stats,
    badge: options.record ? `New record: ${options.record}` : null,
  };
}
