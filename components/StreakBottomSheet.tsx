import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { text } from '@/theme/type';

interface Props {
  visible: boolean;
  streak: number;
  onClose: () => void;
}

export default function StreakBottomSheet({ visible, streak, onClose }: Props) {
  const { colors } = useZealTheme();
  const body = [styles.body, { color: colors.textSecondary }];

  return (
    <Drawer visible={visible} onClose={onClose} title={`${streak}-Day Streak`}>
      <GroupedSection title="How it works">
        <View style={styles.block}>
          <Text style={body}>
            Open Zeal+ each day to grow your streak. It counts up once per day you show up — training, checking your plan, or logging anything at all.
          </Text>
        </View>
      </GroupedSection>

      <GroupedSection title="Grace period">
        <View style={styles.block}>
          <Text style={body}>
            {'Life happens — missing a day or two won\'t break your streak. It only resets after '}
            <Text style={[styles.strong, { color: colors.text }]}>3 consecutive missed days</Text>
            {', so a rest weekend never costs you the fire.'}
          </Text>
        </View>
      </GroupedSection>

      <GroupedSection title="Protect your streak">
        <View style={styles.block}>
          <Text style={body}>
            {'A ten-second check-in keeps the fire alive — open the app on rest days to review tomorrow\'s session or log your recovery.'}
          </Text>
        </View>
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 16 },
  body: { ...text.subhead },
  strong: { ...text.subhead, fontWeight: '700' },
});
