// What a Strength or Bodybuilding session must contain, and which lifts are the main ones.
// Pure (no React Native imports) so scripts/audit/split-check.js can run it.

/** The parts of a database exercise the rules look at. */
export interface SplitExercise {
  id: string;
  name: string;
  movement_pattern?: string;
  is_compound?: boolean;
  primary_muscles: readonly string[];
  equipment_required: readonly string[];
}

type Match = (ex: SplitExercise) => boolean;

export interface Slot {
  id: string;
  main?: boolean;
  matches: Match;
  /** Used when nothing in the pool matches (home or bodyweight setups). */
  fallback?: Match;
}

const first = (ex: SplitExercise, ...muscles: string[]) => muscles.includes(ex.primary_muscles[0]);
const compound = (ex: SplitExercise, pattern: string) => !!ex.is_compound && ex.movement_pattern === pattern;
const CHEST = ['chest', 'upper_chest', 'lower_chest'];

const isChestPress: Match = ex => compound(ex, 'push') && first(ex, ...CHEST);
const isOverheadPress: Match = ex => compound(ex, 'push') && first(ex, 'front_delt');
const isVerticalPull: Match = ex => compound(ex, 'pull') && /pull-?up|pulldown/i.test(ex.name) && !/scapular/i.test(ex.name);
const isRow: Match = ex => compound(ex, 'pull') && /\brow\b/i.test(ex.name) && !ex.equipment_required.includes('sled');
const isSquat: Match = ex => compound(ex, 'squat');
const isHinge: Match = ex => compound(ex, 'hinge');

const SLOTS = {
  chestPress: { id: 'chest press', matches: isChestPress },
  overheadPress: { id: 'overhead press', matches: isOverheadPress, fallback: (ex: SplitExercise) => ex.movement_pattern === 'push' && first(ex, 'front_delt') },
  sideDelts: { id: 'side delts', matches: (ex: SplitExercise) => !ex.is_compound && ex.primary_muscles.includes('side_delt') },
  triceps: { id: 'triceps', matches: (ex: SplitExercise) => first(ex, 'triceps') },
  biceps: { id: 'biceps', matches: (ex: SplitExercise) => first(ex, 'biceps') },
  verticalPull: { id: 'vertical pull', matches: isVerticalPull, fallback: (ex: SplitExercise) => /prone lat pulldown|straight-arm pulldown/i.test(ex.name) },
  row: { id: 'row', matches: isRow, fallback: (ex: SplitExercise) => ex.movement_pattern === 'pull' && first(ex, 'upper_back') },
  squat: { id: 'squat', matches: isSquat, fallback: (ex: SplitExercise) => compound(ex, 'lunge') },
  hinge: { id: 'hinge', matches: isHinge, fallback: (ex: SplitExercise) => ex.movement_pattern === 'hinge' },
  singleLeg: { id: 'single-leg', matches: (ex: SplitExercise) => ex.movement_pattern === 'lunge' || /pistol|single-leg hip thrust/i.test(ex.name) },
  chestFly: { id: 'chest fly', matches: (ex: SplitExercise) => !ex.is_compound && first(ex, ...CHEST) },
  rearDelts: { id: 'rear delts', matches: (ex: SplitExercise) => first(ex, 'rear_delt') },
  calves: { id: 'calves', matches: (ex: SplitExercise) => first(ex, 'calves') },
  press: { id: 'press', matches: (ex: SplitExercise) => isChestPress(ex) || isOverheadPress(ex) },
  pull: { id: 'pull', matches: (ex: SplitExercise) => isVerticalPull(ex) || isRow(ex), fallback: (ex: SplitExercise) => ex.movement_pattern === 'pull' && first(ex, 'upper_back', 'lats') },
} satisfies Record<string, Slot>;

const main = (slot: Slot): Slot => ({ ...slot, main: true });

const PUSH = [main(SLOTS.chestPress), SLOTS.overheadPress, SLOTS.sideDelts, SLOTS.triceps];
const PULL = [main(SLOTS.verticalPull), SLOTS.row, SLOTS.biceps];
const LEGS = [main(SLOTS.squat), SLOTS.hinge, SLOTS.singleLeg, SLOTS.calves];
const UPPER = [main(SLOTS.chestPress), main(SLOTS.verticalPull), SLOTS.overheadPress, SLOTS.row];
const FULL_BODY = [main(SLOTS.squat), main(SLOTS.press), SLOTS.hinge, SLOTS.pull];

// Body Part Split days.
const CHEST_DAY = [main(SLOTS.chestPress), SLOTS.chestPress, SLOTS.chestFly, SLOTS.triceps];
const BACK_DAY = [main(SLOTS.verticalPull), main(SLOTS.row), SLOTS.row, SLOTS.rearDelts];
const SHOULDER_DAY = [main(SLOTS.overheadPress), SLOTS.sideDelts, SLOTS.rearDelts, SLOTS.sideDelts];
const ARM_DAY = [SLOTS.biceps, SLOTS.triceps, SLOTS.biceps, SLOTS.triceps];

const SPLIT_SLOTS: Record<string, Slot[]> = {
  'chest': CHEST_DAY, 'back': BACK_DAY, 'shoulders': SHOULDER_DAY, 'arms': ARM_DAY,
  'push': PUSH, 'push day': PUSH,
  'pull': PULL, 'pull day': PULL,
  'legs': LEGS, 'leg day': LEGS,
  'lower': LEGS, 'lower body': LEGS,
  'upper': UPPER, 'upper body': UPPER,
  'full body': FULL_BODY,
};

export function usesSplitStructure(style: string): boolean {
  return style === 'strength' || style === 'bodybuilding';
}

export function requiredSlots(split: string): Slot[] {
  return SPLIT_SLOTS[split.toLowerCase().trim()] ?? [];
}

const NO_DEADLIFT = new Set(['pull', 'pull day', 'upper', 'upper body', 'back']);
const isDeadlift = (ex: SplitExercise) => /deadlift/i.test(ex.name);

// A main lift should be something that can be loaded heavy, if the gym allows it.
function mainPreference(ex: SplitExercise): number {
  const has = (...ids: string[]) => ids.some(id => ex.equipment_required.includes(id));
  if (has('barbell', 'trap_bar') && !has('landmine')) return 0;
  return ex.equipment_required.some(id => id !== 'bodyweight') ? 1 : 2;
}

export interface Arranged<T> {
  /** Required movements first, in slot order, then everything else in the order given. */
  list: T[];
  /** How many of the first entries are required movements. */
  requiredCount: number;
  mainIds: Set<string>;
}

/**
 * Puts each split's required movements at the front of a ranked pool and names the main lifts.
 * Pass an empty split to skip the required movements (custom muscle picks).
 */
export function arrangeForSplit<T extends { exercise: SplitExercise }>(ranked: readonly T[], split: string): Arranged<T> {
  const key = split.toLowerCase().trim();
  const pool = NO_DEADLIFT.has(key) ? ranked.filter(item => !isDeadlift(item.exercise)) : ranked;

  const picked: T[] = [];
  const taken = new Set<string>();
  const mainIds = new Set<string>();
  const slots = requiredSlots(split);
  let mainsOwed = slots.filter(slot => slot.main).length;

  for (const slot of slots) {
    const free = pool.filter(item => !taken.has(item.exercise.id));
    let candidates = free.filter(item => slot.matches(item.exercise));
    if (candidates.length === 0 && slot.fallback) candidates = free.filter(item => slot.fallback!(item.exercise));
    if (candidates.length === 0) continue;

    // Stable sort: within the same kind of equipment the ranking order still decides.
    const choice = slot.main
      ? [...candidates].sort((a, b) => mainPreference(a.exercise) - mainPreference(b.exercise))[0]
      : candidates[0];
    picked.push(choice);
    taken.add(choice.exercise.id);
    // If a main slot couldn't be filled, the next compound takes its place.
    if (mainsOwed > 0 && choice.exercise.is_compound) {
      mainIds.add(choice.exercise.id);
      mainsOwed--;
    }
  }

  // One deadlift is plenty: if one filled a slot, leave the other variations out.
  const hasDeadlift = picked.some(item => isDeadlift(item.exercise));
  const rest = pool.filter(item => !taken.has(item.exercise.id) && !(hasDeadlift && isDeadlift(item.exercise)));

  // No split structure: the first compound is the main lift.
  if (mainIds.size === 0) {
    const lead = [...picked, ...rest].find(item => item.exercise.is_compound);
    if (lead) mainIds.add(lead.exercise.id);
  }

  return { list: [...picked, ...rest], requiredCount: picked.length, mainIds };
}
