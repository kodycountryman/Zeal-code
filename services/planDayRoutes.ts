// Which saved route a planned run day uses (Phase 28 wave 3). Kept apart from the plan so the
// plan's shape doesn't change: the key is the same `${planId}_${date}` the run is linked with.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'zeal.planDayRoutes.v1';

let map: Record<string, string> = {};
let loaded = false;
const listeners = new Set<() => void>();
let snapshot = map;

function emit() {
  snapshot = { ...map };
  for (const l of listeners) l();
}

export async function loadPlanDayRoutes(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') map = parsed;
  } catch {
    map = {};
  }
  emit();
}

export function planDayKey(planId: string | undefined, date: string): string | null {
  return planId ? `${planId}_${date}` : null;
}

export function getPlanDayRouteId(key: string | null): string | null {
  return key ? map[key] ?? null : null;
}

/** Links a saved route to a plan day; null removes the link. */
export async function setPlanDayRoute(key: string, routeId: string | null): Promise<void> {
  if (routeId) map[key] = routeId;
  else delete map[key];
  emit();
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // Storage unavailable: the link lasts until the app closes.
  }
}

export function usePlanDayRoutes(): Record<string, string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
    () => snapshot,
  );
}
