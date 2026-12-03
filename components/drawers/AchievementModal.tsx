import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { circle, radius } from '@/theme/shape';
import { text } from '@/theme/type';

const ACHIEVEMENT_ICON_NAMES: Record<string, AppIconName> = {
  footprints: 'footprints',
  flame: 'flame',
  zap: 'zap',
  dumbbell: 'dumbbell',
  trophy: 'trophy',
  target: 'target',
  medal: 'medal',
  shield: 'shield',
  award: 'award',
  crown: 'crown',
};

export function getAchievementIcon(iconName: string, color: string, size: number) {
  const name = ACHIEVEMENT_ICON_NAMES[iconName];
  if (!name) return null;
  return <PlatformIcon name={name} size={size} color={color} />;
}

export interface Achievement {
  id: string;
  iconName: string;
  label: string;
  description: string;
  unlocked: boolean;
  current?: number;
  target?: number;
}

interface Props {
  visible: boolean;
  achievement: Achievement | null;
  onClose: () => void;
}

export default function AchievementModal({ visible, achievement, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const a = achievement;
  const showProgress = !!a && !a.unlocked && a.current !== undefined && a.target !== undefined;

  return (
    <Drawer visible={visible && !!a} onClose={onClose} title={a?.label ?? ''} stackBehavior="push">
      {a ? (
        <>
          <View style={styles.hero}>
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: a.unlocked ? withAlpha(accent, 0.13) : colors.cardSecondary,
                  borderColor: a.unlocked ? accent : colors.border,
                },
              ]}
            >
              {getAchievementIcon(a.iconName, a.unlocked ? accent : colors.textMuted, 36)}
            </View>
            <Text style={[styles.status, { color: a.unlocked ? accent : colors.textSecondary }]}>
              {a.unlocked ? 'Unlocked' : 'Locked'}
            </Text>
            <Text style={[styles.description, { color: colors.textSecondary }]}>{a.description}</Text>
          </View>

          {showProgress ? (
            <GroupedSection>
              <View style={styles.progressRow}>
                <View style={styles.progressTop}>
                  <Text style={[styles.progressTitle, { color: colors.text }]}>Progress</Text>
                  <Text style={[styles.progressValue, { color: colors.textSecondary }]}>{a.current} of {a.target}</Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.border }]}>
                  <View style={[styles.fill, { backgroundColor: accent, width: `${Math.min((a.current! / a.target!) * 100, 100)}%` }]} />
                </View>
              </View>
            </GroupedSection>
          ) : null}
        </>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 12, paddingTop: 8, marginBottom: drawerNative.sectionGap },
  iconCircle: { ...circle(80), borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  status: { ...text.headline },
  description: { ...text.subhead, textAlign: 'center' },
  progressRow: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 16, gap: 10 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressTitle: { ...text.body },
  progressValue: { ...text.body },
  track: { height: 8, borderRadius: radius.bar, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.bar },
});
