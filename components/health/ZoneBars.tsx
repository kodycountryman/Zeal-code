// Time in each heart rate zone, with the zone's bpm range.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { formatZoneDuration, type HRZone } from '@/utils/hrZones';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

export default function ZoneBars({ zones, maxHR }: { zones: HRZone[]; maxHR: number }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.list}>
      {zones.map((zone) => {
        const from = Math.ceil(zone.minPct * maxHR);
        // The top zone has no ceiling.
        const range = zone.maxPct > 1 ? `${from}+` : `${from}-${Math.ceil(zone.maxPct * maxHR) - 1}`;
        return (
          <View key={zone.label} style={styles.zone}>
            <View style={styles.row}>
              <Text style={[text.subhead, { color: colors.text }]}>
                {zone.label}
                <Text style={[text.caption, { color: colors.textMuted }]}>{`  ${range} bpm`}</Text>
              </Text>
              <Text style={[text.caption, { color: colors.textSecondary }]}>
                {formatZoneDuration(zone.durationSeconds)} · {Math.round(zone.percentage * 100)}%
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.cardSecondary }]}>
              <View style={[styles.fill, { width: `${Math.round(zone.percentage * 100)}%`, backgroundColor: zone.color }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[3] },
  zone: { gap: space[1] },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space[2] },
  track: { height: space[2], borderRadius: radius.sub, overflow: 'hidden' },
  fill: { height: space[2], borderRadius: radius.sub },
});
