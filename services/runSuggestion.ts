// The run Home suggests when no plan gives one. It goes by the runs already logged, and a run plan always wins.
// Pure (no React Native imports) so scripts/audit/sides-tests.js can run it.
//
// Times come from the person's own recent pace, never from services/runPaces: that reads a recent run as a race
// effort, so an easy 5K would turn into easy days that are far too slow, or a hard one into days that are too fast.
import type { RunningGoal, RunsNow } from '@/constants/sides';
import type { ExperienceLevel } from '@/services/planConstants';
import { METERS_PER_KM, METERS_PER_MILE, type RunUnits, type RunWalkSettings } from '@/types/run';
import { paceRuns } from '@/services/runWalk';

export type SuggestedKind = 'run_walk' | 'easy' | 'long_run' | 'tempo';

/** The parts of a logged run this looks at. */
export interface PastRun {
  date: string;
  distanceMeters: number;
  durationSeconds: number;
  runType?: string;
  intervalSplits?: { name: string }[];
}

export interface SuggestionInput {
  /** YYYY-MM-DD. The run is for this day; nothing has been run on it yet. */
  today: string;
  runs: PastRun[];
  level: ExperienceLevel;
  goal: RunningGoal | null;
  /** The sign-up answer. Only used while there is no history. */
  runsNow: RunsNow | null;
  units: RunUnits;
  /** Today's workout trains legs, so the run stays easy. */
  legDay?: boolean;
}

export interface SuggestedRun {
  kind: SuggestedKind;
  title: string;
  /** Distance and pace are 0 for a run and walk: it goes by the clock. */
  meters: number;
  paceSecondsPerMeter: number;
  minutes: number;
  /** Set for a run and walk. */
  walk: RunWalkSettings | null;
}

export type RunAdvice =
  | { rest: false; run: SuggestedRun; why: Why }
  | { rest: true; next: SuggestedRun; why: Why };

export interface Why {
  lastRun: { date: string; meters: number } | null;
  /** Null until there is a run in the last four weeks to go by. */
  usualMeters: number | null;
}

/** How a day's suggestion was changed on its sheet. */
export type RunSize = 'usual' | 'shorter' | 'longer' | 'none';

const DAY = 86400000;
const dayNumber = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
export function dayAfter(date: string): string {
  return new Date((dayNumber(date) + 1) * DAY).toISOString().slice(0, 10);
}

const perUnit = (units: RunUnits) => (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
/** First runs, in the runner's own unit: 2 and 3 miles, or 3 and 5 km. */
const START = { imperial: { short: 2, long: 3 }, metric: { short: 3, long: 5 } };
/** An easy mile with nothing logged yet: 13:15, 10:35 and 8:35. */
const EASY_PACE: Record<ExperienceLevel, number> = { beginner: 795 / METERS_PER_MILE, intermediate: 635 / METERS_PER_MILE, advanced: 515 / METERS_PER_MILE };
/** Paces outside this are a forgotten Stop button or a car, seconds per meter. */
const REAL_PACE = { min: 200 / METERS_PER_MILE, max: 1800 / METERS_PER_MILE };
const SHORTEST_RUN_METERS = 400;

const WALK_ROUNDS = 8;
/** A new runner's first runs, then the same time with more running in it. */
const WALK_STAGES = [{ until: 6, run: 60, walk: 120 }, { until: 12, run: 120, walk: 60 }];

const half = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);
const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const TITLE: Record<SuggestedKind, string> = { run_walk: 'Run and Walk', easy: 'Easy Run', long_run: 'Long Run', tempo: 'Tempo' };

function byDistance(kind: SuggestedKind, amount: number, pace: number, units: RunUnits): SuggestedRun {
  const meters = amount * perUnit(units);
  return { kind, title: TITLE[kind], meters, paceSecondsPerMeter: pace, minutes: Math.max(1, Math.round((meters * pace) / 60)), walk: null };
}

export function walkRun(run: number, walk: number, rounds: number): SuggestedRun {
  return {
    kind: 'run_walk', title: TITLE.run_walk, meters: 0, paceSecondsPerMeter: 0, minutes: Math.round(((run + walk) * rounds) / 60),
    walk: { run: { measure: 'time', seconds: run, meters: 400 }, walk: { measure: 'time', seconds: walk, meters: 400 }, rounds },
  };
}

const wasRunWalk = (r: PastRun) => !!r.intervalSplits?.some((s) => s.name === 'Walk');

/** What to do with no recent running to go by. */
function startingPoint({ level, runsNow, units }: SuggestionInput, isNew: boolean): SuggestedRun {
  // The sign-up answer describes that day, not a comeback months later.
  const now = isNew ? runsNow : null;
  if (now === 'none' || (now === null && level === 'beginner')) return walkRun(WALK_STAGES[0].run, WALK_STAGES[0].walk, WALK_ROUNDS);
  const far = now ? now === 'often' : !isNew && level === 'advanced';
  return byDistance('easy', far ? START[units].long : START[units].short, EASY_PACE[level], units);
}

/** The run for a day nobody has run on yet, or a rest day with the run after it. */
export function suggestRun(input: SuggestionInput): RunAdvice {
  const { today, level, goal, units, legDay } = input;
  const past = paceRuns(input.runs)
    .filter((r) => r.date < today && r.distanceMeters >= SHORTEST_RUN_METERS && r.durationSeconds > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const last = past[0];
  const ago = (r: PastRun) => daysBetween(r.date, today);
  const month = past.filter((r) => ago(r) <= 28);
  const unit = perUnit(units);
  const why: Why = {
    lastRun: last ? { date: last.date, meters: last.distanceMeters } : null,
    usualMeters: month.length ? median(month.map((r) => r.distanceMeters)) : null,
  };
  const go = (run: SuggestedRun): RunAdvice => ({ rest: false, run, why });

  if (!last) return go(startingPoint(input, true));
  if (month.length === 0) return go(startingPoint(input, false));

  const ranOn = (days: number) => past.some((r) => ago(r) === days);
  if (ranOn(1) && (level === 'beginner' || ranOn(2))) {
    const next = suggestRun({ ...input, today: dayAfter(today), legDay: false });
    return { rest: true, next: next.rest ? next.next : next.run, why };
  }

  // Still learning: run and walk until every stage has been done, or until they run one straight through.
  if (month.every(wasRunWalk)) {
    const stage = WALK_STAGES.find((s) => past.length < s.until);
    if (stage) return go(walkRun(stage.run, stage.walk, WALK_ROUNDS));
  }

  const paces = month.map((r) => r.durationSeconds / r.distanceMeters).filter((p) => p >= REAL_PACE.min && p <= REAL_PACE.max);
  const pace = paces.length ? median(paces) : EASY_PACE[level];
  const usual = half(why.usualMeters! / unit);
  const easy = go(byDistance('easy', usual, pace, units));

  if (ago(last) > 14) return go(byDistance('easy', half((why.usualMeters! / unit) * (2 / 3)), pace, units));
  if (legDay) return easy;

  // Up to a tenth past the longest run of the month. Never rounded up.
  const longest = Math.max(...month.map((r) => r.distanceMeters));
  const target = Math.floor(((longest * 1.1) / unit) * 10 + 1e-6) / 10;
  const isLong = (r: PastRun) => r.runType === 'long_run'
    || r.distanceMeters >= why.usualMeters! * 1.2 || r.distanceMeters >= target * unit * 0.95;
  const week = past.filter((r) => ago(r) < 7);
  const fortnight = past.filter((r) => ago(r) <= 14);
  if (fortnight.length >= 3 && !week.some(isLong)) return go(byDistance('long_run', target, pace, units));

  if (goal === 'Get Faster' && level !== 'beginner' && !week.some((r) => r.runType === 'tempo') && !past.some((r) => ago(r) === 1 && isLong(r))) {
    return go(byDistance('tempo', usual, pace * TEMPO_OVERALL, units));
  }
  return easy;
}

/** The middle third is run this much quicker than usual, the rest at the usual pace. */
const TEMPO_PACE = 0.9;
const TEMPO_SHARE = 1 / 3;
const TEMPO_OVERALL = TEMPO_PACE * TEMPO_SHARE + (1 - TEMPO_SHARE);

/** The quick part of a tempo run. */
export function tempoMiddle(run: SuggestedRun): { meters: number; paceSecondsPerMeter: number } {
  return { meters: run.meters * TEMPO_SHARE, paceSecondsPerMeter: (run.paceSecondsPerMeter / TEMPO_OVERALL) * TEMPO_PACE };
}

/** The same run, a third shorter or longer. */
export function resizeRun(run: SuggestedRun, size: RunSize, units: RunUnits): SuggestedRun {
  if (size === 'usual' || size === 'none') return run;
  if (run.walk) {
    const rounds = (run.walk.rounds ?? WALK_ROUNDS) + (size === 'longer' ? 2 : -3);
    return walkRun(run.walk.run.seconds, run.walk.walk.seconds, rounds);
  }
  const now = run.meters / perUnit(units);
  const step = Math.max(0.5, Math.round((now / 3) * 2) / 2);
  const next = size === 'longer' ? half(now + step) : half(Math.max(0.5, now - step));
  return byDistance(run.kind, next, run.paceSecondsPerMeter, units);
}

const unitWord = (units: RunUnits) => (units === 'metric' ? 'km' : 'mi');
export const distanceText = (meters: number, units: RunUnits) => `${(meters / perUnit(units)).toFixed(1)} ${unitWord(units)}`;
export function paceText(secondsPerMeter: number, units: RunUnits): string {
  const s = Math.round((secondsPerMeter * perUnit(units)) / 5) * 5;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /${unitWord(units)}`;
}
const clockWords = (seconds: number) => (seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} sec`);

/** "32 min · 3.0 mi", or "24 min · run 1 min, walk 2 min". */
export function runLine(run: SuggestedRun, units: RunUnits): string {
  if (run.walk) return `${run.minutes} min · run ${clockWords(run.walk.run.seconds)}, walk ${clockWords(run.walk.walk.seconds)}`;
  return `${run.minutes} min · ${distanceText(run.meters, units)}`;
}

/** "Easy Run, 3.0 mi", for a line that names a run to come. */
export const runName = (run: SuggestedRun, units: RunUnits) => `${run.title}, ${run.walk ? `${run.minutes} min` : distanceText(run.meters, units)}`;
