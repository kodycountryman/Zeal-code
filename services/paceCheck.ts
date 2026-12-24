// New run paces (Phase 45 Wave 4). Compares the hard part of recent hard runs with the pace the plan
// asked for. Easy runs never count: running them slowly is right, and running them fast proves nothing.
// It takes three runs that agree, never one, and the race goal is left alone.
// Pure (no React Native imports) so scripts/audit/coach-wave-tests.js can run it.
import { addDays, daysBetween, daysOf, isEventDay, type CoachSuggestion } from '@/services/planCoach';
import { equivalentPace, formatPace, formatRaceTime } from '@/services/runPaces';
import type { DayPrescription, GeneratedPlanSchedule } from '@/services/planEngine';
import { METERS_PER_MILE, type RunLog } from '@/types/run';

const LOOK_BACK_DAYS = 42;
const RUNS_NEEDED = 3;
/** Each run has to be at least this far off the plan, all in the same direction. */
const CLEAR = 0.03;
/** One change is never bigger than this. */
const MAX_STEP = 0.05;
/** Close to a race the paces stay put. */
const QUIET_DAYS_BEFORE_RACE = 14;
const FIVE_K_MILES = 3.107;
/** The middle of each training range as a share of 5K pace (services/runPaces). */
const SHARE: Partial<Record<string, number>> = { interval: 1, threshold: 1.06, tempo: 1.08, easy: 1.325, long_run: 1.345 };
const MEASURED = new Set(['interval', 'threshold', 'tempo']);

export interface PacePlan {
  endDate: string;
  planLength: number;
  missedDays?: string[];
  pausedAt?: string;
  is75Hard?: boolean;
  /** Set when the runner gave a goal time: race pace is then theirs to change. */
  targetPaceSecPerMile?: number;
  /** The day the last pace card was answered. Only runs after it count. */
  pacesAnsweredOn?: string;
}

export type PaceRun = Pick<RunLog, 'date' | 'distanceMeters' | 'durationSeconds' | 'splits' | 'intervalSplits' | 'runType' | 'source'>;

const middle = (d: DayPrescription) => ((d.target_pace_min_sec_per_mile ?? 0) + (d.target_pace_max_sec_per_mile ?? 0)) / 2;

/** How the hard part went against its target: 0.96 is 4% faster. Null when the run can't show it. */
export function paceRatio(day: DayPrescription, run: PaceRun): number | null {
  const target = middle(day);
  if (!target || !day.run_type || !MEASURED.has(day.run_type) || run.source === 'manual') return null;
  if (/walk/i.test(run.runType ?? '')) return null;
  if (run.distanceMeters < (day.target_distance_miles ?? 0) * METERS_PER_MILE * 0.7) return null;
  if (day.run_type === 'interval') {
    const spec = day.intervals?.repeats[0];
    const work = (run.intervalSplits ?? []).filter((s) => s.name === 'Work' && s.distanceMeters > 0 && s.durationSeconds > 0);
    if (!spec || work.length < Math.max(2, Math.ceil(spec.count * 0.75))) return null;
    const pace = work.reduce((n, s) => n + s.durationSeconds, 0) / (work.reduce((n, s) => n + s.distanceMeters, 0) / METERS_PER_MILE);
    return sane(pace / (spec.target_pace_sec_per_mile ?? target));
  }
  // Tempo and threshold: the fastest unbroken stretch as long as the plan's hard part.
  const hard = parseFloat(day.run_description?.match(/with ([\d.]+) mi/)?.[1] ?? '') * METERS_PER_MILE;
  if (!hard) return null;
  let best = Infinity;
  for (let i = 0; i < run.splits.length; i++) {
    let meters = 0; let seconds = 0;
    for (let k = i; k < run.splits.length && meters < hard * 0.95; k++) { meters += run.splits[k].distanceMeters; seconds += run.splits[k].durationSeconds; }
    if (meters >= hard * 0.95 && seconds > 0) best = Math.min(best, seconds / (meters / METERS_PER_MILE));
  }
  return Number.isFinite(best) ? sane(best / target) : null;
}

/** Further off than this is a GPS fault or a different workout, not fitness. */
const sane = (ratio: number) => (ratio > 0.8 && ratio < 1.25 ? ratio : null);

const to5 = (n: number) => Math.round(n / 5) * 5;

/** Every training run from `from` on at new paces: ranges, repeats, wording and time. */
export function scaleRunPaces(schedule: GeneratedPlanSchedule, ratio: number, from: string, keepRacePace: boolean): GeneratedPlanSchedule {
  const change = (d: DayPrescription): DayPrescription => {
    if (d.date < from || d.is_rest || d.activity_type !== 'run' || !d.target_pace_min_sec_per_mile || !d.target_pace_max_sec_per_mile) return d;
    const atRacePace = d.run_type === 'race' || d.run_type === 'race_pace' || /at goal pace/.test(d.run_description ?? '');
    if (atRacePace && keepRacePace) return d;
    const min = to5(d.target_pace_min_sec_per_mile * ratio);
    const max = Math.max(min, to5(d.target_pace_max_sec_per_mile * ratio));
    const words = formatPace((min + max) / 2);
    const reword = (s: string) => s.replace(/\d+:\d\d\/mi/g, words);
    return {
      ...d,
      target_pace_min_sec_per_mile: min,
      target_pace_max_sec_per_mile: max,
      target_duration: Math.round(d.target_duration * ratio),
      ...(d.run_description ? { run_description: reword(d.run_description) } : {}),
      ...(d.intervals ? {
        intervals: {
          ...d.intervals,
          repeats: d.intervals.repeats.map((r) => ({
            ...r,
            ...(r.target_pace_sec_per_mile ? { target_pace_sec_per_mile: Math.round((min + max) / 2) } : {}),
            ...(r.description ? { description: reword(r.description) } : {}),
          })),
        },
      } : {}),
    };
  };
  return { ...schedule, weeks: schedule.weeks.map((w) => ({ ...w, days: w.days.map(change) })) };
}

/** What the current training paces say about a 5K today, sec/mile. */
function fiveKPace(days: DayPrescription[]): number | null {
  const d = days.find((x) => x.run_type && SHARE[x.run_type] && middle(x) && !/at goal pace/.test(x.run_description ?? ''));
  return d ? middle(d) / SHARE[d.run_type!]! : null;
}

export type PaceSuggestion = CoachSuggestion & { ratio: number };

export function paceSuggestion({ plan, schedule, today, runs, raceMiles, metric }: {
  plan: PacePlan; schedule: GeneratedPlanSchedule; today: string; runs: PaceRun[];
  /** The race this plan builds to, for the prediction. */
  raceMiles?: number | null;
  metric?: boolean;
}): PaceSuggestion | null {
  if (plan.pausedAt || plan.is75Hard) return null;
  const days = daysOf(schedule);
  const race = days.filter(isEventDay).at(-1);
  if (race && daysBetween(today, race.date) <= QUIET_DAYS_BEFORE_RACE) return null;
  const ahead = days.filter((d) => d.date > today && d.activity_type === 'run' && !isEventDay(d) && middle(d));
  if (!ahead.length) return null;

  const since = plan.pacesAnsweredOn && plan.pacesAnsweredOn > addDays(today, -LOOK_BACK_DAYS) ? plan.pacesAnsweredOn : addDays(today, -LOOK_BACK_DAYS);
  const ratios: number[] = [];
  for (const day of days) {
    if (day.date <= since || day.date > today || day.activity_type !== 'run' || day.is_deload_week || day.phase === 'taper') continue;
    const run = runs.filter((r) => r.date === day.date).sort((a, b) => b.distanceMeters - a.distanceMeters)[0];
    const ratio = run ? paceRatio(day, run) : null;
    if (ratio !== null) ratios.push(ratio);
  }
  const last = ratios.slice(-RUNS_NEEDED);
  if (last.length < RUNS_NEEDED) return null;
  const faster = last.every((r) => r <= 1 - CLEAR);
  if (!faster && !last.every((r) => r >= 1 + CLEAR)) return null;
  const typical = [...last].sort((a, b) => a - b)[Math.floor(last.length / 2)];
  const ratio = Math.min(1 + MAX_STEP, Math.max(1 - MAX_STEP, typical));

  const next = scaleRunPaces(schedule, ratio, addDays(today, 1), !!plan.targetPaceSecPerMile);
  const pace = (sec: number) => formatPace(metric ? sec / 1.609344 : sec).replace('/mi', '');
  const nextDay = new Map(daysOf(next).map((d) => [d.date, d]));
  // The two that say the most: an everyday run and a hard one.
  const shown = [ahead.find((d) => d.run_type === 'easy') ?? ahead.find((d) => d.run_type === 'long_run'), ahead.find((d) => MEASURED.has(d.run_type ?? '') && !/at goal pace/.test(d.run_description ?? ''))]
    .filter((d): d is DayPrescription => !!d);
  const paces = shown.map((d, i) => `${d.run_type === 'interval' ? 'interval' : d.run_type === 'long_run' ? 'long run' : d.run_type} pace${i ? '' : ' goes'} from ${pace(middle(d))} to ${pace(middle(nextDay.get(d.date)!))}${i ? '' : metric ? ' per km' : ' per mile'}`);
  const base = fiveKPace(ahead);
  const predicted = base && raceMiles ? equivalentPace(base * ratio, FIVE_K_MILES, raceMiles) * raceMiles : null;
  const time = predicted ? formatRaceTime(predicted > 3600 ? Math.round(predicted / 60) * 60 : to5(predicted)) : null;
  const percent = Math.round(Math.abs(1 - typical) * 100);
  const list = paces.join(', and ');
  return {
    kind: 'paces', ratio, changes: [],
    title: faster ? 'Speed up your training paces' : 'Ease your training paces',
    done: faster ? 'Training paces are faster' : 'Training paces are easier',
    reason: [
      `Your last ${RUNS_NEEDED} hard runs were about ${percent}% ${faster ? 'faster' : 'slower'} than planned.`,
      list ? `${list.charAt(0).toUpperCase()}${list.slice(1)}.` : '',
      time ? `They point to a race time of about ${time}.` : '',
      plan.targetPaceSecPerMile ? 'Your race goal stays the same.' : '',
    ].filter(Boolean).join(' '),
    result: { schedule: next, endDate: plan.endDate, planLength: plan.planLength, missedDays: plan.missedDays ?? [], moved: [] },
  };
}
