import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useZealTheme } from '@/context/AppContext';
import { SEGMENT_CAPSULE } from '@/theme/color';
import { FONT, text } from '@/theme/type';

/**
 * Text segmented control (iOS style): a rounded track with a sliding selected capsule.
 * Theme colors only, so it works in light and dark.
 */
export default function InsightsSegments<K extends string>({
  items,
  value,
  onChange,
  testIDPrefix,
}: {
  items: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  /** Each segment gets `${testIDPrefix}-${key}`. */
  testIDPrefix?: string;
}) {
  const { colors, isDark } = useZealTheme();
  const capsule = SEGMENT_CAPSULE[isDark ? 'dark' : 'light'];
  const [width, setWidth] = useState(0);
  const index = Math.max(0, items.findIndex((i) => i.key === value));
  const slide = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    Animated.spring(slide, { toValue: index, useNativeDriver: true, friction: 20, tension: 220 }).start();
  }, [index, slide]);

  const inner = Math.max(0, width - 6);
  const segW = inner / items.length;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.cardSecondary }]}
      accessibilityRole="tablist"
    >
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.capsule,
            {
              width: segW,
              backgroundColor: capsule.fill,
              borderColor: capsule.border,
              transform: [{ translateX: slide.interpolate({ inputRange: items.map((_, i) => i), outputRange: items.map((_, i) => i * segW) }) }],
            },
          ]}
        />
      ) : null}
      {items.map((it) => {
        const active = it.key === value;
        return (
          <Pressable
            key={it.key}
            style={styles.seg}
            testID={testIDPrefix ? `${testIDPrefix}-${it.key}` : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) void Haptics.selectionAsync().catch(() => {});
              onChange(it.key);
            }}
          >
            <Text style={[styles.label, { color: active ? colors.text : colors.textSecondary }, active ? FONT.semibold : FONT.medium]} numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const TRACK = 38;
const INSET = 3;

const styles = StyleSheet.create({
  track: { height: TRACK, borderRadius: TRACK / 2, padding: INSET, flexDirection: 'row', marginHorizontal: 16 },
  capsule: { position: 'absolute', top: INSET, left: INSET, bottom: INSET, borderRadius: TRACK / 2 - INSET, borderWidth: StyleSheet.hairlineWidth },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: text.subhead.fontSize },
});
