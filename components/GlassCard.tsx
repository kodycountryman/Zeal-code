// SHARED UI: the card shell. Look is set in theme/card.ts: edit there to change every card.
import React from 'react';
import { View, StyleSheet, TouchableOpacity, type StyleProp, type ViewStyle, type LayoutChangeEvent } from 'react-native';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { IS_IOS_27, LIGHT_LOOK, LIQUID_GLASS_CARDS } from '@/constants/platform';
import { useBreaker } from '@/services/breakers';
import GlassEdge from '@/components/GlassEdge';
import SurfaceLayers from '@/components/ui/SurfaceLayers';
import { usePressScale } from '@/components/ui/PressScale';
import { card as cardTheme } from '@/theme';
import { radiusStep } from '@/theme/shape';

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
  /** Corner radius for the shell edge (default: `card.radius` in theme/card.ts). */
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
  radius: radiusProp,
}: Props) {
  const { colors, isDark, look } = useZealTheme();
  const radius = radiusProp ?? look.card.radius;
  const pressScale = usePressScale();

  const borderColor = colors.glass.cardBorder;
  // Lower opacity so UIGlassEffect / BlurView shows through
  const tint = colors.glass.tint;
  const blurIntensity = isDark ? cardTheme.blur.dark : cardTheme.blur.light;

  // iOS 27+ Liquid Glass cards: a dark wash on real glass, no border (the glass
  // supplies its own edge). Flip LIQUID_GLASS_CARDS to get the original look back.
  const cardGlassOn = useBreaker('cardGlass');
  const liquidOn = useBreaker('liquidCards');
  const liquid = IS_IOS_27 && LIQUID_GLASS_CARDS && liquidOn && variant === 'glass';
  // Phones with no real glass (below iOS 27, Android): look-alike glass drawn in layers, no live blur (Phase 29).
  const faux = LIGHT_LOOK && ((variant === 'glass' && cardGlassOn) || shell);
  const showGlass = !LIGHT_LOOK && ((variant === 'glass' && cardGlassOn) || shell);

  const shellFill = look.card.fill;
  const cardStyle: StyleProp<ViewStyle> = [
    styles.base,
    shell
      ? { backgroundColor: LIGHT_LOOK ? colors.card : shellFill, borderWidth: 0, borderRadius: radius }
      : liquid
        ? { backgroundColor: colors.card }
        : { borderColor, backgroundColor: variant === 'glass' && cardGlassOn && !LIGHT_LOOK ? tint : colors.card },
    style,
    shell ? { borderWidth: 0, borderColor: 'transparent' } : null,
    // Last, so callers' own border/shadow styles can't put an outline on the glass.
    liquid || faux ? { borderWidth: 0, borderColor: 'transparent', shadowOpacity: 0, elevation: 0 } : null,
  ];
  const glass = (
    <>
      <GlassView
        intensity={blurIntensity}
        tint={isDark ? 'dark' : 'light'}
        tintColor={shell ? look.signature ? tint : (isDark ? cardTheme.glassTint.dark : cardTheme.glassTint.light) : undefined}
        style={StyleSheet.absoluteFill}
      />
      {/* Dark glass alone renders darker than the theme card color; this layer pins the
          surface to that charcoal while the glass underneath keeps its depth. */}
      {liquid && !shell ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.card, opacity: 0.88 }]} />
      ) : null}
      {shell ? <GlassEdge radius={radius} stroke={cardTheme.edge.stroke} sheen={cardTheme.edge.sheen} /> : null}
    </>
  );

  const fauxGlass = <SurfaceLayers kind="card" radius={radius} />;
  // Picture themes draw a thin edge around the card, so it stands off the picture.
  const rim = look.paint && (shell || liquid || faux)
    ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.rim, { borderRadius: radius, borderColor: look.paint.rim }]} />
    : null;

  if (onPress) {
    return (
      <TouchableOpacity style={[cardStyle, pressScale.style]} onPress={onPress} onPressIn={pressScale.onPressIn} onPressOut={pressScale.onPressOut} activeOpacity={activeOpacity} testID={testID} onLayout={onLayout}>
        {showGlass ? glass : faux ? fauxGlass : null}
        {rim}
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={cardStyle} testID={testID} onLayout={onLayout}>
      {showGlass ? glass : faux ? fauxGlass : null}
      {rim}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  rim: { borderWidth: 1 },
  base: {
    borderWidth: 1,
    borderRadius: radiusStep.r26,
    overflow: 'hidden',
    position: 'relative',
  },
});
