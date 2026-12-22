// Mounted once in the tab layout: awards monthly medals from history and celebrates each new one.
import React, { useEffect } from 'react';
import MonthlyMedalShowcase from '@/components/medals/MonthlyMedalShowcase';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { newMedals, useMonthlyStore } from '@/services/monthlyChallenge';
import { usePlanMedalStore } from '@/services/planMedals';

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
  if (!medal || isWorkoutActive || status !== 'idle' || planShowing) return null;
  return <MonthlyMedalShowcase key={`${medal.kind}-${medal.month}-${medal.tier}`} medal={medal} onClose={next} />;
}
