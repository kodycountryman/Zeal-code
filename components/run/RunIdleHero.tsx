import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import RunMap from '@/components/run/RunMap';
import { Card } from '@/components/ui';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/constants/typography';
import type { AppIconName } from '@/constants/iconMap';

interface Props {
  gpsIcon: AppIconName;
  gpsLabel: string;
  /** green when ready, amber when the permission is missing, neutral otherwise */
  gpsTone: 'ready' | 'warn' | 'neutral';
  treadmill: boolean;
  onGpsPress: () => void;
}

const TONES = { ready: '#22c55e', warn: '#eab308', neutral: '#9ca3af' } as const;

/** The map-first top of the Run tab: your location with a GPS status chip. Treadmill mode swaps the map for a calm panel. */
export default function RunIdleHero({ gpsIcon, gpsLabel, gpsTone, treadmill, onGpsPress }: Props) {
  const { colors, isDark } = useZealTheme();
  const tone = TONES[gpsTone];

  return (
    <View style={styles.wrap}>
      {treadmill ? (
        <Card padded={false} style={styles.treadmill}>
          <PlatformIcon name="activity" size={34} color={colors.textSecondary} />
          <Text style={[styles.treadmillTitle, { color: colors.text }]}>Treadmill run</Text>
          <Text style={[styles.treadmillSub, { color: colors.textMuted }]}>No GPS needed. Set your speed once you start.</Text>
        </Card>
      ) : (
        <View style={[styles.mapShell, { backgroundColor: colors.card }]}>
          <RunMap key={gpsTone} route={[]} idle style={styles.map} />
        </View>
      )}

      <Pressable
        onPress={onGpsPress}
        accessibilityRole="button"
        accessibilityLabel={`${gpsLabel}. Open run settings`}
        style={[styles.chip, { backgroundColor: isDark ? 'rgba(28,28,30,0.88)' : 'rgba(255,255,255,0.92)' }]}
      >
        <View style={[styles.dot, { backgroundColor: tone }]} />
        <PlatformIcon name={gpsIcon} size={13} color={colors.text} />
        <Text style={[styles.chipText, { color: colors.text }]}>{gpsLabel}</Text>
      </Pressable>
    </View>
  );
}

// 25% shorter than the first map-first layout (190).
const MAP_HEIGHT = 142;

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  mapShell: { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', height: MAP_HEIGHT },
  map: { height: MAP_HEIGHT, borderRadius: 26, borderWidth: 0 },
  treadmill: { height: MAP_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
  treadmillTitle: { ...IOS_TEXT.title3, ...FONT.semibold, marginTop: 4 },
  treadmillSub: { ...IOS_TEXT.subheadline, ...FONT.regular, textAlign: 'center' },
  chip: {
    position: 'absolute',
    top: 12,
    left: 12,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { ...IOS_TEXT.footnote, ...FONT.semibold },
});
