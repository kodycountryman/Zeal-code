// SHARED UI: the card. Used by every screen that shows a card. Edit the look in theme/card.ts.
// Do not hardcode colors, radii or paddings here; they come from theme/.
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import GlassCard from '@/components/GlassCard';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { card } from '@/theme';

export type CardVariant = 'shell' | 'glass' | 'solid';

interface CardProps {
  children: React.ReactNode;
  /** `shell` = the Home glass look; `glass` = glass card used in older screens; `solid` = plain card color. Default: `card.defaultVariant`. */
  variant?: CardVariant;
  /** Apply the standard inner padding (default true). */
  padded?: boolean;
  onPress?: () => void;
  /** Show the small chevron in the top-right corner (tappable cards). */
  chevron?: boolean;
  /** Corner radius override (default `card.radius`). */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function Card({ children, variant: variantProp, padded = true, onPress, chevron = false, radius, style, testID }: CardProps) {
  const { colors, look } = useZealTheme();
  // The active theme decides the default card look (theme/packs.ts); a caller can still pick one.
  const variant = variantProp ?? look.card.variant;
  return (
    <GlassCard
      shell={variant === 'shell'}
      variant={variant === 'solid' ? 'solid' : 'glass'}
      onPress={onPress}
      activeOpacity={onPress ? 0.85 : 1}
      testID={testID}
      radius={radius}
      style={[styles.base, padded ? styles.padded : null, style]}
    >
      {chevron ? (
        <PlatformIcon name="chevron-right" size={card.chevron.size} color={colors.textMuted} strokeWidth={card.chevron.stroke} style={styles.chevron} />
      ) : null}
      {children}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  base: { borderCurve: 'continuous' },
  padded: { padding: card.padding },
  chevron: { position: 'absolute', top: card.chevron.top, right: card.chevron.right, zIndex: 1 },
});
