import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core';

// The link to Zeal+ on Apple Watch (ios/WatchLink.swift). What goes over it, and what to do with it, is in
// services/watchLink.ts. Everything does nothing where the native module isn't present (Android, web, Expo Go).

export interface WatchStatus {
  paired: boolean;
  /** Zeal+ is on the watch. */
  installed: boolean;
  /** Both apps are awake and near each other. */
  reachable: boolean;
}

interface NativeModule {
  status(): WatchStatus;
  publish(plan: string): void;
  inbox(): string;
  drop(ids: string[]): void;
  addListener(event: 'onLogs', listener: () => void): EventSubscription;
  addListener(event: 'onStatus', listener: (status: WatchStatus) => void): EventSubscription;
}

const native: NativeModule | null = Platform.OS === 'ios' ? requireOptionalNativeModule<NativeModule>('ZealWatchLink') : null;
const NONE: WatchStatus = { paired: false, installed: false, reachable: false };
const NOTHING = { remove: () => {} };

export function watchStatus(): WatchStatus {
  try { return native?.status() ?? NONE; } catch { return NONE; }
}

/** Hands the watch today's plan. The newest one always wins, however long the watch takes to pick it up. */
export function publishPlan(plan: string): void {
  try { native?.publish(plan); } catch (e) { __DEV__ && console.log('[Watch] publish failed:', e); }
}

/** Every watch session not dropped yet, unread: check each with readWatchLog. */
export function watchInbox(): unknown[] {
  try {
    const list = JSON.parse(native?.inbox() ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

/** Forget sessions that are saved. */
export function dropFromInbox(ids: string[]): void {
  try { if (ids.length) native?.drop(ids); } catch { /* it is asked again next time */ }
}

export const onWatchLogs = (listener: () => void): { remove: () => void } => native?.addListener('onLogs', listener) ?? NOTHING;
export const onWatchStatus = (listener: (status: WatchStatus) => void): { remove: () => void } => native?.addListener('onStatus', listener) ?? NOTHING;
