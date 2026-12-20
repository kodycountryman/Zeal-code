// Run tab: the round run-setup button (intervals), the left button (run type, or Plan
// inside the plan card) and Start Run, the same pair as Modify / Plan + Start Workout on the
// Workout tab.
import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { SF_SYMBOL_MAP, type AppIconName } from '@/constants/iconMap';
import { useNativeUI } from '@/services/breakers';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { useZealTheme } from '@/context/AppContext';
import { CANDY_CANE, ON_ACCENT, TOUCH_MIN, radius, space, text } from '@/theme';

interface Props {
  /** Left button. Missing where there is no menu (Android picks the type with the chips above). */
  secondary?: { label: string; icon?: AppIconName; onPress: () => void; testID: string; accessibilityLabel?: string };
  onStart: () => void;
  startLabel: string;
  /** Starting the Advent run: candy cane stripes, so you know which run you're starting. */
  candy: boolean;
  /** The round sliders button, far left: run setup (goal, intervals, routes). Shown on every run. */
  setup: { active: boolean; onPress: () => void };
}

export default function RunStartRow({ secondary, onStart, startLabel, candy, setup }: Props) {
  const { colors, accent } = useZealTheme();
  const glass = useNativeUI('controls') && isGlassButtonAvailable;
  const setupLabel = setup.active ? 'Run setup, goal or intervals set' : 'Run setup';
  const start = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onStart();
  };
  return (
    <View style={styles.row}>
      {glass ? (
        // The same round glass button as the settings gear; the icon turns accent when intervals are on.
        <GlassButton
          symbol={SF_SYMBOL_MAP['sliders-horizontal']}
          kind="secondary"
          diameter={BUTTON_HEIGHT}
          iconTint={setup.active ? accent : colors.text}
          onPress={setup.onPress}
          testID="run-setup-button"
          accessibilityLabel={setupLabel}
        />
      ) : (
        <Pressable
          onPress={setup.onPress}
          accessibilityRole="button"
          accessibilityLabel={setupLabel}
          testID="run-setup-button"
          style={({ pressed }) => [
            styles.setupButton,
            { borderColor: setup.active ? accent : colors.border },
            pressed && styles.pressed,
          ]}
        >
          <PlatformIcon name="sliders-horizontal" size={18} color={setup.active ? accent : colors.text} />
        </Pressable>
      )}
      {secondary ? (
        <View style={styles.type}>
          <Button variant="secondary" fullWidth {...secondary} />
        </View>
      ) : null}
      <View style={styles.start}>
        {candy ? (
          <CandyButton label={startLabel} onPress={start} />
        ) : (
          <Button variant="primary" icon="play" label={startLabel} fullWidth testID="run-start-button" onPress={start} />
        )}
      </View>
    </View>
  );
}

function CandyButton({ label, onPress }: { label: string; onPress: () => void }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const band = space[3];
  const stripes: string[] = [];
  for (let x = -size.h; x < size.w + size.h; x += band * 2) {
    stripes.push(`M ${x + size.h} 0 L ${x + size.h + band} 0 L ${x + band} ${size.h} L ${x} ${size.h} Z`);
  }
  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      testID="run-start-button"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.candy, { backgroundColor: CANDY_CANE.stripe }, pressed && styles.pressed]}
    >
      {size.w > 0 ? (
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Rect width={size.w} height={size.h} fill={CANDY_CANE.stripe} />
          {stripes.map((d, i) => <Path key={i} d={d} fill={CANDY_CANE.light} />)}
        </Svg>
      ) : null}
      {/* Solid chip behind the label so it stays readable over the stripes. */}
      <View style={[styles.candyLabel, { backgroundColor: CANDY_CANE.center }]}>
        <PlatformIcon name="play" size={15} color={ON_ACCENT} fill={ON_ACCENT} />
        <Text style={[text.headline, { color: ON_ACCENT }]} numberOfLines={1}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Matches the height of the glass pills beside it. */
const BUTTON_HEIGHT = TOUCH_MIN - space[2];

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  setupButton: {
    width: BUTTON_HEIGHT,
    height: BUTTON_HEIGHT,
    borderRadius: BUTTON_HEIGHT / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  type: { flex: 1.2 },
  start: { flex: 1.8 },
  candy: { height: BUTTON_HEIGHT, borderRadius: radius.toast, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  candyLabel: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingVertical: space[1], borderRadius: radius.toast },
  pressed: { opacity: 0.85 },
});
