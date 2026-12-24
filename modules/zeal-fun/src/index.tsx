import React from 'react';
import { Platform, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';

// ─────────────────────────────────────────────────────────────────
// Fun Mode's 3D scenes (see ios/). Not in Android, web, Expo Go or builds
// made before they existed: check isFunAvailable before showing the switch.
// ─────────────────────────────────────────────────────────────────

const native: { isAvailable(): boolean } | null =
  Platform.OS === 'ios' ? requireOptionalNativeModule<{ isAvailable(): boolean }>('ZealFun') : null;

export const isFunAvailable: boolean = (() => {
  try { return !!native?.isAvailable(); } catch { return false; }
})();

interface SceneProps {
  /** Off while the screen is not showing. */
  playing: boolean;
  /** One drawn moment instead of movement (Reduce Motion, Low Power Mode). */
  still: boolean;
  onReady?: (event: NativeSyntheticEvent<object>) => void;
  /** The scene could not be made: show the normal screen. */
  onFail?: (event: NativeSyntheticEvent<object>) => void;
  style?: StyleProp<ViewStyle>;
}

export interface LifterViewProps extends SceneProps {
  /** A file in ios/Assets, or '' for the standing lifter. */
  motion: string;
  /** Turned round, for muscles on the back. */
  back: boolean;
  /** Muscle region (tools/masks.py) -> 0..1. */
  heat: Record<string, number>;
  /** One side of the bar, heaviest first, in lb. */
  plates: number[];
  /** Where the line meets the screen edges, where the feet stand, and points per metre. */
  lineY: number;
  footY: number;
  bodyScale: number;
}

export interface RidgeDay {
  /** 0 for nothing, up to 1 for the hardest day shown. */
  effort: number;
  /** Still to come. */
  ahead: boolean;
}

export interface RidgesViewProps extends SceneProps {
  /** Seven days with today in the middle, then the seven before those, and so on back. */
  weeks: RidgeDay[][];
  todayDone: boolean;
  lineY: number;
}

export interface RoadMark {
  /** The week: a share of it, 0 to 1. A run: metres from the start. */
  at: number;
  title: string;
  text: string;
  /** A ring on the road, or a beam. */
  kind: 'stop' | 'mile' | 'finish';
}

export interface RoadViewProps extends SceneProps {
  /** A run in progress; otherwise the week. */
  live: boolean;
  lineY?: number;
  /** The week: how much of it is run, 0 to 1. */
  done?: number;
  marks: RoadMark[];
  /** A run: east and north of the start in metres, as x, y, x, y… */
  route?: number[];
  /** How fast each point was, 0 to 1. */
  heat?: number[];
  /** The planned road still to come, as `route`. */
  ahead?: number[];
  /** Metres to go, or -1. */
  left?: number;
  /** Paused. */
  dark?: boolean;
  /** Labels stay out of this much at the top and bottom. */
  clearTop?: number;
  clearBottom?: number;
}

// The first view in the module has the module's own name; the others go by their Swift class.
const scene = <P,>(name?: string): React.ComponentType<P> | null => (isFunAvailable ? requireNativeViewManager<P>('ZealFun', name) : null);
export const LifterView = scene<LifterViewProps>();
export const RidgesView = scene<RidgesViewProps>('ZealRidgesView');
export const RoadView = scene<RoadViewProps>('ZealRoadView');
