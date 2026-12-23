// Mounted once in the tab layout: awards monthly medals from history and celebrates each new one.
import React, { useEffect, useState } from 'react';
import MonthlyMedalShowcase from '@/components/medals/MonthlyMedalShowcase';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { newMedals, useMonthlyStore } from '@/services/monthlyChallenge';
import { useOpenSheets } from '@/services/openSheets';
import { usePlanMedalStore } from '@/services/planMedals';
import { duration } from '@/theme/motion';

export default function MonthlyMedalHost() {
  const { runHistory, status } = useRun();
  const { workoutHistory, isWorkoutActive } = useWorkoutTracking();
  const loaded = useMonthlyStore((s) => s.loaded);
  const medals = useMonthlyStore((s) => s.medals);
  const award = useMonthlyStore((s) => s.award);
  const medal = useMonthlyStore((s) => s.queue[0]);
  const next = useMonthlyStore((s) => s.next);
  const planShowing = usePlanMedalStore((s) => !!s.celebrate);

  useEffect(() => {
    if (loaded) award(newMedals(medals, runHistory, workoutHistory));
  }, [loaded, medals, runHistory, workoutHistory, award]);

  // Never over a live workout or run, and never on top of a plan medal.
  const due = !!medal && !isWorkoutActive && status === 'idle' && !planShowing;

  // Nor over a drawer (the Welcome sheet opens by itself): wait until it has closed and slid away.
  const sheets = useOpenSheets((s) => s.count);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!due) { setOpen(false); return; }
    if (open || sheets > 0) return;
    const t = setTimeout(() => setOpen(true), duration.slow * 2);
    return () => clearTimeout(t);
  }, [due, open, sheets]);

  // Counts as a sheet itself, so the Welcome sheet and the first-time tours wait for it.
  useEffect(() => {
    if (!open) return;
    useOpenSheets.getState().opened();
    return () => useOpenSheets.getState().closed();
  }, [open]);

  if (!due || !open) return null;
  return <MonthlyMedalShowcase medal={medal} onClose={next} />;
}
