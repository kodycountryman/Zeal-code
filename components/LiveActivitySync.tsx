import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import { planSession, formatStepTarget, type SessionStep } from '@/services/workoutSession';
import { warmupSlot } from '@/services/warmupSets';
import {
  syncWorkoutSession,
  consumePendingLogs,
  endWorkoutSession,
  addExternalLogListener,
  type SessionQueueStep,
  type SessionMeta,
  type SessionState,
} from '@/modules/zeal-live-activity/src';

// ─────────────────────────────────────────────────────────────────
// Keeps the workout Live Activity (Lock Screen, Dynamic Island, Control Center
// quick-log) in step with the workout in the app. Renders nothing.
//
//  • While a workout runs, every change republishes the sets still to do (from
//    the session engine) and the rest countdown, so the activity always shows
//    the NEXT set and its rest bar drains in real time.
//  • Sets logged from the Lock Screen are applied to the workout as soon as the
//    app runs again (immediately if it's open), including the rest they started.
//  • The activity ends when the workout is finished or discarded.
// ─────────────────────────────────────────────────────────────────

function stepSubtitle(step: SessionStep): string {
  const set = step.warmup
    ? `Warm-up ${warmupSlot(step.setIndex) + 1} of ${step.setCount}`
    : `Set ${step.setIndex + 1} of ${step.setCount}`;
  if (step.group.exercises.length < 2) return set;
  const label = step.group.groupType === 'superset' ? 'Superset' : 'Circuit';
  return `${label} · ${set}`;
}

function toQueueStep(step: SessionStep): SessionQueueStep {
  return {
    key: step.key,
    exerciseId: step.exercise.id,
    setIndex: step.setIndex,
    title: step.exercise.name,
    subtitle: stepSubtitle(step),
    detail: formatStepTarget(step),
    restAfterSec: step.restAfterSec,
    weight: step.showWeight ? step.weight : null,
    reps: step.reps,
    setCount: step.setCount,
    warmup: !!step.warmup,
  };
}

/**
 * What the activity shows for this queue. Mirrors ZealSessionStore.currentState
 * (targets/widget/_shared/ZealSessionStore.swift), which does the same after a
 * Lock Screen log: keep the two in step.
 */
export function activityState(queue: SessionQueueStep[], meta: SessionMeta, resting: boolean): SessionState {
  const head = queue[0];
  if (!head) return { title: 'All sets logged', subtitle: 'Open Zeal+ to finish', detail: '', canLog: false };
  const state: SessionState = {
    title: head.title,
    subtitle: head.subtitle,
    detail: head.detail,
    canLog: true,
    // Warm-ups carry negative set indexes (warmupSlot); the dots count from 0.
    setIndex: head.warmup ? warmupSlot(head.setIndex) : head.setIndex,
    setCount: head.setCount,
    isLastSet: queue.length === 1 && !head.warmup,
    upNext: null,
  };
  if (resting) {
    const target = head.detail ? ` · ${head.detail}` : '';
    const firstOfExercise = head.warmup ? warmupSlot(head.setIndex) === 0 : head.setIndex === 0;
    if (firstOfExercise && meta.prevTitle && meta.prevTitle !== head.title) {
      // The exercise just finished stays on screen, all its dots filled.
      state.title = meta.prevTitle;
      state.setIndex = meta.prevSetCount;
      state.setCount = meta.prevSetCount;
      state.upNext = head.title + target;
    } else {
      state.upNext = `${head.warmup ? `Warm-up ${warmupSlot(head.setIndex) + 1}` : `Set ${head.setIndex + 1}`}${target}`;
    }
  }
  return state;
}

function fmtDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:00` : `${m}:00`;
}

export default function LiveActivitySync() {
  const tracking = useWorkoutTracking();
  const ctx = useAppContext();
  const { accent } = useZealTheme();
  const restRemaining = useRestTimeRemaining();

  const workout = tracking.activeWorkout;
  const active = tracking.isWorkoutActive && !!workout && workout.workout.length > 0;

  const plan = useMemo(
    () => (active && workout ? planSession(workout, tracking.previewSets, ctx.restBetweenSets, tracking.previewWarmups) : null),
    [active, workout, tracking.previewSets, tracking.previewWarmups, ctx.restBetweenSets],
  );

  // ── Apply sets logged outside the app ───────────────────────────────────
  const workoutRef = useRef(workout);
  workoutRef.current = workout;
  const activeRef = useRef(active);
  activeRef.current = active;
  const applyRef = useRef(tracking.applyExternalSetLogs);
  applyRef.current = tracking.applyExternalSetLogs;
  const cancelRestRef = useRef(tracking.cancelRestTimer);
  cancelRestRef.current = tracking.cancelRestTimer;
  const [syncTick, setSyncTick] = useState(0);

  const reconcile = useCallback(() => {
    const w = workoutRef.current;
    if (!activeRef.current || !w) return;
    const { logs, rest, restSkipped } = consumePendingLogs();
    if (logs.length > 0) {
      const exercises = [...w.workout, ...(w.coreFinisher ?? [])];
      const entries = logs.flatMap(log => {
        const exercise = exercises.find(e => e.id === log.exerciseId);
        return exercise
          ? [{ exercise, setIndex: log.setIndex, weight: log.weight ?? undefined, reps: log.reps ?? undefined }]
          : [];
      });
      const restWindow = rest && rest.end * 1000 > Date.now()
        ? { endsAt: rest.end * 1000, totalSeconds: Math.max(1, Math.round(rest.end - rest.start)) }
        : null;
      __DEV__ && console.log('[LiveActivity] Applying', entries.length, 'set(s) logged outside the app');
      applyRef.current(entries, restWindow);
    } else if (restSkipped) {
      __DEV__ && console.log('[LiveActivity] Rest skipped outside the app');
      cancelRestRef.current();
    }
    // Republish either way: the queue on the Lock Screen may be ahead of ours.
    setSyncTick(t => t + 1);
  }, []);

  useEffect(() => {
    reconcile();
    const appState = AppState.addEventListener('change', s => { if (s === 'active') reconcile(); });
    const external = addExternalLogListener(reconcile);
    return () => {
      appState.remove();
      external.remove();
    };
  }, [reconcile]);

  // ── Publish the session ─────────────────────────────────────────────────
  const restEndsAt = tracking.isRestActive && restRemaining > 0 ? tracking.restEndsAtRef.current : 0;
  // Stable while a countdown runs; changes when rest starts, ends, or is adjusted ±15s.
  const restKey = Math.round(restEndsAt / 2000);

  // The widget picks its rest-bar color from the time left each time it renders,
  // so while a rest runs, republish every few seconds to keep the color easing
  // green → yellow → red.
  useEffect(() => {
    if (!active || restKey === 0) return;
    const id = setInterval(() => setSyncTick(t => t + 1), 6000);
    return () => clearInterval(id);
  }, [active, restKey]);

  useEffect(() => {
    if (!active || !plan || !workout) return;
    const queue = plan.remaining.map(toQueueStep);
    const head = queue[0];
    const rest = restEndsAt > Date.now()
      ? { start: (restEndsAt - Math.max(1, tracking.restTimeTotal) * 1000) / 1000, end: restEndsAt / 1000 }
      : null;
    const prev = [...plan.allSteps].reverse().find(st => st.done);
    const meta: SessionMeta = {
      workoutName: workout.split || 'Workout',
      accentHex: accent,
      setsTotal: plan.totalCount,
      setsDone: plan.doneCount,
      workoutStart: Date.now() / 1000 - tracking.workoutElapsedRef.current,
      prevTitle: prev?.exercise.name ?? null,
      prevSetCount: prev?.setCount ?? null,
    };
    void syncWorkoutSession({
      meta,
      queue,
      rest,
      state: activityState(queue, meta, !!rest),
    }).then(result => {
      __DEV__ && console.log('[LiveActivity] sync:', result, head ? `next=${head.title} ${head.detail}` : 'done', rest ? `rest→${Math.round(rest.end - Date.now() / 1000)}s` : '');
      // Sets were logged on the Lock Screen since our last look: apply them first.
      if (result === 'pending') reconcile();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, plan, restKey, syncTick]);

  // ── End with the workout ────────────────────────────────────────────────
  // A finished workout (a new history entry) leaves a Done card for a few
  // minutes; a discarded one ends the activity at once.
  const wasActiveRef = useRef(false);
  const lastLogIdRef = useRef<string | null>(null);
  const newestLog = tracking.workoutHistory[0];
  useEffect(() => {
    if (active) {
      if (!wasActiveRef.current) lastLogIdRef.current = newestLog?.id ?? null;
      wasActiveRef.current = true;
    } else if (wasActiveRef.current) {
      wasActiveRef.current = false;
      const saved = newestLog && newestLog.id !== lastLogIdRef.current && !newestLog.isManualLog ? newestLog : null;
      void endWorkoutSession(saved ? {
        title: 'Nice work, workout saved',
        stats: [
          { label: 'Time', value: fmtDuration(saved.duration) },
          { label: 'Sets', value: String(saved.totalSets) },
          { label: 'Volume', value: `${Math.round(saved.totalVolume).toLocaleString()} lb` },
        ],
      } : null);
    }
  }, [active, newestLog]);

  // A workout doesn't survive the app being closed, so an activity still showing
  // at launch is left over: end it once the app has had time to restore state.
  useEffect(() => {
    const t = setTimeout(() => {
      if (!activeRef.current) void endWorkoutSession();
    }, 5000);
    return () => clearTimeout(t);
  }, []);

  return null;
}
