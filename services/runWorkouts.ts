// What each run of a custom plan is: which kind of run a week holds, how the hard ones build, and
// how the day reads. Used by run plans, hybrid plans and race plans alike. Pure (no React Native
// imports) so scripts/audit/plan-engine-check.js can run it.
import type { ExperienceLevel, RunPlanConfig, RunType } from '@/services/planConstants';
import type { DayPrescription } from '@/services/planEngine';
import { isHardRun } from '@/services/runMileage';
import { formatPace, paceFor, type PaceTable } from '@/services/runPaces';

const METERS_PER_MILE = 1609.344;

export interface RunWeekPlace {
  isRecovery: boolean;
  isTaper: boolean;
  isRace: boolean;
  /** How many hard weeks came before this one. */
  hardIndex: number;
  /** 0 in the first hard week, 1 in the last. */
  progress: number;
}

/** Where each week sits in the build. */
export function runWeekPlaces(phases: { is_deload: boolean; phase: string }[], hasRace: boolean): RunWeekPlace[] {
  const recovery = phases.map((p) => p.is_deload || p.phase === 'deload');
  const taper = phases.map((p, i) => p.phase === 'taper' || (hasRace && i === phases.length - 1));
  const hardWeeks = phases.filter((_, i) => !recovery[i] && !taper[i]).length;
  let done = 0;
  return phases.map((_, i) => {
    const hardIndex = done;
    if (!recovery[i] && !taper[i]) done += 1;
    return {
      isRecovery: recovery[i] && !taper[i],
      isTaper: taper[i],
      isRace: hasRace && i === phases.length - 1,
      hardIndex,
      progress: hardWeeks <= 1 ? 1 : Math.min(1, hardIndex / (hardWeeks - 1)),
    };
  });
}

/**
 * The run types of a week as it will be run: recovery weeks are all easy, and race week is easy
 * apart from the race. With one hard run a week, speed and tempo take turns; in the second half of
 * a 10K, half or marathon plan, every other week's tempo is run at race pace.
 */
export function runTypesForWeek(planned: RunType[], place: RunWeekPlace, cfg: RunPlanConfig): RunType[] {
  const lastIdx = planned.lastIndexOf('long_run');
  const oneHard = planned.filter(isHardRun).length === 1;
  const swapWeek = place.hardIndex % 2 === 1;
  const racePace = cfg.raceDistanceMiles !== null && cfg.id !== 'run_5k' && place.progress >= 0.5 && swapWeek && !place.isRace;
  return planned.map((type, i) => {
    if (place.isRace && i === lastIdx) return 'race';
    if (place.isRecovery && isHardRun(type)) return 'easy';
    // Nothing hard in the run before the race.
    if (place.isRace && i === lastIdx - 1 && isHardRun(type)) return 'easy';
    const turn = oneHard && swapWeek && (type === 'interval' || type === 'hill_repeats') ? 'tempo' : type;
    return turn === 'tempo' && racePace ? 'race_pace' : turn;
  });
}

/** Repeats get longer as the plan goes on. */
const REPEAT_METERS: Partial<Record<RunPlanConfig['id'], number[]>> = {
  run_5k: [400, 600, 800, 1000],
  run_10k: [400, 800, 1000, 1200],
  run_half_marathon: [600, 800, 1000, 1200],
  run_marathon: [800, 1000, 1200],
};
/** Fast running in one session, first hard week to last. */
const FAST_METERS: Record<ExperienceLevel, [number, number]> = { beginner: [1600, 3200], intermediate: [2400, 4800], advanced: [3200, 6000] };
/** Hill or fartlek repeats, first hard week to last. */
const SHORT_REPEATS: Record<ExperienceLevel, [number, number]> = { beginner: [5, 8], intermediate: [6, 10], advanced: [8, 12] };
/** Share of the day's distance that can be fast, first hard week to last. The rest is jogging. */
const FAST_SHARE: [number, number] = [0.3, 0.45];
const TAPER_SHARE = 0.6;
/** Longest sensible stretch at each effort, in minutes. */
const HOLD_MINUTES: Partial<Record<RunType, number>> = { tempo: 40, threshold: 30 };

const between = ([from, to]: [number, number], progress: number) => from + (to - from) * progress;
const halfMile = (n: number) => Math.round(n * 2) / 2;

function intervalSet(p: RunDayInput): { reps: number; meters: number } {
  const options = REPEAT_METERS[p.cfg.id] ?? [400, 600, 800];
  const room = Math.max(1200, p.miles * METERS_PER_MILE * between(FAST_SHARE, p.place.progress));
  const fast = Math.min(room, between(FAST_METERS[p.level], p.place.progress) * (p.place.isTaper ? TAPER_SHARE : 1));
  let pick = Math.min(options.length - 1, Math.floor(p.place.progress * options.length));
  // Fewer than three repeats isn't a session: use shorter ones.
  while (pick > 0 && fast / options[pick] < 3) pick -= 1;
  return { meters: options[pick], reps: Math.max(3, Math.min(12, Math.round(fast / options[pick]))) };
}

export interface RunDayInput {
  type: RunType;
  miles: number;
  paces: PaceTable;
  cfg: RunPlanConfig;
  level: ExperienceLevel;
  place: RunWeekPlace;
  /** Set when race pace comes from a goal time. */
  hasGoal: boolean;
}

type RunDayFields = Required<Pick<DayPrescription, 'run_type' | 'target_distance_miles' | 'target_pace_min_sec_per_mile' | 'target_pace_max_sec_per_mile' | 'run_description' | 'target_duration'>>
  & Pick<DayPrescription, 'intervals'>;

/** Distance, pace, time and wording for one run. */
export function runDay(p: RunDayInput): RunDayFields {
  const { type, miles, paces, cfg, level, place } = p;
  const pace = paceFor(type, paces);
  const middle = Math.round((pace.min + pace.max) / 2);
  const easy = (paces.easy.min + paces.easy.max) / 2;
  const dist = Number.isInteger(miles) && miles >= 10 ? `${miles} mi` : `${miles.toFixed(1)} mi`;
  const jog = miles < 3 ? 6 : miles < 3.5 ? 8 : 10;
  const base = {
    run_type: type,
    target_distance_miles: miles,
    target_pace_min_sec_per_mile: pace.min,
    target_pace_max_sec_per_mile: pace.max,
  };
  /** The hard part at its pace, everything around it easy. */
  const minutes = (hardMiles: number, hardPace: number, standingSeconds = 0) =>
    Math.round((hardMiles * hardPace + Math.max(0, miles - hardMiles) * easy + standingSeconds) / 60);

  if (type === 'interval') {
    const { reps, meters } = intervalSet(p);
    // Late in a 5K plan with a goal, the repeats are run at goal pace.
    const atGoal = cfg.id === 'run_5k' && p.hasGoal && place.progress >= 0.5;
    const target = atGoal ? paces.race : middle;
    const recovery = Math.max(60, Math.min(180, Math.round(((meters / METERS_PER_MILE) * target * 0.75) / 15) * 15));
    const label = `${reps} × ${meters}m @ ${formatPace(target)}`;
    return {
      ...base,
      ...(atGoal ? { target_pace_min_sec_per_mile: target - 5, target_pace_max_sec_per_mile: target + 5 } : {}),
      run_description: `${dist} with ${reps} × ${meters}m${atGoal ? ' at goal pace' : ''} @ ${formatPace(target)}`,
      target_duration: minutes((reps * meters) / METERS_PER_MILE, target),
      intervals: {
        warmup_minutes: jog, cooldown_minutes: jog,
        repeats: [{ work_distance_meters: meters, recovery_seconds: recovery, count: reps, target_pace_sec_per_mile: target, description: `${label}, ${recovery} sec recovery` }],
      },
    };
  }

  if (type === 'hill_repeats' || type === 'fartlek') {
    const count = Math.round(between(SHORT_REPEATS[level], place.progress) * (place.isTaper ? TAPER_SHARE : 1));
    const hills = type === 'hill_repeats';
    return {
      ...base,
      run_description: hills ? `${dist} with ${count} × 60 sec uphill` : `${dist} with ${count} × 1 min fast`,
      target_duration: minutes(miles * 0.25, middle),
      intervals: {
        warmup_minutes: jog, cooldown_minutes: jog,
        repeats: [{
          work_seconds: 60, recovery_seconds: hills ? 90 : 60, count,
          description: hills ? `${count} × 60 sec uphill, jog down to recover` : `${count} × 1 min fast, 1 min easy`,
        }],
      },
    };
  }

  if (type === 'tempo' || type === 'threshold' || type === 'race_pace') {
    const room = miles >= 4 ? miles - 2 : miles / 2;
    const cap = ((HOLD_MINUTES[type] ?? Infinity) * 60) / middle;
    const hold = Math.max(1, halfMile(Math.min(room, cap) * (place.isTaper ? TAPER_SHARE : 1)));
    const name = type === 'race_pace' ? 'at race pace' : type;
    return { ...base, run_description: `${dist} with ${hold.toFixed(1)} mi ${name} @ ${formatPace(middle)}`, target_duration: minutes(hold, middle) };
  }

  const words: Partial<Record<RunType, string>> = {
    recovery: `recovery @ ${formatPace(middle)}`,
    long_run: `long run @ ${formatPace(middle)}`,
    progression: `progression @ ${formatPace(middle)}`,
    race: `race day${p.hasGoal ? ` @ ${formatPace(paces.race)}` : ''}`,
  };
  return { ...base, run_description: `${dist} ${words[type] ?? `easy @ ${formatPace(middle)}`}`, target_duration: minutes(miles, middle) };
}

const RUN_LABELS: Record<RunType, string> = {
  easy: 'Easy Run', recovery: 'Recovery Run', tempo: 'Tempo', threshold: 'Threshold', interval: 'Intervals', long_run: 'Long Run',
  race_pace: 'Race Pace', fartlek: 'Fartlek', hill_repeats: 'Hill Repeats', progression: 'Progression', race: 'Race Day',
};
export const runLabel = (type: RunType): string => RUN_LABELS[type];
