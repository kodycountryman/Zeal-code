import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { localToday } from '@/hooks/useToday';
import { useWatchPlan } from '@/hooks/useWatchPlan';
import { dropFromInbox, onWatchLogs, onWatchStatus, publishPlan, watchInbox, watchStatus } from '@/modules/zeal-watch-link/src';
import {
  activeSeconds, newMarks, placeLift, planFingerprint, readWatchLog, runFromWatch, setsByExercise, withClosed, type WatchLog,
} from '@/services/watchLink';
import { watchRecording } from '@/services/watchRecording';

// ─────────────────────────────────────────────────────────────────
// Keeps Zeal+ on Apple Watch in step with the iPhone. Renders nothing, and does
// nothing until the watch app is installed.
//
//  • Every change to today goes down: the workout's sets, the rest, the run.
//  • What the watch did comes up and lands on the workout that is open, opens the
//    same workout here, or is saved on its own (services/watchLink.ts decides).
// ─────────────────────────────────────────────────────────────────

const CLOSED_KEY = '@zeal_watch_closed_v1';

export default function WatchSync() {
  const [installed, setInstalled] = useState(() => watchStatus().installed);
  useEffect(() => {
    const status = onWatchStatus((s) => setInstalled(s.installed));
    setInstalled(watchStatus().installed);
    return () => status.remove();
  }, []);
  return installed ? <WatchLink /> : null;
}

function WatchLink() {
  const ctx = useAppContext();
  const run = useRun();
  const tracking = useWorkoutTracking();
  const now = useRef({ ctx, run, tracking });
  now.current = { ctx, run, tracking };

  /** How far each session has been taken in. Kept only while the app runs: after a restart the workout is rebuilt from the whole log. */
  const [acks, setAcks] = useState<Record<string, number>>({});
  const acksRef = useRef(acks);
  const [closed, setClosed] = useState<string[] | null>(null);
  const closedRef = useRef<string[]>([]);
  /** The watch session the open workout belongs to. */
  const bound = useRef<string | null>(null);
  /** Ended on the watch: finish here once its last sets are in. */
  const [finishing, setFinishing] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(CLOSED_KEY).then((raw) => {
      const list = raw ? JSON.parse(raw) : [];
      closedRef.current = Array.isArray(list) ? list : [];
    }).catch(() => {}).finally(() => setClosed(closedRef.current));
  }, []);

  const close = useCallback((id: string) => {
    closedRef.current = withClosed(closedRef.current, id);
    setClosed(closedRef.current);
    AsyncStorage.setItem(CLOSED_KEY, JSON.stringify(closedRef.current)).catch(() => {});
    dropFromInbox([id]);
    if (bound.current === id) {
      bound.current = null;
      watchRecording.current = null;
    }
  }, []);


  const applySets = useCallback((log: WatchLog, workout: { workout: any[]; coreFinisher?: any[] | null }) => {
    const applied = acksRef.current[log.id] ?? 0;
    bound.current = log.id;
    watchRecording.current = {
      id: log.id, inHealth: log.inHealth, heartAverage: log.heartAverage, heartMax: log.heartMax, calories: log.calories,
      ended: log.endedAt === null ? null : { startedAt: log.startedAt, endedAt: log.endedAt, seconds: activeSeconds(log, log.endedAt) },
    };
    if (log.rev <= applied) return;
    const exercises = [...workout.workout, ...(workout.coreFinisher ?? [])];
    const entries = newMarks(log, applied).flatMap((m) => {
      const exercise = exercises.find((e) => e.id === m.exerciseId);
      return exercise ? [{ exercise, setIndex: m.setIndex, weight: m.weight, reps: m.reps, done: m.done, overwrite: true }] : [];
    });
    const rest = log.rest && log.rest.end * 1000 > Date.now()
      ? { endsAt: log.rest.end * 1000, totalSeconds: Math.max(1, Math.round(log.rest.end - log.rest.start)) }
      : null;
    now.current.tracking.applyExternalSetLogs(entries, rest);
    if (!rest) now.current.tracking.cancelRestTimer();
    acksRef.current = { ...acksRef.current, [log.id]: log.rev };
    setAcks(acksRef.current);
  }, []);

  const saveRun = useCallback(async (log: WatchLog) => {
    const { run: runs, ctx: app } = now.current;
    const saved = log.ending === 'finished' ? runFromWatch(log, runs.preferences.units) : null;
    // Closed first: saving takes a moment, and a second copy may arrive meanwhile.
    close(log.id);
    if (!saved || runs.runHistory.some((r) => r.id === saved.id)) return;
    const { trainingScore } = await runs.saveRun(saved, { fromWatch: true });
    app.setTargetDone(app.targetDone + trainingScore);
    // A run on a hybrid plan's run day completes that day (as on the Run tab).
    if (saved.planId && app.activePlan?.id === saved.planId) app.markDayCompleted(saved.date);
    app.saveState();
  }, [close]);

  const takeIn = useCallback(() => {
    const { tracking: t } = now.current;
    if (!closed || !t.historyLoaded) return;
    const today = localToday();
    for (const raw of watchInbox()) {
      const log = readWatchLog(raw);
      if (!log) continue;
      if (closedRef.current.includes(log.id)) { dropFromInbox([log.id]); continue; }
      if (log.kind === 'run') {
        if (log.ending) void saveRun(log).catch((e) => __DEV__ && console.log('[Watch] run not saved:', e));
        continue;
      }
      const active = t.isWorkoutActive ? t.activeWorkout : null;
      const ready = !active && !t.workoutHistory.some((l) => l.date === today) ? t.currentGeneratedWorkout : null;
      const move = placeLift(log, { today, active, boundTo: bound.current, ready, closed: closedRef.current });
      __DEV__ && move !== 'ignore' && console.log('[Watch]', move, log.title, 'rev', log.rev);
      if (move === 'start' && ready) {
        t.startWorkout(ready, false, log.startedAt * 1000);
        applySets(log, ready);
        // One at a time: the next look sees this workout open.
        break;
      }
      if (move === 'apply' && active) {
        applySets(log, active);
        if (log.ending === 'finished') setFinishing(log.id);
      } else if (move === 'save') {
        const ended = log.endedAt ?? Math.max(...log.marks.map((m) => m.at), log.startedAt);
        t.saveWatchWorkout({
          id: `watch_${log.id}`, date: log.date, name: log.title || 'Workout', style: t.currentGeneratedWorkout?.style ?? 'Strength',
          startTime: new Date(log.startedAt * 1000).toISOString(), endTime: new Date(ended * 1000).toISOString(),
          seconds: activeSeconds({ ...log, endedAt: ended }, ended), exercises: setsByExercise(log),
          averageHeartRate: log.heartAverage === null ? null : Math.round(log.heartAverage), maxHeartRate: log.heartMax === null ? null : Math.round(log.heartMax), calories: log.calories,
        });
        close(log.id);
        // Saving rewrites the history: the next one waits until that has landed.
        break;
      } else if (move === 'close') {
        close(log.id);
      }
    }
  }, [closed, applySets, saveRun, close]);

  // Look when something arrives, when the app comes forward, and when the workout here opens or ends.
  const workoutId = tracking.activeWorkout;
  useEffect(() => {
    takeIn();
    const logs = onWatchLogs(takeIn);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') takeIn(); });
    return () => { logs.remove(); app.remove(); };
  }, [takeIn, tracking.historyLoaded, tracking.isWorkoutActive, workoutId, tracking.workoutHistory.length, tracking.currentGeneratedWorkout]);

  // The watch ended it, and its sets are on the workout now (state from before this render).
  useEffect(() => {
    if (!finishing) return;
    if (tracking.isWorkoutActive && bound.current === finishing) {
      const ended = watchRecording.current?.ended;
      if (ended) tracking.workoutElapsedRef.current = ended.seconds;
      tracking.beginPostWorkout();
    }
    close(finishing);
    setFinishing(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishing, tracking.exerciseLogs]);

  // Ended or thrown away here: the watch stops too.
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !tracking.isWorkoutActive && bound.current) close(bound.current);
    wasActive.current = tracking.isWorkoutActive;
  }, [tracking.isWorkoutActive, close]);

  // ── Today, down ─────────────────────────────────────────────────
  const plan = useWatchPlan(acks, useMemo(() => closed ?? [], [closed]));
  const sent = useRef('');
  useEffect(() => {
    if (!closed || !tracking.historyLoaded) return;
    // A press can change a few things in a row; the watch wants the result.
    const wait = setTimeout(() => {
      const print = planFingerprint(plan);
      if (print === sent.current) return;
      sent.current = print;
      publishPlan(JSON.stringify({ ...plan, sentAt: Date.now() / 1000 }));
    }, 120);
    return () => clearTimeout(wait);
  }, [plan, closed, tracking.historyLoaded]);

  return null;
}
