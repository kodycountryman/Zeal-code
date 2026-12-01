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

export interface ActivityParams {
  type: ActivityType;
  title: string;
  subtitle: string;
  detail: string;
  /** Run clock: seconds since 1970 the (pause-adjusted) run started; the widget ticks on its own. */
  runStart?: number | null;
  /** Run clock frozen at this many elapsed seconds (paused). Null/omitted = running. */
  runFrozen?: number | null;
}

export interface UpdateParams {
  title?: string;
  subtitle?: string;
  detail?: string;
  runStart?: number | null;
  runFrozen?: number | null;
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
}

export interface SessionPayload {
  meta: { workoutName: string; accentHex: string; setsTotal: number; setsDone: number };
  queue: SessionQueueStep[];
  /** Seconds since 1970. */
  rest: { start: number; end: number } | null;
  /** What the activity shows now (the queue head, or a finished state). */
  state: { title: string; subtitle: string; detail: string; canLog: boolean };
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
  endWorkoutSession(): Promise<void>;
  startActivity(params: ActivityParams): Promise<string | null>;
  updateActivity(type: string, params: UpdateParams): Promise<void>;
  startRestTimer(type: string, durationSeconds: number): Promise<void>;
  endActivity(type: string): Promise<void>;
  addListener(event: 'onExternalLog', listener: () => void): EventSubscription;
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

export async function endWorkoutSession(): Promise<void> {
  try {
    await native?.endWorkoutSession();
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

export async function endActivity(activityId: string): Promise<void> {
  try {
    await native?.endActivity(activityId);
  } catch {
    // ignore
  }
}
