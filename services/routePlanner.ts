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

// ─── Building a route from waypoints ───────────────────────────────────────

function newId(): string {
  return `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
  return {
    id: newId(),
    name,
    kind,
    waypoints,
    points,
    steps,
    distanceMeters: distance,
    durationSec: duration,
    createdAt: Date.now(),
  };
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

/** A loop that starts and ends at `start`, close to `targetMeters` long. */
export function generateLoop(
  start: LatLng,
  targetMeters: number,
  fetchLeg: LegFetcher,
  options: LoopOptions = {},
): Promise<PlannedRoute | null> {
  const bearing = options.bearingRad ?? Math.random() * 2 * Math.PI;
  const radius = targetMeters / (2 * Math.PI * DETOUR_FACTOR);
  return fitToTarget(
    targetMeters,
    radius,
    (r) => buildRoute(ringWaypoints(start, r, bearing), fetchLeg, 'loop'),
    options.tolerance ?? LOOP_TOLERANCE,
    options.maxTries ?? MAX_LOOP_TRIES,
  );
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
