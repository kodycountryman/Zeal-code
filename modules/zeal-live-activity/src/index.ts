import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

// ─────────────────────────────────────────────────────────────────
// Live Activity bindings (see ios/ZealLiveActivityModule.swift).
//
// The workout session API drives the Lock Screen / Dynamic Island activity and
// its quick-log button; the legacy functions keep the run activity working.
// Everything no-ops when the native module isn't present (Android, web, Expo
// Go, iOS < 17).
// ─────────────────────────────────────────────────────────────────

export type ActivityType = 'workout' | 'run';

/** One figure on the Done card. */
export interface ActivityStat { label: string; value: string }

/**
 * Run fields of the activity (see ZealActivityState in ios/ZealActivityAttributes.swift).
 * Dates are seconds since 1970; null clears a field.
 */
export interface RunFields {
  /** Run clock: seconds since 1970 the (pause-adjusted) run started; the widget ticks on its own. */
  runStart?: number | null;
  /** Run clock frozen at this many elapsed seconds (paused). Null/omitted = running. */
  runFrozen?: number | null;
  runMode?: 'run' | 'walk' | null;
  runStatus?: 'running' | 'paused' | 'autoPaused' | null;
  /** Intervals: null = none running. */
  phase?: 'work' | 'recover' | null;
  rep?: number | null;
  reps?: number | null;
  phaseStart?: number | null;
  phaseEnd?: number | null;
  phaseNote?: string | null;
  accentHex?: string | null;
}

export interface ActivityParams extends RunFields {
  type: ActivityType;
  title: string;
  /** Run: distance ("3.21 mi"). */
  subtitle: string;
  /** Run: pace ("8′42″"). */
  detail: string;
}

export interface UpdateParams extends RunFields {
  title?: string;
  subtitle?: string;
  detail?: string;
}

/** The Done card an ended activity shows until iOS clears it (a few minutes). */
export interface FinalCard {
  title: string;
  stats: ActivityStat[];
}

/** One set still to do, in order. The shape is shared with the native session store. */
export interface SessionQueueStep {
  key: string;
  exerciseId: string;
  setIndex: number;
  title: string;
  subtitle: string;
  detail: string;
  restAfterSec: number;
  weight: number | null;
  reps: number | null;
  /** Sets in this exercise, for the set dots. */
  setCount: number;
  warmup: boolean;
}

export interface SessionMeta {
  workoutName: string;
  accentHex: string;
  setsTotal: number;
  setsDone: number;
  /** Seconds since 1970 the workout started (pause-adjusted): elapsed time in the island. */
  workoutStart: number | null;
  /** The exercise of the last logged set, shown during rest after its final set. */
  prevTitle: string | null;
  prevSetCount: number | null;
}

/** What the activity shows now. Mirrors ZealSessionStore.currentState (Swift): keep in step. */
export interface SessionState {
  title: string;
  subtitle: string;
  detail: string;
  canLog: boolean;
  setIndex?: number | null;
  setCount?: number | null;
  isLastSet?: boolean;
  upNext?: string | null;
  /** During the rest before a new exercise: what the card turns into when the rest ends. */
  nextTitle?: string | null;
  nextSetIndex?: number | null;
  nextSetCount?: number | null;
}

export interface SessionPayload {
  meta: SessionMeta;
  queue: SessionQueueStep[];
  /** Seconds since 1970. */
  rest: { start: number; end: number } | null;
  /** What the activity shows now (the queue head, or a finished state). */
  state: SessionState;
}

export interface PendingLog {
  key: string;
  exerciseId: string;
  setIndex: number;
  loggedAt: number;
  weight: number | null;
  reps: number | null;
}

interface NativeModule {
  isAvailable(): boolean;
  syncWorkoutSession(payload: SessionPayload): Promise<'ok' | 'pending' | 'unavailable'>;
  consumePendingLogs(): { logs: PendingLog[]; rest: { start: number; end: number } | null };
  endWorkoutSession(final: FinalCard | null): Promise<void>;
  startActivity(params: ActivityParams): Promise<string | null>;
  updateActivity(type: string, params: UpdateParams): Promise<void>;
  startRestTimer(type: string, durationSeconds: number): Promise<void>;
  endActivity(type: string, final: FinalCard | null): Promise<void>;
  addListener(event: 'onExternalLog', listener: () => void): EventSubscription;
  addListener(event: 'onRunControl', listener: (e: { action: string }) => void): EventSubscription;
}

const native: NativeModule | null = Platform.OS === 'ios'
  ? requireOptionalNativeModule<NativeModule>('ZealLiveActivity')
  : null;

export function isLiveActivityAvailable(): boolean {
  try {
    return native?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

// ── Workout session ────────────────────────────────────────────

export async function syncWorkoutSession(payload: SessionPayload): Promise<'ok' | 'pending' | 'unavailable'> {
  if (!native) return 'unavailable';
  try {
    return await native.syncWorkoutSession(payload);
  } catch (e) {
    __DEV__ && console.log('[LiveActivity] sync failed:', e);
    return 'unavailable';
  }
}

export function consumePendingLogs(): { logs: PendingLog[]; rest: { start: number; end: number } | null } {
  if (!native) return { logs: [], rest: null };
  try {
    return native.consumePendingLogs();
  } catch {
    return { logs: [], rest: null };
  }
}

/** With `final`, the activity shows a Done card for a few minutes; without, it goes at once. */
export async function endWorkoutSession(final: FinalCard | null = null): Promise<void> {
  try {
    await native?.endWorkoutSession(final);
  } catch {
    // ignore
  }
}

/** Called when a set is logged from the Lock Screen / Control Center while the app runs. */
export function addExternalLogListener(listener: () => void): { remove: () => void } {
  if (!native) return { remove: () => {} };
  return native.addListener('onExternalLog', listener);
}

// ── Legacy (runs) ──────────────────────────────────────────────

export async function startActivity(params: ActivityParams): Promise<string | null> {
  try {
    return (await native?.startActivity(params)) ?? null;
  } catch {
    return null;
  }
}

/** `activityId` is the activity type ("workout" | "run"); kept for call-site compatibility. */
export async function updateActivity(activityId: string, params: UpdateParams): Promise<void> {
  try {
    await native?.updateActivity(activityId, params);
  } catch {
    // ignore
  }
}

export async function startRestTimer(activityId: string, durationSeconds: number): Promise<void> {
  try {
    await native?.startRestTimer(activityId, durationSeconds);
  } catch {
    // ignore
  }
}

/** With `final`, the activity shows a Done card for a few minutes; without, it goes at once. */
export async function endActivity(activityId: string, final: FinalCard | null = null): Promise<void> {
  try {
    await native?.endActivity(activityId, final);
  } catch {
    // ignore
  }
}

/** Pause / Resume tapped on the run Live Activity (needs the app's JS running, as on any tracked run). */
export function addRunControlListener(listener: (action: 'pause' | 'resume') => void): { remove: () => void } {
  if (!native) return { remove: () => {} };
  return native.addListener('onRunControl', e => {
    if (e.action === 'pause' || e.action === 'resume') listener(e.action);
  });
}
