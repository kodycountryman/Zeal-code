import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import WheelPicker from '@/components/WheelPicker';
import Button from '@/components/Button';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

const DEMO_WEIGHT = [85, 90, 95, 100, 105, 110, 115];
const DEMO_REPS = [6, 8, 10, 12, 15];

interface Props {
  visible: boolean;
  onDismiss: () => void;
  accentColor?: string;
}

const STEPS: { icon: AppIconName; label: string; text: string }[] = [
  { icon: 'chevron-up-down', label: 'Tap, then dial', text: 'Tap a weight or reps box, then flick its wheel to your target value' },
  { icon: 'check', label: 'Mark the set', text: 'Tap the circle beside a set when you finish it' },
  { icon: 'undo', label: 'Undo a set', text: 'Logged one by mistake? Tap the check again. The rest timer stops too' },
  { icon: 'plus', label: 'Add more sets', text: 'Use + Add Set if you want to do extra sets' },
  { icon: 'trophy', label: 'Finish the exercise', text: 'Log the last set and the next exercise opens' },
];

export default function WheelGuideModal({ visible, onDismiss, accentColor }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const tint = accentColor ?? accent;
  const surface = drawerNative[isDark ? 'dark' : 'light'];
  const bounce = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bounce, { toValue: 9, duration: 280, useNativeDriver: true }),
        Animated.timing(bounce, { toValue: -9, duration: 280, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, bounce]);

  const wheel = (label: string, unit: string, values: number[], selected: number, width: number) => (
    <View style={styles.wheelColumn}>
      <Text style={[text.footnote, { color: colors.textSecondary }]}>{label}</Text>
      <WheelPicker
        values={values}
        selectedValue={selected}
        onValueChange={() => {}}
        width={width}
        visibleItems={3}
        textColor={colors.text}
        mutedColor={colors.textMuted}
        accentColor={tint}
        bgColor={surface.groupSolid}
      />
      <Text style={[text.caption, { color: colors.textSecondary }]}>{unit}</Text>
    </View>
  );

  return (
    <Drawer visible={visible} onClose={onDismiss} title="How to log sets" expand groupedBackground>
      <GroupedSection footer="Tap a box to open its wheel and dial in weight and reps for each set.">
        <View style={styles.demo}>
          {wheel('Weight', 'lb', DEMO_WEIGHT, 100, 96)}
          <Animated.View style={{ transform: [{ translateY: bounce }] }}>
            <PlatformIcon name="chevron-up-down" size={22} color={tint} />
          </Animated.View>
          {wheel('Reps', 'reps', DEMO_REPS, 10, 72)}
        </View>
      </GroupedSection>

      <GroupedSection>
        {STEPS.map((step) => (
          <ListRow key={step.label} label={step.label} subtitle={step.text} icon={step.icon} iconColor={tint} />
        ))}
      </GroupedSection>

      <Button label="Got it, let's go!" onPress={onDismiss} size="lg" fullWidth />
    </Drawer>
  );
}

const styles = StyleSheet.create({
  demo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[4], paddingVertical: space[4] },
  wheelColumn: { alignItems: 'center', gap: space[2] },
});
