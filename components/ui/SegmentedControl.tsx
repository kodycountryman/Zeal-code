// SHARED UI: used by the Equipment drawer. Edit here to change it everywhere. Tokens live in theme/.
import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { drawerNative } from '@/theme/drawer';
import { haptic } from '@/theme/motion';
import { radius, TOUCH_MIN } from '@/theme/shape';
import { FONT, IOS_TEXT } from '@/theme/type';

interface Props {
  options: { key: string; label: string }[];
  value: string | null;
  onChange: (key: string) => void;
  style?: StyleProp<ViewStyle>;
}

/** The iOS segmented control. Past three choices the segments keep their size and scroll sideways. */
export default function SegmentedControl({ options, value, onChange, style }: Props) {
  const { colors, isDark } = useZealTheme();
  const tones = isDark ? drawerNative.dark : drawerNative.light;
  const scrolls = options.length > 3;
  const segments = options.map((o) => {
    const on = o.key === value;
    return (
      <Pressable
        key={o.key}
        onPress={() => { if (!on) { haptic.select(); onChange(o.key); } }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={[styles.segment, scrolls ? styles.segmentFixed : styles.segmentFill, on && { backgroundColor: tones.segmentThumb }]}
      >
        <Text style={[styles.label, on ? FONT.semibold : FONT.medium, { color: colors.text }]} numberOfLines={1}>{o.label}</Text>
      </Pressable>
    );
  });
  return (
    <View style={[styles.track, { backgroundColor: tones.segmentTrack }, style]}>
      {scrolls
        ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>{segments}</ScrollView>
        : segments}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: 2, borderRadius: radius.pill, minHeight: TOUCH_MIN, overflow: 'hidden' },
  scroll: { flexDirection: 'row' },
  segment: { minHeight: TOUCH_MIN - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  segmentFill: { flex: 1 },
  segmentFixed: { width: 112 },
  label: { ...IOS_TEXT.subheadline },
});
