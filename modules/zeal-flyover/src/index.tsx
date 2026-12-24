import React from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';

// ─────────────────────────────────────────────────────────────────
// The 3D light-trail flyover (see ios/). Not in Android, web, Expo Go or builds
// made before it existed: check isFlyoverAvailable before showing a way in.
// ─────────────────────────────────────────────────────────────────

interface ZealFlyoverNative {
  isAvailable(): boolean;
  exportVideo(script: string, length: number, showsStats: boolean): Promise<string>;
  cancelExport(): Promise<void>;
  addListener(event: 'onExportProgress', listener: (e: { progress: number }) => void): { remove(): void };
}

const native: ZealFlyoverNative | null =
  Platform.OS === 'ios' ? requireOptionalNativeModule<ZealFlyoverNative>('ZealFlyover') : null;

export const isFlyoverAvailable: boolean = (() => {
  try { return !!native?.isAvailable(); } catch { return false; }
})();

export interface FlyoverViewHandle {
  /** 0 = start, 1 = end. */
  seek(fraction: number): Promise<void>;
}

export interface FlyoverViewProps {
  /** The run as JSON: services/flyover.ts plus `palette` and `brand`. */
  script: string;
  /** Seconds from start to end. */
  length: number;
  playing: boolean;
  loops?: boolean;
  /** Taps the phone at each mile and at the finish. */
  haptics?: boolean;
  showsStats?: boolean;
  /** Room kept free of words at the top and bottom, in points. */
  topInset: number;
  bottomInset: number;
  onReady?: (event: { nativeEvent: { imagery: boolean } }) => void;
  onProgress?: (event: { nativeEvent: { progress: number } }) => void;
  onFinish?: () => void;
  style?: StyleProp<ViewStyle>;
  ref?: React.Ref<FlyoverViewHandle>;
}

export const FlyoverView: React.ComponentType<FlyoverViewProps> | null = isFlyoverAvailable
  ? requireNativeViewManager<FlyoverViewProps>('ZealFlyover')
  : null;

export type FlyoverExport = { status: 'done'; uri: string } | { status: 'cancelled' } | { status: 'failed' };

/** Makes the video. Only one at a time. */
export async function exportFlyover(script: string, length: number, showsStats: boolean, onProgress: (progress: number) => void): Promise<FlyoverExport> {
  if (!native) return { status: 'failed' };
  const sub = native.addListener('onExportProgress', (e) => onProgress(e.progress));
  try {
    return { status: 'done', uri: await native.exportVideo(script, length, showsStats) };
  } catch (e) {
    if (String((e as { code?: string })?.code ?? e).toLowerCase().includes('cancel')) return { status: 'cancelled' };
    __DEV__ && console.log('[Flyover] export failed:', e);
    return { status: 'failed' };
  } finally {
    sub.remove();
  }
}

export function cancelFlyoverExport(): void {
  native?.cancelExport().catch(() => {});
}
