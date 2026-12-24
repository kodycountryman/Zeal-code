// The Sunday recap (Phase 45 Wave 4): what got done, what the Coach changed and what is next.
// Shown from Sunday evening through Monday. Pure (no React Native imports) for scripts/audit.
import { addDays, coachDay, daysOf, importance, isEventDay, isRun, sessionName } from '@/services/planCoach';
import type { DayPrescription, GeneratedPlanSchedule } from '@/services/planEngine';

/** Sunday, from 5 pm. */
export const RECAP_FROM_HOUR = 17;

export interface CoachLogEntry { date: string; title: string }

export interface RecapPlan {
  schedule: GeneratedPlanSchedule;
  completedDays?: string[];
  /** Changes accepted on this plan. */
  coachLog?: CoachLogEntry[];
  pausedAt?: string;
}

export interface WeekRecap {
  /** The Sunday it closes. */
  sunday: string;
  title: string;
  done: string;
  changed: string[];
  next: string;
}

/** The Sunday to recap right now, or null outside Sunday evening and Monday. */
export function recapSunday(now: Date): string | null {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (now.getDay() === 0) return now.getHours() >= RECAP_FROM_HOUR ? date : null;
  return now.getDay() === 1 ? addDays(date, -1) : null;
}

/** Sessions planned and done from Monday to Sunday, over every active plan. */
export function weekCount(plans: RecapPlan[], sunday: string, runDates: Set<string>, workoutDates: Set<string>): { planned: number; done: number } {
  const monday = addDays(sunday, -6);
  let planned = 0; let done = 0;
  for (const { schedule, completedDays, pausedAt } of plans) {
    if (pausedAt) continue;
    const completed = new Set(completedDays ?? []);
    for (const d of daysOf(schedule)) {
      if (d.is_rest || d.date < monday || d.date > sunday) continue;
      const seen = completed.has(d.date) || (isRun(d) || d.curated_kind === 'walk' ? runDates.has(d.date) : workoutDates.has(d.date));
      // Swims and rides have no finish button, so one that isn't logged says nothing.
      if (!seen && d.activity_type === 'cross_train' && d.curated_kind !== 'walk') continue;
      planned += 1;
      if (seen) done += 1;
    }
  }
  return { planned, done };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function weekRecap({ plans, sunday, runDates, workoutDates, distance }: {
  plans: RecapPlan[]; sunday: string; runDates: Set<string>; workoutDates: Set<string>;
  /** The week's running, already in the person's units: "12.4 mi". Empty when there was none. */
  distance?: string;
}): WeekRecap | null {
  const { planned, done } = weekCount(plans, sunday, runDates, workoutDates);
  if (!planned) return null;
  const monday = addDays(sunday, -6);
  const active = plans.filter((p) => !p.pausedAt);
  const changed = [...new Set(active.flatMap((p) => p.coachLog ?? []).filter((c) => c.date >= monday && c.date <= sunday).map((c) => c.title))];
  const ahead = active.flatMap((p) => daysOf(p.schedule)).filter((d) => !d.is_rest && d.date > sunday && d.date <= addDays(sunday, 7));
  return {
    sunday,
    title: done >= planned ? `You did all ${plural(planned, 'session')}` : `${done} of ${plural(planned, 'session')} done`,
    done: [`${done} of ${planned} planned`, distance ? `${distance} run` : ''].filter(Boolean).join(', '),
    changed,
    next: nextLine(ahead, sunday),
  };
}

function nextLine(ahead: DayPrescription[], sunday: string): string {
  if (!ahead.length) return 'Nothing planned. Rest up, or start something new.';
  const event = ahead.find(isEventDay);
  const key = event ?? [...ahead].sort((a, b) => importance(b) - importance(a) || (a.date < b.date ? -1 : 1))[0];
  const easy = ahead.every((d) => d.is_deload_week);
  // Named by weekday, so it reads the same on Sunday and on Monday.
  const when = coachDay(key.date, sunday) === 'tomorrow' ? 'Monday' : coachDay(key.date, sunday);
  const name = event ? key.event_milestone ?? sessionName(key) : sessionName(key);
  return `${plural(ahead.length, 'session')}${easy ? ' in an easy week' : ''}. ${event ? `${name} is on ${when}` : `The big one is ${name} on ${when}`}.`;
}
