// What a training goal does to a lifting workout: reps, sets, rest and the finish.
// Pure (no React Native imports) so scripts/audit/goal-tests.js can run it.
// Every goal decides the same way for everyone; sex only sets first weights (services/loadSuggestion.ts).
import { focusNote } from '@/services/focusAreas';
import { TRAINING_GOAL_KEYS, type TrainingGoal } from '@/constants/fitnessGoals';

export type RepRange = readonly [number, number];

export interface GoalRule {
  /** Reps for the main lifts, the other big lifts and the small ones. Null keeps the style's own. */
  reps: { main: RepRange; big: RepRange; small: RepRange } | null;
  /** Rest in seconds. Null keeps the style's own. */
  rest: { main: number; big: number; small: number } | null;
  /** Pair small lifts back to back, even when there is time to do them one by one. */
  pairSmallLifts: boolean;
  /** Longest cardio finish, in minutes. 0 for none. */
  finishMinutes: number;
  /** Open with a jump or throw. */
  powerFirst: boolean;
  /** Stretches added to the cool-down. */
  extraStretches: number;
  /** What it did, in a few words, for the workout itself. */
  note: string;
}

const PLAIN = { pairSmallLifts: false, finishMinutes: 0, powerFirst: false, extraStretches: 0 };

const RULES: Record<TrainingGoal, GoalRule> = {
  'Get Stronger': {
    ...PLAIN,
    reps: { main: [3, 6], big: [6, 10], small: [8, 12] },
    rest: { main: 150, big: 120, small: 60 },
    note: 'Heavy main lifts, long rests',
  },
  'Build Muscle': {
    ...PLAIN,
    reps: { main: [6, 10], big: [8, 12], small: [10, 15] },
    rest: { main: 120, big: 90, small: 60 },
    note: '6 to 15 reps, medium rests',
  },
  'Tone Up': {
    ...PLAIN,
    reps: { main: [8, 12], big: [10, 15], small: [10, 15] },
    rest: { main: 90, big: 75, small: 45 },
    finishMinutes: 5,
    note: '8 to 15 reps, short rests',
  },
  'Lose Weight': {
    ...PLAIN,
    reps: { main: [8, 12], big: [10, 15], small: [10, 15] },
    rest: { main: 75, big: 60, small: 45 },
    pairSmallLifts: true,
    finishMinutes: 10,
    note: '8 to 15 reps, more supersets',
  },
  'Better Conditioning': {
    ...PLAIN,
    reps: { main: [8, 12], big: [12, 15], small: [12, 15] },
    rest: { main: 60, big: 60, small: 45 },
    finishMinutes: 10,
    note: 'Lighter weights, short rests',
  },
  'Improve Flexibility': {
    ...PLAIN,
    reps: null,
    rest: null,
    extraStretches: 2,
    note: 'Your usual lifts, longer stretch',
  },
  'Sport Performance': {
    ...PLAIN,
    reps: { main: [3, 6], big: [6, 10], small: [8, 12] },
    rest: { main: 150, big: 120, small: 60 },
    powerFirst: true,
    note: 'Heavy main lifts, long rests',
  },
};

/** The goal shapes these. HIIT, CrossFit, Hyrox, Mobility, Pilates and Low-Impact keep their own rules. */
const GOAL_STYLES = new Set(['strength', 'bodybuilding', 'hybrid']);

/** Sessions shorter than this are all lifting. */
const SHORTEST_WITH_FINISH = 30;

export const isTrainingGoal = (goal: unknown): goal is TrainingGoal => TRAINING_GOAL_KEYS.includes(goal as TrainingGoal);

export function goalShapesStyle(style: string): boolean {
  return GOAL_STYLES.has(style.trim().toLowerCase());
}

/** Null when there is no confirmed goal, or the style has its own rules. */
export function goalRuleFor(goal: string | null | undefined, style: string): GoalRule | null {
  return isTrainingGoal(goal) && goalShapesStyle(style) ? RULES[goal] : null;
}

/** The cardio finish for this goal and session, in minutes. It comes out of the chosen time. */
export function finishMinutesFor(goal: string | null | undefined, style: string, sessionMinutes: number): number {
  const most = goalRuleFor(goal, style)?.finishMinutes ?? 0;
  if (most === 0 || sessionMinutes < SHORTEST_WITH_FINISH) return 0;
  if (sessionMinutes < 45) return 5;
  return Math.min(most, sessionMinutes < 60 ? 8 : 10);
}

/** Does this goal ever add a cardio finish? Decides whether the switch is shown. */
export const goalHasFinish = (goal: string | null | undefined): boolean => isTrainingGoal(goal) && RULES[goal].finishMinutes > 0;

export interface GoalLift {
  isMain: boolean;
  isCompound: boolean;
  /** The lift's own safe rep range, which wins over the goal. */
  floor: number;
  ceiling: number;
  /** A pull-up, dip or the like: it can't be made lighter, so more reps isn't an option. */
  hardBodyweight?: boolean;
}

/** What you hang from or push off. None of it can take a lighter weight. */
const NO_LOAD = new Set(['bodyweight', 'pull_up_bar', 'dip_station', 'gym_rings']);

/** Only your own body to lift, and hard enough that a few reps count. */
export function isHardBodyweight(lift: { is_compound: boolean; equipment_required: readonly string[]; rep_range_floor?: number }): boolean {
  return lift.is_compound && (lift.rep_range_floor ?? 6) <= 3 && lift.equipment_required.every((q) => NO_LOAD.has(q));
}

/** Reps for a lift, or null when the goal leaves them to the style. */
export function goalReps(rule: GoalRule, lift: GoalLift, fitnessLevel: string): RepRange | null {
  if (!rule.reps) return null;
  const kind = lift.isMain && lift.isCompound ? 'main' : lift.isCompound ? 'big' : 'small';
  let [low, high] = rule.reps[kind];
  if (lift.hardBodyweight) {
    low = Math.min(low, 6);
    high = Math.min(high, 10);
  }
  // Beginners stay a little higher on the heavy work.
  if (fitnessLevel.toLowerCase() === 'beginner') {
    const floor = kind === 'main' ? 5 : 8;
    low = Math.max(low, floor);
    high = Math.max(high, kind === 'main' ? 8 : 10);
  }
  const top = Math.max(lift.ceiling, lift.floor);
  const min = Math.min(Math.max(low, lift.floor), top);
  return [min, Math.max(min, Math.min(high, top))];
}

/** "Tone Up: 8 to 15 reps, short rests, extra glutes". Null when neither a goal nor a focus area shaped it. */
export function goalNote(workout: { goal?: string; focus?: string[]; style: string } | null | undefined): string | null {
  if (!workout) return null;
  const rule = goalRuleFor(workout.goal, workout.style);
  const extra = focusNote(workout.focus);
  if (!rule) return extra ? extra[0].toUpperCase() + extra.slice(1) : null;
  return `${workout.goal}: ${[rule.note, extra].filter(Boolean).join(', ')}`;
}

/** What picking this goal does: "8 to 15 reps, short rests, a cardio finish". */
export function goalEffect(goal: string): string {
  if (!isTrainingGoal(goal)) return '';
  const rule = RULES[goal];
  return [rule.note, rule.finishMinutes ? 'a cardio finish' : '', rule.powerFirst ? 'a jump or throw first' : ''].filter(Boolean).join(', ');
}

/** Is there a cardio block to show? The full one follows its switch; a goal's finish was already decided when the workout was built. */
export function showsCardio(workout: { cardio?: { goalFinish?: boolean }[] }, addCardio: boolean): boolean {
  return !!workout.cardio?.length && (addCardio || workout.cardio.some((c) => c.goalFinish));
}
