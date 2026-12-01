import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/constants/typography';

// ─────────────────────────────────────────────────────────────────
// Rest editor — a native sheet for the rest after each set of an exercise (or a
// superset/circuit's rest between rounds): a ±15s stepper, presets as a checklist,
// and an optional "Apply to all exercises".
// ─────────────────────────────────────────────────────────────────

const PRESETS = [30, 45, 60, 90, 120, 180];

export function formatRest(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

interface Props {
  visible: boolean;
  /** What's being edited, e.g. "Barbell Bench Press" or "Superset". */
  title: string;
  seconds: number;
  accent: string;
  onClose: () => void;
  onChange: (seconds: number, applyToAll: boolean) => void;
}

export default function RestEditorSheet({ visible, title, seconds, accent, onClose, onChange }: Props) {
  const { colors } = useZealTheme();
  const [value, setValue] = useState(seconds);
  useEffect(() => { if (visible) setValue(seconds); }, [visible, seconds]);

  const set = (v: number) => {
    const next = Math.max(10, Math.min(600, v));
    setValue(next);
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
  };

  const done = () => { onChange(value, false); onClose(); };

  const action = (
    <DrawerHeaderButton title="Done" kind="primary" tint={accent} onPress={done}>
      <TouchableOpacity onPress={done} activeOpacity={0.8} style={[styles.fallbackAction, { backgroundColor: accent }]}>
        <Text style={styles.fallbackActionText}>Done</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  const stepper = (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => set(value - 15)}
        style={[styles.stepBtn, { backgroundColor: colors.cardSecondary }]}
        accessibilityLabel="Less rest"
        hitSlop={6}
      >
        <PlatformIcon name="minus" size={16} color={colors.text} />
      </Pressable>
      <Pressable
        onPress={() => set(value + 15)}
        style={[styles.stepBtn, { backgroundColor: colors.cardSecondary }]}
        accessibilityLabel="More rest"
        hitSlop={6}
      >
        <PlatformIcon name="plus" size={16} color={colors.text} />
      </Pressable>
    </View>
  );

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={<DrawerHeader title={title} onClose={onClose} rightContent={action} />}
      backgroundColor={colors.background}
    >
      <View style={styles.content}>
        <GroupedSection title="Rest after each set">
          <ListRow label={formatRest(value)} trailing={stepper} />
        </GroupedSection>

        <GroupedSection title="Presets">
          {PRESETS.map((p) => (
            <OptionRow key={p} label={formatRest(p)} selected={value === p} onPress={() => set(p)} />
          ))}
        </GroupedSection>

        <GroupedSection footer="Sets this rest for every exercise in the workout.">
          <ListRow
            label="Apply to all exercises"
            icon="repeat"
            onPress={() => { onChange(value, true); onClose(); }}
          />
        </GroupedSection>
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: { width: 40, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  fallbackAction: { height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fallbackActionText: { color: '#fff', ...IOS_TEXT.subheadline, ...FONT.semibold },
});
