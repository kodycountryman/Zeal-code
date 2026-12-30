// SHARED UI: the active theme's backdrop behind Home, Workout and Run. Nothing for System, Dark and
// Light; a theme pack picks one in theme/packs.ts (`background`). Add new kinds here.
import React, { useEffect } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';
import ThemePicture from '@/components/ThemePicture';
import type { AtmosphereGlow } from '@/theme/packs';

const GRAIN = require('@/assets/textures/grain.png');
/** One slow drift cycle of the atmosphere lights (there and back). */
const DRIFT_MS = 16000;
/** How far the lights wander, in points. */
const DRIFT_PT = 18;

function Atmosphere({ glows, grain, drift }: { glows: AtmosphereGlow[]; grain: number; drift: boolean }) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!drift || reduceMotion) return;
    t.value = withRepeat(withTiming(1, { duration: DRIFT_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [drift, reduceMotion, t]);
  const driftStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (t.value - 0.5) * DRIFT_PT * 2 }, { translateY: (0.5 - t.value) * DRIFT_PT }],
  }));

  // Drawn larger than the screen so the drift never shows an edge.
  const pad = DRIFT_PT * 2;
  const w = width + pad * 2;
  const h = height + pad * 2;
  return (
    // Clipped: the lights are drawn past the edges (for the drift) and must not spill into a neighbouring pane.
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      <Animated.View style={[{ position: 'absolute', left: -pad, top: -pad, width: w, height: h }, driftStyle]}>
        <Svg width={w} height={h}>
          <Defs>
            {glows.map((g, i) => (
              <RadialGradient key={i} id={`atm${i}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={g.color} stopOpacity={g.opacity} />
                <Stop offset="0.55" stopColor={g.color} stopOpacity={g.opacity * 0.45} />
                <Stop offset="1" stopColor={g.color} stopOpacity={0} />
              </RadialGradient>
            ))}
          </Defs>
          {glows.map((g, i) => (
            <Circle key={i} cx={pad + g.x * width} cy={pad + g.y * height} r={g.r * width} fill={`url(#atm${i})`} />
          ))}
        </Svg>
      </Animated.View>
      {grain > 0 ? <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { opacity: grain }]} /> : null}
    </View>
  );
}

export default function ThemeBackground() {
  const { look, colors } = useZealTheme();
  const bg = look.background;
  if (bg.id === 'none') return null;
  if (bg.id === 'picture') return <ThemePicture />;

  if (bg.id === 'atmosphere') {
    return <Atmosphere glows={bg.glows ?? []} grain={bg.grain ?? 0} drift={!!bg.drift} />;
  }

  if (bg.id === 'gradient') {
    const stops = bg.colors && bg.colors.length >= 2 ? bg.colors : [colors.background, colors.card];
    return <LinearGradient pointerEvents="none" colors={stops as [string, string, ...string[]]} style={StyleSheet.absoluteFill} />;
  }

  // 'glow': a soft light falling from the top of the screen.
  const glow = bg.colors?.[0] ?? colors.card;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[glow, 'transparent']} style={styles.glow} />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: '55%' },
  clip: { overflow: 'hidden' },
});
