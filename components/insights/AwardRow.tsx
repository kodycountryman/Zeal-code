// One award row (progress ring, icon, name, progress) and its drawer type. Used by Insights >
// Awards, Athlete Profile > Achievements and the run badges.
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import ProgressRing from '@/components/ui/ProgressRing';
import { getAchievementIcon, type Achievement } from '@/components/drawers/AchievementModal';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { iconSize, space } from '@/theme/shape';
import { text } from '@/theme/type';

export interface AwardRowItem {
  id: string;
  icon: string;
  name: string;
  description: string;
  current: number;
  target: number;
  earned: boolean;
}

export const toAchievement = (a: AwardRowItem): Achievement => ({
  id: a.id, iconName: a.icon, label: a.name, description: a.description, unlocked: a.earned, current: a.current, target: a.target,
});

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function AwardRing({ item, size }: { item: AwardRowItem; size?: number }) {
  const { colors, accent } = useZealTheme();
  const share = item.target > 0 ? item.current / item.target : item.earned ? 1 : 0;
  return (
    <ProgressRing progress={item.earned ? 1 : share} done={item.earned} size={size}>
      {getAchievementIcon(item.icon, item.earned ? accent : colors.textMuted, iconSize.sm)}
    </ProgressRing>
  );
}

export default function AwardRow({ item, onPress, testID }: { item: AwardRowItem; onPress: () => void; testID?: string }) {
  const { colors, accent } = useZealTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: withAlpha(colors.border, 0.33) }]}
    >
      <AwardRing item={item} />
      <View style={styles.words}>
        <Text style={[text.body, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
        <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{item.description}</Text>
      </View>
      {item.earned ? (
        <PlatformIcon name="check" size={iconSize.sm} color={accent} strokeWidth={3} />
      ) : (
        <Text style={[text.footnote, { color: colors.textSecondary }]}>
          {item.target > 1 ? `${fmt(item.current)}/${fmt(item.target)}` : 'Not yet'}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 62, paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[2], flexDirection: 'row', alignItems: 'center', gap: space[3] },
  words: { flex: 1 },
});
