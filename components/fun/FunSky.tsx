// SHARED UI: Fun Mode's Home and Run scenes, behind the whole tab. They reach up under the header and scroll away with the page.
import React from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedReaction, useAnimatedStyle, useReducedMotion, runOnJS, type SharedValue } from 'react-native-reanimated';
import { useNativeBarOffset } from '@/components/nativeHeaderContext';
import { RidgesView, RoadView, type RidgeDay, type RoadMark } from '@/modules/zeal-fun/src';
import { funFailed } from '@/services/funMode';
import { withAlpha } from '@/theme/color';
import { FUN, FUN_LINE } from '@/theme/fun';

const FADE = [withAlpha(FUN.night, 0), withAlpha(FUN.night, 0.78), FUN.night] as const;
const FADE_AT = [0, 0.4, 1] as const;

interface SkyProps {
  /** How far the page has scrolled. */
  scroll: SharedValue<number>;
  /** The tab is showing. */
  playing: boolean;
  children: (playing: boolean) => React.ReactNode;
}

function Sky({ scroll, playing, children }: SkyProps) {
  const { height, width } = useWindowDimensions();
  const bar = useNativeBarOffset();
  const [past, setPast] = React.useState(false);
  useAnimatedReaction(() => scroll.value > height * 0.85, (now, was) => { if (now !== was) runOnJS(setPast)(now); }, [height]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: -scroll.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.sky, { top: -bar, width, height }, move]}>
      {children(playing && !past)}
      <LinearGradient colors={FADE} locations={FADE_AT} style={styles.fade} />
    </Animated.View>
  );
}

export function FunRidges({ scroll, playing, weeks, todayDone }: Omit<SkyProps, 'children'> & { weeks: RidgeDay[][]; todayDone: boolean }) {
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  if (!RidgesView) return null;
  const Scene = RidgesView;
  return (
    <Sky scroll={scroll} playing={playing}>
      {(on) => <Scene weeks={weeks} todayDone={todayDone} lineY={height * FUN_LINE} playing={on} still={still} onFail={funFailed} style={StyleSheet.absoluteFill} />}
    </Sky>
  );
}

export function FunWeekRoad({ scroll, playing, done, marks, clearTop, clearBottom }: Omit<SkyProps, 'children'> & { done: number; marks: RoadMark[]; clearTop: number; clearBottom: number }) {
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  if (!RoadView) return null;
  const Scene = RoadView;
  return (
    <Sky scroll={scroll} playing={playing}>
      {(on) => <Scene live={false} done={done} marks={marks} lineY={height * FUN_LINE} clearTop={clearTop} clearBottom={clearBottom} playing={on} still={still} onFail={funFailed} style={StyleSheet.absoluteFill} />}
    </Sky>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', left: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '44%' },
});
