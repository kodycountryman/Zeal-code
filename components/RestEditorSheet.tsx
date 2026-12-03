import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { radiusStep } from '@/theme/shape';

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

export default function RestEditorSheet({ visible, title, seconds, onClose, onChange }: Props) {
  const { colors } = useZealTheme();
  const [value, setValue] = useState(seconds);
  useEffect(() => { if (visible) setValue(seconds); }, [visible, seconds]);

  const set = (v: number) => {
    const next = Math.max(10, Math.min(600, v));
    setValue(next);
    if (Platform.OS !== 'web') void Haptics.selectionAsync();
  };

  const done = () => { onChange(value, false); onClose(); };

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
    <Drawer visible={visible} onClose={onClose} title={title} onDone={done} doneTestID="rest-done" groupedBackground>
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
    </Drawer>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: { width: 40, height: 34, borderRadius: radiusStep.r17, alignItems: 'center', justifyContent: 'center' },
});
