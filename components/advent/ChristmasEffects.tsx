import React, { useEffect, useMemo, useRef } from 'react';
import { View, Animated, Easing, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WHITE, black } from '@/theme/color';
import { swatch } from '@/theme/palette';

const BULBS = [swatch.red400, swatch.green500, swatch.gold300, WHITE];

// Every animated view costs main-thread time on every frame, even when the screen looks still.
// So flakes and bulbs never animate one by one: they ride in a few shared layers.
// One animation per flake and bulb once kept the app near 90% CPU on Home.
const LAYERS = 3;
const LAYER_PHASES = Array.from({ length: LAYERS }, (_, i) => i);

function Bulb({ color, size }: { color: string; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size * 1.25,
        borderRadius: size / 2,
        backgroundColor: color,
        shadowColor: color,
        shadowOpacity: 0.9,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 0 },
      }}
    />
  );
}

/** Every third bulb, twinkling together. The other slots stay empty so the spacing holds. */
function BulbLayer({ phase, count, size }: { phase: number; count: number; size: number }) {
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(phase * 450),
        Animated.timing(o, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(o, { toValue: 0.35, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [o, phase]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.lightRow, { opacity: o }]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ marginTop: i % 2 === 0 ? 0 : 3, width: size }}>
          {i % LAYERS === phase ? <Bulb color={BULBS[i % BULBS.length]} size={size} /> : null}
        </View>
      ))}
    </Animated.View>
  );
}

/** A string of twinkling lights hung along an edge. */
export function LightString({ count = 14, size = 6, style }: { count?: number; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.lightString, style]} pointerEvents="none">
      <View style={styles.wire} />
      {LAYER_PHASES.map(phase => (
        <BulbLayer key={phase} phase={phase} count={count} size={size} />
      ))}
    </View>
  );
}

interface FlakeSpec {
  x: number;
  y: number;
  size: number;
}

/** A sheet of flakes that falls and sways as one, drawn twice so the loop has no seam. */
function SnowLayer({ flakes, span, duration, sway, subtle }: { flakes: FlakeSpec[]; span: number; duration: number; sway: number; subtle: boolean }) {
  const y = useRef(new Animated.Value(0)).current;
  const s = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const fall = Animated.loop(
      Animated.timing(y, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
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
  }, [y, s, duration]);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          transform: [
            { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, span] }) },
            { translateX: s.interpolate({ inputRange: [0, 1], outputRange: [-sway, sway] }) },
          ],
        },
      ]}
    >
      {[0, -span].map(offset =>
        flakes.map((f, i) => (
          <View
            key={`${offset}-${i}`}
            style={{
              position: 'absolute',
              left: `${f.x}%`,
              top: f.y + offset - 12,
              width: f.size,
              height: f.size,
              borderRadius: f.size / 2,
              backgroundColor: WHITE,
              opacity: subtle ? 0.28 : 0.55 + f.size / 20,
            }}
          />
        )),
      )}
    </Animated.View>
  );
}

/** Gentle falling snow over a fixed-height area. */
export function Snowfall({ height, count = 22, style, subtle = false, slow = 1 }: { height: number; count?: number; style?: StyleProp<ViewStyle>; subtle?: boolean; /** Multiplies fall time (2 = half speed). */ slow?: number }) {
  const span = height + 24;
  const layers = useMemo(() => {
    const flakes = Array.from({ length: count }, (_, i) => ({
      x: ((i * 0.618034) % 1) * 100, // spread evenly across the full width
      y: ((i * 0.381966 + 0.13) % 1) * span,
      size: subtle ? 2 + ((i * 7) % 2) : 2 + ((i * 7) % 4),
    }));
    return LAYER_PHASES.map(phase => flakes.filter((_, i) => i % LAYERS === phase));
  }, [count, subtle, span]);
  const base = subtle ? 4600 : 6200;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]} pointerEvents="none">
      {layers.map((flakes, phase) => (
        <SnowLayer
          key={phase}
          flakes={flakes}
          span={span}
          duration={(base + phase * 1500) * slow}
          sway={7 + phase * 4}
          subtle={subtle}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lightString: { height: 14 },
  lightRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 10 },
  wire: { position: 'absolute', left: 0, right: 0, top: 1, height: 1.5, backgroundColor: black(0.35) },
});
