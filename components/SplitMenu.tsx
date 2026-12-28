import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { askChoice } from '@/services/confirm';
import { daysOf, matchSlot, mySplitChoices, todayChoices } from '@/services/splitCycle';
import { haptic } from '@/theme/motion';
import { iconSize, space, TOUCH_MIN } from '@/theme/shape';

interface Props {
  style: string;
  /** The split of the workout on screen. */
  split: string;
  /** Rebuilds today's workout around the pick. */
  onPick: (split: string) => void;
  /** The split you follow, and changing it. Left out while a plan sets the days. */
  mySplit?: string;
  onPickMySplit?: (split: string) => void;
  color: string;
  /** The title itself. */
  children: React.ReactNode;
}

/** "Legs ⌃⌄": today's split as the workout's title, with a menu for the split you follow and today's day. */
export default function SplitMenu({ style, split, onPick, mySplit, onPickMySplit, color, children }: Props) {
  if (todayChoices(style).length < 2) return <>{children}</>;
  const current = matchSlot(style, split);
  const whole = mySplit && onPickMySplit ? mySplitChoices(style) : [];
  const days = whole.length ? daysOf(style, mySplit!, current) : todayChoices(style);
  const options = [
    ...whole.map((title) => ({ title, section: 'My split', selected: title === mySplit })),
    ...days.map((title) => ({ title, ...(whole.length ? { section: 'Just today' } : null), selected: title === current })),
  ];
  const pick = (i: number) => {
    const option = options[i];
    if (!option) return;
    const isWhole = i < whole.length;
    // The ticked split can be picked again: that goes back to it after a one-off day.
    if (!isWhole && option.title === current) return;
    haptic.select();
    (isWhole ? onPickMySplit! : onPick)(option.title);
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
        <MenuButton options={options} selectedIndex={options.findIndex((o, i) => i >= whole.length && o.selected)} onSelect={pick} accessibilityLabel={label} style={StyleSheet.absoluteFill} />
      </View>
    );
  }
  return (
    <Pressable style={styles.wrap} testID="split-menu" accessibilityRole="button" accessibilityLabel={label}
      onPress={() => askChoice("Today's split", undefined, options.map((o, i) => ({ label: i < whole.length ? `My split: ${o.title}` : o.title, onPress: () => pick(i) })))}>
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', minHeight: TOUCH_MIN, justifyContent: 'center', maxWidth: '100%' },
  face: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  title: { flexShrink: 1 },
});
