// One line, drawn through all of sign-up. Every shape here is the same line bent another way: it comes in from the
// left edge, draws something, and leaves on the right, so any shape can turn into any other. Pure numbers (no React
// Native), so scripts/audit/onboarding-tests.js can run it.
//
// Units: the drawing sits between x 0 and 200 with the resting line at y 0 and up as plus. The ends run far off screen.
import type { TrainingGoal } from '@/constants/fitnessGoals';
import type { RunningGoal, RunsNow, Side } from '@/constants/sides';
import type { EquipmentSetupKey } from '@/mocks/equipmentData';

type P = readonly [number, number];
/** x, y, x, y… with the same count for every shape. */
export type LineShape = number[];

export const LINE_POINTS = 176;
const START = -240;
const END = 440;
/** Straight line off screen needs hardly any of the points. */
const OFFSCREEN_SHARE = 0.05;

const curve = (n: number, at: (t: number) => P): P[] => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const mirror = (half: P[]): P[] => [...half].reverse().map(([x, y]) => [200 - x, y] as const);

/** The drawing with its long ends, cut into the same number of points. Corners always keep a point of their own. */
function line(drawing: P[], exitAt = 0): LineShape {
  const path: P[] = [[START, 0], ...drawing, [END, exitAt]];
  const weights = path.slice(1).map((b, i) => {
    const a = path[i];
    const off = i === 0 || i === path.length - 2;
    return Math.hypot(b[0] - a[0], b[1] - a[1]) * (off ? OFFSCREEN_SHARE : 1);
  });
  const total = weights.reduce((n, w) => n + w, 0) || 1;
  const spare = LINE_POINTS - path.length;
  const exact = weights.map((w) => (w / total) * spare);
  const extra = exact.map(Math.floor);
  exact.map((e, i) => ({ i, rest: e - extra[i] })).sort((a, b) => b.rest - a.rest)
    .slice(0, spare - extra.reduce((n, e) => n + e, 0)).forEach(({ i }) => { extra[i] += 1; });
  const out: number[] = [];
  path.forEach((a, i) => {
    out.push(a[0], a[1]);
    const b = path[i + 1];
    if (!b) return;
    for (let k = 1; k <= extra[i]; k += 1) {
      const t = k / (extra[i] + 1);
      out.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    }
  });
  return out;
}

const beat = (x: number, size = 1): P[] => [
  [x - 13, 0], [x - 9, 4 * size], [x - 5, 0], [x - 3, -7 * size], [x + 2, 40 * size], [x + 7, -18 * size], [x + 10, 0], [x + 14, 5 * size], [x + 18, 0],
];

export const FLAT = line([[0, 0], [200, 0]]);

/** Nothing yet, so nothing drawn: the whole line waits off the left edge. */
export const UNDRAWN: LineShape = Array.from({ length: LINE_POINTS * 2 }, (_, i) => (i % 2 ? 0 : START));

/** The logo, traced down the middle of assets/images/logo-blue.png. */
export const LOGO = line(([[45, 540], [365, 524], [452, 362], [566, 620], [818, 130], [836, 400], [645, 885], [997, 470], [1045, 518], [1146, 405], [1205, 524], [1845, 540]] as P[])
  .map(([x, y]) => [100 + (x - 800) * 0.12, (540 - y) * 0.12] as const));

export const MOST_BEATS = 5;
/** A heartbeat for every letter, up to five. */
export function beats(count: number): LineShape {
  const n = Math.min(MOST_BEATS, Math.max(0, count));
  if (n === 0) return FLAT;
  const gap = 38;
  return line(Array.from({ length: n }, (_, i) => beat(100 + (i - (n - 1) / 2) * gap, n === 1 ? 1.15 : i % 2 ? 0.8 : 1)).flat());
}

const plates = (from: number, sizes: [number, number][]): P[] => {
  let x = from;
  return sizes.flatMap(([wide, half]) => {
    const box: P[] = [[x, 0], [x, half], [x + wide, half], [x + wide, -half], [x, -half], [x, 0], [x + wide, 0]];
    x += wide + 2;
    return box;
  });
};
const barbell = (left: P[]) => line([...left, ...mirror(left)]);

const HILL = (at: number, high: number, wide: number) => (x: number) => high * Math.exp(-(((x - at) / wide) ** 2));

const bend = (n: number, a: P, b: P, c: P, d: P): P[] => curve(n, (t) => {
  const u = 1 - t;
  const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  return [at(0), at(1)] as const;
});
const FLAME: P[] = [
  ...bend(16, [92, 0], [72, 3], [66, 22], [79, 38]),
  ...bend(8, [79, 38], [80, 31], [83, 28], [87, 27]),
  ...bend(14, [87, 27], [84, 42], [92, 54], [106, 60]),
  ...bend(12, [106, 60], [102, 46], [112, 40], [120, 30]),
  ...bend(14, [120, 30], [130, 17], [124, 3], [108, 0]),
  ...bend(8, [108, 0], [118, 10], [106, 16], [102, 25]),
  ...bend(8, [102, 25], [94, 18], [84, 9], [92, 0]),
];

const GOALS: Record<TrainingGoal, LineShape> = {
  'Build Muscle': barbell(plates(44, [[7, 18], [9, 34]])),
  'Get Stronger': line([[34, 0], [34, 13], [62, 13], [62, 26], [90, 26], [90, 39], [118, 39], [118, 52], [166, 52]], 52),
  // A loose wave pulled tight.
  'Tone Up': line(curve(120, (t) => [10 + t * 180, 40 * Math.sin(t * Math.PI * 9) * (1 - t) ** 1.7])),
  // A flame standing on the line, its tip blown to one side.
  'Lose Weight': line([[92, 0], ...FLAME, [108, 0]]),
  // A heart working hard.
  'Better Conditioning': line(Array.from({ length: 7 }, (_, i) => 100 + (i - 3) * 26).flatMap((x): P[] => [[x - 9, 0], [x - 4, -7], [x + 1, 48], [x + 6, -20], [x + 10, 0]])),
  // One ribbon, looping.
  'Improve Flexibility': line(curve(130, (t) => [16 + t * 168 - 21 * Math.sin(t * 6 * Math.PI), 17 * (1 - Math.cos(t * 6 * Math.PI))])),
  // The flag at the finish.
  'Sport Performance': line([
    [80, 0], [80, 54],
    ...curve(24, (t) => [80 + t * 52, 54 - 5 * Math.sin(t * Math.PI * 2)] as const),
    ...curve(24, (t) => [132 - t * 52, 24 - 5 * Math.sin((1 - t) * Math.PI * 2)] as const),
    [80, 0],
  ]),
};
export const goalShape = (goal: TrainingGoal): LineShape => GOALS[goal];

/** The same climb, higher each time. */
const ridge = (hills: ((x: number) => number)[]) => line(curve(110, (t) => [t * 200, hills.reduce((n, h) => Math.max(n, h(t * 200)), 0)]));
const LEVELS: Record<string, LineShape> = {
  beginner: ridge([HILL(100, 16, 34)]),
  intermediate: ridge([HILL(66, 18, 24), HILL(120, 34, 26)]),
  advanced: line([[22, 0], [48, 20], [58, 14], [84, 38], [92, 31], [118, 58], [134, 34], [142, 40], [178, 0]]),
};
export const levelShape = (level: string): LineShape => LEVELS[level] ?? FLAT;

const SETUPS: Record<EquipmentSetupKey, LineShape> = {
  // A big building with its door.
  commercial: line([[48, 0], [48, 34], [76, 34], [76, 50], [124, 50], [124, 34], [152, 34], [152, 0], [113, 0], [113, 20], [87, 20], [87, 0], [152, 0]]),
  // A rack with a loaded bar across it.
  home_loaded: line([[68, 0], [68, 28], [42, 28], [42, 42], [36, 42], [36, 14], [42, 14], [42, 28], [158, 28], [158, 42], [164, 42], [164, 14], [158, 14], [158, 28], [132, 28], [132, 54], [68, 54], [68, 28], [68, 54], [132, 54], [132, 0]]),
  home_essentials: line([[64, 0], [64, 28], [54, 28], [100, 58], [146, 28], [136, 28], [136, 0]]),
  // The sun coming up over open ground: train anywhere.
  bodyweight: line([[66, 0], ...Array.from({ length: 6 }, (_, i) => {
    const on = (deg: number, r: number): P => [100 - r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
    const from = i * 30;
    const arc = curve(8, (t) => on(from + t * 30, 34));
    return i < 5 ? [...arc, on(from + 30, 50), on(from + 30, 34)] : arc;
  }).flat()]),
  // A packed case: training away from home.
  hotel: line([[58, 0], [58, 40], [84, 40], [84, 54], [116, 54], [116, 40], [142, 40], [142, 0], [116, 0], [116, 40], [84, 40], [84, 0], [142, 0]]),
};
export const setupShape = (setup: EquipmentSetupKey): LineShape => SETUPS[setup];

/** A light bar, for the first weights. */
export const FIRST_WEIGHTS = barbell(plates(50, [[8, 20]]));

/** Everything on the bar. */
export const READY = barbell(plates(26, [[5, 12], [8, 26], [10, 40]]));

/** A lap of the track, standing on the line. */
const lap = (center: number, half: number, r: number): P[] => {
  const end = (x: number, from: number) => curve(20, (t) => { const a = from + Math.PI * t; return [x + r * Math.cos(a), r + r * Math.sin(a)] as const; });
  return [[center - half, 0], [center + half, 0], ...end(center + half, -Math.PI / 2), ...end(center - half, Math.PI / 2), [center + half, 0]];
};
/** READY for a runner: two lanes of the track around the photo. */
export const READY_RUN = line([...lap(100, 48, 27), ...lap(100, 40, 19)]);
/** READY for someone who does both: the loaded end of the bar on the left, the track on the right, the photo between. */
export const READY_BOTH = line([...plates(26, [[5, 12], [8, 26], [10, 40]]), ...lap(134, 26, 27), ...lap(134, 20, 19)]);
export const readyShape = (side: Side): LineShape => ({ lift: READY, run: READY_RUN, both: READY_BOTH })[side];

const SIDE_SHAPES: Record<Side, LineShape> = {
  lift: barbell(plates(44, [[7, 18], [9, 34]])),
  run: line(lap(100, 38, 22)),
  both: line([...plates(14, [[7, 16], [9, 32]]), ...lap(136, 22, 20)]),
};
export const sideShape = (side: Side): LineShape => SIDE_SHAPES[side];

const RUNNING: Record<RunningGoal, LineShape> = {
  // Each hill a little higher than the last.
  'Start Running': ridge([HILL(40, 12, 15), HILL(90, 22, 18), HILL(148, 36, 22)]),
  // Rolling country that keeps going.
  'Run Farther': line(curve(130, (t) => [10 + t * 180, 18 + 18 * Math.sin(t * Math.PI * 3 - Math.PI / 2) * (0.4 + 0.6 * t)])),
  // Three arrows, one after the other.
  'Get Faster': line([46, 88, 130].flatMap((x): P[] => [[x, 0], [x + 20, 22], [x, 44], [x + 20, 22], [x, 0]])),
  'Train for a Race': GOALS['Sport Performance'],
  'Lose Weight': GOALS['Lose Weight'],
};
export const runningGoalShape = (goal: RunningGoal): LineShape => RUNNING[goal];

/** The same climb as the levels: more running, higher ground. */
export const runsNowShape = (runs: RunsNow): LineShape => LEVELS[{ none: 'beginner', some: 'intermediate', often: 'advanced' }[runs]];
