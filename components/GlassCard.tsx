import React from 'react';
import { View, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle, type LayoutChangeEvent } from 'react-native';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { IS_IOS_27, LIQUID_GLASS_CARDS } from '@/constants/platform';
import { useBreaker } from '@/services/breakers';
import GlassEdge from '@/components/GlassEdge';

interface Props {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'solid' | 'glass';
  onPress?: () => void;
  activeOpacity?: number;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** The Home glass look: translucent fill, a fading light edge and a top sheen (no opaque card wash, no flat border). */
  shell?: boolean;
  /** Corner radius for the shell edge (default 28). */
  radius?: number;
}

export default function GlassCard({
  children,
  style,
  variant = 'glass',
  onPress,
  activeOpacity = 0.7,
  testID,
  onLayout,
  shell = false,
  radius = 28,
}: Props) {
  const { colors, isDark } = useZealTheme();

  const borderColor = colors.glass.cardBorder;
  // Lower opacity so UIGlassEffect / BlurView shows through
  const tint = colors.glass.tint;
  const blurIntensity = isDark ? 70 : 55;

  // iOS 27+ Liquid Glass cards: a dark wash on real glass, no border (the glass
  // supplies its own edge). Flip LIQUID_GLASS_CARDS to get the original look back.
  const cardGlassOn = useBreaker('cardGlass');
  const liquidOn = useBreaker('liquidCards');
  const liquid = IS_IOS_27 && LIQUID_GLASS_CARDS && liquidOn && variant === 'glass';
  const showGlass = (variant === 'glass' && cardGlassOn) || shell;

  const shellFill = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.62)';
  const cardStyle: StyleProp<ViewStyle> = [
    styles.base,
    shell
      ? { backgroundColor: shellFill, borderWidth: 0, borderRadius: radius }
      : liquid
        ? { backgroundColor: colors.card }
        : { borderColor, backgroundColor: variant === 'glass' && cardGlassOn ? tint : colors.card },
    style,
    shell ? { borderWidth: 0, borderColor: 'transparent' } : null,
    // Last, so callers' own border/shadow styles can't put an outline on the glass.
    liquid ? { borderWidth: 0, borderColor: 'transparent', shadowOpacity: 0, elevation: 0 } : null,
  ];
  const glass = (
    <>
      <GlassView
        intensity={blurIntensity}
        tint={isDark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      {/* Dark glass alone renders darker than the theme card color; this layer pins the
          surface to that charcoal while the glass underneath keeps its depth. */}
      {liquid && !shell ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.card, opacity: 0.88 }]} />
      ) : null}
      {shell ? <GlassEdge radius={radius} /> : null}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity style={cardStyle} onPress={onPress} activeOpacity={activeOpacity} testID={testID} onLayout={onLayout}>
        {showGlass ? glass : null}
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={cardStyle} testID={testID} onLayout={onLayout}>
      {showGlass ? glass : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
});
