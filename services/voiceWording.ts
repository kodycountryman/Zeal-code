// What the voice says on a run and in a workout, and when a run callout is due.
// Pure (no React Native imports) so scripts/audit/voice-tests.js can run it.
import type { RunUnits } from '@/types/run';

const MILE = 1609.344;
const unitMeters = (units: RunUnits) => (units === 'metric' ? 1000 : MILE);
const unitWord = (units: RunUnits, count: number) => {
  const word = units === 'metric' ? 'kilometer' : 'mile';
  return count === 1 ? word : `${word}s`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "1 hour 2 minutes", "8 minutes 15 seconds". */
export function spokenDuration(totalSeconds: number): string {
  const total = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [
    hours ? plural(hours, 'hour') : '',
    minutes ? plural(minutes, 'minute') : '',
    seconds || (!hours && !minutes) ? plural(seconds, 'second') : '',
  ].filter(Boolean).join(' ');
}

/** "3.12 miles". Trailing zeros are dropped. */
export function spokenDistanceOf(meters: number, units: RunUnits): string {
  const count = Math.round((meters / unitMeters(units)) * 100) / 100;
  return `${count} ${unitWord(units, count)}`;
}

export function spokenPace(secondsPerMeter: number, units: RunUnits): string {
  return `${spokenDuration(secondsPerMeter * unitMeters(units))} per ${unitWord(units, 1)}`;
}

/** A quarter-unit mark: "a quarter mile", "2 and a half miles", "3 kilometers". */
export function spokenMark(quarters: number, units: RunUnits): string {
  const whole = Math.floor(quarters / 4);
  const part = quarters % 4;
  if (part === 0) return `${whole} ${unitWord(units, whole)}`;
  const single = units === 'metric' ? 'kilometer' : 'mile';
  if (whole === 0) return ['', `a quarter ${single}`, `half a ${single}`, `three quarters of a ${single}`][part];
  const tail = ['', 'a quarter', 'a half', 'three quarters'][part];
  return `${whole} and ${tail} ${unitWord(units, 2)}`;
}

// ─── Run callouts ────────────────────────────────────────────────────────

export interface RunCuePrefs {
  audioCueSplits: boolean;
  audioCueHalf: boolean;
  audioCueQuarter: boolean;
  audioCueEveryMinute: boolean;
  audioCueCurrentPace: boolean;
  audioCueRemaining: boolean;
}

/** What has already been passed, so each callout is made once. */
export interface RunCueState {
  quarters: number;
  minute: number;
}

export const NEW_RUN_CUE_STATE: RunCueState = { quarters: 0, minute: 0 };

/** Everything passed by this point counts as already said, for a run picked up partway. */
export function cueStateAt(meters: number, seconds: number, units: RunUnits): RunCueState {
  return { quarters: Math.floor(meters / (unitMeters(units) / 4)), minute: Math.floor(seconds / 60) };
}

export interface RunCueInput {
  meters: number;
  seconds: number;
  units: RunUnits;
  goalMeters: number | null;
  currentPaceSecondsPerMeter: number | null;
  /** The split just completed (a whole mile or kilometer), if one was. */
  split: { index: number; paceSecondsPerMeter: number } | null;
  prefs: RunCuePrefs;
}

/**
 * The callout due now, if any. One sentence group per moment: a mile beats a half
 * or quarter, and any distance mark beats the minute.
 */
export function runCallout(
  state: RunCueState,
  input: RunCueInput,
): { text: string | null; state: RunCueState } {
  const { meters, seconds, units, prefs, split } = input;
  const quarters = Math.floor(meters / (unitMeters(units) / 4));
  const minute = Math.floor(seconds / 60);
  const next: RunCueState = {
    quarters: Math.max(state.quarters, quarters),
    minute: Math.max(state.minute, minute),
  };

  const parts: string[] = [];
  if (split && prefs.audioCueSplits) {
    const word = units === 'metric' ? 'Kilometer' : 'Mile';
    parts.push(`${word} ${split.index}. Pace, ${spokenDuration(split.paceSecondsPerMeter * unitMeters(units))}.`);
  } else if (quarters > state.quarters && quarters > 0) {
    const part = quarters % 4;
    const wanted = prefs.audioCueQuarter || (prefs.audioCueHalf && part % 2 === 0);
    // With mile callouts on, a whole mile is the split's to announce.
    if (wanted && !(part === 0 && prefs.audioCueSplits)) {
      const mark = spokenMark(quarters, units);
      parts.push(`${mark.charAt(0).toUpperCase()}${mark.slice(1)}.`);
    }
  }
  if (parts.length === 0 && prefs.audioCueEveryMinute && minute > state.minute) {
    parts.push(`${plural(minute, 'minute')}. ${spokenDistanceOf(meters, units)}.`);
  }
  if (parts.length === 0) return { text: null, state: next };

  if (prefs.audioCueCurrentPace && input.currentPaceSecondsPerMeter) {
    parts.push(`Current pace, ${spokenPace(input.currentPaceSecondsPerMeter, units)}.`);
  }
  if (prefs.audioCueRemaining && input.goalMeters && input.goalMeters > meters) {
    parts.push(`${spokenDistanceOf(input.goalMeters - meters, units)} to go.`);
  }
  return { text: parts.join(' '), state: next };
}

export function runSummaryLine(meters: number, seconds: number, units: RunUnits): string {
  const pace = meters > 0 ? ` Average pace, ${spokenPace(seconds / meters, units)}.` : '';
  return `Run complete. ${spokenDistanceOf(meters, units)} in ${spokenDuration(seconds)}.${pace} Nice work.`;
}

// ─── Workout callouts ────────────────────────────────────────────────────

export interface ExerciseProgress {
  done: number;
  total: number;
  completed: boolean;
}

export type WorkoutProgress = Record<string, ExerciseProgress>;

const finished = (p: ExerciseProgress | undefined) => !!p && (p.completed || (p.total > 0 && p.done >= p.total));

/**
 * What changed between two looks at the workout. Several exercises changing at
 * once is a whole block being logged (or a restore), which stays quiet.
 */
export function workoutProgressCues(
  before: WorkoutProgress,
  after: WorkoutProgress,
  order: { id: string; name: string }[],
): { setDone: string | null; nextExercise: string | null } {
  const changed = Object.keys(after).filter(id => {
    const was = before[id];
    return after[id].done > (was?.done ?? 0) || (finished(after[id]) && !finished(was));
  });
  if (changed.length !== 1) return { setDone: null, nextExercise: null };

  const id = changed[0];
  const now = after[id];
  const gained = now.done - (before[id]?.done ?? 0);
  const setDone = gained === 1 ? `Set ${now.done} of ${now.total} done.` : null;

  let nextExercise: string | null = null;
  if (finished(now) && !finished(before[id])) {
    const at = order.findIndex(e => e.id === id);
    const rest = [...order.slice(at + 1), ...order.slice(0, Math.max(0, at))];
    const next = rest.find(e => !finished(after[e.id]));
    if (next) nextExercise = `Next up, ${next.name}.`;
  }
  return { setDone, nextExercise };
}

export function workoutSummaryLine(seconds: number, sets: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const work = sets > 0 ? `, ${plural(sets, 'set')}` : '';
  return `Workout complete. ${plural(minutes, 'minute')}${work}. Nice work.`;
}
