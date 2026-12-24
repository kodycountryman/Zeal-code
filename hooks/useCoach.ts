// The Coach's state for Home: what to suggest today, and accepting, keeping or undoing it.
// The rules are in services/planCoach.ts; this reads both active plans and saves the answer.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { coachDay, coachSuggestion, missedNote, missedYesterday, sessionName, type CoachInput, type CoachSuggestion } from '@/services/planCoach';
import { movePlanDayRoutes, restorePlanDayRoutes } from '@/services/planDayRoutes';
import type { GeneratedPlanSchedule } from '@/services/planEngine';
import { paceSuggestion, type PaceSuggestion } from '@/services/paceCheck';
import { clearDaysOff, tripOn } from '@/services/planTrip';
import { RUN_PLAN_CONFIGS } from '@/services/planConstants';

/** The plan as it was before today's accepted change. Kept on this phone, for that day only. */
const UNDO_KEY = '@zeal_coach_undo_v1';

interface Undo {
  date: string;
  planId: string;
  title: string;
  before: Pick<WorkoutPlan, 'endDate' | 'planLength' | 'missedDays' | 'paceScale' | 'coachLog'>;
  /** The trip as it stood. A trip started or ended since moved days this undo knows nothing about. */
  trip: string;
  schedule: GeneratedPlanSchedule;
  routes: Record<string, string>;
}

const tripKey = (plan: WorkoutPlan) => JSON.stringify(plan.trip ?? null);
/** Enough for a week's recap. */
const LOG_LENGTH = 12;
export const logChange = (plan: WorkoutPlan, date: string, title: string) => [...(plan.coachLog ?? []), { date, title }].slice(-LOG_LENGTH);

export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Today's date, kept right when the app is left open overnight. */
export function useToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setToday(localToday()); });
    return () => sub.remove();
  }, []);
  return today;
}

export const dayOf = (schedule: GeneratedPlanSchedule, date: string) => JSON.stringify(schedule.weeks.flatMap((w) => w.days).find((d) => d.date === date));

export async function clearBuiltWorkouts(planId: string) {
  const prefix = `@zeal_plan_day_workout_${planId}_`;
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}

type Input = CoachInput & { plan: WorkoutPlan };

/** Both active plans, ready for the rules. */
export function useCoachInputs(today: string): Input[] {
  const { activePlan, planSchedule, activeRunPlan, runPlanSchedule, specialLifeCase } = useAppContext();
  const { workoutHistory } = useWorkoutTracking();
  const { runHistory } = useRun();
  return useMemo(() => {
    const runDates = new Set(runHistory.map((r) => r.date));
    const workoutDates = new Set(workoutHistory.map((w) => w.date));
    const shared = { today, runDates, workoutDates, gentle: specialLifeCase !== 'none' };
    const out: Input[] = [];
    if (activePlan && planSchedule) out.push({ plan: activePlan, schedule: planSchedule, other: activeRunPlan && !activeRunPlan.pausedAt ? runPlanSchedule ?? undefined : undefined, ...shared });
    if (activeRunPlan && runPlanSchedule) out.push({ plan: activeRunPlan, schedule: runPlanSchedule, other: activePlan && !activePlan.pausedAt ? planSchedule ?? undefined : undefined, ...shared });
    return out;
  }, [activePlan, planSchedule, activeRunPlan, runPlanSchedule, specialLifeCase, workoutHistory, runHistory, today]);
}

export type CoachState =
  | { state: 'suggest'; today: string; suggestion: CoachSuggestion; accept: () => void; keep: () => void }
  | { state: 'accepted'; title: string; undo?: () => void }
  | { state: 'trip'; until: string; gear: string }
  | { state: 'missed'; name: string }
  | null;

export function useCoach(): CoachState {
  const { saveActivePlan } = useAppContext();
  const { historyLoaded, isWorkoutActive } = useWorkoutTracking();
  const run = useRun();
  const { hasPro, proStatusReady } = useSubscription();
  const today = useToday();
  const inputs = useCoachInputs(today);
  const [undo, setUndo] = useState<Undo | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(UNDO_KEY).then((raw) => { if (raw) setUndo(JSON.parse(raw) as Undo); }).catch(() => {});
  }, []);

  // Runs and workouts load after the plan does; until then every past day would look missed.
  const ready = historyLoaded && run.loaded && proStatusReady && !isWorkoutActive && (run.status === 'idle' || run.status === 'completed');
  const answered = inputs.some((i) => i.plan.coachAnsweredOn === today);

  // One card a day, whichever plan it is about.
  const found = useMemo(() => {
    if (!ready || !hasPro || answered) return null;
    for (const input of inputs) {
      const suggestion = coachSuggestion(input);
      // "Skip it and carry on" has nothing to answer: the plan screen says it (missedNote).
      if (suggestion?.result) return { input, suggestion };
    }
    for (const input of inputs) {
      const goal = input.plan.runGoalId ?? input.plan.goalId;
      const suggestion = paceSuggestion({
        plan: input.plan, schedule: input.schedule, today, runs: run.runHistory, metric: run.preferences.units === 'metric',
        raceMiles: (RUN_PLAN_CONFIGS as Record<string, { raceDistanceMiles: number | null } | undefined>)[goal]?.raceDistanceMiles,
      });
      if (suggestion) return { input, suggestion };
    }
    return null;
  }, [ready, hasPro, answered, inputs, today, run.runHistory, run.preferences.units]);

  const accept = useCallback(async () => {
    if (!found) return;
    const { input: { plan, schedule }, suggestion } = found;
    if (!suggestion.result) return;
    const daysOff = plan.trip?.daysOff ?? [];
    // Doing a week again must not put sessions back on travel days.
    const cleared = clearDaysOff({ schedule: suggestion.result.schedule, today, daysOff, done: new Set(plan.completedDays ?? []), other: found.input.other });
    const result = { ...suggestion.result, schedule: cleared.schedule, moved: [...suggestion.result.moved, ...cleared.moved] };
    const ratio = suggestion.kind === 'paces' ? (suggestion as PaceSuggestion).ratio : null;
    const trip = plan.trip && cleared.moves.length ? { ...plan.trip, moves: [...plan.trip.moves, ...cleared.moves] } : plan.trip;
    const routes = await movePlanDayRoutes(plan.id, result.moved);
    const saved: Undo = {
      date: today, planId: plan.id, title: suggestion.done ?? 'Plan updated', schedule, routes,
      before: { endDate: plan.endDate, planLength: plan.planLength, missedDays: plan.missedDays, paceScale: plan.paceScale, coachLog: plan.coachLog },
      trip: JSON.stringify(trip ?? null),
    };
    await AsyncStorage.setItem(UNDO_KEY, JSON.stringify(saved)).catch(() => {});
    await clearBuiltWorkouts(plan.id).catch(() => {});
    setUndo(saved);
    saveActivePlan({
      ...plan, endDate: result.endDate, planLength: result.planLength, missedDays: result.missedDays, coachAnsweredOn: today,
      coachLog: logChange(plan, today, suggestion.done ?? 'Plan updated'),
      ...(trip ? { trip } : {}),
      ...(ratio ? { paceScale: (plan.paceScale ?? 1) * ratio, pacesAnsweredOn: today } : {}),
      ...(plan.schedule ? { schedule: result.schedule } : {}),
      ...(dayOf(schedule, today) !== dayOf(result.schedule, today) ? { todayChangedAt: Date.now() } : {}),
    }, result.schedule);
  }, [found, saveActivePlan, today]);

  const keep = useCallback(() => {
    if (found) saveActivePlan({ ...found.input.plan, coachAnsweredOn: today, ...(found.suggestion.kind === 'paces' ? { pacesAnsweredOn: today } : {}) });
  }, [found, saveActivePlan, today]);

  const changed = undo?.date === today ? inputs.find((i) => i.plan.id === undo.planId && tripKey(i.plan) === undo.trip) : undefined;
  const putBack = useCallback(async () => {
    if (!undo || !changed) return;
    const { plan, schedule } = changed;
    await restorePlanDayRoutes(plan.id, undo.routes);
    await clearBuiltWorkouts(plan.id).catch(() => {});
    await AsyncStorage.removeItem(UNDO_KEY).catch(() => {});
    setUndo(null);
    saveActivePlan({
      // pacesAnsweredOn stays: undoing is an answer, so the same runs don't bring the card back tomorrow.
      ...plan, ...undo.before,
      ...(plan.schedule ? { schedule: undo.schedule } : {}),
      ...(dayOf(schedule, today) !== dayOf(undo.schedule, today) ? { todayChangedAt: Date.now() } : {}),
    }, undo.schedule);
  }, [undo, changed, saveActivePlan, today]);

  if (!ready) return null;
  if (found) return { state: 'suggest', today, suggestion: found.suggestion, accept: () => { void accept(); }, keep };
  if (undo && changed) {
    // Once today's session is done, putting the old plan back would lose it.
    const doneToday = !!changed.plan.completedDays?.includes(today) || (changed.plan.mode === 'run' && !!changed.runDates?.has(today));
    return { state: 'accepted', title: undo.title, undo: doneToday ? undefined : () => { void putBack(); } };
  }
  const trip = inputs.map((i) => tripOn(i.plan, today)).find((t) => !!t);
  if (hasPro && trip) return { state: 'trip', until: coachDay(trip.until, today), gear: trip.gearName };
  if (!hasPro) {
    const missed = inputs.map(missedYesterday).find((d) => !!d);
    if (missed) return { state: 'missed', name: sessionName(missed) };
  }
  return null;
}

/** What the plan screen says about missed days: only what the app will really do. */
export function useMissedNote(planId: string | undefined): string {
  const { hasPro } = useSubscription();
  const inputs = useCoachInputs(useToday());
  return useMemo(() => {
    const input = inputs.find((i) => i.plan.id === planId);
    // The card shows for one plan a day, so the other plan's screen must not point to it.
    const answered = inputs.some((i) => i.plan.coachAnsweredOn === i.today);
    const first = hasPro && !answered ? inputs.find((i) => coachSuggestion(i)?.result) : undefined;
    return input ? missedNote(input, hasPro, first === input) : '';
  }, [inputs, planId, hasPro]);
}
