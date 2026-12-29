// The Lift, Run or Both pick and the few answers that go with it. Pure (no React Native imports) so
// scripts/audit/sides-tests.js can run it.
import { RUNNING_GOAL_KEYS, RUNS_NOW, SIDES, type RunningGoal, type RunsNow, type Side } from '@/constants/sides';

/** Saved with the profile, on this phone and in the account's settings. */
export interface SidesProfile {
  /** Null until they have picked: everyone who was here before the question. It reads as Both. */
  pick: Side | null;
  runningGoal: RunningGoal | null;
  runsNow: RunsNow | null;
  /** Signed up as a runner, so nobody asked where they train. Asked the first time they start a workout. */
  askGym: boolean;
  /** The one-time question on Home was closed without a pick. */
  asked: boolean;
}

export const NO_SIDES: SidesProfile = { pick: null, runningGoal: null, runsNow: null, askGym: false, asked: false };

const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null => (list.includes(value as T) ? (value as T) : null);

/** Anything stored, made safe. */
export function readSides(raw: unknown): SidesProfile {
  if (!raw || typeof raw !== 'object') return NO_SIDES;
  const r = raw as Record<string, unknown>;
  return {
    pick: oneOf(SIDES, r.pick),
    runningGoal: oneOf(RUNNING_GOAL_KEYS, r.runningGoal),
    runsNow: oneOf(RUNS_NOW, r.runsNow),
    askGym: r.askGym === true,
    asked: r.asked === true,
  };
}

/** Whether starting a workout first asks where they train: never once they own any equipment, or for a plan, which brings its own. */
export const gymStillToAsk = (sides: SidesProfile, ownsAny: boolean, fromPlan: boolean): boolean => sides.askGym && !ownsAny && !fromPlan;

/** What Home shows. No pick yet means Both. */
export const sideShown = (sides: SidesProfile): Side => sides.pick ?? 'both';

/**
 * People who were here before the question and have never run keep the small "Start a run" line. The run turns full
 * size with their first run or run plan, or when they pick Both themselves.
 */
export const runStaysSmall = (sides: SidesProfile, everRan: boolean, hasRunPlan: boolean): boolean =>
  sides.pick === null && !everRan && !hasRunPlan;

/** Starting a plan for the side that isn't picked moves the switch to Both. Null when nothing changes. */
export function pickAfterPlan(pick: Side | null, planMode: 'strength' | 'run' | 'hybrid' | undefined): Side | null {
  if (pick === null || pick === 'both') return null;
  const mode = planMode ?? 'strength';
  if (mode === 'hybrid') return 'both';
  return (mode === 'run') === (pick === 'run') ? null : 'both';
}
