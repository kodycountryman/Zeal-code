// "I'm traveling" (services/planTrip): previews, starts and ends one trip over both active plans.
import { useCallback, useMemo } from 'react';
import { useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { clearBuiltWorkouts, dayOf, logChange, useCoachInputs } from '@/hooks/useCoach';
import { useToday } from '@/hooks/useToday';
import { daysOf, isEventDay, type CoachChange } from '@/services/planCoach';
import { movePlanDayRoutes } from '@/services/planDayRoutes';
import { clearDaysOff, tripSessions, undoTripMoves, usesGear, type PlanTrip } from '@/services/planTrip';
import type { DayPrescription, GeneratedPlanSchedule } from '@/services/planEngine';

export type TripForm = Omit<PlanTrip, 'moves'>;

interface PlanChange {
  plan: WorkoutPlan;
  before: GeneratedPlanSchedule;
  after: GeneratedPlanSchedule;
  moved: [from: string, to: string][];
  trip?: PlanTrip;
}

export interface TripPreview {
  /** Lifting days in the trip that get new exercises. */
  lifts: DayPrescription[];
  runs: number;
  changes: CoachChange[];
}

export function useTravel() {
  const { saveActivePlan } = useAppContext();
  const today = useToday();
  const inputs = useCoachInputs(today);
  const plans = useMemo(() => inputs.filter(({ plan }) => !plan.pausedAt && !plan.is75Hard && plan.endDate >= today), [inputs, today]);
  const current = plans.map((i) => i.plan.trip).find((t) => t && t.until >= today) ?? null;

  /** Each plan without its trip, then with the new one. The second plan sees the first one's new days. */
  const work = useCallback((form: TripForm | null): { edits: PlanChange[]; changes: CoachChange[] } => {
    const changes: CoachChange[] = [];
    const home = plans.map(({ plan, schedule, runDates }) => {
      const done = new Set([...(plan.completedDays ?? []), ...(plan.mode === 'run' ? runDates ?? [] : [])]);
      const back = plan.trip ? undoTripMoves(schedule, plan.trip, today, done) : { schedule, moved: [] };
      return { plan, schedule, done, back };
    });
    const latest = home.map((h) => h.back.schedule);
    const edits = home.map(({ plan, schedule, done, back }, i): PlanChange => {
      if (!form) return { plan, before: schedule, after: back.schedule, moved: back.moved };
      const away = clearDaysOff({ schedule: back.schedule, today, daysOff: form.daysOff, done, other: latest.find((_, k) => k !== i), gentle: inputs[0]?.gentle });
      latest[i] = away.schedule;
      changes.push(...away.changes);
      return { plan, before: schedule, after: away.schedule, moved: [...back.moved, ...away.moved], trip: { ...form, moves: away.moves } };
    });
    return { edits, changes };
  }, [plans, inputs, today]);

  const preview = useCallback((form: TripForm): TripPreview => {
    const { edits, changes } = work(form);
    const sessions = edits.flatMap((e) => tripSessions(e.after, form.from < today ? today : form.from, form.until));
    return { lifts: sessions.filter(usesGear), runs: sessions.filter((d) => d.activity_type === 'run').length, changes: [...changes].sort((a, b) => (a.from < b.from ? -1 : 1)) };
  }, [work, today]);

  const save = useCallback(async (form: TripForm | null) => {
    for (const { plan, before, after, moved, trip } of work(form).edits) {
      if (!form && !plan.trip) continue;
      if (moved.length) await movePlanDayRoutes(plan.id, moved);
      await clearBuiltWorkouts(plan.id).catch(() => {});
      const { trip: old, ...rest } = plan;
      // Today is only built again when today really changes.
      const wasAway = !!old && today >= old.from && today <= old.until;
      const isAway = !!trip && today >= trip.from && today <= trip.until;
      const gearChanged = wasAway !== isAway || (isAway && JSON.stringify(old?.equipment) !== JSON.stringify(trip?.equipment));
      saveActivePlan({
        ...rest, ...(trip ? { trip } : {}), ...(plan.schedule ? { schedule: after } : {}),
        ...(trip && !old ? { coachLog: logChange(plan, today, `Plan fitted around your trip`) } : {}),
        ...(gearChanged || dayOf(before, today) !== dayOf(after, today) ? { todayChangedAt: Date.now() } : {}),
      }, after);
    }
  }, [work, saveActivePlan, today]);

  /** Sessions on each day of the trip, as planned without it. The event itself can't be a day off. */
  const sessionsBetween = useCallback((from: string, until: string): DayPrescription[] =>
    work(null).edits.flatMap((e) => daysOf(e.after)).filter((d) => !d.is_rest && !isEventDay(d) && d.date >= (from < today ? today : from) && d.date <= until)
      .sort((a, b) => (a.date < b.date ? -1 : 1)), [work, today]);

  return { today, current, preview, sessionsBetween, start: (form: TripForm) => save(form), end: () => save(null) };
}
