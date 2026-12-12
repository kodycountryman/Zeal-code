// ─────────────────────────────────────────────────────────────────
// Route planner (Phase 28). Pure maths and orchestration, no React Native
// imports, so `npm run audit:runs` can test it.
//
// Legs come from a `LegFetcher` (the app passes Apple MapKit walking directions
// through modules/zeal-route; tests pass a fake). A route is a list of waypoints
// joined leg by leg. Loops and out-and-backs are found by guessing a size, asking
// for the legs, measuring, and scaling the guess until the length is close.
// ─────────────────────────────────────────────────────────────────

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface RouteStep {
  /** Apple's text, street name included ("Turn left onto Main St"). */
  instruction: string;
  distanceMeters: number;
  /** Index into the route's `points` where this step starts. */
  startIndex: number;
}

export interface RouteLeg {
  points: LatLng[];
  distanceMeters: number;
  durationSec: number;
  steps: RouteStep[];
}

/** Returns one walking leg, or null when no route exists. */
export type LegFetcher = (from: LatLng, to: LatLng) => Promise<RouteLeg | null>;

export type RouteKind = 'tap' | 'loop' | 'out_and_back';

export interface PlannedRoute {
  id: string;
  name: string;
  kind: RouteKind;
  /** The points the user (or the generator) chose, in order. */
  waypoints: LatLng[];
  /** The full line along streets and paths. */
  points: LatLng[];
  steps: RouteStep[];
  distanceMeters: number;
  /** Walking time from Apple; use `estimateDurationSec` for run time. */
  durationSec: number;
  createdAt: number;
}

export interface RouteMarker extends LatLng {
  /** "1", "2", ... in the chosen unit. */
  label: string;
  distanceMeters: number;
}

export const METERS_PER_MILE = 1609.344;
export const METERS_PER_KM = 1000;
const EARTH_RADIUS_METERS = 6371000;
/** Street routes are longer than the straight line; a first guess for loop sizes. */
const DETOUR_FACTOR = 1.3;
/** A loop or out-and-back within this share of the target counts as on target. */
export const LOOP_TOLERANCE = 0.05;
const MAX_LOOP_TRIES = 6;
/** Used for the time chip until the user has run enough to know their pace: 9:30 per mile. */
export const DEFAULT_PACE_SEC_PER_METER = (9 * 60 + 30) / METERS_PER_MILE;

// ─── Geometry ──────────────────────────────────────────────────────────────

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function pathLengthMeters(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1], points[i]);
  return total;
}

/** The point `meters` away from `origin`, heading `bearingRad` (0 = north, clockwise). */
export function offsetPoint(origin: LatLng, bearingRad: number, meters: number): LatLng {
  const angular = meters / EARTH_RADIUS_METERS;
  const lat1 = toRad(origin.latitude);
  const lon1 = toRad(origin.longitude);
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearingRad),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { latitude: toDeg(lat2), longitude: ((toDeg(lon2) + 540) % 360) - 180 };
}

// ─── Cleaning the line ─────────────────────────────────────────────────────

const TAIL_ALLOWANCE = 1.12;
const SPUR_MAX_PATH_METERS = 700;
const SPUR_MAX_REACH_METERS = 350;
const SPUR_RETURN_METERS = 35;
const SPUR_RETRACE_METERS = 45;

/**
 * Removes the little tails a route gets at its waypoints: a waypoint sits off the road, so
 * the line runs out to it and straight back along the same stub. A spur is a stretch of
 * at most ~700 m that leaves a point, never gets more than ~350 m from it, comes back to within
 * 35 m of it, and walks back over the road it went out on (the way back may run a few metres to
 * one side). Returns which points to keep.
 */
export function spurMask(points: LatLng[]): boolean[] {
  const keep = points.map(() => true);
  let i = 0;
  while (i < points.length - 2) {
    let travelled = 0;
    let reach = 0;
    let cut = -1;
    for (let j = i + 1; j < points.length && travelled <= SPUR_MAX_PATH_METERS; j++) {
      travelled += distanceMeters(points[j - 1], points[j]);
      const away = distanceMeters(points[i], points[j]);
      reach = Math.max(reach, away);
      if (reach > SPUR_MAX_REACH_METERS) break;
      if (j > i + 1 && away <= SPUR_RETURN_METERS && reach > SPUR_RETURN_METERS) {
        // Back near the start: only a spur when the way back follows the way out.
        const mid = i + Math.floor((j - i) / 2);
        let retraced = true;
        for (let k = mid + 1; k < j && retraced; k++) {
          let nearest = Infinity;
          for (let m = i; m <= mid; m++) nearest = Math.min(nearest, distanceMeters(points[k], points[m]));
          if (nearest > SPUR_RETRACE_METERS) retraced = false;
        }
        if (retraced) cut = j;
      }
    }
    if (cut > i) {
      // Keep the point we left from and drop the stub including where it came back.
      for (let k = i + 1; k <= cut; k++) keep[k] = false;
      keep[cut] = i + 1 === cut ? true : false;
      i = cut;
    } else {
      i++;
    }
  }
  return keep;
}

// ─── Building a route from waypoints ───────────────────────────────────────

function newId(): string {
  return `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Pulls a tapped point onto the nearest street or path (Apple snaps the start of a walking
 * leg). Asks for a short leg east, then north, and returns where that leg begins. Null when
 * Apple has no path near the point.
 */
export async function snapToPath(point: LatLng, fetchLeg: LegFetcher): Promise<LatLng | null> {
  for (const bearing of [Math.PI / 2, 0, Math.PI]) {
    const leg = await fetchLeg(point, offsetPoint(point, bearing, 60));
    if (leg && leg.points.length) return leg.points[0];
  }
  return null;
}

/**
 * Joins the legs between consecutive waypoints. Returns null when there are fewer than
 * two waypoints or when any leg has no route. Legs are requested together (they don't
 * depend on each other).
 */
export async function buildRoute(
  waypoints: LatLng[],
  fetchLeg: LegFetcher,
  kind: RouteKind = 'tap',
  name = '',
): Promise<PlannedRoute | null> {
  if (waypoints.length < 2) return null;
  const legs = await Promise.all(
    waypoints.slice(1).map((to, i) => fetchLeg(waypoints[i], to)),
  );
  if (legs.some((leg) => !leg || leg.points.length < 2)) return null;

  const points: LatLng[] = [];
  const steps: RouteStep[] = [];
  let distance = 0;
  let duration = 0;
  for (const leg of legs as RouteLeg[]) {
    // Each leg starts where the last ended; keep that join once.
    const skip = points.length > 0 ? 1 : 0;
    const offset = points.length - skip;
    for (const step of leg.steps) {
      steps.push({ ...step, startIndex: step.startIndex + offset });
    }
    for (let i = skip; i < leg.points.length; i++) points.push(leg.points[i]);
    distance += leg.distanceMeters;
    duration += leg.durationSec;
  }
  // Only generated loops are cleaned: an out-and-back tip is a spur by shape, and a detour the
  // runner tapped in is theirs to keep.
  let cleanPoints = points;
  let cleanSteps = steps;
  if (kind === 'loop') {
    const keep = spurMask(points);
    if (keep.some((k) => !k)) {
      const newIndex: number[] = [];
      let count = 0;
      cleanPoints = [];
      points.forEach((p, i) => {
        newIndex.push(count);
        if (keep[i]) {
          cleanPoints.push(p);
          count++;
        }
      });
      cleanSteps = steps.map((st) => ({ ...st, startIndex: Math.min(newIndex[st.startIndex] ?? 0, cleanPoints.length - 1) }));
      distance = Math.max(0, distance - (pathLengthMeters(points) - pathLengthMeters(cleanPoints)));
    }
  }
  // Tapped routes keep their pins where the line actually is (on the path), not where the
  // finger landed.
  const snapped: LatLng[] | null =
    kind === 'tap'
      ? [
          (legs[0] as RouteLeg).points[0],
          ...(legs as RouteLeg[]).map((leg) => leg.points[leg.points.length - 1]),
        ]
      : null;
  return {
    id: newId(),
    name,
    kind,
    waypoints: snapped ?? waypoints,
    points: cleanPoints,
    steps: cleanSteps,
    distanceMeters: distance,
    durationSec: duration,
    createdAt: Date.now(),
  };
}

/**
 * Remembers legs already fetched, so tapping one more point asks Apple for one new leg
 * instead of the whole route again (Apple allows about 50 requests a minute). A failed
 * leg is not remembered, so a retry asks again.
 */
export function cachedLegFetcher(fetchLeg: LegFetcher): LegFetcher & { size: () => number } {
  const cache = new Map<string, RouteLeg>();
  const key = (a: LatLng, b: LatLng) =>
    `${a.latitude.toFixed(6)},${a.longitude.toFixed(6)}>${b.latitude.toFixed(6)},${b.longitude.toFixed(6)}`;
  const fetcher = (async (from: LatLng, to: LatLng) => {
    const k = key(from, to);
    const hit = cache.get(k);
    if (hit) return hit;
    const leg = await fetchLeg(from, to);
    if (leg) cache.set(k, leg);
    return leg;
  }) as LegFetcher & { size: () => number };
  fetcher.size = () => cache.size;
  return fetcher;
}

/** Wraps the native walking leg into the planner's shape. */
export function legFromNative(native: {
  distanceMeters: number;
  durationSec: number;
  points: [number, number][];
  steps: RouteStep[];
}): RouteLeg {
  return {
    distanceMeters: native.distanceMeters,
    durationSec: native.durationSec,
    points: native.points.map(([latitude, longitude]) => ({ latitude, longitude })),
    steps: native.steps,
  };
}

/**
 * The share of a route that runs back over road it already used (0 = a clean loop,
 * 1 = every stretch is walked twice, like an out-and-back). Samples the line every
 * ~10 m and counts samples that sit within `radiusMeters` of a sample from more than
 * 80 m of walking earlier.
 */
export function routeOverlapRatio(points: LatLng[], radiusMeters = 12): number {
  if (points.length < 2) return 0;
  const sample: { p: LatLng; at: number }[] = [];
  let travelled = 0;
  let nextAt = 0;
  for (let i = 1; i < points.length; i++) {
    const seg = distanceMeters(points[i - 1], points[i]);
    while (seg > 0 && nextAt <= travelled + seg) {
      const t = (nextAt - travelled) / seg;
      sample.push({
        p: {
          latitude: points[i - 1].latitude + (points[i].latitude - points[i - 1].latitude) * t,
          longitude: points[i - 1].longitude + (points[i].longitude - points[i - 1].longitude) * t,
        },
        at: nextAt,
      });
      nextAt += 10;
    }
    travelled += seg;
  }
  if (sample.length < 3) return 0;
  const cell = radiusMeters / 111000;
  const lonCell = (lat: number) => cell / Math.max(Math.cos(toRad(lat)), 0.1);
  const key = (lat: number, lon: number) => `${Math.floor(lat / cell)}:${Math.floor(lon / lonCell(lat))}`;
  const grid = new Map<string, { p: LatLng; at: number }[]>();
  let overlapped = 0;
  for (const s of sample) {
    const cy = Math.floor(s.p.latitude / cell);
    const cx = Math.floor(s.p.longitude / lonCell(s.p.latitude));
    let hit = false;
    for (let dy = -1; dy <= 1 && !hit; dy++) {
      for (let dx = -1; dx <= 1 && !hit; dx++) {
        const bucket = grid.get(`${cy + dy}:${cx + dx}`);
        if (!bucket) continue;
        for (const o of bucket) {
          if (s.at - o.at > 80 && distanceMeters(s.p, o.p) <= radiusMeters) {
            hit = true;
            break;
          }
        }
      }
    }
    if (hit) overlapped++;
    const k = key(s.p.latitude, s.p.longitude);
    const bucket = grid.get(k);
    if (bucket) bucket.push(s);
    else grid.set(k, [s]);
  }
  return overlapped / sample.length;
}

// ─── Loops and out-and-backs ───────────────────────────────────────────────

export interface LoopOptions {
  /** Direction of the loop's far side, radians (0 = north). Shuffle picks a new one. */
  bearingRad?: number;
  tolerance?: number;
  maxTries?: number;
}

/** A shuffle bearing that differs from the ones already tried, spread around the compass. */
export function nextBearing(previous: number | null): number {
  if (previous == null) return Math.random() * 2 * Math.PI;
  return (previous + (2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.6) % (2 * Math.PI);
}

/**
 * Four waypoints on a circle that passes through `start`. The circle's center sits
 * `radius` from the start along `bearing`, so the loop opens up in that direction.
 */
export function ringWaypoints(start: LatLng, radiusMeters: number, bearingRad: number): LatLng[] {
  const center = offsetPoint(start, bearingRad, radiusMeters);
  const back = bearingRad + Math.PI; // from the center, the start sits behind
  const around = [Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((turn) =>
    offsetPoint(center, back + turn, radiusMeters),
  );
  return [start, ...around, start];
}

async function fitToTarget(
  targetMeters: number,
  firstGuess: number,
  attempt: (size: number) => Promise<PlannedRoute | null>,
  tolerance: number,
  maxTries: number,
): Promise<PlannedRoute | null> {
  let size = firstGuess;
  let best: PlannedRoute | null = null;
  let bestError = Infinity;
  for (let i = 0; i < maxTries; i++) {
    const route = await attempt(size);
    if (!route || route.distanceMeters <= 0) {
      // No route at this size (water, a dead end). Try smaller before giving up.
      size *= 0.7;
      continue;
    }
    const error = Math.abs(route.distanceMeters - targetMeters) / targetMeters;
    if (error < bestError) {
      best = route;
      bestError = error;
    }
    if (error <= tolerance) return route;
    // Distance grows about in step with size, so scale by the miss. Damp it a little so
    // a bad first leg doesn't swing the next guess wildly.
    const scale = targetMeters / route.distanceMeters;
    size *= 1 + (scale - 1) * 0.9;
  }
  return best;
}

/** A loop is clean enough when less than this share of it retraces itself. */
export const LOOP_MAX_OVERLAP = 0.08;
const LOOP_DIRECTIONS = 3;
const TRIES_PER_DIRECTION = 3;

/**
 * A loop that starts and ends at `start`, close to `targetMeters` long. A ring of waypoints
 * snaps to whatever streets are there, so some directions double back along the same road
 * (a highway in the way, a dead end). It tries up to three directions, 120 degrees apart,
 * stops at the first clean one and otherwise keeps the one with the best mix of length and
 * little retracing. Budget: at most 3 x 3 x 4 = 36 directions requests.
 */
export async function generateLoop(
  start: LatLng,
  targetMeters: number,
  fetchLeg: LegFetcher,
  options: LoopOptions = {},
): Promise<PlannedRoute | null> {
  const first = options.bearingRad ?? Math.random() * 2 * Math.PI;
  const tolerance = options.tolerance ?? LOOP_TOLERANCE;
  // Start a little wide: trimming the tails at the waypoints takes roughly a tenth off the line.
  const radius = (targetMeters / (2 * Math.PI * DETOUR_FACTOR)) * TAIL_ALLOWANCE;
  let best: PlannedRoute | null = null;
  let bestScore = Infinity;
  for (let d = 0; d < LOOP_DIRECTIONS; d++) {
    const bearing = (first + (d * 2 * Math.PI) / LOOP_DIRECTIONS) % (2 * Math.PI);
    const route = await fitToTarget(
      targetMeters,
      radius,
      (r) => buildRoute(ringWaypoints(start, r, bearing), fetchLeg, 'loop'),
      tolerance,
      options.maxTries ?? TRIES_PER_DIRECTION,
    );
    if (!route) continue;
    const miss = Math.abs(route.distanceMeters - targetMeters) / targetMeters;
    const overlap = routeOverlapRatio(route.points);
    const score = miss + overlap * 1.5;
    if (score < bestScore) {
      best = route;
      bestScore = score;
    }
    if (miss <= tolerance && overlap <= LOOP_MAX_OVERLAP) break;
  }
  return best;
}

/** Out to a turnaround point and back to `start`, close to `targetMeters` in all. */
export function generateOutAndBack(
  start: LatLng,
  targetMeters: number,
  fetchLeg: LegFetcher,
  options: LoopOptions = {},
): Promise<PlannedRoute | null> {
  const bearing = options.bearingRad ?? Math.random() * 2 * Math.PI;
  const reach = targetMeters / 2 / DETOUR_FACTOR;
  return fitToTarget(
    targetMeters,
    reach,
    (d) => buildRoute([start, offsetPoint(start, bearing, d), start], fetchLeg, 'out_and_back'),
    options.tolerance ?? LOOP_TOLERANCE,
    options.maxTries ?? MAX_LOOP_TRIES,
  );
}

// ─── Markers, time and wording ─────────────────────────────────────────────

/** A marker at each whole mile (imperial) or kilometer (metric) along the line. */
export function routeMarkers(points: LatLng[], unit: 'imperial' | 'metric'): RouteMarker[] {
  const every = unit === 'imperial' ? METERS_PER_MILE : METERS_PER_KM;
  const markers: RouteMarker[] = [];
  let travelled = 0;
  let nextAt = every;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = distanceMeters(a, b);
    while (seg > 0 && travelled + seg >= nextAt) {
      const t = (nextAt - travelled) / seg;
      markers.push({
        latitude: a.latitude + (b.latitude - a.latitude) * t,
        longitude: a.longitude + (b.longitude - a.longitude) * t,
        label: String(markers.length + 1),
        distanceMeters: nextAt,
      });
      nextAt += every;
    }
    travelled += seg;
  }
  return markers;
}

/**
 * How long the route takes at the user's pace (seconds per meter), else a default.
 * Apple's walking time is much slower than a run, so it isn't used for this.
 */
export function estimateDurationSec(distance: number, paceSecPerMeter: number | null): number {
  const pace = paceSecPerMeter && paceSecPerMeter > 0 ? paceSecPerMeter : DEFAULT_PACE_SEC_PER_METER;
  return Math.round(distance * pace);
}

/** "3.1 mi" or "5.0 km". */
export function formatRouteDistance(meters: number, unit: 'imperial' | 'metric'): string {
  const value = unit === 'imperial' ? meters / METERS_PER_MILE : meters / METERS_PER_KM;
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit === 'imperial' ? 'mi' : 'km'}`;
}

/** "28 min" or "1 h 05 min". */
export function formatRouteDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** Common loop lengths for the quick-pick row, in meters. */
export const LOOP_PRESETS: { label: string; meters: number }[] = [
  { label: '1 mi', meters: METERS_PER_MILE },
  { label: '5K', meters: 5000 },
  { label: '10K', meters: 10000 },
  { label: '10 mi', meters: 10 * METERS_PER_MILE },
];

/**
 * The runner's usual pace in seconds per meter: the median of recent real runs (walks and
 * runs with no distance are skipped). Null when there is no history to go on.
 */
export function usualPaceSecPerMeter(
  runs: { runType?: string; averagePaceSecondsPerMeter?: number; distanceMeters?: number }[],
  recent = 10,
): number | null {
  const paces = runs
    .filter((r) => r.runType !== 'walk' && (r.distanceMeters ?? 0) >= 1000 && (r.averagePaceSecondsPerMeter ?? 0) > 0)
    .slice(0, recent)
    .map((r) => r.averagePaceSecondsPerMeter as number)
    .sort((a, b) => a - b);
  if (paces.length === 0) return null;
  const mid = Math.floor(paces.length / 2);
  return paces.length % 2 ? paces[mid] : (paces[mid - 1] + paces[mid]) / 2;
}

/**
 * Turns a past run's GPS line into a route to run again. There are no turn steps (the run
 * never asked Apple for any), so guidance later shows the line but not turn prompts.
 */
export function routeFromRun(
  run: { id: string; startTime: string | number; distanceMeters: number; durationSeconds: number; route: LatLng[] },
  name = '',
  maxPoints = 300,
): PlannedRoute | null {
  const pts = run.route.map((p) => ({ latitude: p.latitude, longitude: p.longitude }));
  if (pts.length < 2) return null;
  const step = Math.max(1, Math.ceil(pts.length / maxPoints));
  const points = pts.filter((_, i) => i % step === 0);
  if (points[points.length - 1] !== pts[pts.length - 1]) points.push(pts[pts.length - 1]);
  return {
    id: `run-${run.id}`,
    name,
    kind: 'tap',
    waypoints: [points[0], points[points.length - 1]],
    points,
    steps: [],
    distanceMeters: run.distanceMeters || pathLengthMeters(points),
    durationSec: run.durationSeconds,
    createdAt: Date.now(),
  };
}
