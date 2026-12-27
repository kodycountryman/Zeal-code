// SHARED UI: the picture on the member card (Login and sign-up). A glowing line on the horizon before sunrise. Give it a
// shape and it bends into it; raise `light` and the sun comes up behind it. With Reduce Motion on, both change at once and
// nothing travels.
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing, cancelAnimation, interpolateColor, runOnUI, useAnimatedProps, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { withAlpha } from '@/theme/color';
import { dawn } from '@/theme/brand';
import { LINE_POINTS, UNDRAWN, type LineShape } from './lineShapes';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const SPARK = 9;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);

/** Fixed places, as shares of the sky, so the stars never jump. */
const speck = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const STARS = Array.from({ length: 40 }, (_, i) => ({
  x: speck(i + 1), y: speck(i + 101) ** 1.3 * 0.86, r: 0.45 + speck(i + 201) * 0.85, o: 0.25 + speck(i + 301) * 0.5,
}));
/** Thin layers from wide to narrow, so the glow falls away softly. */
const HALO = [24, 19, 14.5, 10.5, 7.5, 5];

/** Where the picture sits: the whole card's size, the line's height in it, and the middle of the drawing. */
export type ArtSpace = { width: number; height: number; horizon: number; center: number; /** Points per drawing unit; a drawing is 200 units wide. */ unit: number };

function toPath(pts: number[], from: number, to: number, unit: number, x0: number, y0: number) {
  'worklet';
  let d = '';
  // The line always comes in from past the card's left edge, however small the drawing is.
  for (let i = from; i <= to; i += 1) d += `${i === from ? 'M' : 'L'}${(i ? x0 + pts[i * 2] * unit : Math.min(-SPARK, x0 + pts[0] * unit)).toFixed(1)} ${(y0 - pts[i * 2 + 1] * unit).toFixed(1)}`;
  return d;
}

function Glow({ d, width, opacity, light }: { d: SharedValue<string>; width: number; opacity: number; light: SharedValue<number> }) {
  const props = useAnimatedProps(() => ({ d: d.value, stroke: interpolateColor(light.value, [0, 0.7, 1], [dawn.line, dawn.line, dawn.lineDay]) }));
  return <AnimatedPath animatedProps={props} fill="none" strokeWidth={width} strokeOpacity={opacity} strokeLinejoin="round" strokeLinecap="round" />;
}

export default function DawnArt({ space, shape, light, from: before }: { space: ArtSpace; shape: LineShape; /** 0 is night, 1 is sunrise. */ light: number; /** Where the light starts, for a card that takes over from another. */ from?: number }) {
  const { width, height, horizon, center, unit } = space;
  const still = useReducedMotion();
  const from = useSharedValue<number[]>(still ? shape : UNDRAWN);
  const to = useSharedValue<number[]>(shape);
  const bend = useSharedValue(still ? 1 : 0);
  const up = useSharedValue(still ? light : before ?? light);
  const spark = useSharedValue(-1);

  useEffect(() => {
    runOnUI((next: number[], ms: number) => {
      'worklet';
      const t = bend.value;
      const a = from.value;
      const b = to.value;
      from.value = a.map((v, i) => v + (b[i] - v) * t);
      to.value = next;
      bend.value = 0;
      bend.value = ms ? withTiming(1, { duration: ms, easing: OUT }) : 1;
    })(shape, still ? 0 : dawn.bend);
  }, [shape, still, bend, from, to]);

  useEffect(() => {
    up.value = still ? light : withTiming(light, { duration: dawn.rise, easing: OUT });
  }, [light, still, up]);

  useEffect(() => {
    if (still) return;
    spark.value = withDelay(dawn.bend, withRepeat(withTiming(1, { duration: dawn.spark, easing: Easing.linear }), -1));
    return () => cancelAnimation(spark);
  }, [still, spark]);

  const x0 = center - 100 * unit;
  const points = useDerivedValue(() => {
    const t = bend.value;
    const b = to.value;
    if (t >= 1) return b;
    const a = from.value;
    return a.map((v, i) => v + (b[i] - v) * t);
  });
  const d = useDerivedValue(() => toPath(points.value, 0, LINE_POINTS - 1, unit, x0, horizon), [unit, x0, horizon]);
  // A spark of light running along the line, then a short rest.
  const sparkD = useDerivedValue(() => {
    const head = Math.floor(spark.value * 1.6 * LINE_POINTS);
    if (head < SPARK || head >= LINE_POINTS) return 'M-9 -9';
    return toPath(points.value, head - SPARK, head, unit, x0, horizon);
  }, [unit, x0, horizon]);
  const sparkProps = useAnimatedProps(() => ({ d: sparkD.value }));

  const morning = useAnimatedStyle(() => ({ opacity: up.value }));
  const stars = useAnimatedStyle(() => ({ opacity: 1 - up.value * 0.9 }));
  const sunSize = horizon * 2.6;
  const sun = useAnimatedStyle(() => ({ opacity: 0.35 + up.value * 0.65, transform: [{ scale: 0.55 + up.value * 0.45 }] }));

  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
      <View style={[styles.sky, { height: horizon }]}>
        <LinearGradient colors={dawn.night} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, morning]}>
          <LinearGradient colors={dawn.morning} locations={dawn.morningStops} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, stars]}>
          <Svg width={width} height={horizon}>
            {STARS.map((s, i) => <Circle key={i} cx={s.x * width} cy={s.y * horizon} r={s.r} fill={dawn.ink} fillOpacity={s.o} />)}
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', width: sunSize, height: sunSize, left: center - sunSize / 2, top: horizon - sunSize / 2 }, sun]}>
          <Svg width={sunSize} height={sunSize}>
            <Defs>
              <RadialGradient id="sun" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={dawn.sun} stopOpacity={0.75} />
                <Stop offset="0.35" stopColor={dawn.sun} stopOpacity={0.28} />
                <Stop offset="1" stopColor={dawn.sun} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={sunSize} height={sunSize} fill="url(#sun)" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={[styles.spill, { top: horizon, height: height - horizon }, morning]}>
        <LinearGradient colors={[withAlpha(dawn.sun, 0.3), withAlpha(dawn.sun, 0)]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Svg width={width} height={height} style={styles.line}>
        {HALO.map((w, i) => <Glow key={w} d={d} light={up} width={w} opacity={0.022 + i * 0.012} />)}
        <Glow d={d} light={up} width={dawn.stroke} opacity={1} />
        <AnimatedPath animatedProps={sparkProps} fill="none" stroke={dawn.ink} strokeWidth={dawn.stroke * 1.7} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  spill: { position: 'absolute', left: 0, right: 0 },
  line: { position: 'absolute', top: 0, left: 0 },
});
