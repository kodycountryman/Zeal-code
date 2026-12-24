// SHARED UI: Fun Mode's small round icon button (Shuffle, turn round). Real glass where the phone has it.
import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { SF_SYMBOL_MAP, type AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { circle, iconSize, TOUCH_MIN } from '@/theme/shape';

export function FunRoundButton({ icon, label, onPress, testID }: { icon: AppIconName; label: string; onPress: () => void; testID?: string }) {
  const { colors } = useZealTheme();
  if (isGlassButtonAvailable) {
    return <GlassButton symbol={SF_SYMBOL_MAP[icon]} kind="secondary" diameter={TOUCH_MIN} onPress={onPress} testID={testID} accessibilityLabel={label} />;
  }
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={label} testID={testID}
      style={[styles.round, { backgroundColor: colors.glass.control, borderColor: colors.glass.cardBorder }]}>
      <PlatformIcon name={icon} size={iconSize.md} color={colors.text} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  round: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
