import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import Svg, { Circle } from 'react-native-svg';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { Card } from '@/components/ui';
import { useRun } from '@/context/RunContext';
import {
  type IntervalSegment,
  type SegmentType,
} from '@/services/intervalEngine';
import { distanceLabel } from '@/services/runWalk';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { SEMANTIC, white, black } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { space, text } from '@/theme';
import { radiusStep, radius as shapeRadius } from '@/theme/shape';

const SEGMENT_COLORS: Record<SegmentType, string> = {
  warmup: swatch.blue400,
  work: SEMANTIC.danger,
  recovery: SEMANTIC.success,
  cooldown: swatch.violet400,
};

const SEGMENT_LABELS: Record<SegmentType, string> = {
  warmup: 'Warmup',
  work: 'Work',
  recovery: 'Recovery',
  cooldown: 'Cooldown',
};

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const min = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatMeters(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 1)} km`;
  return `${Math.round(meters)} m`;
}

interface SegmentProgressRingProps {
  size: number;
  stroke: number;
  /** Progress 0..1 */
  progress: number;
  color: string;
  trackColor: string;
}

function SegmentProgressRing({ size, stroke, progress, color, trackColor }: SegmentProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, progress)));

  return (
    <Svg width={size} height={size}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={trackColor}
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}

/** `dense` is for short screens: a smaller ring and no "Next" line. */
export default function IntervalRunner({ dense = false }: { dense?: boolean }) {
  const { colors, accent, isDark } = useZealTheme();
  const run = useRun();
  const snap = run.intervalSnapshot;
  const [listVisible, setListVisible] = useState(false);

  const segments = useMemo(() => run.getIntervalSegments(), [run, snap?.totalSegments]);

  if (!snap || !snap.hasIntervals) return null;

  // Workout finished
  if (snap.isComplete) {
    return (
      <Card style={styles.card}>
        <View style={styles.completeRow}>
          <PlatformIcon name="check-circle" size={20} color={SEMANTIC.success} />
          <Text style={[styles.completeTitle, { color: colors.text }]}>
            {snap.source === 'runwalk' ? 'Intervals complete' : 'Interval workout complete'}
          </Text>
        </View>
        <Text style={[styles.completeSub, { color: colors.textSecondary }]}>
          Keep cruising or stop the run when you're ready.
        </Text>
      </Card>
    );
  }

  const seg = snap.currentSegment;
  if (!seg) return null;

  const color = SEGMENT_COLORS[seg.type];
  const runWalk = snap.source === 'runwalk';
  const roundText = runWalk && seg.repNumber
    ? `ROUND ${seg.repNumber}${seg.totalReps ? ` / ${seg.totalReps}` : ''}`
    : seg.repNumber && seg.totalReps ? `REP ${seg.repNumber} / ${seg.totalReps}` : `${snap.currentSegmentIndex + 1} / ${snap.totalSegments}`;
  const trackColor = isDark ? white(0.08) : black(0.06);

  // Compute progress + countdown text based on segment mode
  let progress = 0;
  let countdownText = '';
  let countdownSubText = '';
  if (seg.mode === 'time' && seg.durationSeconds) {
    progress = snap.elapsedInCurrentSec / seg.durationSeconds;
    countdownText = formatTime(snap.remainingInCurrentSec);
    countdownSubText = 'remaining';
  } else if (seg.mode === 'distance' && seg.distanceMeters) {
    progress = snap.elapsedInCurrentMeters / seg.distanceMeters;
    // Your own run/walk counts down in your unit; plan intervals are written in meters.
    countdownText = runWalk
      ? distanceLabel(snap.remainingInCurrentMeters, run.preferences.units)
      : formatMeters(snap.remainingInCurrentMeters);
    countdownSubText = 'remaining';
  }

  const ringSize = dense ? 76 : 92;
  const ringStroke = 8;

  return (
    <>
      <Card padded={false} style={styles.card}>
        <View style={styles.mainRow}>
          {/* Progress ring with the countdown inside */}
          <View style={[styles.ringWrap, { width: ringSize, height: ringSize }]}>
            <SegmentProgressRing size={ringSize} stroke={ringStroke} progress={progress} color={color} trackColor={trackColor} />
            <View style={[styles.ringInner, { width: ringSize - 22 }]}>
              <Text style={[styles.countdownText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${countdownText} ${countdownSubText}`}>
                {countdownText}
              </Text>
            </View>
          </View>

          <View style={styles.info}>
            <View style={styles.headerRow}>
              <View style={[styles.typeChip, { backgroundColor: `${color}20`, borderColor: `${color}40` }]}>
                <Text style={[styles.typeChipText, { color }]}>{(seg.name ?? SEGMENT_LABELS[seg.type]).toUpperCase()}</Text>
              </View>
              <Text style={[styles.repLabel, { color: colors.textSecondary }]}>
                {roundText}
              </Text>
            </View>
            <Text style={[styles.segmentLabel, { color: colors.text }]} numberOfLines={1}>{seg.label}</Text>
            {seg.targetPaceSecPerMile ? (
              <Text style={[styles.sub, { color: colors.textSecondary }]}>target {formatPaceFromSec(seg.targetPaceSecPerMile)}/mi</Text>
            ) : null}
            {snap.nextSegment && !dense ? (
              <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>Next: {snap.nextSegment.label}</Text>
            ) : null}
            {runWalk ? null : (
              <TouchableOpacity style={styles.action} onPress={() => setListVisible(true)} activeOpacity={0.7} hitSlop={10}>
                <Text style={[styles.link, { color: accent }]}>View workout</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Workout-wide progress bar (nothing to fill when it repeats until the run ends) */}
        {snap.openEnded ? null : (
          <View style={[styles.workoutProgressTrack, { backgroundColor: trackColor }]}>
            <View style={[styles.workoutProgressFill, { width: `${snap.workoutProgress * 100}%`, backgroundColor: accent }]} />
          </View>
        )}
      </Card>

      {/* Workout segment list */}
      <Drawer visible={listVisible} onClose={() => setListVisible(false)} title="Workout segments">
        <GroupedSection>
          {segments.map((s) => {
            const isCurrent = s.index === snap.currentSegmentIndex;
            const isDone = s.index < snap.currentSegmentIndex;
            return (
              <ListRow
                key={s.index}
                icon={isDone ? 'check-circle' : isCurrent ? 'play' : 'circle'}
                iconColor={isDone ? colors.textMuted : SEGMENT_COLORS[s.type]}
                label={s.label}
                subtitle={SEGMENT_LABELS[s.type]}
                value={isCurrent ? 'Now' : undefined}
              />
            );
          })}
        </GroupedSection>
      </Drawer>
    </>
  );
}

function formatPaceFromSec(secondsPerMile: number): string {
  const total = Math.round(secondsPerMile);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  card: { padding: space[3], gap: space[2] },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  typeChip: {
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: shapeRadius.sub,
    borderWidth: 1,
  },
  typeChipText: {
    fontSize: TYPE_SIZE.footnote,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: 1,
  },
  repLabel: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.bold,
    letterSpacing: 0.6,
  },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringInner: { position: 'absolute', alignItems: 'center' },
  countdownText: { ...text.statNumber, fontSize: TYPE_SIZE.stat, lineHeight: 32 },
  info: { flex: 1, gap: space[1], alignItems: 'center' },
  segmentLabel: { ...text.title, textAlign: 'center' },
  sub: { ...text.footnote, textAlign: 'center' },
  action: { marginTop: space[1] },
  link: { ...text.sectionTitle },
  workoutProgressTrack: { height: 4, borderRadius: radiusStep.r2, overflow: 'hidden' },
  workoutProgressFill: { height: '100%', borderRadius: radiusStep.r2 },
  completeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  completeTitle: {
    fontSize: TYPE_SIZE.body,
    ...FONT.bold,
  },
  completeSub: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.regular,
    textAlign: 'center',
  },
});
