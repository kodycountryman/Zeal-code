import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppContext } from '@/context/AppContext';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { healthService } from '@/services/healthService';
import { checkHealthForReview, fillRoutesFromHealth, flushPendingHealthWrites, mergeFromHealth, syncFromHealth, useHealthReview, useHealthSyncStatus } from '@/services/healthSync';

// Pulls new workouts from Apple Health / Health Connect when the app opens or returns to the
// foreground (at most every 15 minutes; see healthSync). Renders nothing.
//
// On a cold launch AppContext re-initialises HealthKit in the background. Every read here waits
// for that (healthService.ready) rather than finding Health "not connected" and quitting, which
// is what used to stop the launch sync.

const WATCH_CHECK_MS = 60 * 1000;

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

  // The saved last-sync time and "Ask before importing" choice must be read before the first
  // pull, or it would run the wrong path (review vs silent import) on the defaults.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    void Promise.all([useHealthSyncStatus.getState().hydrate(), useHealthReview.getState().hydrate()])
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!enabled || !ready || !hydrated) return;
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      try {
        if (!(await healthService.ensureConnected())) {
          __DEV__ && console.log('[HealthAutoSync] Health not connected; skipping');
          return;
        }
        const askFirstNow = useHealthReview.getState().askFirst;
        __DEV__ && console.log('[HealthAutoSync] refresh', askFirstNow ? '(review)' : '(silent import)');
        await flushPendingHealthWrites();
        await (askFirstNow ? review() : sync(false));
        await merge(false);
      } finally {
        running = false;
      }
    };
    void refresh();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => sub.remove();
  }, [enabled, ready, hydrated, sync, merge, review, askFirst]);

  // A session just saved or imported: look for its Health data straight away.
  const count = tracking.workoutHistory.length + run.runHistory.length;
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setTimeout(() => { void merge(true); }, 3000);
    return () => clearTimeout(timer);
  }, [enabled, ready, count, merge]);

  // Watch apps hand their workout over minutes later, often while Zeal is open on the finished
  // workout. mergeFromHealth decides whether there is anything worth looking for yet.
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void merge(false);
    }, WATCH_CHECK_MS);
    return () => clearInterval(timer);
  }, [enabled, ready, merge]);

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
