import React, { memo } from 'react';
import { Text, StyleSheet, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import type { AppIconName } from '@/constants/iconMap';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { useNativeUI } from '@/services/breakers';
import { WHITE } from '@/theme/color';
import { radius } from '@/theme/shape';

type ChipVariant = 'neutral' | 'selectable';

interface Props {
  label: string;
  /** Optional leading icon — uses PlatformIcon, so any AppIconName works */
  icon?: AppIconName;
  /**
   * `neutral` — display chip with no interaction (replaces the home meta chips,
   *   "60 min", "Strength", etc). Borderless, low-contrast background.
   * `selectable` — interactive single-select chip (replaces RUN_TYPE pills,
   *   Outdoor/Treadmill toggle, mi/km toggle, drawer single-select). Bordered,
   *   accent-tinted when `selected`.
   */
  variant?: ChipVariant;
  /** Selected state — only meaningful when `variant === 'selectable'` */
  selected?: boolean;
  onPress?: () => void;
  /** Optional style override for the container (e.g. `flex: 1` for segmented rows) */
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
}

/**
 * The single chip component for Zeal+. See STYLE.md § 7.
 *
 * Use `<Chip variant="neutral">` for display-only metadata pills.
 * Use `<Chip variant="selectable" selected={...} onPress={...}>` for toggles.
 *
 * The drawer multi-select tinted-border chips remain bespoke — they're a
 * semantically distinct pattern (multi-select with simultaneously-active
 * states) and live in their host components. STYLE.md documents this.
 */
function Chip({
  label,
  icon,
  variant = 'neutral',
  selected = false,
  onPress,
  style,
  testID,
  accessibilityLabel,
}: Props) {
  const native27 = useNativeUI('controls');
  const { colors, accent, look } = useZealTheme();

  // ── Neutral (display-only) ────────────────────────────────────────────
  if (variant === 'neutral') {
    const bg = colors.glass.chip;
    const content = (
      <View style={[styles.neutralChip, { backgroundColor: bg }, style]}>
        {icon && <PlatformIcon name={icon} size={11} color={colors.textSecondary} />}
        <Text style={[styles.neutralText, { color: colors.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    );
    if (!onPress) return content;
    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={onPress}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
      >
        {content}
      </TouchableOpacity>
    );
  }

  // ── Selectable ────────────────────────────────────────────────────────
  // iOS 27+: the system filled-chip look — a solid accent fill with white text
  // when selected, a plain tinted fill (no border) when not.
  const native = native27;
  const bg = native
    ? (selected ? look.signature?.action ?? accent : colors.cardSecondary)
    : (selected ? `${accent}20` : 'transparent');
  const border = native ? 'transparent' : (selected ? accent : colors.border);
  const textColor = native ? (selected ? look.signature?.onAction ?? WHITE : colors.text) : (selected ? accent : colors.text);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      style={[
        styles.selectableChip,
        native && styles.selectableChipNative,
        { backgroundColor: bg, borderColor: border },
        style,
      ]}
    >
      {icon && <PlatformIcon name={icon} size={14} color={textColor} />}
      <Text style={[styles.selectableText, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default memo(Chip);

const styles = StyleSheet.create({
  // Neutral — small, borderless, low-contrast background. Matches STYLE.md § 7.
  neutralChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.meta,
  },
  neutralText: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
  },

  // Selectable — pill, bordered, accent-tinted when selected.
  selectableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.group,
    borderWidth: 1,
  },
  selectableChipNative: {
    borderWidth: 0,
    borderCurve: 'continuous',
    minHeight: 36,
    paddingVertical: 7,
  },
  selectableText: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.semibold,
  },
});
