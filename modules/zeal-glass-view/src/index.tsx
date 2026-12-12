import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { FORCE_OLDER_LOOK } from '@/constants/platform';

// ─────────────────────────────────────────────────────────────────
// <GlassView> — Apple Liquid Glass (iOS 26+) with BlurView fallback.
//
// On iOS 26+ native builds, expo-glass-effect renders a real
// UIGlassEffect surface. Everywhere else (older iOS, Android, web,
// Expo Go without the module) we keep the original BlurView look.
// ─────────────────────────────────────────────────────────────────

let LiquidGlassView: React.ComponentType<any> | null = null;
let liquidGlassAvailable = false;
try {
  const glass = require('expo-glass-effect');
  if (!FORCE_OLDER_LOOK && glass.isLiquidGlassAvailable?.()) {
    LiquidGlassView = glass.GlassView;
    liquidGlassAvailable = true;
  }
} catch {
  // Module not present in this runtime — BlurView fallback below.
}

interface GlassViewProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  tint?: 'dark' | 'light' | 'default';
  /** Enables the liquid glass touch-response shimmer (iOS 26+ only). */
  interactive?: boolean;
  /** Color wash over the glass (iOS 26+ only), e.g. 'rgba(0,0,0,0.5)'. */
  tintColor?: string;
}

export function GlassView({
  children,
  style,
  intensity = 70,
  tint = 'dark',
  interactive = false,
  tintColor,
}: GlassViewProps) {
  if (liquidGlassAvailable && LiquidGlassView) {
    return (
      <LiquidGlassView
        glassEffectStyle="regular"
        colorScheme={tint === 'default' ? 'auto' : tint}
        isInteractive={interactive}
        tintColor={tintColor}
        style={[styles.base, style]}
      >
        {children}
      </LiquidGlassView>
    );
  }

  return (
    <BlurView intensity={intensity} tint={tint} style={[styles.base, style]}>
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
