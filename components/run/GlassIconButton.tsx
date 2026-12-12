import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { circle } from '@/theme/shape';
import { black, white } from '@/theme/color';

interface Props {
  icon: AppIconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}

/** A round button for use on glass: a faint fill, no border. */
export default function GlassIconButton({ icon, label, onPress, disabled = false, testID }: Props) {
  const { colors, isDark } = useZealTheme();
  return (
    <TouchableOpacity
      style={[styles.btn, { backgroundColor: isDark ? white(0.12) : black(0.06), opacity: disabled ? 0.4 : 1 }]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      <PlatformIcon name={icon} size={18} color={colors.text} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { ...circle(40), alignItems: 'center', justifyContent: 'center' },
});
