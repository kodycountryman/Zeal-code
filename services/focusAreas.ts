// Focus areas (Phase 49, Wave 4): up to two parts of the body that get a little more work on the
// days that already train them. Pure, no React.

/** Which muscle has to lead a lift for it to count toward an area. */
const LEADS: Record<string, readonly string[]> = {
  Chest: ['chest', 'upper_chest', 'lower_chest'],
  Back: ['lats', 'upper_back', 'rhomboids', 'traps'],
  Shoulders: ['front_delt', 'side_delt', 'rear_delt'],
  Arms: ['biceps', 'triceps', 'forearms'],
  Glutes: ['glutes', 'abductors'],
  Legs: ['quads', 'hamstrings', 'calves', 'adductors'],
  Core: ['core', 'obliques', 'transverse_abdominis'],
};

export const FOCUS_AREAS: string[] = Object.keys(LEADS);
export const MOST_FOCUS_AREAS = 2;

/** Lifts an area should have on a day that trains it. */
const LIFTS_PER_AREA = 2;

export const cleanFocus = (areas: readonly string[] | null | undefined): string[] =>
  [...new Set(areas ?? [])].filter((a) => a in LEADS).slice(0, MOST_FOCUS_AREAS);

/** The areas this day trains at all. The others are left alone. */
export const areasOnDay = (areas: readonly string[], dayMuscles: readonly string[]): string[] =>
  areas.filter((a) => LEADS[a].some((m) => dayMuscles.includes(m)));

interface Move { id: string; primary_muscles: readonly string[]; variation_family?: string | null; movement_pattern: string; is_compound?: boolean; spinal_load?: string; weight_increment?: number }

const CONDITIONING = new Set(['cardio', 'plyometric', 'carry']);
/** 2 when the area leads the lift, 1 when it is one of the main muscles, else 0. */
export function areaMatch(move: Move, area: string): 0 | 1 | 2 {
  if (CONDITIONING.has(move.movement_pattern)) return 0;
  if (LEADS[area].includes(move.primary_muscles[0])) return 2;
  return move.primary_muscles.some((m) => LEADS[area].includes(m)) ? 1 : 0;
}

export interface FocusPick {
  exercise: Move;
  role: string;
  /** Set when a sore area means this lift is done lighter. It never gets extra work. */
  safetyTip?: string;
  supersetPartnerId?: string;
}

/**
 * Brings in a lift for an area led by fewer than two. It takes the place of a small lift whose
 * muscles are all still trained by another one, so nothing in the day is skipped.
 */
export function pickFocusLifts<T extends FocusPick>(chosen: T[], pool: readonly T[], areas: readonly string[], requiredCount: number): T[] {
  const out = [...chosen];
  const inFocus = (l: T) => areas.some((a) => areaMatch(l.exercise, a) === 2);
  const paired = (l: T) => !!l.supersetPartnerId || out.some((o) => o.supersetPartnerId === l.exercise.id);
  for (const area of areas) {
    if (out.filter((l) => areaMatch(l.exercise, area) === 2).length >= LIFTS_PER_AREA) continue;
    const families = new Set(out.map((l) => l.exercise.variation_family).filter(Boolean));
    const options = pool.filter((l) => areaMatch(l.exercise, area) === 2 && !l.safetyTip && !out.some((o) => o.exercise.id === l.exercise.id)
      && !(l.exercise.variation_family && families.has(l.exercise.variation_family)));
    // A lift with weight to add beats a filler.
    const extra = options.find((l) => (l.exercise.weight_increment ?? 0) > 0) ?? options[0];
    if (!extra) continue;
    const spare = out.map((l, i) => i >= requiredCount && l.role !== 'primary' && !inFocus(l) && !paired(l)
      && !(l.exercise.is_compound && l.exercise.spinal_load === 'heavy') && !CONDITIONING.has(l.exercise.movement_pattern)
      && l.exercise.primary_muscles.every((m) => [extra, ...out].some((o) => o !== l && o.exercise.primary_muscles.includes(m)))).lastIndexOf(true);
    if (spare >= 0) out[spare] = { ...extra, role: out[spare].role };
  }
  return out;
}

/** "extra glutes and shoulders" */
export function focusNote(areas: readonly string[] | undefined): string {
  return areas?.length ? `extra ${areas.map((a) => a.toLowerCase()).join(' and ')}` : '';
}
