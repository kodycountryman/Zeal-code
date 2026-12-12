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

interface ZealRouteNative {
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
