// What the plan does about missed days. Fixed rules, no generated text. Pure (no React Native
// imports) so scripts/audit/coach-tests.js can run it over every plan.
//
//   under a week    each missed session moves to the next day that fits, or is dropped
//   a week          the week is done again and the plan ends a week later
//   two weeks       the current phase starts again and the plan ends later
//   with a race     the date never moves: training picks up where it stopped, and the last
//                   weeks before the taper are what gets skipped
//
// Nothing here saves anything. It returns a suggestion; the person accepts it or keeps the original.
import { PHASE_DISPLAY_NAMES } from '@/services/planConstants';
import { isHardRun } from '@/services/runMileage';
import type { DayPrescription, GeneratedPlanSchedule, WeekSchedule } from '@/services/planEngine';

/** The parts of a saved plan the rules read. */
export interface CoachPlan {
  id: string;
  planLength: number;
  endDate: string;
  completedDays?: string[];
  missedDays?: string[];
  pausedAt?: string;
  is75Hard?: boolean;
  raceDate?: string;
  /** The day the last suggestion was answered. Anything missed before it has been dealt with. */
  coachAnsweredOn?: string;
  /** Days marked on the Travel screen as impossible: nothing is moved onto them. */
  trip?: { daysOff: string[] };
}

export interface CoachInput {
  plan: CoachPlan;
  schedule: GeneratedPlanSchedule;
  /** YYYY-MM-DD */
  today: string;
  /** Dates with a logged run or walk. */
  runDates?: Set<string>;
  /** Dates with a logged workout. Counts a lift added by hand, and is the only sign of a swim or ride. */
  workoutDates?: Set<string>;
  /** The other active plan's schedule, when a lifting plan and a run plan are on together. */
  other?: GeneratedPlanSchedule;
  /** A health setting is on: never add back-to-back days the plan did not already have. */
  gentle?: boolean;
}

export type CoachKind = 'move' | 'drop' | 'repeat_week' | 'pick_up' | 'restart_phase' | 'carry_on' | 'paces';

export interface CoachChange {
  name: string;
  /** The old day. */
  from: string;
  /** The new day; missing when the session is skipped. */
  to?: string;
}

export interface CoachSuggestion {
  kind: CoachKind;
  title: string;
  /** The same change once accepted: "Upper moved to tomorrow". */
  done?: string;
  reason: string;
  changes: CoachChange[];
  /** Missing when there is nothing to change, only something to say. */
  result?: { schedule: GeneratedPlanSchedule; endDate: string; planLength: number; missedDays: string[]; moved: [from: string, to: string][] };
}

const DAY_MS = 86_400_000;
const WEEK = 7;
/** A missed session is only worth fitting in for this many days. */
const MOVE_WITHIN = 6;
/** With fewer days than this left in the week, a restarted phase gets its full first week as well. */
const FULL_WEEK_FROM = 4;

const utc = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (date: string, n: number) => new Date(utc(date) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY_MS);
const dayOfWeek = (date: string) => new Date(utc(date)).getUTCDay();
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "today", "tomorrow" or "Thursday". */
export function coachDay(date: string, today: string): string {
  const n = daysBetween(today, date);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : NAMES[dayOfWeek(date)];
}
const longDate = (date: string) => new Date(utc(date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const sessionName = (d: DayPrescription) => d.session_type || d.style || 'Workout';

// ── What kind of day it is ──────────────────────────────

export const isEventDay = (d: DayPrescription) =>
  !!d.event_milestone || d.run_type === 'race' || d.curated_effort === 'Race' || /^race day|^century ride|^gran fondo/i.test(d.session_type);

export const isRun = (d: DayPrescription) => d.activity_type === 'run';
const isLift = (d: DayPrescription) => !d.is_rest && !isRun(d) && d.activity_type !== 'cross_train';
/** Swims, rides, bricks and circuits have no finish button, so not seeing one is not a missed day. */
const cannotTell = (d: DayPrescription) => d.activity_type === 'cross_train' && d.curated_kind !== 'walk';

const HARD_WORDS = /interval|tempo|threshold|vo2|ftp|sweet|over-under|climb|long|speed|pace|simulation|brick/i;
export function isHardSession(d: DayPrescription): boolean {
  if (d.is_rest) return false;
  if (isRun(d)) return !!d.run_type && (isHardRun(d.run_type) || d.run_type === 'long_run' || d.run_type === 'race');
  return !isLift(d) && HARD_WORDS.test(`${d.session_type} ${d.curated_kind ?? ''}`);
}

type Region = 'legs' | 'push' | 'pull';
/** What a lifting day trains, from its name. An unknown name counts as everything. */
export function regions(d: DayPrescription): Region[] {
  if (!isLift(d)) return [];
  const name = d.session_type.toLowerCase();
  const out = new Set<Region>();
  if (/full/.test(name)) return ['legs', 'push', 'pull'];
  if (/leg|lower|squat|deadlift|glute|quad|hamstring/.test(name)) out.add('legs');
  if (/upper|push|bench|press|chest|shoulder|tricep|arm/.test(name)) out.add('push');
  if (/upper|pull|back|bicep|arm|deadlift/.test(name)) out.add('pull');
  return out.size ? [...out] : ['legs', 'push', 'pull'];
}

/** Two days that should not sit next to each other: the same muscles, two hard efforts, or a hard run by leg day. */
export function clash(a: DayPrescription, b: DayPrescription): boolean {
  if (a.is_rest || b.is_rest) return false;
  const [ra, rb] = [regions(a), regions(b)];
  if (ra.some((r) => rb.includes(r))) return true;
  return hardClash(a, b);
}

/** Two hard efforts, or a hard run by leg day. Used between two plans too, where it covers the same day as well. */
export function hardClash(a: DayPrescription, b: DayPrescription): boolean {
  const [ha, hb] = [isHardSession(a), isHardSession(b)];
  return (ha && hb) || (ha && regions(b).includes('legs')) || (hb && regions(a).includes('legs'));
}

/** How much a session matters when they can't all be fitted in. An easy run always gives way. */
export function importance(d: DayPrescription): number {
  if (isRun(d)) return d.run_type === 'long_run' ? 5 : isHardSession(d) ? 4 : 1;
  if (isLift(d)) return 4;
  return isHardSession(d) ? 3 : 1;
}

// ── Schedule helpers ────────────────────────────────────

export const daysOf = (s: GeneratedPlanSchedule) => s.weeks.flatMap((w) => w.days);

export function rest(slot: DayPrescription, why: string): DayPrescription {
  return {
    day_of_week: slot.day_of_week, week_number: slot.week_number, date: slot.date, phase: slot.phase, style: '', session_type: '',
    target_duration: 0, volume_modifier: 0, intensity_modifier: 0, is_rest: true, rest_suggestion: why, notes: 'Rest day',
    is_deload_week: slot.is_deload_week, activity_type: 'rest',
  };
}

/** A session, on another day. */
export const onDay = (session: DayPrescription, slot: Pick<DayPrescription, 'date' | 'day_of_week' | 'week_number'>): DayPrescription => ({
  ...session, date: slot.date, day_of_week: slot.day_of_week, week_number: slot.week_number,
});

export function rebuild(s: GeneratedPlanSchedule, weeks: WeekSchedule[]): GeneratedPlanSchedule {
  const days = weeks.flatMap((w) => w.days);
  return {
    ...s, weeks,
    total_training_days: days.filter((d) => !d.is_rest).length,
    total_rest_days: days.filter((d) => d.is_rest).length,
    phases_used: [...new Set(weeks.map((w) => w.phase))],
  };
}

const isEasing = (w: WeekSchedule) => w.is_deload || w.phase === 'deload' || w.phase === 'taper';
const hasEvent = (w: WeekSchedule) => w.days.some(isEventDay);

export function longestStreak(training: boolean[]): number {
  let best = 0; let run = 0;
  for (const t of training) { run = t ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

export function busiestWeek(training: boolean[]): number {
  let best = 0;
  for (let i = 0; i < training.length; i++) best = Math.max(best, training.slice(i, i + WEEK).filter(Boolean).length);
  return best;
}

// ── Reading what was missed ─────────────────────────────

interface Situation {
  done: Set<string>;
  /** Every missed session in the plan so far. */
  missed: DayPrescription[];
  /** Missed since the last answer. */
  fresh: DayPrescription[];
  /** Days from the first session missed since the last one done, up to today. */
  away: number;
  lastDone?: string;
}

function readMissed({ plan, schedule, today, runDates, workoutDates }: CoachInput): Situation {
  const completed = new Set(plan.completedDays ?? []);
  const past = daysOf(schedule).filter((d) => !d.is_rest && d.date < today);
  const isDone = (d: DayPrescription) => completed.has(d.date)
    || ((isRun(d) || d.curated_kind === 'walk') && !!runDates?.has(d.date))
    || (!isRun(d) && !!workoutDates?.has(d.date));
  const done = new Set(past.filter(isDone).map((d) => d.date));
  for (const d of completed) done.add(d);
  if (runDates?.has(today) && daysOf(schedule).some((d) => d.date === today && isRun(d))) done.add(today);
  // Someone who logs their swims and rides does miss one when it isn't there.
  const logsThem = past.some((d) => cannotTell(d) && done.has(d.date));
  const missed = past.filter((d) => !done.has(d.date) && (logsThem || !cannotTell(d)));
  const lastDone = [...done].filter((d) => d < today).sort().at(-1);
  const streak = missed.filter((d) => !lastDone || d.date > lastDone);
  return {
    done, missed, lastDone,
    fresh: missed.filter((d) => !plan.coachAnsweredOn || d.date >= plan.coachAnsweredOn),
    away: streak.length ? daysBetween(streak[0].date, today) : 0,
  };
}

/** The sessions missed yesterday, for people without the Coach. */
export function missedYesterday(input: CoachInput): DayPrescription | null {
  if (!isActive(input)) return null;
  const yesterday = addDays(input.today, -1);
  return readMissed(input).missed.find((d) => d.date === yesterday) ?? null;
}

function isActive({ plan, schedule, today }: CoachInput): boolean {
  // 75 Hard has its own rules for a missed day.
  if (plan.pausedAt || plan.is75Hard) return false;
  const days = daysOf(schedule);
  // Once the race has been run there is nothing left to catch up on.
  const race = days.filter(isEventDay).at(-1);
  return days.length > 0 && today >= days[0].date && today <= (race?.date ?? days[days.length - 1].date);
}

// ── Under a week: move or drop ──────────────────────────

function moveSessions(input: CoachInput, now: Situation): CoachSuggestion {
  const { schedule, today, gentle } = input;
  const weekAt = schedule.weeks.findIndex((w) => w.days.some((d) => d.date === today));
  const week = schedule.weeks[weekAt];
  const all = daysOf(schedule);
  const candidates = now.fresh.filter((d) => daysBetween(d.date, today) <= MOVE_WITHIN);
  const names = candidates.length === 1 ? sessionName(candidates[0]) : `${candidates.length} missed sessions`;

  const drop = (reason: string): CoachSuggestion => ({
    kind: 'drop', title: `Skip ${names} and carry on`, reason,
    changes: candidates.map((d) => ({ name: sessionName(d), from: d.date })),
  });

  if (isEasing(week) && (week.phase === 'taper' || hasEvent(week))) {
    return drop('You are close to the finish, and fresh legs help more than a missed session. The rest of your plan stays the same.');
  }

  // Runs stay in their own week, so no week goes over its miles. A lift can cross into the next one.
  const usable = candidates.filter((d) => {
    if (d.week_number === week.week_number) return true;
    const own = schedule.weeks.find((w) => w.week_number === d.week_number);
    return isLift(d) && !!own && !isEasing(own) && !isEasing(week);
  });

  const slots = week.days.filter((d) => d.date >= today);
  const locked = (d: DayPrescription) => now.done.has(d.date) || isEventDay(d);
  const coming = slots.filter((d) => !d.is_rest && !locked(d));
  // The day before the first slot and the day after the last count for back-to-back days too.
  const before = all.filter((d) => d.date < today && now.done.has(d.date));
  const after = all.filter((d) => d.date > slots[slots.length - 1].date).slice(0, WEEK);
  const training = all.map((d) => !d.is_rest);
  const streakCap = Math.max(longestStreak(training), gentle ? 1 : 2);
  // A session carried a day or two later can meet the start of the next week, so one more is fine.
  const weekCap = busiestWeek(training) + (gentle ? 0 : 1);
  // Two days the plan itself puts side by side are fine side by side.
  const pair = (a: DayPrescription, b: DayPrescription) => [a, b].map((d) => `${d.activity_type}:${d.run_type ?? d.session_type}`).join('|');
  const planned = new Set(all.slice(1).map((d, i) => pair(all[i], d)));
  const planBackToBack = longestStreak(training) > 1;
  const others = new Map((input.other ? daysOf(input.other) : []).filter((d) => !d.is_rest).map((d) => [d.date, d]));

  type Pick = { placed: (DayPrescription | null)[]; score: number[] };
  let best: Pick | null = null;
  const better = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
  const total = coming.length;

  const check = (placed: (DayPrescription | null)[]): boolean => {
    const firstOut = addDays(today, -WEEK);
    const line: { date: string; d: DayPrescription | null }[] = [];
    for (let date = firstOut; date < today; date = addDays(date, 1)) line.push({ date, d: before.find((x) => x.date === date) ?? null });
    slots.forEach((slot, i) => line.push({ date: slot.date, d: placed[i] }));
    after.forEach((d) => line.push({ date: d.date, d: d.is_rest ? null : d }));
    const busy = line.map((x) => !!x.d);
    if (longestStreak(busy) > streakCap || busiestWeek(busy) > weekCap) return false;
    for (const { date, d } of line) {
      if (!d || d.date === date) continue;
      if ([-1, 0, 1].some((n) => { const o = others.get(addDays(date, n)); return !!o && hardClash(d, o); })) return false;
    }
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1].d, line[i].d];
      if (!a || !b) continue;
      const untouched = a.date === line[i - 1].date && b.date === line[i].date;
      if (untouched || planned.has(pair(a, b))) continue;
      if (clash(a, b) || (gentle && !planBackToBack)) return false;
      // Nothing extra goes next to the event.
      if (isEventDay(b)) return false;
    }
    return true;
  };

  // Every way to fill the days left: sessions keep their order, and an easy run may give way.
  const fill = (i: number, placed: (DayPrescription | null)[], c: number, left: DayPrescription[], dropped: number) => {
    if (i === slots.length) {
      if (c < total) return;
      const extra = placed.filter((d) => d && usable.includes(d)) as DayPrescription[];
      if (!extra.length) return;
      const value = extra.reduce((n, d) => n + importance(d), 0) - dropped;
      const shifted = placed.filter((d, k) => d && !usable.includes(d) && d.date !== slots[k].date).length;
      // One easy run never replaces another, and last week's lift never reshuffles this week.
      if (value <= 0 || (shifted + dropped > 0 && extra.some((d) => d.week_number !== week.week_number))) return;
      const wait = placed.reduce((n, d, k) => n + (d && usable.includes(d) ? k : 0), 0);
      const score = [value, -dropped, -shifted, -wait];
      if ((!best || better(score, best.score)) && check(placed)) best = { placed, score };
      return;
    }
    const slot = slots[i];
    if (slot.is_rest && input.plan.trip?.daysOff.includes(slot.date)) { fill(i + 1, [...placed, null], c, left, dropped); return; }
    if (locked(slot)) { fill(i + 1, [...placed, slot], c, left, dropped); return; }
    left.forEach((d, k) => fill(i + 1, [...placed, d], c, left.slice(k + 1), dropped));
    for (let skip = 0; c + skip < total; skip++) {
      // A planned session never comes earlier than it was written.
      const next = coming[c + skip];
      if (next.date <= slot.date) fill(i + 1, [...placed, next], c + skip + 1, left, dropped + skip);
      if (importance(next) > 1) break;
    }
    fill(i + 1, [...placed, null], c, left, dropped);
    if (c < total && importance(coming[c]) === 1 && coming[c].date === slot.date) fill(i + 1, [...placed, null], c + 1, left, dropped + 1);
  };
  fill(0, [], 0, usable, 0);
  const found = best as Pick | null;

  if (!found) {
    return drop(candidates.every((d) => importance(d) === 1)
      ? `${candidates.length === 1 ? 'It was an easy session' : 'They were easy sessions'}, so missing ${candidates.length === 1 ? 'it' : 'them'} costs you very little. The rest of your plan stays the same.`
      : usable.length
      ? 'No day left this week has room for it without crowding your recovery. The rest of your plan stays the same.'
      : candidates.every(isRun)
        ? 'A new week has started, and adding it now would push this week over its miles. Your next runs stay the same.'
        : 'A new week has started, so it is better to move on. The rest of your plan stays the same.');
  }

  const { placed } = found;
  const extra = placed.filter((d): d is DayPrescription => !!d && usable.includes(d));
  const changes: CoachChange[] = [];
  const moved: [string, string][] = [];
  placed.forEach((d, i) => {
    if (d && d.date !== slots[i].date) { changes.push({ name: sessionName(d), from: d.date, to: slots[i].date }); moved.push([d.date, slots[i].date]); }
  });
  const gaveWay = coming.filter((d) => !placed.includes(d));
  const skipped = candidates.filter((d) => !extra.includes(d));
  for (const d of [...skipped, ...gaveWay]) changes.push({ name: sessionName(d), from: d.date });
  changes.sort((a, b) => (a.from < b.from ? -1 : 1));

  const slotOf = new Map(slots.map((s, i) => [s.date, i]));
  const movedTo = new Map(moved);
  const next = rebuild(schedule, schedule.weeks.map((w) => ({
    ...w,
    days: w.days.map((d) => {
      const i = slotOf.get(d.date);
      if (i === undefined) return movedTo.has(d.date) ? rest(d, `Moved to ${NAMES[dayOfWeek(movedTo.get(d.date)!)]}`) : d;
      const session = placed[i];
      if (session) return session.date === d.date ? session : onDay(session, d);
      return d.is_rest ? d : rest(d, movedTo.has(d.date) ? `Moved to ${NAMES[dayOfWeek(movedTo.get(d.date)!)]}` : 'Rest up. Something bigger took its place this week');
    }),
  })));

  const first = extra[0];
  const to = coachDay(movedTo.get(first.date)!, today);
  const shifted = moved.filter(([from]) => from >= today).length;
  const reasons = [
    extra.length === 1 ? `You missed it ${coachDay(first.date, today)}.` : 'These fit without crowding your recovery.',
    gaveWay.length ? `It matters more than ${gaveWay.length === 1 ? `the ${sessionName(gaveWay[0]).toLowerCase()}` : 'the easy sessions'} it replaces.`
      : shifted ? `${shifted === 1 ? 'One other session moves' : `${WORDS[shifted]} other sessions move`} to leave room for recovery.`
      : 'The rest of your week stays the same.',
    skipped.length ? `${skipped.length === 1 ? sessionName(skipped[0]) : `${skipped.length} others`} would be too much, so ${skipped.length === 1 ? 'it is' : 'they are'} skipped.` : '',
  ];
  return {
    kind: 'move',
    title: extra.length === 1 ? `Move ${sessionName(first)} to ${to}` : `Fit in ${extra.length} missed sessions`,
    done: extra.length === 1 ? `${sessionName(first)} moved to ${to}` : `${extra.length} missed sessions fitted in`,
    reason: reasons.filter(Boolean).join(' '),
    changes,
    result: {
      schedule: next, endDate: input.plan.endDate, planLength: input.plan.planLength, moved,
      missedDays: (input.plan.missedDays ?? []).filter((d) => !movedTo.has(d)),
    },
  };
}

// ── A week or more: pick the plan up again ──────────────

/** Weeks at the end that belong to the race: the taper and the race week itself. */
function raceTail(weeks: WeekSchedule[]): number {
  let t = weeks.length - 1;
  while (t > 0 && weeks[t - 1].phase === 'taper') t -= 1;
  return t;
}

/** Today's week onward becomes the weeks listed in `from`, on the same weekdays. */
function reweek(input: CoachInput, now: Situation, at: number, from: number[]): NonNullable<CoachSuggestion['result']> {
  const { plan, schedule, today } = input;
  const old = schedule.weeks;
  const missed = new Set(now.missed.map((d) => d.date));
  const why = `Missed. Your plan picked up again on ${longDate(today)}`;
  const kept = (d: DayPrescription) => (missed.has(d.date) ? rest(d, why) : d);
  const moved: [string, string][] = [];
  const start = old[at].days[0].date;
  const weekday0 = addDays(start, old[at].days.length - WEEK);
  // Custom and library plans count weekdays differently, so read the number off the plan.
  const weekdayOf = new Map(daysOf(schedule).map((d) => [dayOfWeek(d.date), d.day_of_week]));
  const weeks: WeekSchedule[] = old.slice(0, at).map((w) => ({ ...w, days: w.days.map(kept) }));
  from.forEach((source, i) => {
    const w = old[source];
    // A first week can be short: its days sit at the end of the week.
    const lead = WEEK - w.days.length;
    const days: DayPrescription[] = [];
    for (let k = 0; k < WEEK; k++) {
      const date = addDays(weekday0, i * WEEK + k);
      const was = i === 0 ? old[at].days.find((d) => d.date === date) : undefined;
      if (i === 0 && !was) continue;
      if (was && (date < today || now.done.has(date))) { days.push(kept(was)); continue; }
      const slot = { date, day_of_week: weekdayOf.get(dayOfWeek(date)) ?? dayOfWeek(date), week_number: old[at].week_number + i };
      const session = w.days[k - lead];
      if (!session) { days.push({ ...rest(w.days[0], 'Rest day'), ...slot }); continue; }
      days.push(onDay(session, slot));
      if (!session.is_rest && session.date !== date) moved.push([session.date, date]);
    }
    weeks.push({ ...w, week_number: old[at].week_number + i, phase_week: { ...w.phase_week, week_number: old[at].week_number + i }, days });
  });
  const next = rebuild(schedule, weeks);
  const left = new Set(daysOf(next).filter((d) => !d.is_rest).map((d) => d.date));
  return {
    schedule: next,
    endDate: daysOf(next).at(-1)!.date,
    planLength: plan.planLength + weeks.length - old.length,
    missedDays: (plan.missedDays ?? []).filter((d) => d < today && left.has(d)),
    moved,
  };
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

function pickUp(input: CoachInput, now: Situation): CoachSuggestion {
  const { schedule, today, plan } = input;
  const { weeks } = schedule;
  const at = weeks.findIndex((w) => w.days.some((d) => d.date === today));
  const last = weeks.length;
  const away = `Nothing on this plan has been logged for ${now.away} days.`;
  const long = now.away >= 2 * WEEK;
  const race = !!plan.raceDate || daysOf(schedule).some(isEventDay);

  if (race) {
    const tail = raceTail(weeks);
    const raceDay = longDate(plan.raceDate ?? daysOf(schedule).filter(isEventDay).at(-1)?.date ?? daysOf(schedule).at(-1)!.date);
    // After two weeks the last week trained comes first again. After one, the week that was missed.
    const doneAt = now.lastDone ? weeks.findIndex((w) => w.days.some((d) => d.date === now.lastDone)) : 0;
    const from = Math.max(0, long ? doneAt : at - 1);
    if (at >= tail) {
      return {
        kind: 'carry_on', title: 'Carry on with your taper', changes: [],
        reason: `${away} Race day is ${raceDay}, so there is no time to catch up safely. Pick up with today and arrive fresh.`,
      };
    }
    const count = tail - at;
    const skipped = at - from;
    return {
      kind: 'pick_up',
      title: 'Pick up where you left off',
      done: 'Your plan picks up where you left off',
      reason: `${away} Race day stays on ${raceDay}. You start again at week ${from + 1}'s training and skip the last ${skipped === 1 ? 'big week' : `${skipped} big weeks`} before the taper, so your training never jumps.`,
      changes: [],
      result: reweek(input, now, at, [...range(from, from + count), ...range(tail, last)]),
    };
  }

  if (long) {
    const first = now.missed.find((d) => !now.lastDone || d.date > now.lastDone)!;
    const stopped = weeks.findIndex((w) => w.days.some((d) => d.date === first.date));
    let from = stopped;
    while (from > 0 && weeks[from - 1].phase === weeks[stopped].phase) from -= 1;
    const daysLeft = weeks[at].days.filter((d) => d.date >= today).length;
    const order = daysLeft < FULL_WEEK_FROM ? [from, ...range(from, last)] : range(from, last);
    const result = reweek(input, now, at, order);
    return {
      kind: 'restart_phase',
      title: `Restart your ${PHASE_DISPLAY_NAMES[weeks[stopped].phase] ?? 'current'} phase`,
      done: `Your ${PHASE_DISPLAY_NAMES[weeks[stopped].phase] ?? 'current'} phase starts again`,
      reason: `${away} Starting the phase again lets you build back up. Your plan would end ${longDate(result.endDate)}.`,
      changes: [], result,
    };
  }

  const result = reweek(input, now, at, range(Math.max(0, at - 1), last));
  return {
    kind: 'repeat_week',
    title: 'Do the missed week again',
    done: 'You are doing the missed week again',
    reason: `${away} Repeating the week keeps your progress on track. Your plan would end ${longDate(result.endDate)}, one week later.`,
    changes: [], result,
  };
}

/** What to suggest today, or null when nothing new was missed. */
export function coachSuggestion(input: CoachInput): CoachSuggestion | null {
  if (!isActive(input) || input.plan.coachAnsweredOn === input.today) return null;
  const now = readMissed(input);
  if (!now.fresh.length) return null;
  if (now.away >= WEEK) return pickUp(input, now);
  if (!now.fresh.some((d) => daysBetween(d.date, input.today) <= MOVE_WITHIN)) return null;
  return moveSessions(input, now);
}

/** One line for the plan screen: what is missed, and what the app will do about it. */
export function missedNote(input: CoachInput, hasCoach: boolean, onHome: boolean): string {
  const count = input.plan.missedDays?.length ?? 0;
  if (!count) return 'Nothing missed so far.';
  const s = hasCoach ? coachSuggestion(input) : null;
  if (s?.result && onHome) return `The Coach has a suggestion on Home: ${s.title.charAt(0).toLowerCase()}${s.title.slice(1)}. Nothing changes until you accept it.`;
  if (s && !s.result) return s.reason;
  return `${count === 1 ? 'It stays' : 'They stay'} in your plan as missed. The rest of your plan has not changed.`;
}
