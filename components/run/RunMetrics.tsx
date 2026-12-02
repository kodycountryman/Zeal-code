import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { METERS_PER_MILE, METERS_PER_KM, RunUnits } from '@/types/run';
import { FONT } from '@/constants/typography';

interface Props {
  units: RunUnits;
  elapsedSeconds: number;
  distanceMeters: number;
  currentPaceSecondsPerMeter: number | null;
  averagePaceSecondsPerMeter: number | null;
  elevationGainMeters: number;
  heartRate?: number | null;
  splitCount: number;
  /** Target pace (seconds per meter). When provided, current pace is color-coded green/yellow/red. */
  targetPaceSecondsPerMeter?: number | null;
  isPaused?: boolean;
  isCompact?: boolean;
  /** Advent run: frosted winter-glass tiles. */
  winter?: boolean;
  /** Advent run: today's door distance in miles; shows progress inside the Distance tile. */
  doorTargetMiles?: number | null;
  /** Any run goal in meters (plan day target, etc.). Shows progress, then "Goal reached" while the run keeps going. */
  goalMeters?: number | null;
}

function formatDuration(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatDistance(meters: number, units: RunUnits): { value: string; unit: string } {
  if (units === 'metric') {
    const km = meters / METERS_PER_KM;
    return { value: km.toFixed(2), unit: 'km' };
  }
  const mi = meters / METERS_PER_MILE;
  return { value: mi.toFixed(2), unit: 'mi' };
}

function formatPaceDisplay(secondsPerMeter: number | null, units: RunUnits): string {
  if (secondsPerMeter === null) return '—:—';
  const secondsPerUnit = units === 'metric'
    ? paceToSecondsPerKm(secondsPerMeter)
    : paceToSecondsPerMile(secondsPerMeter);
  return formatPace(secondsPerUnit);
}

function formatElevation(meters: number, units: RunUnits): { value: string; unit: string } {
  if (units === 'metric') {
    return { value: String(Math.round(meters)), unit: 'm' };
  }
  const ft = meters * 3.28084;
  return { value: String(Math.round(ft)), unit: 'ft' };
}

export default function RunMetrics({
  units,
  elapsedSeconds,
  distanceMeters,
  currentPaceSecondsPerMeter,
  averagePaceSecondsPerMeter,
  elevationGainMeters,
  heartRate,
  splitCount,
  targetPaceSecondsPerMeter,
  isPaused = false,
  isCompact = false,
  winter = false,
  doorTargetMiles = null,
  goalMeters = null,
}: Props) {
  const { colors, accent, isDark } = useZealTheme();

  const distance = useMemo(() => formatDistance(distanceMeters, units), [distanceMeters, units]);
  const elevation = useMemo(() => formatElevation(elevationGainMeters, units), [elevationGainMeters, units]);
  const currentPace = useMemo(() => formatPaceDisplay(currentPaceSecondsPerMeter, units), [currentPaceSecondsPerMeter, units]);
  const avgPace = useMemo(() => formatPaceDisplay(averagePaceSecondsPerMeter, units), [averagePaceSecondsPerMeter, units]);

  // Pace color coding vs target
  const paceColor = useMemo(() => {
    if (!targetPaceSecondsPerMeter || !currentPaceSecondsPerMeter) return colors.text;
    const diff = currentPaceSecondsPerMeter - targetPaceSecondsPerMeter;
    // Lower seconds/meter = faster. diff > 0 means slower than target.
    const percentDiff = (diff / targetPaceSecondsPerMeter) * 100;
    if (percentDiff < -3) return '#22c55e'; // ahead of pace
    if (percentDiff < 5) return '#eab308';  // on pace (within 5%)
    return '#ef4444';                        // behind pace
  }, [currentPaceSecondsPerMeter, targetPaceSecondsPerMeter, colors.text]);

  const tileBg = winter ? 'rgba(170,205,255,0.10)' : isDark ? 'rgba(38,38,38,0.55)' : 'rgba(255,255,255,0.55)';
  const tileBorder = winter ? 'rgba(200,225,255,0.28)' : isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
  // Advent door (miles) takes precedence; otherwise any run goal. Shown in the runner's units.
  const goalM = doorTargetMiles ? doorTargetMiles * METERS_PER_MILE : goalMeters && goalMeters > 0 ? goalMeters : null;
  const goalFrac = goalM ? Math.min(1, distanceMeters / goalM) : 0;
  const goalDone = !!goalM && distanceMeters >= goalM;
  const goalInUnits = goalM ? goalM / (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE) : 0;
  const goalLabel = goalM ? (Number.isInteger(Math.round(goalInUnits * 10) / 10) ? String(Math.round(goalInUnits * 10) / 10) : goalInUnits.toFixed(1)) : '';
  const goalUnit = units === 'metric' ? 'km' : 'mi';

  if (isCompact) {
    return (
      <View style={styles.compactRow}>
        <View style={styles.compactItem}>
          <Text style={[styles.compactValue, { color: colors.text }]}>{formatDuration(elapsedSeconds)}</Text>
          <Text style={[styles.compactLabel, { color: colors.textMuted }]}>TIME</Text>
        </View>
        <View style={styles.compactDivider} />
        <View style={styles.compactItem}>
          <Text style={[styles.compactValue, { color: colors.text }]}>
            {distance.value}
            <Text style={[styles.compactUnit, { color: colors.textMuted }]}> {distance.unit}</Text>
          </Text>
          <Text style={[styles.compactLabel, { color: colors.textMuted }]}>DISTANCE</Text>
        </View>
        <View style={styles.compactDivider} />
        <View style={styles.compactItem}>
          <Text style={[styles.compactValue, { color: paceColor }]}>{currentPace}</Text>
          <Text style={[styles.compactLabel, { color: colors.textMuted }]}>PACE</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Hero — total time */}
      <View
        style={[styles.heroTile, { backgroundColor: tileBg, borderColor: tileBorder, opacity: isPaused ? 0.55 : 1 }]}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${isPaused ? 'Paused' : 'Elapsed time'}: ${formatDuration(elapsedSeconds)}`}
      >
        <Text style={[styles.heroLabel, { color: colors.textMuted }]} accessibilityElementsHidden importantForAccessibility="no">{isPaused ? 'PAUSED' : 'TIME'}</Text>
        <Text style={[styles.heroValue, { color: isPaused ? colors.textSecondary : colors.text }]} numberOfLines={1} adjustsFontSizeToFit accessibilityElementsHidden importantForAccessibility="no">
          {formatDuration(elapsedSeconds)}
        </Text>
      </View>

      {/* Pace + Distance row */}
      <View style={styles.row}>
        <View
          style={[styles.tile, { backgroundColor: tileBg, borderColor: tileBorder }]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Current pace ${currentPace} per ${units === 'metric' ? 'kilometer' : 'mile'}, average ${avgPace}`}
        >
          <Text style={[styles.tileLabel, { color: colors.textMuted }]}>PACE</Text>
          <View style={styles.tileValueRow}>
            <Text style={[styles.tileValue, { color: paceColor }]}>{currentPace}</Text>
          </View>
          <Text style={[styles.tileSubLabel, { color: colors.textMuted }]}>
            avg {avgPace} /{units === 'metric' ? 'km' : 'mi'}
          </Text>
        </View>
        <View
          style={[styles.tile, { backgroundColor: tileBg, borderColor: tileBorder }]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Distance ${distance.value} ${distance.unit === 'km' ? 'kilometers' : 'miles'}, ${splitCount} ${splitCount === 1 ? 'split' : 'splits'}`}
        >
          <Text style={[styles.tileLabel, { color: colors.textMuted }]}>DISTANCE</Text>
          <View style={styles.tileValueRow}>
            <Text style={[styles.tileValue, { color: colors.text }]}>{distance.value}</Text>
            <Text style={[styles.tileUnit, { color: colors.textMuted }]}>{distance.unit}</Text>
          </View>
          {goalM ? (
            <>
              <Text style={[styles.tileSubLabel, { color: goalDone ? '#22c55e' : colors.textMuted }]}>
                {doorTargetMiles
                  ? (goalDone ? `🎁 Door opened · ${goalLabel} mi` : `of ${goalLabel} mi · today's door`)
                  : (goalDone ? `Goal reached · ${goalLabel} ${goalUnit}` : `of ${goalLabel} ${goalUnit} goal`)}
              </Text>
              <View style={styles.doorTrack}>
                <View style={[styles.doorFill, { width: `${goalFrac * 100}%`, backgroundColor: goalDone ? '#22c55e' : doorTargetMiles ? '#ffd54a' : accent }]} />
              </View>
            </>
          ) : (
            <Text style={[styles.tileSubLabel, { color: colors.textMuted }]}>{splitCount} {splitCount === 1 ? 'split' : 'splits'}</Text>
          )}
        </View>
      </View>

      {/* Elevation + Splits row (no heart rate: Zeal doesn't record it during a run) */}
      <View style={styles.row}>
        <View
          style={[styles.tile, { backgroundColor: tileBg, borderColor: tileBorder }]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Elevation gain ${elevation.value} ${elevation.unit === 'm' ? 'meters' : 'feet'}`}
        >
          <View style={styles.tileLabelRow}>
            <PlatformIcon name="mountain" size={11} color={accent} />
            <Text style={[styles.tileLabel, { color: colors.textMuted }]}>ELEVATION</Text>
          </View>
          <View style={styles.tileValueRow}>
            <Text style={[styles.tileValue, { color: colors.text }]}>{elevation.value}</Text>
            <Text style={[styles.tileUnit, { color: colors.textMuted }]}>{elevation.unit}</Text>
          </View>
        </View>
        <View
          style={[styles.tile, { backgroundColor: tileBg, borderColor: tileBorder }]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`${splitCount} ${splitCount === 1 ? 'split' : 'splits'} completed`}
        >
          <View style={styles.tileLabelRow}>
            <PlatformIcon name="flag" size={11} color={accent} />
            <Text style={[styles.tileLabel, { color: colors.textMuted }]}>SPLITS</Text>
          </View>
          <View style={styles.tileValueRow}>
            <Text style={[styles.tileValue, { color: colors.text }]}>{splitCount}</Text>
            <Text style={[styles.tileUnit, { color: colors.textMuted }]}>{splitCount === 1 ? 'split' : 'splits'}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  heroTile: {
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 22,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 4,
  },
  heroLabel: {
    fontSize: 11,
    ...FONT.bold,
    letterSpacing: 1.2,
  },
  heroValue: {
    fontSize: 64,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -2,
    lineHeight: 70,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 4,
  },
  tileLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tileLabel: {
    fontSize: 10,
    ...FONT.bold,
    letterSpacing: 0.8,
  },
  tileValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  tileValue: {
    fontSize: 28,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1,
    lineHeight: 32,
  },
  tileUnit: {
    fontSize: 13,
    ...FONT.medium,
  },
  tileSubLabel: {
    fontSize: 11,
    ...FONT.regular,
    marginTop: 2,
  },
  doorTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', marginTop: 6 },
  doorFill: { height: 4, borderRadius: 2 },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  compactItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  compactValue: {
    fontSize: 18,
    ...FONT.bold,
    letterSpacing: -0.5,
  },
  compactUnit: {
    fontSize: 11,
    ...FONT.regular,
  },
  compactLabel: {
    fontSize: 9,
    ...FONT.semibold,
    letterSpacing: 0.5,
  },
  compactDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: 'rgba(128,128,128,0.25)',
  },
});
