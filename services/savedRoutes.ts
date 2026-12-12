// Saved routes (Phase 28): kept on the phone, same storage as runs. Shaped so a later
// account sync (Phase 29) can upload the same objects.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { PlannedRoute } from '@/services/routePlanner';

const KEY = 'zeal.savedRoutes.v1';
const MAX_SAVED = 100;

let routes: PlannedRoute[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

async function persist() {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(routes));
  } catch {
    // Storage full or unavailable; the list still works until the app closes.
  }
}

/** Reads saved routes once; safe to call often. */
export async function loadSavedRoutes(): Promise<PlannedRoute[]> {
  if (loaded) return routes;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) routes = parsed.filter((r) => r && Array.isArray(r.points) && r.points.length > 1);
  } catch {
    routes = [];
  }
  loaded = true;
  emit();
  return routes;
}

export function getSavedRoutes(): PlannedRoute[] {
  return routes;
}

/** Saves a route (new, or an update when the id exists). Newest first. */
export async function saveRoute(route: PlannedRoute): Promise<void> {
  await loadSavedRoutes();
  const rest = routes.filter((r) => r.id !== route.id);
  routes = [route, ...rest].slice(0, MAX_SAVED);
  emit();
  await persist();
}

export async function renameRoute(id: string, name: string): Promise<void> {
  await loadSavedRoutes();
  routes = routes.map((r) => (r.id === id ? { ...r, name: name.trim() } : r));
  emit();
  await persist();
}

export async function deleteRoute(id: string): Promise<void> {
  await loadSavedRoutes();
  routes = routes.filter((r) => r.id !== id);
  emit();
  await persist();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadSavedRoutes();
  return () => {
    listeners.delete(listener);
  };
}

/** The saved routes, newest first; re-renders when they change. */
export function useSavedRoutes(): PlannedRoute[] {
  return useSyncExternalStore(subscribe, getSavedRoutes, getSavedRoutes);
}

/** A default name like "5.00 km loop" or "Route 12 Dec". */
export function defaultRouteName(route: Pick<PlannedRoute, 'kind' | 'distanceMeters' | 'createdAt'>, unit: 'imperial' | 'metric'): string {
  const value = unit === 'imperial' ? route.distanceMeters / 1609.344 : route.distanceMeters / 1000;
  const dist = `${value.toFixed(value >= 10 ? 1 : 2)} ${unit === 'imperial' ? 'mi' : 'km'}`;
  if (route.kind === 'loop') return `${dist} loop`;
  if (route.kind === 'out_and_back') return `${dist} out and back`;
  return `${dist} route`;
}
