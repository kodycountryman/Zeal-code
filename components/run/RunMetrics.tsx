import React, { useMemo } from 'react';
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { Card } from '@/components/ui';
import Snowy from '@/components/run/SnowCap';
import { LightString } from '@/components/advent/ChristmasEffects';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { METERS_PER_MILE, METERS_PER_KM, RunUnits } from '@/types/run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { SEMANTIC, white, grey, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radius, radiusStep, space } from '@/theme/shape';

interface Props {
  units: RunUnits;
  elapsedSeconds: number;
  distanceMeters: number;
  currentPaceSecondsPerMeter: number | null;
  averagePaceSecondsPerMeter: number | null;
  heartRate?: number | null;
  /** Target pace (seconds per meter). When provided, current pace is color-coded green/yellow/red. */
  targetPaceSecondsPerMeter?: number | null;
  isPaused?: boolean;
  isCompact?: boolean;
  /** Shorter tiles, for a short screen that is also showing intervals. */
  dense?: boolean;
  /** Advent run: frosted winter-glass tiles with snow on them, and lights on the time card. */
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

export default function RunMetrics({
  units,
  elapsedSeconds,
  distanceMeters,
  currentPaceSecondsPerMeter,
  averagePaceSecondsPerMeter,
  heartRate,
  targetPaceSecondsPerMeter,
  isPaused = false,
  isCompact = false,
  dense = false,
  winter = false,
  doorTargetMiles = null,
  goalMeters = null,
}: Props) {
  const { colors, accent } = useZealTheme();

  const distance = useMemo(() => formatDistance(distanceMeters, units), [distanceMeters, units]);
  const currentPace = useMemo(() => formatPaceDisplay(currentPaceSecondsPerMeter, units), [currentPaceSecondsPerMeter, units]);
  const avgPace = useMemo(() => formatPaceDisplay(averagePaceSecondsPerMeter, units), [averagePaceSecondsPerMeter, units]);

  // Pace color coding vs target
  const paceColor = useMemo(() => {
    if (!targetPaceSecondsPerMeter || !currentPaceSecondsPerMeter) return colors.text;
    const diff = currentPaceSecondsPerMeter - targetPaceSecondsPerMeter;
    // Lower seconds/meter = faster. diff > 0 means slower than target.
    const percentDiff = (diff / targetPaceSecondsPerMeter) * 100;
    if (percentDiff < -3) return SEMANTIC.success; // ahead of pace
    if (percentDiff < 5) return SEMANTIC.warning;  // on pace (within 5%)
    return SEMANTIC.danger;                        // behind pace
  }, [currentPaceSecondsPerMeter, targetPaceSecondsPerMeter, colors.text]);

  // Tiles are the shared card. The Advent run paints them as frosted winter glass instead.
  const frost = winter
    ? [styles.frost, { backgroundColor: withAlpha(swatch.blue200, 0.1), borderColor: withAlpha(swatch.blue150, 0.28) }]
    : null;
  const tile = (style: StyleProp<ViewStyle>, children: React.ReactNode) =>
    frost ? <View style={[style, frost]}>{children}</View> : <Card padded={false} style={style}>{children}</Card>;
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
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${isPaused ? 'Paused' : 'Elapsed time'}: ${formatDuration(elapsedSeconds)}`}
      >
        <Snowy on={winter}>
        {tile([styles.heroTile, winter && styles.heroTileLit, dense && styles.heroTileDense, dense && winter && styles.heroTileLit], (
          // Dimmed on the content, not the card: system glass renders wrong under a faded parent.
          <View style={[styles.heroContent, isPaused ? styles.dimmed : null]}>
            <Text style={[styles.heroLabel, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">{isPaused ? 'PAUSED' : 'TIME'}</Text>
            {/* No auto-shrink: it can collapse this to a dot, and even a ten-hour time fits at full size. */}
            <Text style={[styles.heroValue, dense && styles.heroValueDense, { color: isPaused ? colors.textSecondary : colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.2} accessibilityElementsHidden importantForAccessibility="no">
              {formatDuration(elapsedSeconds)}
            </Text>
          </View>
        ))}
          {winter ? <LightString count={14} size={5} style={styles.lights} /> : null}
        </Snowy>
      </View>

      {/* Pace + Distance row */}
      <View style={styles.row}>
        <View
          style={styles.tileSlot}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Current pace ${currentPace} per ${units === 'metric' ? 'kilometer' : 'mile'}, average ${avgPace}`}
        >
          <Snowy on={winter} style={styles.tileFill}>
          {tile([styles.tile, dense && styles.tileDense], <>
            <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>PACE</Text>
            <View style={styles.tileValueRow}>
              <Text style={[styles.tileValue, { color: paceColor }]}>{currentPace}</Text>
            </View>
            <Text style={[styles.tileSubLabel, { color: colors.textSecondary }]}>
              avg {avgPace} /{units === 'metric' ? 'km' : 'mi'}
            </Text>
          </>)}
          </Snowy>
        </View>
        <View
          style={styles.tileSlot}
          accessible
          accessibilityRole="text"
          accessibilityLabel={`Distance ${distance.value} ${distance.unit === 'km' ? 'kilometers' : 'miles'}`}
        >
          <Snowy on={winter} style={styles.tileFill}>
          {tile([styles.tile, dense && styles.tileDense], <>
            <Text style={[styles.tileLabel, { color: colors.textSecondary }]}>DISTANCE</Text>
            <View style={styles.tileValueRow}>
              <Text style={[styles.tileValue, { color: colors.text }]}>{distance.value}</Text>
              <Text style={[styles.tileUnit, { color: colors.textSecondary }]}>{distance.unit}</Text>
            </View>
            {goalM ? (
              <>
                <Text style={[styles.tileSubLabel, { color: goalDone ? SEMANTIC.success : colors.textSecondary }]}>
                  {doorTargetMiles
                    ? (goalDone ? `🎁 Door opened · ${goalLabel} mi` : `of ${goalLabel} mi · today's door`)
                    : (goalDone ? `Goal reached · ${goalLabel} ${goalUnit}` : `of ${goalLabel} ${goalUnit} goal`)}
                </Text>
                <View style={styles.doorTrack}>
                  <View style={[styles.doorFill, { width: `${goalFrac * 100}%`, backgroundColor: goalDone ? SEMANTIC.success : doorTargetMiles ? swatch.gold300 : accent }]} />
                </View>
              </>
            ) : null}
          </>)}
          </Snowy>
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
    paddingVertical: 14,
    paddingHorizontal: 24,
  },
  // Room under the snow for the string of lights.
  heroTileLit: { paddingTop: 30 },
  heroTileDense: { paddingVertical: space[2] },
  heroValueDense: { fontSize: TYPE_SIZE.heroNumber, lineHeight: 52 },
  tileDense: { paddingVertical: space[2] },
  lights: { position: 'absolute', top: 14, left: 14, right: 14 },
  heroContent: { alignItems: 'center', gap: 4 },
  dimmed: { opacity: 0.55 },
  frost: { borderRadius: radius.card, borderWidth: 1 },
  heroLabel: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.bold,
    letterSpacing: 1.2,
  },
  heroValue: {
    fontSize: TYPE_SIZE.giant,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -2,
    lineHeight: 70,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tileSlot: { flex: 1 },
  tileFill: { flex: 1 },
  tile: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 4,
    alignItems: 'center',
  },
  tileLabel: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.bold,
    letterSpacing: 0.8,
  },
  tileValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  tileValue: {
    fontSize: TYPE_SIZE.hero,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1,
    lineHeight: 40,
  },
  tileUnit: {
    fontSize: TYPE_SIZE.callout,
    ...FONT.medium,
  },
  tileSubLabel: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.medium,
    textAlign: 'center',
    marginTop: 2,
  },
  doorTrack: { alignSelf: 'stretch', height: 4, borderRadius: radiusStep.r2, backgroundColor: white(0.18), overflow: 'hidden', marginTop: 6 },
  doorFill: { height: 4, borderRadius: radiusStep.r2 },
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
    fontSize: TYPE_SIZE.lead,
    ...FONT.bold,
    letterSpacing: -0.5,
  },
  compactUnit: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.regular,
  },
  compactLabel: {
    fontSize: TYPE_SIZE.tiny,
    ...FONT.semibold,
    letterSpacing: 0.5,
  },
  compactDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: grey(0.25),
  },
});
