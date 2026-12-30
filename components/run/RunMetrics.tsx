import React, { useMemo } from 'react';
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { LightString } from '@/components/advent/ChristmasEffects';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { METERS_PER_MILE, METERS_PER_KM, RunUnits } from '@/types/run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { white, grey } from '@/theme/color';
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
  /** A time goal in seconds; the bar fills with elapsed time when there is no distance goal. */
  goalSeconds?: number | null;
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
  if (secondsPerMeter === null) return '-:--';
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
  goalSeconds = null,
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
    if (percentDiff < -3) return colors.status.success; // ahead of pace
    if (percentDiff < 5) return colors.status.warning;  // on pace (within 5%)
    return colors.status.danger;                        // behind pace
  }, [currentPaceSecondsPerMeter, targetPaceSecondsPerMeter, colors]);

  // Advent door (miles) takes precedence; otherwise any run goal. Shown in the runner's units.
  const goalM = doorTargetMiles ? doorTargetMiles * METERS_PER_MILE : goalMeters && goalMeters > 0 ? goalMeters : null;
  const timeGoal = !goalM && goalSeconds && goalSeconds > 0 ? goalSeconds : null;
  const goalFrac = goalM ? Math.min(1, distanceMeters / goalM) : timeGoal ? Math.min(1, elapsedSeconds / timeGoal) : 0;
  const goalDone = goalM ? distanceMeters >= goalM : !!timeGoal && elapsedSeconds >= timeGoal;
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

  const unitLabel = units === 'metric' ? 'km' : 'mi';
  const barColor = goalDone ? colors.status.success : doorTargetMiles ? swatch.gold300 : accent;
  const dim = isPaused ? colors.textMuted : colors.text;
  const timeGoalLabel = timeGoal ? `${Math.round(timeGoal / 60)} min` : '';
  const goalText = timeGoal
    ? (goalDone ? `Goal reached · ${timeGoalLabel}` : `${Math.round(goalFrac * 100)}% of goal`)
    : doorTargetMiles
    ? (goalDone ? `Door opened · ${goalLabel} mi` : `${Math.round(goalFrac * 100)}% of today's ${goalLabel} mi door`)
    : (goalDone ? `Goal reached · ${goalLabel} ${goalUnit}` : `${Math.round(goalFrac * 100)}% of goal`);

  return (
    <View style={[styles.container, dense && styles.containerDense]}>
      {/* Hero: current pace, average pace under it */}
      <View
        style={styles.hero}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${isPaused ? 'Paused. ' : ''}Current pace ${currentPace} per ${units === 'metric' ? 'kilometer' : 'mile'}, average ${avgPace}`}
      >
        <Text style={[styles.label, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">
          {isPaused ? 'PAUSED' : 'PACE'}
        </Text>
        <View style={styles.paceRow}>
          <Text
            style={[styles.paceValue, dense && styles.paceValueDense, { color: isPaused || currentPaceSecondsPerMeter === null ? colors.textMuted : paceColor }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {currentPaceSecondsPerMeter === null ? '0:00' : currentPace}
          </Text>
          <Text style={[styles.paceUnit, { color: colors.textSecondary }]}>/{unitLabel}</Text>
        </View>
        <Text style={[styles.avg, { color: colors.textSecondary }]}>
          Avg <Text style={{ color: colors.text, ...FONT.semibold }}>{avgPace}</Text> /{unitLabel}
          {targetPaceSecondsPerMeter ? <Text>{`  ·  Target ${formatPaceDisplay(targetPaceSecondsPerMeter, units)} /${unitLabel}`}</Text> : null}
        </Text>
      </View>

      {/* Time and distance */}
      <View style={styles.row}>
        <View style={styles.stat} accessible accessibilityRole="text" accessibilityLabel={`Elapsed time ${formatDuration(elapsedSeconds)}`}>
          <Text style={[styles.label, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">TIME</Text>
          <Text style={[styles.statValue, dense && styles.statValueDense, { color: dim }]} numberOfLines={1} maxFontSizeMultiplier={1.1} accessibilityElementsHidden importantForAccessibility="no">
            {formatDuration(elapsedSeconds)}
          </Text>
        </View>
        <View style={[styles.stat, styles.statEnd]} accessible accessibilityRole="text" accessibilityLabel={`Distance ${distance.value} ${distance.unit === 'km' ? 'kilometers' : 'miles'}`}>
          <Text style={[styles.label, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">DISTANCE</Text>
          <Text style={[styles.statValue, dense && styles.statValueDense, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={1.1} accessibilityElementsHidden importantForAccessibility="no">
            {distance.value}
            <Text style={[styles.statUnit, { color: colors.textSecondary }]}> {distance.unit}</Text>
          </Text>
        </View>
      </View>

      {goalM || timeGoal ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={goalText}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${goalFrac * 100}%`, backgroundColor: barColor }]} />
          </View>
          <View style={styles.goalRow}>
            <Text style={[styles.goalText, { color: goalDone ? colors.status.success : colors.textSecondary }]}>{goalText}</Text>
            <Text style={[styles.goalText, { color: colors.textSecondary }]}>{timeGoal ? timeGoalLabel : `${goalLabel} ${goalUnit}`}</Text>
          </View>
        </View>
      ) : null}
      {winter ? <LightString count={14} size={5} style={styles.lights} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space[4], paddingHorizontal: space[1] },
  containerDense: { gap: space[2] },
  hero: { alignItems: 'center', gap: space[1] },
  label: { fontSize: TYPE_SIZE.caption, ...FONT.semibold, letterSpacing: 1.1 },
  paceRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: space[1] },
  paceValue: { fontSize: TYPE_SIZE.poster + 12, lineHeight: TYPE_SIZE.poster + 18, paddingTop: space[1], ...FONT.bold, letterSpacing: -4, fontVariant: ['tabular-nums'] },
  paceValueDense: { fontSize: TYPE_SIZE.colossal, lineHeight: TYPE_SIZE.colossal },
  paceUnit: { fontSize: TYPE_SIZE.title3, ...FONT.semibold },
  avg: { fontSize: TYPE_SIZE.subhead, ...FONT.regular },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { flex: 1, gap: 2 },
  statEnd: { alignItems: 'flex-end' },
  statValue: { fontSize: TYPE_SIZE.timer, lineHeight: TYPE_SIZE.timer + 6, ...FONT.bold, letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  statValueDense: { fontSize: TYPE_SIZE.big, lineHeight: TYPE_SIZE.big + 4 },
  statUnit: { fontSize: TYPE_SIZE.callout, ...FONT.semibold, letterSpacing: 0 },
  track: { height: 4, borderRadius: radiusStep.r2, backgroundColor: white(0.16), overflow: 'hidden' },
  fill: { height: 4, borderRadius: radiusStep.r2 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[1] },
  goalText: { fontSize: TYPE_SIZE.caption, ...FONT.regular },
  lights: { position: 'absolute', top: -space[3], left: 0, right: 0 },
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
