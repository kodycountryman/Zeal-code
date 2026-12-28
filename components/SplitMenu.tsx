import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { askChoice } from '@/services/confirm';
import { matchSlot, todayChoices } from '@/services/splitCycle';
import { haptic } from '@/theme/motion';
import { iconSize, space, TOUCH_MIN } from '@/theme/shape';

interface Props {
  style: string;
  /** The split of the workout on screen. */
  split: string;
  /** Rebuilds today's workout around the pick. */
  onPick: (split: string) => void;
  color: string;
  /** The title itself. */
  children: React.ReactNode;
}

/** "Legs ⌃⌄": today's split as the workout's title, and a menu to change it for today. */
export default function SplitMenu({ style, split, onPick, color, children }: Props) {
  const choices = todayChoices(style);
  if (choices.length < 2) return <>{children}</>;
  const current = matchSlot(style, split);
  const pick = (choice: string | undefined) => {
    if (!choice || choice === current) return;
    haptic.select();
    onPick(choice);
  };
  const label = `Today's split: ${split}. Tap to change`;
  const face = (
    <View style={styles.face}>
      <View style={styles.title}>{children}</View>
      <PlatformIcon name="chevron-up-down" size={iconSize.md} color={color} />
    </View>
  );

  if (Platform.OS === 'ios' && isMenuButtonAvailable) {
    return (
      <View style={styles.wrap} testID="split-menu">
        {face}
        {/* The native button covers the title, so the system menu opens from it. */}
        <MenuButton options={choices.map((title) => ({ title }))} selectedIndex={choices.indexOf(current ?? '')} onSelect={(i) => pick(choices[i])} accessibilityLabel={label} style={StyleSheet.absoluteFill} />
      </View>
    );
  }
  return (
    <Pressable style={styles.wrap} testID="split-menu" accessibilityRole="button" accessibilityLabel={label}
      onPress={() => askChoice("Today's split", undefined, choices.map((c) => ({ label: c, onPress: () => pick(c) })))}>
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', minHeight: TOUCH_MIN, justifyContent: 'center', maxWidth: '100%' },
  face: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flexShrink: 1 },
});
