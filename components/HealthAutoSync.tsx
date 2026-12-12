import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { checkHealthForReview, fillRoutesFromHealth, flushPendingHealthWrites, mergeFromHealth, syncFromHealth, useHealthReview, useHealthSyncStatus } from '@/services/healthSync';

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

  // "Ask before importing": scan and open the review sheet instead of adding anything silently.
  const review = useCallback(() => {
    const { tracking: t, run: r } = latest.current;
    return checkHealthForReview({ workouts: t.workoutHistory, runs: r.runHistory, mapStyle: mapHealthActivityToZealStyle });
  }, []);
  const askFirst = useHealthReview((st) => st.askFirst);

  const merge = useCallback((force = false) => {
    const { tracking: t, run: r } = latest.current;
    void fillRoutesFromHealth({ runs: r.runHistory, applyRuns: r.applyHealthRunData });
    return mergeFromHealth(
      { workouts: t.workoutHistory, runs: r.runHistory, applyWorkouts: t.applyHealthData, applyRuns: r.applyHealthRunData },
      { force },
    );
  }, []);

  useEffect(() => { void useHealthSyncStatus.getState().hydrate(); void useHealthReview.getState().hydrate(); }, []);

  useEffect(() => {
    if (!enabled || !ready) return;
    const refresh = () => {
      void flushPendingHealthWrites();
      void (askFirst ? review() : sync(false));
      void merge(false);
    };
    refresh();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => sub.remove();
  }, [enabled, ready, sync, merge, review, askFirst]);

  // A session just saved or imported: look for its Health data straight away.
  const count = tracking.workoutHistory.length + run.runHistory.length;
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setTimeout(() => { void merge(true); }, 3000);
    return () => clearTimeout(timer);
  }, [enabled, ready, count, merge]);

  return null;
}

/** Manual "Sync now" from Settings. Resolves to how many items were added. */
export function useSyncHealthNow() {
  const tracking = useWorkoutTracking();
  const run = useRun();
  return useCallback(async () => {
    await flushPendingHealthWrites();
    const added = await syncFromHealth(
      {
        workouts: tracking.workoutHistory,
        runs: run.runHistory,
        importWorkouts: tracking.importHealthWorkouts,
        importRuns: run.importHealthRuns,
        mapStyle: mapHealthActivityToZealStyle,
      },
      { force: true },
    );
    await fillRoutesFromHealth({ runs: run.runHistory, applyRuns: run.applyHealthRunData });
    await mergeFromHealth(
      { workouts: tracking.workoutHistory, runs: run.runHistory, applyWorkouts: tracking.applyHealthData, applyRuns: run.applyHealthRunData },
      { force: true },
    );
    return added;
  }, [tracking, run]);
}
