// The Sunday recap for Home, and the numbers in the Weekly Summary notification.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { localToday } from '@/hooks/useCoach';
import { scheduleWeeklySummary } from '@/services/notificationService';
import { addDays } from '@/services/planCoach';
import { paceRuns } from '@/services/runWalk';
import { recapSunday, weekCount, weekRecap, type WeekRecap } from '@/services/weekRecap';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';

/** Whether the card is open. The notification opens it from outside Home. */
export const useRecapOpen = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));

const SEEN_KEY = '@zeal_week_recap_seen_v1';
const MINUTE = 60_000;

/** The Sunday to recap right now. Checked each minute, so the card arrives while Home is open. */
function useRecapSunday(): string | null {
  const [sunday, setSunday] = useState(() => recapSunday(new Date()));
  useEffect(() => {
    const check = () => setSunday(recapSunday(new Date()));
    const timer = setInterval(check, MINUTE);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return sunday;
}

export function useWeekRecap(): { recap: WeekRecap | null; dismiss: () => void } {
  const { activePlan, planSchedule, activeRunPlan, runPlanSchedule, notifPrefs } = useAppContext();
  const { workoutHistory, historyLoaded } = useWorkoutTracking();
  const { runHistory, preferences, loaded } = useRun();
  const { hasPro, proStatusReady } = useSubscription();
  const sunday = useRecapSunday();
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => { AsyncStorage.getItem(SEEN_KEY).then(setSeen).catch(() => setSeen(null)); }, []);

  const ready = historyLoaded && loaded && proStatusReady;
  const plans = useMemo(() => [[activePlan, planSchedule], [activeRunPlan, runPlanSchedule]] as const, [activePlan, planSchedule, activeRunPlan, runPlanSchedule]);
  const active = useMemo(() => plans.flatMap(([plan, schedule]) => (plan && schedule && !plan.is75Hard
    ? [{ schedule, completedDays: plan.completedDays, coachLog: plan.coachLog, pausedAt: plan.pausedAt }] : [])), [plans]);
  const runDates = useMemo(() => new Set(runHistory.map((r) => r.date)), [runHistory]);
  const workoutDates = useMemo(() => new Set(workoutHistory.map((w) => w.date)), [workoutHistory]);

  const runsIn = useCallback((end: string) => {
    const runs = paceRuns(runHistory).filter((r) => r.date >= addDays(end, -6) && r.date <= end);
    const meters = runs.reduce((n, r) => n + r.distanceMeters, 0);
    const metric = preferences.units === 'metric';
    return { count: runs.length, distance: meters > 0 ? `${(meters / (metric ? METERS_PER_KM : METERS_PER_MILE)).toFixed(1)} ${metric ? 'km' : 'mi'}` : '' };
  }, [runHistory, preferences.units]);

  const recap = useMemo(() => (ready && hasPro && sunday && seen !== undefined && seen !== sunday
    ? weekRecap({ plans: active, sunday, runDates, workoutDates, distance: runsIn(sunday).distance }) : null),
  [ready, hasPro, sunday, seen, active, runDates, workoutDates, runsIn]);

  // The notification is set ahead of time, so it is set again whenever this week's numbers change.
  const today = localToday();
  useEffect(() => {
    if (!ready || !notifPrefs.weeklySummaryEnabled) return;
    const now = new Date();
    const weekday = new Date(`${today}T12:00:00`).getDay();
    // After Sunday's has gone out, the next one is about the week to come.
    const end = weekday === 0 ? addDays(today, now.getHours() < 19 ? 0 : 7) : addDays(today, 7 - weekday);
    const lifts = workoutHistory.filter((w) => w.date >= addDays(end, -6) && w.date <= end);
    const minutes = lifts.reduce((n, w) => n + (w.duration || 0), 0);
    const runs = runsIn(end);
    const { planned, done } = hasPro ? weekCount(active, end, runDates, workoutDates) : { planned: 0, done: 0 };
    void scheduleWeeklySummary({
      workouts: lifts.length, hoursStr: `${(minutes / 60).toFixed(1)}h`, sets: lifts.reduce((n, w) => n + (w.totalSets || 0), 0),
      runs: runs.count, runDistanceStr: runs.distance,
      ...(planned ? { planStr: `${done} of ${planned} sessions done` } : {}),
    });
  }, [ready, notifPrefs.weeklySummaryEnabled, today, workoutHistory, runsIn, hasPro, active, runDates, workoutDates]);

  const dismiss = useCallback(() => {
    if (!sunday) return;
    setSeen(sunday);
    AsyncStorage.setItem(SEEN_KEY, sunday).catch(() => {});
  }, [sunday]);

  return { recap, dismiss };
}
