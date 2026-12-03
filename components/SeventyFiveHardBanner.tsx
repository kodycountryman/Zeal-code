import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Card } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { BRAND_ORANGE, withAlpha, radius, IOS_TEXT } from '@/theme';

interface Props {
  onPress: () => void;
}

export default function SeventyFiveHardBanner({ onPress }: Props) {
  const { colors } = useZealTheme();
  const { currentDay } = useSeventyFiveHard();

  const progress = Math.min(currentDay / 75, 1);

  return (
    <Card style={styles.card} onPress={onPress}>
      <View style={styles.topRow}>
        <View style={styles.left}>
          <PlatformIcon name="trophy" size={20} color={BRAND_ORANGE} />
          <Text style={[styles.dayLabel, { color: BRAND_ORANGE }]}>
            DAY {currentDay} OF 75
          </Text>
        </View>
        <PlatformIcon name="chevron-right" size={16} color={colors.textMuted} />
      </View>

      <View style={[styles.progressTrack, { backgroundColor: withAlpha(BRAND_ORANGE, 0.08) }]}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` as any, backgroundColor: BRAND_ORANGE }]} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dayLabel: {
    ...IOS_TEXT.title3,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: radius.pill,
  },
});
