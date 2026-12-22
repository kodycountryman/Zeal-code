// Weekly mileage for custom run and hybrid plans: how far the week goes, how long the long run
// is, and how the rest is shared out. Pure (no React Native imports) so
// scripts/audit/plan-engine-check.js can run it.
//
// The rules:
//   - The long run and the week grow by at most 10% from one normal week to the next.
//   - Recovery weeks cut the week and the long run, then building carries on where it left off.
//   - The biggest long run is at least two weeks before a race; the miles then come down.
//   - No other run is longer than the long run, however few days there are.
import type { ExperienceLevel, PhaseWeek, RunPlanConfig, RunType } from '@/services/planConstants';

const MAX_WEEKLY_GROWTH = 1.1;
const RECOVERY_WEEK = 0.8;
const RECOVERY_LONG = 0.75;
/** Share of the peak week and peak long run, by weeks left before race week. */
const TAPER: Record<number, { week: number; long: number }> = {
  1: { week: 0.55, long: 0.5 },
  2: { week: 0.75, long: 0.65 },
};
/** Miles run around the race itself, as a share of the peak week. */
const RACE_WEEK = 0.4;
/** With no taper week before race week, the last hard week eases off instead. */
const LAST_BUILD_EASE = { week: 0.85, long: 0.8 };
/** Other runs stay a little shorter than the long run. */
const OTHER_RUN_MAX = 0.8;

const HARD_RUNS = new Set<RunType>(['tempo', 'threshold', 'interval', 'fartlek', 'hill_repeats', 'progression', 'race_pace']);
/** How the miles outside the long run are shared: a recovery run is short, an easy run is not. */
const SHARE: Partial<Record<RunType, number>> = { recovery: 0.7, tempo: 0.9, threshold: 0.95, interval: 0.85, fartlek: 0.9, hill_repeats: 0.8, progression: 0.95 };

const half = (n: number) => Math.round(n * 2) / 2;
const halfDown = (n: number) => Math.floor(n * 2 + 1e-6) / 2;

export const isHardRun = (type: RunType) => HARD_RUNS.has(type);

export interface RunWeekMiles {
  /** Everything except a race. */
  total: number;
  long: number;
}

/** One entry per plan week. */
export function runWeekMiles(p: {
  phases: PhaseWeek[];
  cfg: RunPlanConfig;
  level: ExperienceLevel;
  runDays: number;
  startingWeeklyMiles?: number;
}): RunWeekMiles[] {
  const { phases, cfg, level, runDays } = p;
  const hasRace = cfg.raceDistanceMiles !== null;
  // The mileage tables are written for four or more runs a week.
  const dayScale = Math.min(1, runDays / 4);
  const start = (p.startingWeeklyMiles ?? cfg.startingWeeklyMilesByLevel[level] * dayScale);
  const peak = Math.max(start, cfg.peakWeeklyMilesByLevel[level] * dayScale);

  const longShare = runDays <= 1 ? 1 : runDays === 2 ? 0.6 : cfg.id === 'run_marathon' || runDays === 3 ? 0.5 : 0.45;
  const longPeak = Math.min(Math.max(cfg.longRunPeakMiles, peak * 0.28), Math.max(3, peak * longShare));
  const longStart = Math.min(longPeak, Math.max(3, Math.min(longPeak * 0.6, start * longShare)));

  const last = phases.length - 1;
  const isRecovery = (i: number) => phases[i].is_deload || phases[i].phase === 'deload';
  const isTaper = (i: number) => phases[i].phase === 'taper' || (hasRace && i === last);
  const hard = phases.map((_, i) => i).filter((i) => !isRecovery(i) && !isTaper(i));
  const lastHard = hard[hard.length - 1];
  const taperOnlyRaceWeek = hasRace && lastHard === last - 1 && hard.length > 2;
  // The peak is the last full week, so a week that eases into the race isn't one of the steps.
  const steps = Math.max(1, hard.length - 1 - (taperOnlyRaceWeek ? 1 : 0));
  const growth = Math.min(MAX_WEEKLY_GROWTH, Math.pow(peak / start, 1 / steps));
  const longGrowth = Math.min(MAX_WEEKLY_GROWTH, Math.pow(longPeak / longStart, 1 / steps));

  const out: RunWeekMiles[] = [];
  let week = start;
  let long = longStart;
  let step = -1;
  let lastLong = 0;
  phases.forEach((_, i) => {
    // Easier weeks are cut from the long run last done, not the one still to come.
    const done = lastLong || long;
    if (hasRace && i === last) {
      out.push({ total: week * RACE_WEEK, long: Math.min(3, done * 0.4) });
    } else if (isTaper(i)) {
      // An event that isn't a run still tapers, down to its last week.
      const cut = TAPER[Math.max(1, Math.min(2, last - i))];
      out.push({ total: week * cut.week, long: Math.max(3, half(done * cut.long)) });
    } else if (isRecovery(i)) {
      out.push({ total: week * RECOVERY_WEEK, long: Math.max(2, half(done * RECOVERY_LONG)) });
    } else {
      step += 1;
      if (i === lastHard && taperOnlyRaceWeek) {
        out.push({ total: week * LAST_BUILD_EASE.week, long: Math.max(3, half(done * LAST_BUILD_EASE.long)) });
        return;
      }
      week = start * Math.pow(growth, step);
      long = longStart * Math.pow(longGrowth, step);
      // Rounding to half miles must not turn a 10% step into a bigger one.
      lastLong = lastLong ? Math.min(halfDown(long), Math.max(halfDown(lastLong * MAX_WEEKLY_GROWTH), lastLong + 0.5)) : halfDown(long);
      out.push({ total: week, long: lastLong });
    }
  });
  return out;
}

/** The distance of each run in a week, in the order given. */
export function shareRunMiles(types: RunType[], miles: RunWeekMiles, raceMiles: number | null): number[] {
  const hasLong = types.includes('long_run');
  const others = types.filter((t) => t !== 'long_run' && t !== 'race');
  const pool = Math.max(0, miles.total - (hasLong ? miles.long : 0));
  const weight = others.reduce((n, t) => n + (SHARE[t] ?? 1), 0) || 1;
  // Around a race: short runs, about 60% of the longest run at most, and never over 5 miles.
  const longest = types.includes('race') ? miles.long * 1.6 : miles.long * OTHER_RUN_MAX;
  return types.map((t) => {
    if (t === 'race') return raceMiles ?? miles.long;
    if (t === 'long_run') return miles.long;
    // A hard run needs room for its warm-up and cool-down.
    const floor = isHardRun(t) && !types.includes('race') ? 3 : 2;
    return Math.max(floor, half(Math.min(longest, (pool * (SHARE[t] ?? 1)) / weight)));
  });
}
