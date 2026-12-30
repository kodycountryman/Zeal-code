// SHARED UI: the title that sits ABOVE a card ("Training Score", "Today · Strength"). Look from theme/card.ts and theme/type.ts.
import React from 'react';
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { card, radius, space, text } from '@/theme';
import Card, { type CardVariant } from '@/components/ui/Card';

interface CardTitleProps {
  title: string;
  /** Small colored dot before the title. */
  dotColor?: string;
  /** Accessory right after the title text (e.g. an info button). */
  accessory?: React.ReactNode;
  /** Accessory pushed to the far right. */
  right?: React.ReactNode;
}

export function CardTitle({ title, dotColor, accessory, right }: CardTitleProps) {
  const { colors, look } = useZealTheme();
  return (
    <View style={styles.row}>
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text style={[text.sectionTitle, { color: colors.textSecondary }, look.paint && [styles.halo, { textShadowColor: colors.background }]]}>{title}</Text>
      {accessory}
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

interface CardSectionProps extends CardTitleProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padded?: boolean;
  onPress?: () => void;
  chevron?: boolean;
  radius?: number;
  /** Style for the card itself (padding, gap...). */
  cardStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** A title above a card: the standard Home/Run card block. */
export function CardSection({ title, dotColor, accessory, right, children, variant, padded, onPress, chevron, radius, cardStyle, testID }: CardSectionProps) {
  return (
    <View style={styles.block}>
      <CardTitle title={title} dotColor={dotColor} accessory={accessory} right={right} />
      <Card variant={variant} padded={padded} onPress={onPress} chevron={chevron} radius={radius} style={cardStyle} testID={testID}>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: card.titleGap },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: card.titleInset },
  dot: { width: card.titleDot, height: card.titleDot, borderRadius: radius.bar },
  right: { marginLeft: 'auto' },
  // Keeps the title clear of a bright part of the picture as the page scrolls.
  halo: { textShadowOffset: { width: 0, height: 0 }, textShadowRadius: space[2] },
});
