import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

// ─────────────────────────────────────────────────────────────────
// Walking directions (see ios/ZealRouteModule.swift). Resolves null when the
// native module isn't in the installed build (Android, web, Expo Go, an older
// TestFlight build) or when Apple finds no route, so the planner can say so
// instead of crashing.
// ─────────────────────────────────────────────────────────────────

export interface NativeRouteStep {
  instruction: string;
  distanceMeters: number;
  /** Index into `points` where this step starts. */
  startIndex: number;
}

export interface NativeRouteLeg {
  distanceMeters: number;
  durationSec: number;
  /** [latitude, longitude] pairs along the street or path. */
  points: [number, number][];
  steps: NativeRouteStep[];
}

export interface NearbyPlace {
  name: string;
  /** 'trail' for trails and greenways, 'park' for parks and preserves. */
  kind: 'trail' | 'park';
  latitude: number;
  longitude: number;
  /** Straight-line distance from the point searched around. */
  distanceMeters: number;
}

interface ZealRouteNative {
  nearbyPlaces(center: { latitude: number; longitude: number }, radiusMeters: number): Promise<NearbyPlace[]>;
  isAvailable(): boolean;
  walkingRoute(
    from: { latitude: number; longitude: number },
    to: { latitude: number; longitude: number },
  ): Promise<NativeRouteLeg | null>;
}

const native: ZealRouteNative | null =
  Platform.OS === 'ios' ? requireOptionalNativeModule<ZealRouteNative>('ZealRoute') : null;

export function isRoutingAvailable(): boolean {
  try {
    return !!native?.isAvailable?.();
  } catch {
    return false;
  }
}

export async function walkingRoute(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): Promise<NativeRouteLeg | null> {
  if (!native) return null;
  try {
    return (await native.walkingRoute(from, to)) ?? null;
  } catch {
    return null;
  }
}

/** Trails, greenways and parks near a point, nearest first. Empty when unavailable. */
export async function nearbyPlaces(
  center: { latitude: number; longitude: number },
  radiusMeters: number,
): Promise<NearbyPlace[]> {
  if (!native?.nearbyPlaces) return [];
  try {
    return (await native.nearbyPlaces(center, radiusMeters)) ?? [];
  } catch {
    return [];
  }
}
