import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';

// The summary card clips this layer. All paths use a normalized 100 × 100 canvas.
function WorkoutCardArt() {
  const { look, colors, isDark } = useZealTheme();
  const art = look.signature;
  // A picture theme has its picture; a second drawing on the card would fight with it.
  if (!art || look.paint) return null;
  const { curve, edge, shade, light } = art;
  const dunes = look.packId === 'terra';
  const metal = look.packId === 'alloy';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="75%">
            <Stop offset="0" stopColor={light} stopOpacity={isDark ? 0.32 : 0.88} />
            <Stop offset="0.45" stopColor={colors.card} stopOpacity={0.24} />
            <Stop offset="0.76" stopColor={metal ? light : shade} stopOpacity={metal ? 0.48 : 0.56} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={0.14} />
          </LinearGradient>
          <LinearGradient id="sweep" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={edge} stopOpacity={0} />
            <Stop offset="0.78" stopColor={edge} stopOpacity={0.95} />
            <Stop offset="1" stopColor={edge} stopOpacity={0.38} />
          </LinearGradient>
          <LinearGradient id="veil" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={colors.card} stopOpacity={0.42} />
            <Stop offset="0.55" stopColor={colors.card} stopOpacity={0.64} />
            <Stop offset="0.87" stopColor={colors.card} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="100" fill="url(#sky)" />
        {dunes ? [-21, 0, 10, 19].map((y, i) => (
          <Path key={y} d={curve + ' V130 H-4 Z'} translateY={y} fill={shade} opacity={0.12 + i * 0.13} />
        )) : (
          <>
            {/* Narrower strokes intensify the light toward the edge without a blur filter. */}
            {Array.from({ length: 20 }, (_, i) => (
              <Path key={i} d={curve} stroke={i < 8 ? shade : 'url(#sweep)'} fill="none"
                strokeWidth={0.08 * (21 - i) ** 2} strokeOpacity={0.025 + 0.13 * (i / 19) ** 5} />
            ))}
            <Path d={curve} stroke="url(#sweep)" fill="none" strokeWidth={0.38} strokeOpacity={0.96} />
          </>
        )}
        <Rect width="100" height="100" fill="url(#veil)" />
      </Svg>
      <Image source={require('@/assets/textures/grain.png')} resizeMode="repeat" style={[StyleSheet.absoluteFill, { opacity: metal ? 0.15 : 0.065 }]} />
    </View>
  );
}

export default React.memo(WorkoutCardArt);
