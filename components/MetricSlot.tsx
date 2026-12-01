import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { MetricSlotDefinition, ResolvedMetricValue } from '@/constants/metricSlots';
import { FONT } from '@/constants/typography';

interface Props {
  slotIndex: number;
  def: MetricSlotDefinition | null;        // null = empty slot
  resolved: ResolvedMetricValue | null;    // null = empty slot
  onPress: (index: number) => void;
  onLongPress: (index: number) => void;
  isDark: boolean;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  accent: string;
}

export default function MetricSlot({
  slotIndex,
  def,
  resolved,
  onPress,
  onLongPress,
  isDark,
  textColor,
  mutedColor,
  borderColor,
  accent,
}: Props) {
  const isEmpty = def === null || resolved === null;

  return (
    <TouchableOpacity
      style={styles.col}
      onPress={() => onPress(slotIndex)}
      onLongPress={() => onLongPress(slotIndex)}
      activeOpacity={0.65}
      delayLongPress={420}
      testID={`metric-slot-${slotIndex}`}
    >
      {isEmpty ? (
        // — Empty state —
        <View style={styles.emptyInner}>
          <View style={[styles.emptyCircle, { borderColor }]}>
            <PlatformIcon name="plus" size={12} color={mutedColor} strokeWidth={2.5} />
          </View>
          <Text style={[styles.emptyLabel, { color: mutedColor }]}>Add</Text>
        </View>
      ) : resolved.progress != null && !resolved.needsHealth ? (
        // — Filled state with a live progress ring (weekly target, readiness) —
        <View style={styles.filledInner}>
          <View style={styles.ringBox}>
            <Svg width={38} height={38} viewBox="0 0 38 38">
              <Circle cx={19} cy={19} r={16} fill="none" stroke={isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.10)'} strokeWidth={4} />
              <Circle
                cx={19} cy={19} r={16} fill="none" stroke={accent} strokeWidth={4} strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 16 * resolved.progress} ${2 * Math.PI * 16}`}
                transform="rotate(-90 19 19)"
              />
            </Svg>
            <Text style={[styles.ringValue, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {resolved.value.replace('%', '')}
            </Text>
          </View>
          <Text style={[styles.ringLabel, { color: mutedColor }]} numberOfLines={1}>{def.shortLabel}</Text>
        </View>
      ) : (
        // — Filled state: value in the same box height as the ring slots, label below —
        <View style={styles.filledInner}>
          <View style={styles.ringBox}>
            <Text
              style={[styles.value, { color: resolved.needsHealth ? mutedColor : textColor }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {resolved.needsHealth ? '—' : resolved.value}
            </Text>
          </View>
          <Text style={[styles.ringLabel, { color: mutedColor }]} numberOfLines={1}>{def.shortLabel}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  ringBox: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  ringValue: { position: 'absolute', fontSize: 12, ...FONT.semibold, maxWidth: 26, textAlign: 'center' },
  ringLabel: { fontSize: 10, ...FONT.regular },
  col: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    minHeight: 40,
  },
  emptyInner: {
    alignItems: 'center',
    gap: 5,
  },
  emptyCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyLabel: {
    fontSize: 9,
    ...FONT.regular,
    letterSpacing: 0.3,
  },
  filledInner: {
    alignItems: 'center',
    gap: 5,
  },
  value: {
    fontSize: 17,
    maxWidth: 70,
    ...FONT.semibold,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  unit: {
    fontSize: 9,
    ...FONT.regular,
    letterSpacing: 0.1,
    textAlign: 'center',
  },
});
