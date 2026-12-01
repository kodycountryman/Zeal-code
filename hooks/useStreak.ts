import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { addDays, computeStreak, useStreakStartStore, ymd } from '@/services/streak';

/** The current streak (see services/streak.ts): counts every day, rest days included; ends after 3 days with nothing logged. */
export function useStreak(): number {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const start = useStreakStartStore((s) => s.start);
  const loaded = useStreakStartStore((s) => s.loaded);
  const setStart = useStreakStartStore((s) => s.setStart);
  const [today, setToday] = useState(() => ymd(new Date()));

  // Roll to the new day when the app comes back to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(ymd(new Date()));
    });
    return () => sub.remove();
  }, []);

  // First time: carry the old login streak over as the starting point (or begin today for a new account).
  useEffect(() => {
    if (!loaded || start) return;
    const legacy = ctx.streak >= 1 && ctx.lastStreakDate ? addDays(ctx.lastStreakDate, -(ctx.streak - 1)) : today;
    setStart(legacy > today ? today : legacy);
  }, [loaded, start, ctx.streak, ctx.lastStreakDate, today, setStart]);

  const dates = useMemo(() => {
    const out: string[] = [];
    for (const w of tracking.workoutHistory) out.push(w.date);
    for (const r of run.runHistory) out.push(r.date);
    return out;
  }, [tracking.workoutHistory, run.runHistory]);

  const result = useMemo(() => (start ? computeStreak(dates, start, today) : null), [dates, start, today]);

  // A reset moves the start date; remember it so the new streak keeps counting up from there.
  useEffect(() => {
    if (result && start && result.start !== start) setStart(result.start);
  }, [result, start, setStart]);

  return result ? result.streak : Math.max(1, ctx.streak);
}
