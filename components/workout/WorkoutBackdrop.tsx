// SHARED UI: the abstract, grainy backdrop behind the workout home, List mode and Focus mode.
// Soft colour fields in the workout style's colour (plus a neighbouring hue), faded into the base
// background, with film grain on top. One look for all three screens so switching feels seamless.
import React, { useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { create } from 'zustand';
import { useZealTheme } from '@/context/AppContext';
import { FunTrainBackdrop } from '@/components/fun/FunBackdrop';
import { FUN_PACK } from '@/theme/fun';

/** The workout screen reports its style colour so the strip above the native bar can match it. */
export const useBackdropColor = create<{ color: string | null; set: (c: string) => void }>((set) => ({
  color: null,
  set: (color) => set({ color }),
}));

/** The screen-aligned backdrop for the strip above the native title bar (the status bar area). */
export function StatusStripBackdrop() {
  const color = useBackdropColor((st) => st.color);
  const { accent } = useZealTheme();
  return <WorkoutBackdrop color={color ?? accent} />;
}

const GRAIN = require('@/assets/textures/grain.png');

/** Strength of the colour fields (0..1) and the film grain over them. */
const FIELD_OPACITY = 0.3;
const GRAIN_OPACITY = 0.2;
/** Degrees the second colour sits from the style colour on the colour wheel. */
const NEIGHBOUR_HUE = 32;

function hexToHsl(hex: string): [number, number, number] | null {
  const m = hex.replace('#', '');
  if (m.length !== 6) return null;
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}

function hslCss(h: number, s: number, l: number): string {
  return `hsl(${Math.round((h + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

/** `alignToScreen`: measures where the parent sits and reaches up to the top of the screen, to sit behind a native title bar. */
export default function WorkoutBackdrop(props: { color: string; alignToScreen?: boolean }) {
  return useZealTheme().look.packId === FUN_PACK.id ? <FunTrainBackdrop /> : <StyleBackdrop {...props} />;
}

function StyleBackdrop({ color, alignToScreen = false }: { color: string; alignToScreen?: boolean }) {
  const { width, height } = useWindowDimensions();
  const { isDark } = useZealTheme();
  const ref = useRef<View>(null);
  const [bleedTop, setBleedTop] = useState(0);
  const second = useMemo(() => {
    const hsl = hexToHsl(color);
    return hsl ? hslCss(hsl[0] + NEIGHBOUR_HUE, hsl[1], hsl[2]) : color;
  }, [color]);
  const k = isDark ? 1 : 0.6;
  const fields = [
    { c: color, x: 0.05, y: 0.08, r: 0.95, a: FIELD_OPACITY * k },
    { c: second, x: 0.95, y: 0.45, r: 0.9, a: FIELD_OPACITY * 0.8 * k },
    { c: color, x: 0.1, y: 0.95, r: 0.95, a: FIELD_OPACITY * 0.9 * k },
  ];
  return (
    <View pointerEvents="none" style={[styles.clip, { width, height}]}>
      <Svg width={width} height={height + bleedTop}>
        <Defs>
          {fields.map((f, i) => (
            <RadialGradient key={i} id={`wb${i}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={f.c} stopOpacity={f.a} />
              <Stop offset="0.6" stopColor={f.c} stopOpacity={f.a * 0.4} />
              <Stop offset="1" stopColor={f.c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {fields.map((f, i) => (
          <Circle key={i} cx={f.x * width} cy={f.y * height + bleedTop} r={f.r * width} fill={`url(#wb${i})`} />
        ))}
      </Svg>
      <Image source={GRAIN} resizeMode="repeat" style={{ width, height: height + bleedTop, opacity: GRAIN_OPACITY }} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
});
