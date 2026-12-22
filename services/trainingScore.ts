import type { WorkoutLog } from '@/context/WorkoutTrackingContext';
import type { RunLog, RunPR } from '@/types/run';

/**
 * Training Score: a rolling fitness score from 0 to 1000 over the last 28 days. Lifts and runs both count.
 * It rises with consistent, hard, progressing training and fades if you stop.
 *
 *   Consistency  400  active days (16 of 28 for full marks, about 4 a week) + current streak (14 days)
 *   Volume       350  effort-weighted minutes (1200 in 28 days, about 5 hours a week, for full marks)
 *   Progress     250  PRs in the window (6 for full marks) + whether the last 14 days beat the 14 before
 */

export const SCORE_WINDOW_DAYS = 28;
const FULL_ACTIVE_DAYS = 16;
const FULL_STREAK_DAYS = 14;
const FULL_WEIGHTED_MINUTES = 1200;
const FULL_PRS = 6;
/** The last 14 days earn full momentum at this percent of the 14 before. */
const FULL_MOMENTUM_PCT = 120;
/** Momentum counts in full from this many active days. */
const FULL_MOMENTUM_DAYS = 6;

export interface ScoreBreakdown {
  consistency: number; // 0-400
  volume: number; // 0-350
  progress: number; // 0-250
}

export interface ScoreDetails {
  activeDays: number;
  streak: number;
  weightedMinutes: number;
  prs: number;
  /** Recent 14 days' load as a percent of the 14 days before (null if there's nothing to compare). */
  momentumPct: number | null;
}

export const SCORE_TARGETS = {
  activeDays: FULL_ACTIVE_DAYS,
  streak: FULL_STREAK_DAYS,
  weightedMinutes: FULL_WEIGHTED_MINUTES,
  prs: FULL_PRS,
  momentumPct: FULL_MOMENTUM_PCT,
  momentumDays: FULL_MOMENTUM_DAYS,
};

export interface ScoreResult {
  score: number; // 0-1000
  tier: string;
  /** Points to the next tier, or 0 at the top. */
  toNextTier: number;
  breakdown: ScoreBreakdown;
  details: ScoreDetails;
}

export const SCORE_TIERS: { name: string; min: number }[] = [
  { name: 'Starter', min: 0 },
  { name: 'Building', min: 150 },
  { name: 'Steady', min: 350 },
  { name: 'Strong', min: 550 },
  { name: 'Elite', min: 750 },
  { name: 'Legend', min: 900 },
];

export function tierFor(score: number): { name: string; toNext: number } {
  let idx = 0;
  for (let i = 0; i < SCORE_TIERS.length; i++) if (score >= SCORE_TIERS[i].min) idx = i;
  const next = SCORE_TIERS[idx + 1];
  return { name: SCORE_TIERS[idx].name, toNext: next ? next.min - score : 0 };
}

const EFFORT: Record<string, number> = { easy: 0.8, moderate: 1, hard: 1.2, brutal: 1.35 };

interface Session {
  date: string; // YYYY-MM-DD
  minutes: number;
  effort: number;
  prs: number;
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function computeTrainingScore(
  workouts: WorkoutLog[],
  runs: RunLog[],
  runPRs: RunPR[],
  streak: number,
  now: Date = new Date(),
): ScoreResult {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (SCORE_WINDOW_DAYS - 1));
  const startKey = ymd(start);
  const midpoint = new Date(start);
  midpoint.setDate(midpoint.getDate() + SCORE_WINDOW_DAYS / 2);
  const midKey = ymd(midpoint);
  const endKey = ymd(now);

  const sessions: Session[] = [];
  for (const w of workouts) {
    if (w.date < startKey || w.date > endKey) continue;
    sessions.push({ date: w.date, minutes: Math.max(0, w.duration || 0), effort: EFFORT[w.difficulty] ?? 1, prs: w.prsHit || 0 });
  }
  for (const r of runs) {
    if (r.date < startKey || r.date > endKey) continue;
    const quality = r.runType === 'tempo' || r.runType === 'interval' ? 1.15 : r.runType === 'recovery' ? 0.85 : 1;
    sessions.push({ date: r.date, minutes: Math.max(0, r.durationSeconds / 60), effort: quality, prs: 0 });
  }
  const runPrCount = runPRs.filter((p) => p.date >= startKey && p.date <= endKey).length;

  const activeDays = new Set(sessions.map((s) => s.date)).size;
  const consistency = clamp01(activeDays / FULL_ACTIVE_DAYS) * 300 + clamp01(streak / FULL_STREAK_DAYS) * 100;

  const load = (list: Session[]) => list.reduce((sum, s) => sum + s.minutes * s.effort, 0);
  const totalLoad = load(sessions);
  const volume = clamp01(totalLoad / FULL_WEIGHTED_MINUTES) * 350;

  const prs = sessions.reduce((sum, s) => sum + s.prs, 0) + runPrCount;
  const recentLoad = load(sessions.filter((s) => s.date >= midKey));
  const priorLoad = load(sessions.filter((s) => s.date < midKey));
  // Momentum: recent half vs the half before it. Even or better earns the most; falling off earns less.
  const momentum = priorLoad === 0 ? (recentLoad > 0 ? 1 : 0) : clamp01((recentLoad / priorLoad - 0.8) / (FULL_MOMENTUM_PCT / 100 - 0.8));
  // Momentum only counts once there's some history to compare (6 active days for full credit).
  const progress = clamp01(prs / FULL_PRS) * 150 + momentum * 100 * clamp01(activeDays / FULL_MOMENTUM_DAYS);

  const score = Math.round(Math.min(1000, consistency + volume + progress));
  const { name, toNext } = tierFor(score);
  return {
    score,
    tier: name,
    toNextTier: toNext,
    breakdown: { consistency: Math.round(consistency), volume: Math.round(volume), progress: Math.round(progress) },
    details: {
      activeDays,
      streak,
      weightedMinutes: Math.round(totalLoad),
      prs,
      momentumPct: priorLoad === 0 ? null : Math.round((recentLoad / priorLoad) * 100),
    },
  };
}

export interface ScorePoint {
  date: string; // YYYY-MM-DD the score is as of
  score: number;
}

/** Days in a row with a session, ending on `day` (or the day before, so a day still to come doesn't break it). */
function streakOn(days: Set<string>, day: Date): number {
  const d = new Date(day);
  if (!days.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(ymd(d))) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** The score as it stood at the end of each of the last `weeks` weeks, oldest first. Today's value is `current`. */
export function scoreHistory(workouts: WorkoutLog[], runs: RunLog[], runPRs: RunPR[], current: number, weeks = 8, now: Date = new Date()): ScorePoint[] {
  const days = new Set([...workouts.map((w) => w.date), ...runs.map((r) => r.date)]);
  const points: ScorePoint[] = [];
  for (let k = weeks - 1; k >= 1; k--) {
    const at = new Date(now);
    at.setDate(at.getDate() - 7 * k);
    points.push({ date: ymd(at), score: computeTrainingScore(workouts, runs, runPRs, streakOn(days, at), at).score });
  }
  points.push({ date: ymd(now), score: current });
  // Weeks before the first session say nothing.
  const first = points.findIndex((p) => p.score > 0);
  return first < 0 ? [] : points.slice(first);
}
