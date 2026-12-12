import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/theme/type';
import { space } from '@/theme';
import { radius } from '@/theme/shape';
import { black, white } from '@/theme/color';

interface Props<T extends string | number> {
  options: { key: T; label: string; testID?: string }[];
  /** The selected key, or null when none is (e.g. a custom distance). */
  value: T | null;
  onChange: (key: T) => void;
  /** Smaller text and height, for the second row. */
  compact?: boolean;
}

/** An iOS-style segmented control drawn on glass: a faint track with a lighter selected pill. */
export default function GlassSegments<T extends string | number>({ options, value, onChange, compact = false }: Props<T>) {
  const { colors, isDark } = useZealTheme();
  const track = isDark ? white(0.1) : black(0.06);
  const selected = isDark ? white(0.22) : white(0.95);
  return (
    <View style={[styles.track, { backgroundColor: track }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <TouchableOpacity
            key={String(o.key)}
            style={[styles.item, compact && styles.itemCompact, on && { backgroundColor: selected }]}
            onPress={() => onChange(o.key)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            testID={o.testID}
          >
            <Text
              style={[compact ? styles.labelCompact : styles.label, { color: on ? (isDark ? colors.text : black(0.9)) : colors.textSecondary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.pill, padding: 3, gap: 2 },
  item: { flex: 1, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[2] },
  itemCompact: { height: 30 },
  label: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  labelCompact: { ...IOS_TEXT.footnote, ...FONT.semibold },
});
