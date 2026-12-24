// What the lifter made of light should do for an exercise: which motion, which muscles glow, which way it faces and
// what is on the bar. Checked by scripts/audit/fun-tests.js.
import type { WorkoutExercise } from '@/services/workoutEngine';

/** Muscle regions painted on the body (modules/zeal-fun/tools/masks.py). */
type Region =
  | 'chest' | 'frontDelts' | 'sideDelts' | 'rearDelts' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques'
  | 'lowerBack' | 'lats' | 'upperBack' | 'glutes' | 'quads' | 'hamstrings' | 'calves' | 'adductors';

const REGIONS: Record<string, Region[]> = {
  chest: ['chest'], upper_chest: ['chest'], lower_chest: ['chest'],
  front_delt: ['frontDelts'], side_delt: ['sideDelts'], rear_delt: ['rearDelts'],
  shoulders: ['frontDelts', 'sideDelts'],
  biceps: ['biceps'], triceps: ['triceps'], forearms: ['forearms'],
  core: ['abs'], abs: ['abs'], transverse_abdominis: ['abs'], obliques: ['obliques'],
  lower_back: ['lowerBack'], lats: ['lats'], back: ['lats', 'upperBack'],
  upper_back: ['upperBack'], rhomboids: ['upperBack'], traps: ['upperBack'],
  glutes: ['glutes'], abductors: ['glutes'],
  quads: ['quads'], hamstrings: ['hamstrings'], calves: ['calves'], adductors: ['adductors'],
};

const BEHIND = new Set<Region>(['rearDelts', 'triceps', 'lowerBack', 'lats', 'upperBack', 'glutes', 'hamstrings', 'calves']);

/**
 * The animations the owner has approved, by the exact exercise they show. Every other exercise gets the standing
 * lifter with its muscles lit: a near match (front squat, sumo deadlift) would teach the wrong lift.
 */
const MOTIONS: Record<string, { file: string; back: boolean; gear: 'bar' | 'bells' }> = {
  'barbell back squat': { file: 'barbell_back_squat', back: false, gear: 'bar' },
  'barbell bench press': { file: 'barbell_bench_press', back: false, gear: 'bar' },
  'conventional deadlift': { file: 'conventional_deadlift', back: true, gear: 'bar' },
  'dumbbell curl': { file: 'dumbbell_curl', back: false, gear: 'bells' },
};

export interface LifterShow {
  motion: string;
  back: boolean;
  heat: Record<string, number>;
  plates: number[];
}

const key = (muscle: string) => muscle.trim().toLowerCase().replace(/[\s-]+/g, '_');

export function muscleHeat(primary: string[], secondary: string[]): Partial<Record<Region, number>> {
  const heat: Partial<Record<Region, number>> = {};
  const raise = (muscles: string[], level: number) => {
    for (const m of muscles) for (const r of REGIONS[key(m)] ?? []) heat[r] = Math.max(heat[r] ?? 0, level);
  };
  raise(secondary, 0.42);
  raise(primary, 1);
  return heat;
}

const PLATES = [45, 35, 25, 10, 5, 2.5];

/** The plates on one side of a 45 lb bar, heaviest first. A weight between two plates loads the lighter one. */
export function platesFor(weight: number): number[] {
  const out: number[] = [];
  let side = (weight - 45) / 2;
  for (const p of PLATES) while (side >= p - 0.001 && out.length < 14) { out.push(p); side -= p; }
  return out;
}

/** "Load 45 + 45 + 25 on each side", for a straight bar and a weight that plates can make exactly. */
export function barLoad(ex: Pick<WorkoutExercise, 'equipment'>, weight: number): string | null {
  if ((ex.equipment ?? '').trim().toLowerCase() !== 'barbell' || weight < 45) return null;
  if (weight === 45) return 'Just the bar';
  const side = platesFor(weight);
  return side.reduce((n, p) => n + p, 0) * 2 + 45 === weight ? `Load ${side.join(' + ')} on each side` : null;
}

/** "285 lb" -> 285. 0 for body weight or nothing planned. */
export function plannedLb(ex: Pick<WorkoutExercise, 'suggestedWeight'>): number {
  const n = parseFloat((ex.suggestedWeight ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/**
 * `muscles`: the exercise's own muscles from the library. Without them, the names on the workout row are used.
 * `level`: 0 to 1, how warm the muscles are (sets done during a workout).
 */
export function lifterFor(ex: WorkoutExercise, muscles: { primary: string[]; secondary: string[] } | null, weight = plannedLb(ex), level = 1): LifterShow {
  const primary = muscles?.primary.length ? muscles.primary : ex.muscleGroup.split(',');
  const full = muscleHeat(primary, muscles?.secondary ?? []);
  const heat: Record<string, number> = {};
  for (const [r, v] of Object.entries(full)) heat[r] = v * level;
  const known = MOTIONS[ex.name.trim().toLowerCase()];
  if (known) return { motion: known.file, back: known.back, heat, plates: known.gear === 'bar' ? platesFor(weight) : [] };
  const main = Object.keys(muscleHeat(primary, [])) as Region[];
  const behind = main.filter((r) => BEHIND.has(r)).length;
  return { motion: '', back: behind > main.length / 2, heat, plates: [] };
}
