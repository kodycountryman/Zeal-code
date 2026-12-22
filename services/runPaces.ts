// Training paces for custom run plans. Pure (no React Native imports) so
// scripts/audit/plan-engine-check.js can run it.
//
// Everything is read off one number: the pace you could race a 5K at today. That comes from, in
// order: a recent run you gave us, your goal, or your level. The goal itself only sets race pace,
// so an ambitious goal never makes easy days hard.
import type { ExperienceLevel, RunType } from '@/services/planConstants';

const FIVE_K_MILES = 3.107;
/** How much a pace slows as the distance grows (Riegel): each doubling costs about 4%. */
const FADE = 0.06;

/** Today's 5K pace (sec/mile) when all we know is the level: about 31, 25 and 20 minutes. */
const LEVEL_5K_PACE: Record<ExperienceLevel, number> = { beginner: 600, intermediate: 480, advanced: 390 };

export interface RecentRun {
  miles: number;
  seconds: number;
}

export interface PaceInput {
  level: ExperienceLevel;
  /** null for plans that don't end in a race. */
  raceMiles: number | null;
  /** The pace the goal time needs, sec/mile. */
  goalPace?: number;
  recentRun?: RecentRun;
}

export interface PaceRange {
  min: number;
  max: number;
}

export type PaceTable = Record<'easy' | 'long' | 'recovery' | 'tempo' | 'threshold' | 'interval', PaceRange> & { race: number };

/** The pace that matches `pace` over `fromMiles` when racing `toMiles` instead. */
export function equivalentPace(pace: number, fromMiles: number, toMiles: number): number {
  return pace * Math.pow(toMiles / fromMiles, FADE);
}

/** What a recent run says you could race this distance in, in seconds. */
export function predictRaceSeconds(recent: RecentRun, raceMiles: number): number {
  return Math.round(equivalentPace(recent.seconds / recent.miles, recent.miles, raceMiles) * raceMiles);
}

/** Shares of 5K pace. Easy running is slow on purpose. */
const SHARE_OF_5K: Record<keyof Omit<PaceTable, 'race'>, [number, number]> = {
  interval: [0.98, 1.02],
  threshold: [1.05, 1.07],
  // About the pace you could hold for an hour: a little quicker than a half marathon.
  tempo: [1.06, 1.1],
  easy: [1.25, 1.4],
  long: [1.27, 1.42],
  recovery: [1.38, 1.52],
};

const to5 = (n: number) => Math.round(n / 5) * 5;

export function paceTable({ level, raceMiles, goalPace, recentRun }: PaceInput): PaceTable {
  const goal = goalPace && goalPace > 0 ? goalPace : undefined;
  const recent = recentRun && recentRun.miles > 0 && recentRun.seconds > 0 ? recentRun : undefined;
  const fiveK = recent ? equivalentPace(recent.seconds / recent.miles, recent.miles, FIVE_K_MILES)
    : goal ? equivalentPace(goal, raceMiles ?? FIVE_K_MILES, FIVE_K_MILES)
      : LEVEL_5K_PACE[level];
  const range = (key: keyof typeof SHARE_OF_5K): PaceRange => ({ min: to5(fiveK * SHARE_OF_5K[key][0]), max: to5(fiveK * SHARE_OF_5K[key][1]) });
  return {
    interval: range('interval'),
    threshold: range('threshold'),
    tempo: range('tempo'),
    easy: range('easy'),
    long: range('long'),
    recovery: range('recovery'),
    race: Math.round(goal ?? equivalentPace(fiveK, FIVE_K_MILES, raceMiles ?? 6.2)),
  };
}

export function paceFor(type: RunType, table: PaceTable): PaceRange {
  switch (type) {
    case 'recovery': return table.recovery;
    case 'tempo': return table.tempo;
    case 'threshold': return table.threshold;
    case 'interval': return table.interval;
    case 'long_run': return table.long;
    case 'race': return { min: table.race, max: table.race };
    case 'race_pace': return { min: table.race - 5, max: table.race + 5 };
    case 'fartlek': return { min: table.threshold.min, max: table.easy.max };
    case 'hill_repeats': return { min: table.interval.min, max: table.tempo.max };
    case 'progression': return { min: table.tempo.min, max: table.easy.max };
    default: return table.easy;
  }
}

export const formatPace = (secPerMile: number): string => {
  const total = Math.round(secPerMile);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}/mi`;
};

/** Paces outside this are typing mistakes, sec/mile. */
const SENSIBLE_PACE = { min: 200, max: 1800 };

/** "1:45:00" or "25:00" over a distance, in seconds. "1:45" for a half is read as 1 h 45. Null when it isn't a time. */
export function parseRaceTime(input: string, miles: number): number | null {
  const parts = input.trim().split(':');
  if ((parts.length !== 2 && parts.length !== 3) || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n > 59)) return null;
  const typed = nums.reduce((total, n) => total * 60 + n, 0);
  const seconds = parts.length === 2 && typed / miles < SENSIBLE_PACE.min ? typed * 60 : typed;
  const pace = seconds / miles;
  return pace >= SENSIBLE_PACE.min && pace <= SENSIBLE_PACE.max ? seconds : null;
}

export function formatRaceTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(Math.round(seconds % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
