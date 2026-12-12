// Guided run (Phase 28 wave 3): the route chosen for a run, and the live guidance while it
// runs. Listens to the run's GPS updates itself (not through a screen), so spoken turns keep
// coming with the screen locked. The maths is in routeGuidance.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { walkingRoute } from '@/modules/zeal-route/src';
import { legFromNative, type LatLng } from '@/services/routePlanner';
import {
  buildRejoinRoute,
  createGuidance,
  cumulativeMeters,
  routeTurns,
  updateGuidance,
  type GuidanceState,
  type GuidanceUpdate,
  type GuidedRoute,
  type Turn,
} from '@/services/routeGuidance';
import { runAudioService } from '@/services/runAudioService';
import { runTrackingService } from '@/services/runTrackingService';

const KEY = 'zeal.guidedRoute.v1';

export interface GuidedRouteView {
  /** The route picked for the next run, or the one being run. */
  route: GuidedRoute | null;
  /** The line being guided now (the picked route, or a rejoin of it). */
  line: GuidedRoute | null;
  update: GuidanceUpdate | null;
  rejoining: boolean;
  /** True while a run is being guided. */
  live: boolean;
}

let chosen: GuidedRoute | null = null;
let live: {
  route: GuidedRoute;
  cum: number[];
  turns: Turn[];
  state: GuidanceState;
  units: 'imperial' | 'metric';
  unsubscribe: () => void;
  lastPosition: LatLng | null;
} | null = null;
let lastUpdate: GuidanceUpdate | null = null;
let rejoining = false;
let view: GuidedRouteView = { route: null, line: null, update: null, rejoining: false, live: false };
const listeners = new Set<() => void>();

function emit() {
  view = { route: chosen, line: live?.route ?? null, update: lastUpdate, rejoining, live: live !== null };
  for (const l of listeners) l();
}

function trim(route: GuidedRoute): GuidedRoute {
  return { id: route.id, name: route.name, points: route.points, steps: route.steps, distanceMeters: route.distanceMeters };
}

async function persist() {
  try {
    if (chosen) await AsyncStorage.setItem(KEY, JSON.stringify(chosen));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the route still works until the app closes.
  }
}

/** Reads the route picked before the app closed (so a resumed run is still guided). */
export async function loadGuidedRoute(): Promise<void> {
  // Asked again until a route is found: the first ask can come before the account's storage is ready.
  if (chosen) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.points) && parsed.points.length > 1 && !chosen) chosen = parsed;
  } catch {
    // Unreadable: no route picked.
  }
  emit();
}

/** Picks the route the next run follows (null clears it). */
export function chooseGuidedRoute(route: GuidedRoute | null) {
  chosen = route ? trim(route) : null;
  void persist();
  emit();
}

export function getChosenRoute(): GuidedRoute | null {
  return chosen;
}

/** Starts guiding the run in progress along the picked route. No-op with no route picked. */
export function attachGuidance(units: 'imperial' | 'metric') {
  if (live || !chosen) return;
  const route = chosen;
  const cum = cumulativeMeters(route.points);
  live = {
    route,
    cum,
    turns: routeTurns(route, cum),
    state: createGuidance(),
    units,
    lastPosition: null,
    unsubscribe: runTrackingService.subscribe((snap) => {
      if (!live || snap.isPaused || !snap.lastPoint) return;
      live.lastPosition = { latitude: snap.lastPoint.latitude, longitude: snap.lastPoint.longitude };
      const update = updateGuidance({
        route: live.route,
        cum: live.cum,
        turns: live.turns,
        state: live.state,
        position: live.lastPosition,
        units: live.units,
      });
      live.state = update.state;
      lastUpdate = update;
      for (const text of update.speak) void runAudioService.speak(text, 'route_turn');
      if (update.offRouteEvent === 'warn') {
        void runAudioService.speak('You are off route.', 'route_off');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      } else if (update.offRouteEvent === 'back') {
        void runAudioService.speak('Back on route.', 'route_back');
      }
      emit();
    }),
  };
  lastUpdate = null;
  emit();
}

/** Stops guiding. `forget` also drops the picked route (the run ended). */
export function detachGuidance(forget = true) {
  live?.unsubscribe();
  live = null;
  lastUpdate = null;
  rejoining = false;
  if (forget) {
    chosen = null;
    void persist();
  }
  emit();
}

/** The runner chose to keep going off the line: stay quiet until they are 300 m away. */
export function ignoreOffRoute() {
  if (!live) return;
  live.state = { ...live.state, ignored: true };
  emit();
}

/**
 * A walking route from here back onto the line, then the rest of it. Returns false when no
 * route could be found (no signal), and the warning stays.
 */
export async function rejoinRoute(): Promise<boolean> {
  if (!live || !live.lastPosition || rejoining) return false;
  rejoining = true;
  emit();
  try {
    const current = live;
    const here = current.lastPosition;
    if (!here) return false;
    const next = await buildRejoinRoute(current.route, current.state.along, here, async (from, to) => {
      const leg = await walkingRoute(from, to);
      return leg ? legFromNative(leg) : null;
    });
    if (!next || live !== current) return false;
    const cum = cumulativeMeters(next.points);
    current.route = next;
    current.cum = cum;
    current.turns = routeTurns(next, cum);
    current.state = { ...createGuidance(), started: true };
    lastUpdate = null;
    void runAudioService.speak('Route found. Follow the line back.', 'route_back');
    return true;
  } catch {
    return false;
  } finally {
    rejoining = false;
    emit();
  }
}

export function useGuidedRoute(): GuidedRouteView {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => view,
    () => view,
  );
}
