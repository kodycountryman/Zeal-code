import React, { useEffect, useMemo, useRef } from 'react';
import { View, Animated, Easing, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WHITE, black } from '@/theme/color';
import { swatch } from '@/theme/palette';

const BULBS = [swatch.red400, swatch.green500, swatch.gold300, WHITE];

/** One twinkling bulb. */
function Bulb({ color, delay, size }: { color: string; delay: number; size: number }) {
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(o, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.35, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, delay]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size * 1.25,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: o,
        shadowColor: color,
        shadowOpacity: 0.9,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 0 },
      }}
    />
  );
}

/** A string of twinkling lights hung along an edge. */
export function LightString({ count = 14, size = 6, style }: { count?: number; size?: number; style?: StyleProp<ViewStyle> }) {
  const bulbs = useMemo(() => Array.from({ length: count }, (_, i) => ({ color: BULBS[i % BULBS.length], delay: (i * 190) % 1400 })), [count]);
  return (
    <View style={[styles.lightRow, style]} pointerEvents="none">
      <View style={styles.wire} />
      {bulbs.map((b, i) => (
        <View key={i} style={{ marginTop: i % 2 === 0 ? 0 : 3 }}>
          <Bulb color={b.color} delay={b.delay} size={size} />
        </View>
      ))}
    </View>
  );
}

function Flake({ x, size, duration, delay, sway, height, subtle }: { x: number; size: number; duration: number; delay: number; sway: number; height: number; subtle?: boolean }) {
  const y = useRef(new Animated.Value(0)).current;
  const s = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const fall = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(y, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    const drift = Animated.loop(
      Animated.sequence([
        Animated.timing(s, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(s, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    fall.start();
    drift.start();
    return () => { fall.stop(); drift.stop(); };
  }, [y, s, duration, delay]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: -12,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: WHITE,
        opacity: subtle ? 0.28 : 0.55 + size / 20,
        transform: [
          { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, height + 24] }) },
          { translateX: s.interpolate({ inputRange: [0, 1], outputRange: [-sway, sway] }) },
        ],
      }}
    />
  );
}

/** Gentle falling snow over a fixed-height area. */
export function Snowfall({ height, count = 22, style, subtle = false, slow = 1 }: { height: number; count?: number; style?: StyleProp<ViewStyle>; subtle?: boolean; /** Multiplies fall time (2 = half speed). */ slow?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: ((i * 0.618034) % 1) * 100, // spread evenly across the full width
        size: subtle ? 2 + ((i * 7) % 2) : 2 + ((i * 7) % 4),
        duration: ((subtle ? 3600 : 5200) + ((i * 523) % 4200)) * slow,
        delay: (i * 380) % 4000,
        sway: 6 + ((i * 5) % 12),
      })),
    [count, subtle, slow],
  );
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]} pointerEvents="none">
      {flakes.map((f, i) => (
        <Flake key={i} {...f} height={height} subtle={subtle} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lightRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 10, height: 14 },
  wire: { position: 'absolute', left: 0, right: 0, top: 1, height: 1.5, backgroundColor: black(0.35) },
});
