// SHARED UI: the card. Used by every screen that shows a card. Edit the look in theme/card.ts.
// Do not hardcode colors, radii or paddings here; they come from theme/.
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import GlassCard from '@/components/GlassCard';
import { card } from '@/theme';

export type CardVariant = 'shell' | 'glass' | 'solid';

interface CardProps {
  children: React.ReactNode;
  /** `shell` = the Home glass look; `glass` = glass card used in older screens; `solid` = plain card color. Default: `card.defaultVariant`. */
  variant?: CardVariant;
  /** Apply the standard inner padding (default true). */
  padded?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function Card({ children, variant = card.defaultVariant, padded = true, onPress, style, testID }: CardProps) {
  return (
    <GlassCard
      shell={variant === 'shell'}
      variant={variant === 'solid' ? 'solid' : 'glass'}
      onPress={onPress}
      activeOpacity={onPress ? 0.85 : 1}
      testID={testID}
      style={[padded ? styles.padded : null, style]}
    >
      {children}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  padded: { padding: card.padding },
});
