import { getStyleConfig, MUSCLE_CHIPS } from '@/services/workoutConfig';
import { SPLIT_TO_MUSCLES } from '@/services/engineConstants';

/**
 * The split setting is a whole split that moves on by itself ("Push / Pull / Legs"), never one day.
 * One day ("Pull") can still be picked in Change Workout, for today only.
 */
export const SPLIT_CYCLES: Record<string, string[]> = {
  'Push / Pull / Legs': ['Push', 'Pull', 'Legs'],
  'Upper / Lower': ['Upper', 'Lower'],
};
export const DEFAULT_SPLIT = 'Push / Pull / Legs';

const LIFTING = ['Push / Pull / Legs', 'Upper / Lower', 'Full Body'];
const CHOICES: Record<string, string[]> = {
  Strength: ['Auto', ...LIFTING],
  Bodybuilding: ['Auto', ...LIFTING],
  Hybrid: LIFTING,
  HIIT: ['Full Body', 'Upper / Lower', 'Core Blast'],
  'Low-Impact': ['Full Body', 'Upper / Lower', 'Seated Circuit'],
};

/** What the split setting offers for a style. Styles that pick a format (WOD, class type) keep their own list. */
export function splitChoices(style: string): string[] {
  return CHOICES[style] ?? getStyleConfig(style).slot_options;
}

const plain = (v: string) => v.trim().toLowerCase().replace(/ (day|hiit)$/, '');

/** The saved setting as one of the style's choices. Older saves hold one day ("Pull"), which becomes the split it belongs to. */
export function toSplitChoice(style: string, saved: string | undefined | null): string {
  const choices = splitChoices(style);
  const same = choices.find((c) => plain(c) === plain(saved ?? ''));
  if (same) return same;
  const cycle = /^(upper|lower)$/.test(plain(saved ?? '')) ? 'Upper / Lower' : DEFAULT_SPLIT;
  return choices.includes(cycle) ? cycle : choices[0];
}

/** The style's own option for a saved or generated split name ("Push Day" is "Push"). */
export function matchSlot(style: string, split: string | undefined): string | undefined {
  return split ? getStyleConfig(style).slot_options.find((o) => plain(o) === plain(split)) : undefined;
}

/** What today's workout can be changed to from its title: the style's own days or formats. Whole splits stay in Change Workout. */
export function todayChoices(style: string): string[] {
  return getStyleConfig(style).slot_options.filter((o) => o !== 'Auto' && !/ Split$/.test(o));
}

/** The whole splits a style can follow: "Push / Pull / Legs" is one pick, so is "Upper / Lower". */
export function mySplitChoices(style: string): string[] {
  const choices = splitChoices(style);
  return choices.includes('Upper / Lower') ? choices : [];
}

/** Today's single days under a whole split: its own days, and the one on screen. Auto and Full Body offer all. */
export function daysOf(style: string, mySplit: string, current: string | undefined): string[] {
  const all = todayChoices(style);
  const days = SPLIT_CYCLES[mySplit]?.map((d) => matchSlot(style, d)).filter((d): d is string => !!d);
  if (!days) return all;
  return all.filter((o) => days.includes(o) || o === current);
}

/** The muscles a day of the split trains, by the names Change Workout uses. A format trains whatever is picked. */
export function splitMuscles(style: string, split: string): string[] {
  const muscles = getStyleConfig(style).slot_is_format ? [] : (SPLIT_TO_MUSCLES[split] ?? []);
  return MUSCLE_CHIPS.filter((chip) => chip.enums.some((e) => muscles.includes(e))).map((chip) => chip.display);
}

/** True for a pick that is only about today: one day of a split. A format, or a seated session, is kept. */
export function isOneDayPick(style: string, split: string): boolean {
  return !getStyleConfig(style).slot_is_format && split !== 'Seated Circuit';
}

/** The parts of a finished workout the cycle reads. */
export interface CycleLog {
  date: string;
  startTime?: string;
  split?: string;
  workoutStyle?: string;
  muscleGroups?: string[];
  muscleSetCounts?: Record<string, number>;
}

type Day = 'push' | 'pull' | 'legs' | 'upper';

const DAY_OF: Record<string, Day> = {
  push: 'push', chest: 'push', shoulders: 'push',
  pull: 'pull', back: 'pull',
  legs: 'legs', leg: 'legs', lower: 'legs',
  upper: 'upper', arms: 'upper',
};
const MUSCLE_DAY: Record<string, 'push' | 'pull' | 'legs'> = {
  chest: 'push', shoulders: 'push', triceps: 'push',
  back: 'pull', lats: 'pull', biceps: 'pull',
  quads: 'legs', hamstrings: 'legs', glutes: 'legs', calves: 'legs',
};
const LIFTING_STYLE = /^(strength|bodybuilding|hybrid|low-impact)$/i;

/** Which day a finished workout was: by its split, or by its muscles when it was renamed or logged by hand. */
export function dayTrained(log: CycleLog): Day | null {
  const named = DAY_OF[plain(log.split ?? '')];
  if (named) return named;
  if (plain(log.split ?? '') === 'full body' || !LIFTING_STYLE.test(log.workoutStyle ?? '')) return null;

  const counts = Object.entries(log.muscleSetCounts ?? {}).filter(([, n]) => n > 0);
  const worked: [string, number][] = counts.length ? counts : (log.muscleGroups ?? []).map((m) => [m, 1]);
  const sets = { push: 0, pull: 0, legs: 0 };
  for (const [muscle, n] of worked) {
    const day = MUSCLE_DAY[muscle.toLowerCase()];
    if (day) sets[day] += n;
  }
  const total = sets.push + sets.pull + sets.legs;
  if (!total) return null;
  const top = (['push', 'pull', 'legs'] as const).find((d) => sets[d] / total >= 0.6);
  if (top) return top;
  return sets.legs / total <= 0.2 ? 'upper' : null;
}

/** Where a trained day sits in a cycle, or -1. An upper body day covers both Push and Pull, so Legs follows it. */
function placeIn(cycle: string[], day: Day): number {
  if (cycle.includes('Push')) return cycle.indexOf(day === 'push' ? 'Push' : day === 'legs' ? 'Legs' : 'Pull');
  return cycle.indexOf(day === 'legs' ? 'Lower' : 'Upper');
}

function newer(a: CycleLog, b: CycleLog): boolean {
  if (a.date !== b.date) return a.date > b.date;
  return !!a.startTime && !!b.startTime && a.startTime > b.startTime;
}

/** The day after the last one trained. Days off don't move it: a skipped Legs day waits. */
export function nextInCycle(cycle: string[], history: CycleLog[]): string {
  let last: CycleLog | null = null;
  let place = -1;
  for (const log of history) {
    const day = dayTrained(log);
    if (!day || (last && !newer(log, last))) continue;
    last = log;
    place = placeIn(cycle, day);
  }
  return cycle[(place + 1) % cycle.length];
}
