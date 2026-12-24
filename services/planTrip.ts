// Travel (Phase 45 Wave 3): "Away until Sunday". Lifting days in the trip use the trip's equipment,
// and sessions on days marked as impossible move to a day that fits or are skipped. Runs stay as planned.
// Pure (no React Native imports) so scripts/audit/coach-wave-tests.js can run it over every plan.
import {
  addDays, busiestWeek, clash, coachDay, daysBetween, daysOf, hardClash, importance, isEventDay, isRun, longestStreak, onDay, rebuild, rest,
  sessionName, type CoachChange,
} from '@/services/planCoach';
import { gymSelection, withOwnedWeights, type EquipmentSelection } from '@/services/equipment';
import type { DayPrescription, GeneratedPlanSchedule } from '@/services/planEngine';

/** Days a trip changed, as they were and as they became, so ending early can put them back. */
export interface TripMove { was: DayPrescription[]; now: DayPrescription[] }

export interface PlanTrip {
  /** YYYY-MM-DD, both included. */
  from: string;
  until: string;
  gearId: string;
  gearName: string;
  equipment: EquipmentSelection;
  /** Days with no training at all, such as flights. */
  daysOff: string[];
  moves: TripMove[];
}

export const MAX_TRIP_DAYS = 60;

const DUMBBELLS_TO_50 = Object.fromEntries([5, 10, 15, 20, 25, 30, 35, 40, 45, 50].map((lb) => [`db_${lb}`, 1]));

/** What a place away from home usually has. Saved gyms are offered after these. */
export const TRIP_GEAR: { id: string; name: string; detail: string; equipment: EquipmentSelection }[] = [
  {
    id: 'hotel', name: 'Hotel gym', detail: 'Dumbbells to 50 lb, bench, cables, cardio',
    equipment: { ...DUMBBELLS_TO_50, adjustable_bench: 1, functional_trainer: 1, treadmill: 1, stationary_bike: 1, yoga_mat: 1 },
  },
  { id: 'dumbbells', name: 'Dumbbells only', detail: 'Up to 50 lb', equipment: DUMBBELLS_TO_50 },
  { id: 'none', name: 'No equipment', detail: 'Bodyweight only', equipment: gymSelection({}) },
];

type Tripping = { trip?: PlanTrip; equipment?: EquipmentSelection; pausedAt?: string };

/** The trip this date falls in, if any. */
export function tripOn(plan: Tripping | null | undefined, date: string): PlanTrip | null {
  const trip = plan?.trip;
  return trip && !plan.pausedAt && date >= trip.from && date <= trip.until ? trip : null;
}

/** The equipment a plan's workout is built with on a date. `travel` also swaps a library plan's fixed exercises. */
export function planGear(plan: Tripping | null | undefined, own: EquipmentSelection, date: string): { equipment: EquipmentSelection; travel: boolean } {
  const trip = tripOn(plan, date);
  if (trip) return { equipment: trip.equipment, travel: true };
  return { equipment: plan?.equipment ? withOwnedWeights(plan.equipment, own) : own, travel: false };
}

export interface TripInput {
  schedule: GeneratedPlanSchedule;
  today: string;
  daysOff: string[];
  /** Dates already trained: never touched. */
  done: Set<string>;
  other?: GeneratedPlanSchedule;
  /** A health setting is on: never add back-to-back days the plan did not already have. */
  gentle?: boolean;
}

/** Sessions planned for days off move within their own week, so no week goes over its miles, or are skipped. */
export function clearDaysOff({ schedule, today, daysOff, done, other, gentle }: TripInput): {
  schedule: GeneratedPlanSchedule; changes: CoachChange[]; moved: [from: string, to: string][]; moves: TripMove[];
} {
  const original = daysOf(schedule);
  const days = [...original];
  const off = new Set(daysOff);
  const touched = new Set<string>();
  const changes: CoachChange[] = [];
  const moved: [string, string][] = [];
  const moves: TripMove[] = [];
  const others = new Map((other ? daysOf(other) : []).filter((d) => !d.is_rest).map((d) => [d.date, d]));

  const kind = (d: DayPrescription) => `${d.activity_type}:${d.run_type ?? d.session_type}`;
  const planned = new Set(original.slice(1).map((d, i) => `${kind(original[i])}|${kind(d)}`));
  const training = original.map((d) => !d.is_rest);
  const longest = longestStreak(training);
  const streakCap = Math.max(longest, gentle ? 1 : 2);
  // Moving a session a few days can put one more inside seven days, as with a missed day.
  const weekCap = busiestWeek(training) + (gentle ? 0 : 1);

  const fits = (list: DayPrescription[], at: number): boolean => {
    const busy = list.map((d) => !d.is_rest);
    if (longestStreak(busy) > streakCap || busiestWeek(busy) > weekCap) return false;
    const d = list[at];
    for (const [a, b] of [[list[at - 1], d], [d, list[at + 1]]]) {
      if (!a || !b || a.is_rest || b.is_rest) continue;
      if (isEventDay(b)) return false;
      if (planned.has(`${kind(a)}|${kind(b)}`)) continue;
      if (clash(a, b) || (gentle && longest < 2)) return false;
    }
    return ![-1, 0, 1].some((n) => { const o = others.get(addDays(d.date, n)); return !!o && hardClash(d, o); });
  };

  const waiting = original.filter((d) => off.has(d.date) && d.date >= today && !d.is_rest && !done.has(d.date) && !isEventDay(d))
    .sort((a, b) => importance(b) - importance(a) || (a.date < b.date ? -1 : 1));
  for (const session of waiting) {
    const from = days.findIndex((d) => d.date === session.date);
    const week = schedule.weeks.find((w) => w.week_number === session.week_number)!;
    // Close to a race, a missed session is better left out.
    const targets = week.phase === 'taper' || week.days.some(isEventDay) ? [] : days
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.week_number === session.week_number && d.date >= today && !off.has(d.date) && !done.has(d.date) && !touched.has(d.date) && !isEventDay(d)
        && (d.is_rest || (importance(d) === 1 && importance(session) > 1)))
      // A free day first, then the nearest one.
      .sort((a, b) => Number(b.d.is_rest) - Number(a.d.is_rest) || Math.abs(daysBetween(session.date, a.d.date)) - Math.abs(daysBetween(session.date, b.d.date)) || (a.d.date < b.d.date ? 1 : -1));
    let to = -1;
    for (const { i } of targets) {
      const next = [...days];
      next[from] = rest(session, 'Traveling');
      next[i] = onDay(session, days[i]);
      if (fits(next, i)) { to = i; break; }
    }
    const was = [session];
    days[from] = rest(session, to < 0 ? 'Traveling. Skipped, so enjoy the day off' : `Traveling. Moved to ${coachDay(days[to].date, session.date)}`);
    const now = [days[from]];
    touched.add(session.date);
    if (to >= 0) {
      const old = days[to];
      days[to] = onDay(session, old);
      was.push(old); now.push(days[to]);
      touched.add(old.date);
      moved.push([session.date, old.date]);
      if (!old.is_rest) changes.push({ name: sessionName(old), from: old.date });
    }
    changes.push({ name: sessionName(session), from: session.date, ...(to >= 0 ? { to: days[to].date } : {}) });
    moves.push({ was, now });
  }
  if (!moves.length) return { schedule, changes, moved, moves };
  changes.sort((a, b) => (a.from < b.from ? -1 : 1));
  return { schedule: withDays(schedule, days), changes, moved, moves };
}

function withDays(schedule: GeneratedPlanSchedule, days: DayPrescription[]): GeneratedPlanSchedule {
  const at = new Map(days.map((d) => [d.date, d]));
  return rebuild(schedule, schedule.weeks.map((w) => ({ ...w, days: w.days.map((d) => at.get(d.date) ?? d) })));
}

/** Home early: every move that is still ahead, untouched and unfinished goes back. */
export function undoTripMoves(schedule: GeneratedPlanSchedule, trip: PlanTrip, today: string, done: Set<string>): {
  schedule: GeneratedPlanSchedule; moved: [from: string, to: string][];
} {
  const at = new Map(daysOf(schedule).map((d) => [d.date, d]));
  const moved: [string, string][] = [];
  const back: DayPrescription[] = [];
  for (const { was, now } of trip.moves) {
    if (!now.every((d) => d.date >= today && !done.has(d.date) && JSON.stringify(at.get(d.date)) === JSON.stringify(d))) continue;
    back.push(...was);
    if (now.length > 1) moved.push([now[1].date, now[0].date]);
  }
  return back.length ? { schedule: withDays(schedule, back), moved } : { schedule, moved };
}

/** Sessions inside the trip, for the Travel screen. */
export const tripSessions = (schedule: GeneratedPlanSchedule, from: string, until: string) =>
  daysOf(schedule).filter((d) => d.date >= from && d.date <= until && !d.is_rest);

/** Whether a day is built by the workout builder, so the trip's equipment changes it. */
export const usesGear = (d: DayPrescription) => !d.is_rest && !isRun(d) && d.activity_type !== 'cross_train';
