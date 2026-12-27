// How often each exercise should show up: Never, Normal, More or Favorite. Everything that picks an exercise asks
// here, so "Never" means everywhere. The stored words are older than the labels ('liked' is More, 'disliked' is Never).
// Pure (no React Native imports) so scripts/audit can run it.
import { getZealExerciseDatabase } from '../mocks/exerciseDatabase';

export type ExercisePreference = 'favorite' | 'liked' | 'neutral' | 'disliked';
export type ExercisePrefs = Record<string, ExercisePreference>;

/** The four choices, in the order the control shows them. */
export const PREF_CHOICES: { key: ExercisePreference; label: string; note: string }[] = [
  { key: 'disliked', label: 'Never', note: 'Never shows up, not even as a swap.' },
  { key: 'neutral', label: 'Normal', note: 'Shows up when it fits the day.' },
  { key: 'liked', label: 'More', note: 'Picked more often than similar moves.' },
  { key: 'favorite', label: 'Favorite', note: 'In whenever the day and your style fit it.' },
];
export const prefLabel = (pref: ExercisePreference) => PREF_CHOICES.find((c) => c.key === pref)!.label;

/** More and Favorite are Pro; turning a move off (or back to Normal) is for everyone. */
export const needsPro = (pref: ExercisePreference) => pref === 'liked' || pref === 'favorite';

/** Every profile used to start with these switched off without asking. They go back to Normal once. */
export const OLD_DEFAULT_DISLIKES: readonly string[] = [
  'copenhagen_plank', 'bird_dog', 'dead_bug', 'hollow_body_hold', 'side_plank', 'pallof_press', 'cable_woodchop',
  'curtsy_lunge', 'wall_sit', 'landmine_press', 'cable_pull_through', 'resistance_band_pull_apart', 'cable_kickback',
  'tricep_kickback', 'diamond_push_up', 'mountain_climber',
];

export function withoutOldDefaultDislikes(prefs: ExercisePrefs): ExercisePrefs {
  const next = { ...prefs };
  for (const id of OLD_DEFAULT_DISLIKES) if (next[id] === 'disliked') next[id] = 'neutral';
  return next;
}

/** "Reset all": every saved choice back to Normal. The keys stay, so the cloud copy is overwritten too. */
export const allNormal = (prefs: ExercisePrefs): ExercisePrefs =>
  Object.fromEntries(Object.keys(prefs).map((id) => [id, 'neutral' as const]));

// ── Never, everywhere ──

let provider: (() => ExercisePrefs) | null = null;
/** The app registers the live choices; builders that aren't handed them read them here. */
export function registerExercisePrefs(fn: (() => ExercisePrefs) | null): void {
  provider = fn;
}
const current = (): ExercisePrefs => provider?.() ?? {};

export const isNever = (id: string, prefs: ExercisePrefs = current()): boolean => prefs[id] === 'disliked';

function neverNames(prefs: ExercisePrefs): string[] {
  const off = new Set(Object.keys(prefs).filter((id) => prefs[id] === 'disliked'));
  if (off.size === 0) return [];
  return getZealExerciseDatabase().filter((e) => off.has(e.id)).map((e) => e.name.toLowerCase());
}

/** For lists that only hold names (general warm-up and recovery moves). */
export const isNeverName = (name: string, prefs: ExercisePrefs = current()): boolean =>
  neverNames(prefs).includes(name.toLowerCase());

/** Cardio is picked by machine ("Assault Bike"), which the list calls "Assault Bike Intervals". */
export const isNeverCardio = (option: string, prefs: ExercisePrefs = current()): boolean =>
  neverNames(prefs).some((name) => name.includes(option.toLowerCase()));

// ── Favorites take turns ──

/** Favorites fill up to about half of a workout. */
export const favoriteSlots = (exercisesInWorkout: number): number => Math.max(1, Math.ceil(exercisesInWorkout / 2));

/** The favorites whose turn it is: never done first, then the longest since. */
export function favoritesInTurn(favorites: readonly string[], lastDone: ReadonlyMap<string, string>, slots: number, rng: () => number): string[] {
  return favorites
    .map((id) => ({ id, when: lastDone.get(id) ?? '', tie: rng() }))
    .sort((a, b) => a.when.localeCompare(b.when) || a.tie - b.tie)
    .slice(0, slots)
    .map((f) => f.id);
}

/**
 * Moves the wanted items into the first `window` places by swapping each with an unwanted one there, preferring one
 * of the same group. The first `keep` items never move.
 */
export function bringForward<T>(list: readonly T[], wanted: (item: T) => boolean, keep: number, window: number, group: (item: T) => string): T[] {
  const out = [...list];
  for (let from = window; from < out.length; from += 1) {
    if (!wanted(out[from])) continue;
    const open: number[] = [];
    for (let i = Math.min(window, out.length) - 1; i >= keep; i -= 1) if (!wanted(out[i])) open.push(i);
    const to = open.find((i) => group(out[i]) === group(out[from])) ?? open[0];
    if (to === undefined) break;
    [out[to], out[from]] = [out[from], out[to]];
  }
  return out;
}
