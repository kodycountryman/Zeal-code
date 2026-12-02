// SHARED UI: the title that sits ABOVE a card ("Training Score", "Today · Strength"). Look from theme/card.ts and theme/type.ts.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { card, radius, text } from '@/theme';
import Card, { type CardVariant } from '@/components/ui/Card';

interface CardTitleProps {
  title: string;
  /** Small colored dot before the title. */
  dotColor?: string;
  /** Right-side accessory (e.g. an info button). */
  right?: React.ReactNode;
}

export function CardTitle({ title, dotColor, right }: CardTitleProps) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.row}>
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text style={[text.sectionTitle, { color: colors.textSecondary }]}>{title}</Text>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

interface CardSectionProps extends CardTitleProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padded?: boolean;
  onPress?: () => void;
  testID?: string;
}

/** A title above a card: the standard Home/Run card block. */
export function CardSection({ title, dotColor, right, children, variant, padded, onPress, testID }: CardSectionProps) {
  return (
    <View style={styles.block}>
      <CardTitle title={title} dotColor={dotColor} right={right} />
      <Card variant={variant} padded={padded} onPress={onPress} testID={testID}>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: card.titleGap },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: card.titleInset },
  dot: { width: card.titleDot, height: card.titleDot, borderRadius: radius.bar },
  right: { marginLeft: 'auto' },
});
