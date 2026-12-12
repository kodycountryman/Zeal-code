// ─────────────────────────────────────────────────────────────────
// Route guidance (Phase 28 wave 3). Pure maths, no React Native imports, so
// `npm run audit:runs` can test it.
//
// Given a planned route and the runner's position it works out: how far along the line they
// are, the next turn and how far away it is, what to say (a heads-up and a "now" per turn),
// and whether they have left the line. Everything it needs is stored on the route, so it
// works with no signal.
// ─────────────────────────────────────────────────────────────────
import {
  distanceMeters,
  METERS_PER_KM,
  METERS_PER_MILE,
  type LatLng,
  type LegFetcher,
  type RouteStep,
} from '@/services/routePlanner';

export type TurnKind = 'left' | 'right' | 'slight_left' | 'slight_right' | 'sharp_left' | 'sharp_right' | 'u_turn' | 'arrive';

export interface GuidedRoute {
  id: string;
  name: string;
  points: LatLng[];
  steps: RouteStep[];
  distanceMeters: number;
}

export interface Turn {
  kind: TurnKind;
  street: string | null;
  /** Meters along the route where the turn happens. */
  atMeters: number;
  stepIndex: number;
}

/** Leaves the line past this and the runner is told. */
export const OFF_ROUTE_METERS = 100;
/** Back within this of the line counts as back on it. */
export const BACK_ON_ROUTE_METERS = 50;
/** An ignored warning speaks again if the runner drifts this far. */
export const FAR_OFF_ROUTE_METERS = 300;
/** Spoken heads-up distance and the "now" distance. */
export const HEADS_UP_METERS = 120;
export const NOW_METERS = 30;
/** Within this of the end the route is done. */
export const FINISH_METERS = 30;
/** A turn this close to the start is the heading to set off in, not announced. */
const START_SKIP_METERS = 15;
/** Fixes in a row beyond OFF_ROUTE_METERS before it counts, so one bad GPS fix doesn't. */
const OFF_ROUTE_FIXES = 2;
/** How far ahead (in segments) the position is looked for while on the line. */
const WINDOW_SEGMENTS = 200;

// ─── Reading Apple's step text ───────────────────────────────────────────

/**
 * Apple's text is plain ("Turn left", "Take a right onto Main St", "Arrive at destination").
 * Returns null for steps that need no prompt ("Head north", "Continue on ...").
 */
export function parseStep(instruction: string): { kind: TurnKind; street: string | null } | null {
  const text = (instruction ?? '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  let kind: TurnKind | null = null;
  if (/\b(arrive|destination|reached)\b/.test(lower)) kind = 'arrive';
  else if (/u-?turn|turn around/.test(lower)) kind = 'u_turn';
  else if (/\bsharp(ly)?\s+(left|right)\b/.test(lower)) kind = /left/.test(lower) ? 'sharp_left' : 'sharp_right';
  else if (/\b(slight(ly)?|bear|keep|veer)\s+(to the\s+)?(left|right)\b/.test(lower)) kind = /left/.test(lower) ? 'slight_left' : 'slight_right';
  else if (/\b(turn|take)\b.*\b(left|right)\b/.test(lower)) kind = /\bleft\b/.test(lower) ? 'left' : 'right';
  if (!kind) return null;
  const m = text.match(/\b(?:onto|on|toward|towards)\s+(.+?)\.?$/i);
  const street = kind === 'arrive' ? null : m ? m[1].trim() || null : null;
  return { kind, street };
}

/** The route's turns (and its end), in order. Steps with no prompt are skipped. */
export function routeTurns(route: GuidedRoute, cum: number[]): Turn[] {
  const turns: Turn[] = [];
  route.steps.forEach((step, stepIndex) => {
    const parsed = parseStep(step.instruction);
    if (!parsed) return;
    const idx = Math.min(Math.max(step.startIndex, 0), cum.length - 1);
    // "Arrive" is the end of a leg (a pin), not a turn: the finish has its own message.
    if (parsed.kind === 'arrive') return;
    // A "turn" in the first few meters is only which way to set off, not a corner to announce.
    if (cum[idx] < START_SKIP_METERS) return;
    turns.push({ ...parsed, atMeters: cum[idx], stepIndex });
  });
  return turns;
}

// ─── Geometry ────────────────────────────────────────────────────────────

/** Running distance in meters at each point. */
export function cumulativeMeters(points: LatLng[]): number[] {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + distanceMeters(points[i - 1], points[i]));
  return cum;
}

interface Fix {
  /** Segment index (point i to i+1). */
  seg: number;
  /** Meters from the line. */
  offMeters: number;
  /** Meters along the line. */
  along: number;
}

/** The nearest spot on segments [from, to] of the line to `p`. */
export function nearestOnLine(points: LatLng[], cum: number[], p: LatLng, from = 0, to = points.length - 2): Fix | null {
  if (points.length < 2) return null;
  const lo = Math.max(0, from);
  const hi = Math.min(points.length - 2, to);
  const cosLat = Math.cos((p.latitude * Math.PI) / 180);
  const mPerDegLat = 111_320;
  let best: Fix | null = null;
  for (let i = lo; i <= hi; i++) {
    const a = points[i];
    const b = points[i + 1];
    // Local flat plane in meters, origin at p.
    const ax = (a.longitude - p.longitude) * mPerDegLat * cosLat;
    const ay = (a.latitude - p.latitude) * mPerDegLat;
    const bx = (b.longitude - p.longitude) * mPerDegLat * cosLat;
    const by = (b.latitude - p.latitude) * mPerDegLat;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const px = ax + t * dx;
    const py = ay + t * dy;
    const off = Math.hypot(px, py);
    if (!best || off < best.offMeters - 1e-6) {
      best = { seg: i, offMeters: off, along: cum[i] + t * (cum[i + 1] - cum[i]) };
    }
  }
  return best;
}

// ─── Guidance state ──────────────────────────────────────────────────────

export interface GuidanceState {
  /** Segment the runner is on; only moves forward while on the line. */
  seg: number;
  along: number;
  /** Per turn (by stepIndex): heads-up spoken, "now" spoken. */
  said: Record<number, { heads?: boolean; now?: boolean }>;
  finishSaid: boolean;
  offFixes: number;
  off: boolean;
  /** The runner chose to ignore the warning. */
  ignored: boolean;
  /** Has been on the line at least once; before that they are walking to the start. */
  started: boolean;
}

export function createGuidance(): GuidanceState {
  return { seg: 0, along: 0, said: {}, finishSaid: false, offFixes: 0, off: false, ignored: false, started: false };
}

export interface GuidanceUpdate {
  state: GuidanceState;
  /** 'approach': not yet on the line, heading to it. */
  status: 'on' | 'off' | 'finished' | 'approach';
  /** The next turn ahead and how far, or null once past the last one. */
  next: { turn: Turn; distanceMeters: number; then: Turn | null } | null;
  alongMeters: number;
  remainingMeters: number;
  offRouteMeters: number;
  /** Fresh off-route warning to speak this update. */
  offRouteEvent: 'warn' | 'back' | null;
  speak: string[];
}

export interface GuidanceInput {
  route: GuidedRoute;
  cum: number[];
  turns: Turn[];
  state: GuidanceState;
  position: LatLng;
  units: 'imperial' | 'metric';
}

/** Advances guidance for one GPS fix. Pure: returns a new state. */
export function updateGuidance({ route, cum, turns, state, position, units }: GuidanceInput): GuidanceUpdate {
  const total = cum[cum.length - 1] ?? 0;
  const s: GuidanceState = { ...state, said: { ...state.said } };
  const speak: string[] = [];
  let offRouteEvent: 'warn' | 'back' | null = null;

  // Where on the line? While on it, look near the last place (so an out-and-back doesn't jump to
  // the way home). When off it, look at the whole line, but only accept a spot that is near and
  // not far behind, so a loop does not snap backwards.
  let fix = nearestOnLine(route.points, cum, position, s.seg, s.seg + WINDOW_SEGMENTS);
  if (s.offFixes > 0 || s.off || !fix || fix.offMeters > OFF_ROUTE_METERS) {
    const whole = nearestOnLine(route.points, cum, position);
    if (whole && whole.offMeters <= BACK_ON_ROUTE_METERS && whole.along >= s.along - 50) fix = whole;
    else if (whole && (!fix || whole.offMeters < fix.offMeters - 20) && whole.along >= s.along - 50) fix = whole;
  }
  const offMeters = fix ? fix.offMeters : Infinity;

  if (fix && offMeters <= BACK_ON_ROUTE_METERS) {
    // On the line: progress only ever moves forward.
    if (fix.along >= s.along) {
      s.seg = fix.seg;
      s.along = fix.along;
    }
    if (s.off) offRouteEvent = 'back';
    s.started = true;
    s.off = false;
    s.offFixes = 0;
    s.ignored = false;
  } else if (!s.started) {
    // Still getting to the line: no warning, the banner says how far it is.
  } else if (offMeters > OFF_ROUTE_METERS) {
    s.offFixes += 1;
    if (s.offFixes >= OFF_ROUTE_FIXES) {
      if (!s.off) {
        s.off = true;
        if (!s.ignored) offRouteEvent = 'warn';
      } else if (s.ignored && offMeters > FAR_OFF_ROUTE_METERS) {
        s.ignored = false;
        offRouteEvent = 'warn';
      }
    }
  } else {
    // 50 to 100 m: not on it, not yet off. Keep what we have.
    if (fix && fix.along >= s.along && !s.off) {
      s.seg = fix.seg;
      s.along = fix.along;
    }
  }

  const remaining = Math.max(0, total - s.along);
  const finished = remaining <= FINISH_METERS && s.along > 0;

  // The next turn is the first one not yet reached.
  const ahead = turns.filter((t) => t.atMeters > s.along - 8);
  const turn = ahead[0] ?? null;
  const then = ahead[1] ?? null;
  const toTurn = turn ? Math.max(0, turn.atMeters - s.along) : 0;

  if (s.started && !s.off && !finished && turn) {
    const said = (s.said[turn.stepIndex] = { ...(s.said[turn.stepIndex] ?? {}) });
    // A turn just after another skips its heads-up: the "now" for the first one is plenty.
    if (toTurn <= NOW_METERS) {
      if (!said.now) {
        said.now = true;
        said.heads = true;
        speak.push(nowPhrase(turn));
      }
    } else if (toTurn <= HEADS_UP_METERS + 10 && !said.heads) {
      said.heads = true;
      speak.push(headsUpPhrase(turn, toTurn, units));
    }
  }
  if (finished && !s.finishSaid) {
    s.finishSaid = true;
    speak.push('You have reached the end of the route.');
  }

  return {
    state: s,
    status: finished ? 'finished' : !s.started ? 'approach' : s.off ? 'off' : 'on',
    next: s.started && !finished && turn ? { turn, distanceMeters: toTurn, then } : null,
    alongMeters: s.along,
    remainingMeters: remaining,
    offRouteMeters: Number.isFinite(offMeters) ? offMeters : 0,
    offRouteEvent,
    speak,
  };
}

// ─── Wording ─────────────────────────────────────────────────────────────

const SPOKEN_ABBREVIATIONS: [RegExp, string][] = [
  [/\bSt\b\.?/g, 'Street'], [/\bAve\b\.?/g, 'Avenue'], [/\bRd\b\.?/g, 'Road'], [/\bBlvd\b\.?/g, 'Boulevard'],
  [/\bDr\b\.?/g, 'Drive'], [/\bLn\b\.?/g, 'Lane'], [/\bCt\b\.?/g, 'Court'], [/\bHwy\b\.?/g, 'Highway'],
  [/\bPkwy\b\.?/g, 'Parkway'], [/\bTrl\b\.?/g, 'Trail'],
];

export function spokenStreet(street: string): string {
  return SPOKEN_ABBREVIATIONS.reduce((s, [re, word]) => s.replace(re, word), street);
}

const TURN_WORDS: Record<Exclude<TurnKind, 'arrive'>, string> = {
  left: 'turn left',
  right: 'turn right',
  slight_left: 'bear left',
  slight_right: 'bear right',
  sharp_left: 'turn sharp left',
  sharp_right: 'turn sharp right',
  u_turn: 'make a U-turn',
};

const SHORT_WORDS: Record<TurnKind, string> = {
  left: 'Left',
  right: 'Right',
  slight_left: 'Bear left',
  slight_right: 'Bear right',
  sharp_left: 'Sharp left',
  sharp_right: 'Sharp right',
  u_turn: 'U-turn',
  arrive: 'Finish',
};

function turnClause(turn: Turn): string {
  if (turn.kind === 'arrive') return 'you will arrive';
  const base = TURN_WORDS[turn.kind];
  return turn.street ? `${base} on ${spokenStreet(turn.street)}` : base;
}

/** "In 400 feet, turn left on Main Street" */
export function headsUpPhrase(turn: Turn, meters: number, units: 'imperial' | 'metric'): string {
  return `In ${spokenTurnDistance(meters, units)}, ${turnClause(turn)}`;
}

/** "Turn left" at the corner. */
export function nowPhrase(turn: Turn): string {
  if (turn.kind === 'arrive') return 'You have arrived';
  const base = TURN_WORDS[turn.kind];
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Feet to the nearest 50, or meters to the nearest 10, for speaking. */
export function spokenTurnDistance(meters: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') {
    const m = Math.max(10, Math.round(meters / 10) * 10);
    return `${m} meters`;
  }
  const feet = Math.max(50, Math.round((meters * 3.28084) / 50) * 50);
  return `${feet} feet`;
}

/** Big banner distance: "200 ft", "0.3 mi", "120 m", "1.2 km". */
export function turnDistanceLabel(meters: number, units: 'imperial' | 'metric'): string {
  if (meters <= NOW_METERS) return 'Now';
  if (units === 'metric') {
    if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
    return `${(meters / METERS_PER_KM).toFixed(1)} km`;
  }
  const feet = meters * 3.28084;
  if (feet < 1000) return `${Math.max(50, Math.round(feet / 50) * 50)} ft`;
  return `${(meters / METERS_PER_MILE).toFixed(1)} mi`;
}

/** Banner line: "Left on Main St". */
export function turnLabel(turn: Turn): string {
  const word = SHORT_WORDS[turn.kind];
  return turn.street && turn.kind !== 'arrive' ? `${word} on ${turn.street}` : word;
}

// ─── Rejoin ──────────────────────────────────────────────────────────────

/**
 * A walking leg from where the runner is back onto the planned line, then the rest of the line.
 * The rejoin point is the first spot ahead of the runner's progress that is closest to them.
 * Returns null when no leg can be found (no signal, no walking route).
 */
export async function buildRejoinRoute(
  route: GuidedRoute,
  progressAlong: number,
  position: LatLng,
  fetchLeg: LegFetcher,
): Promise<GuidedRoute | null> {
  const cum = cumulativeMeters(route.points);
  // Closest point on the line at or ahead of progress.
  let startSeg = 0;
  while (startSeg < cum.length - 2 && cum[startSeg + 1] < progressAlong) startSeg++;
  const fix = nearestOnLine(route.points, cum, position, startSeg);
  if (!fix) return null;
  const idx = Math.min(route.points.length - 1, fix.seg + 1);
  const target = route.points[idx];
  const leg = await fetchLeg(position, target);
  if (!leg || leg.points.length < 2) return null;

  const rest = route.points.slice(idx);
  const points = [...leg.points, ...rest.slice(1)];
  const legPoints = leg.points.length;
  const steps: RouteStep[] = [
    ...leg.steps.map((st) => ({ ...st })),
    ...route.steps
      .filter((st) => st.startIndex >= idx)
      .map((st) => ({ ...st, startIndex: st.startIndex - idx + legPoints - 1 })),
  ];
  // The leg's own "arrive" is not the end of the route.
  const cumNew = cumulativeMeters(points);
  return {
    id: route.id,
    name: route.name,
    points,
    steps,
    distanceMeters: cumNew[cumNew.length - 1] ?? 0,
  };
}
