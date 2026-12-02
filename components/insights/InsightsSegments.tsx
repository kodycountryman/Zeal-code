import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useZealTheme } from '@/context/AppContext';
import { FONT } from '@/constants/typography';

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
              backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : '#ffffff',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)',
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

const styles = StyleSheet.create({
  track: { height: 38, borderRadius: 19, padding: 3, flexDirection: 'row', marginHorizontal: 16 },
  capsule: { position: 'absolute', top: 3, left: 3, bottom: 3, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14 },
});
