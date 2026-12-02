import { useMemo } from 'react';
import { useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';

const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The data every Insights tab reads. Free accounts see the last 7 days in every analytic (one rule,
 * applied once here, instead of per card). Awards use the full history so earned badges never
 * disappear for a free account.
 */
export function useInsightsSource() {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const { hasPro, openPaywall } = useSubscription();

  const cutoff = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return dateKey(d);
  }, []);

  const history = useMemo(
    () => (hasPro ? tracking.workoutHistory : tracking.workoutHistory.filter((l) => l.date >= cutoff)),
    [hasPro, tracking.workoutHistory, cutoff],
  );
  const prHistory = useMemo(
    () => (hasPro ? tracking.prHistory : tracking.prHistory.filter((p) => p.date >= cutoff)),
    [hasPro, tracking.prHistory, cutoff],
  );

  return {
    ctx,
    hasPro,
    openPaywall,
    /** Gated: last 7 days when free. */
    history,
    prHistory,
    /** Always everything (for Awards). */
    fullHistory: tracking.workoutHistory,
    fullPRs: tracking.prHistory,
    runHistory: run.runHistory,
  };
}
