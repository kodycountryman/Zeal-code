// Picks warm-up and cool-down moves for what the session actually trains. Main muscles (the ones
// with the most sets) are always covered first; moves for muscles the session doesn't use are left out.
import type { ZealExercise } from '@/mocks/exerciseDatabase';
import { COOLDOWN_CUES, WARMUP_CUES } from '@/mocks/warmupCues';

export interface SessionMove {
  name: string;
  primary: string[];
  secondary: string[];
  sets: number;
}

export interface PrepItem {
  name: string;
  description: string;
  targetMuscles: string[];
}

/** Muscles that one move can't tell apart are counted as one. */
const GROUPED: Record<string, string> = {
  upper_chest: 'chest', lower_chest: 'chest', rhomboids: 'upper_back', traps: 'upper_back',
  obliques: 'core', transverse_abdominis: 'core', pelvic_floor: 'core', hip_abductors: 'abductors',
};
export const muscleArea = (muscle: string) => GROUPED[muscle] ?? muscle;

const MAIN_SHARE = 0.15;
const MAIN_MOST = 4;
/** Cardio-pattern moves that work as drills; the rest are machines and intervals. */
const DRILLS = new Set(['High Knees', 'A-Skip', 'Butt Kicks', 'Mountain Climber', 'Bear Crawl', 'Inchworm to Push-Up', 'Star Jump', 'Jump Rope']);

/** Sets per muscle area (secondary muscles count a quarter), and the areas that matter most. */
export function sessionFocus(session: SessionMove[]) {
  const primary = new Map<string, number>();
  const worked = new Map<string, number>();
  for (const move of session) {
    const sets = Math.max(1, move.sets);
    for (const area of new Set(move.primary.map(muscleArea))) {
      primary.set(area, (primary.get(area) ?? 0) + sets);
      worked.set(area, (worked.get(area) ?? 0) + sets);
    }
    for (const area of new Set(move.secondary.map(muscleArea))) worked.set(area, (worked.get(area) ?? 0) + sets / 4);
  }
  const total = [...primary.values()].reduce((a, b) => a + b, 0);
  const ranked = [...primary.entries()].sort((a, b) => b[1] - a[1]);
  const big = ranked.filter(([, sets]) => sets / total >= MAIN_SHARE);
  const main = (big.length >= 2 ? big : ranked.slice(0, 2)).slice(0, MAIN_MOST).map(([area]) => area);
  return { worked, main };
}

interface Candidate {
  ex: ZealExercise;
  areas: string[];
  /** Share of the move's muscles that the session uses. */
  fit: number;
}

/** A muscle that only helps a little (under a tenth of the busiest one) doesn't earn a move. */
const USED_SHARE = 0.1;

function candidates(pool: ZealExercise[], tags: (ex: ZealExercise) => string[], worked: Map<string, number>): Candidate[] {
  const busiest = Math.max(0, ...worked.values());
  const used = (area: string) => (worked.get(area) ?? 0) > busiest * USED_SHARE;
  return pool
    .map((ex) => {
      const areas = [...new Set(tags(ex).map(muscleArea))];
      return { ex, areas, fit: areas.filter(used).length / Math.max(1, areas.length) };
    })
    .filter((c) => c.fit > 0);
}

/** Two versions of one move: same family and the same muscles (Push-Up and Incline Push-Up). */
const sameMove = (a: Candidate, b: Candidate) =>
  (a.ex.name.startsWith('Inchworm') && b.ex.name.startsWith('Inchworm')) ||
  a.ex.variation_family === b.ex.variation_family && [...a.areas].sort().join() === [...b.areas].sort().join();

/**
 * Greedy pick: an uncovered main muscle always wins; after that, the most useful move left.
 * `biggestFirst` covers main muscles strictly in order, for lists too short to cover them all.
 */
function choose(
  options: Candidate[],
  count: number,
  focus: ReturnType<typeof sessionFocus>,
  rng: () => number,
  allowed: (c: Candidate, picked: Candidate[]) => boolean,
  weight: (c: Candidate) => number,
  biggestFirst = false,
  /** Moves of different kinds don't stand in for each other: a circle is not a warm-up set. */
  kind: (c: Candidate) => boolean = () => false,
): Candidate[] {
  const picked: Candidate[] = [];
  const covered = new Set<string>();
  while (picked.length < count) {
    const unused = options.filter((c) => !picked.some((p) => p.ex.id === c.ex.id || sameMove(p, c)));
    const cold = focus.main.filter((a) => !covered.has(a));
    let warming = unused.filter((c) => c.areas.some((a) => (biggestFirst ? a === cold.find((m) => unused.some((u) => u.areas.includes(m))) : cold.includes(a))));
    // Running out of room: only the moves that reach the most uncovered main muscles will do.
    if (!biggestFirst && count - picked.length < cold.length) {
      const reach = (c: Candidate) => c.areas.filter((a) => cold.includes(a)).length;
      const most = Math.max(0, ...warming.map(reach));
      warming = warming.filter((c) => reach(c) === most);
    }
    const preferred = (warming.length ? warming : unused.filter((c) => c.fit >= 0.5)).filter((c) => allowed(c, picked));
    const from = preferred.length ? preferred : warming;
    if (!from.length) break;
    let best: Candidate | null = null;
    let bestScore = -1;
    for (const c of from) {
      const done = new Set(picked.filter((p) => kind(p) === kind(c)).flatMap((p) => p.areas));
      const value = c.areas.reduce((sum, area) => {
        const sets = focus.worked.get(area) ?? 0;
        if (done.has(area)) return sum + sets * 0.15;
        if (covered.has(area)) return sum + sets;
        return sum + sets * (focus.main.includes(area) ? 3 : 1);
      }, 0);
      const score = value * (0.4 + 0.6 * c.fit) * weight(c) * (0.7 + rng() * 0.6);
      if (score > bestScore) { best = c; bestScore = score; }
    }
    picked.push(best!);
    best!.areas.forEach((a) => covered.add(a));
  }
  return picked;
}

/**
 * Warm-up: one or two mobility moves for the joints in use, then activation moves for the main
 * muscles, in that order. `pool` is already filtered for safety and owned equipment.
 */
export function pickWarmup(pool: ZealExercise[], session: SessionMove[], count: number, rng: () => number): PrepItem[] {
  const focus = sessionFocus(session);
  const inSession = new Set(session.map((m) => m.name));
  const options = candidates(
    pool.filter((ex) => ex.is_warmup_eligible && (ex.movement_pattern !== 'cardio' || DRILLS.has(ex.name))),
    (ex) => ex.warmup_for_muscles,
    focus.worked,
  );
  const isMobility = (c: Candidate) => c.ex.movement_pattern === 'mobility';
  const mobilitySlots = Math.min(2, Math.floor(count / 2));
  const attempt = () => choose(
    options, count, focus, rng,
    (c, so) => so.filter((p) => isMobility(p) === isMobility(c)).length < (isMobility(c) ? mobilitySlots : count - mobilitySlots),
    // Light moves first: loaded ones need setting up before the session has started. A move the
    // session already trains is a last resort.
    (c) => (c.ex.equipment_required.every((e) => e === 'bodyweight' || e === 'resistance_bands') ? 1 : 0.5)
      * (c.ex.difficulty_tier === 'beginner' ? 1 : 0.8)
      * (inSession.has(c.ex.name) ? 0.2 : 1),
    false,
    isMobility,
  );
  // Three moves can't always reach every main muscle on the first try, so try a few and keep the best.
  const reached = (list: Candidate[]) => focus.main.filter((a) => list.some((c) => c.areas.includes(a))).length;
  let picked = attempt();
  for (let n = 0; n < 8 && reached(picked) < focus.main.length; n++) {
    const next = attempt();
    if (reached(next) > reached(picked)) picked = next;
  }
  return [...picked.filter(isMobility), ...picked.filter((c) => !isMobility(c))].map((c) => ({
    name: c.ex.name,
    description: WARMUP_CUES[c.ex.name] ?? (c.ex.execution_logic === 'per_side' ? '8 reps each side, controlled' : '10 reps, controlled'),
    targetMuscles: c.ex.warmup_for_muscles,
  }));
}

/** Cool-down: stretches for the main muscles first, then the other muscles worked. */
export function pickCooldown(pool: ZealExercise[], session: SessionMove[], count: number, most: number, rng: () => number): PrepItem[] {
  const focus = sessionFocus(session);
  const options = candidates(pool.filter((ex) => ex.is_cooldown_eligible), (ex) => ex.cooldown_for_muscles, focus.worked);
  const weight = (c: Candidate) => (c.ex.tracking_metric.primary === 'time_seconds' ? 1 : 0.7);
  const within = () => true;
  // Take an extra stretch or two when the usual number would leave a main muscle out.
  let picked = choose(options, count, focus, rng, within, weight, true);
  const cold = () => focus.main.some((a) => !picked.some((p) => p.areas.includes(a)));
  for (let n = count + 1; n <= most && cold(); n++) picked = choose(options, n, focus, rng, within, weight, true);
  return picked.map((c) => ({
    name: c.ex.name,
    description: COOLDOWN_CUES[c.ex.name] ?? (c.ex.execution_logic === 'per_side' ? 'Hold 30 seconds each side' : 'Hold 45 seconds'),
    targetMuscles: c.ex.cooldown_for_muscles,
  }));
}
