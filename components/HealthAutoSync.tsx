import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { syncFromHealth, useHealthSyncStatus } from '@/services/healthSync';

// Pulls new workouts from Apple Health / Health Connect when the app opens or returns to the
// foreground (at most every few hours; see healthSync). Renders nothing.

export default function HealthAutoSync() {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();

  const enabled = ctx.healthConnected && ctx.healthSyncEnabled && Platform.OS !== 'web';
  const ready = ctx.loaded && tracking.historyLoaded && run.loaded;

  // Always read the latest histories when the app-state callback fires.
  const latest = useRef({ tracking, run });
  latest.current = { tracking, run };

  const sync = useCallback((force = false) => {
    const { tracking: t, run: r } = latest.current;
    return syncFromHealth(
      {
        workouts: t.workoutHistory,
        runs: r.runHistory,
        importWorkouts: t.importHealthWorkouts,
        importRuns: r.importHealthRuns,
        mapStyle: mapHealthActivityToZealStyle,
      },
      { force },
    );
  }, []);

  useEffect(() => { void useHealthSyncStatus.getState().hydrate(); }, []);

  useEffect(() => {
    if (!enabled || !ready) return;
    void sync(false);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void sync(false);
    });
    return () => sub.remove();
  }, [enabled, ready, sync]);

  return null;
}

/** Manual "Sync now" from Settings. Resolves to how many items were added. */
export function useSyncHealthNow() {
  const tracking = useWorkoutTracking();
  const run = useRun();
  return useCallback(() => syncFromHealth(
    {
      workouts: tracking.workoutHistory,
      runs: run.runHistory,
      importWorkouts: tracking.importHealthWorkouts,
      importRuns: run.importHealthRuns,
      mapStyle: mapHealthActivityToZealStyle,
    },
    { force: true },
  ), [tracking, run]);
}
