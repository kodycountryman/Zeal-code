import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { LinearGradient } from 'expo-linear-gradient';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { themedSignal } from '@/theme/packs';
import { Card } from '@/components/ui';
import { useRun } from '@/context/RunContext';
import { type SegmentType } from '@/services/intervalEngine';
import { distanceLabel } from '@/services/runWalk';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { SEMANTIC, white, black, accentSoft } from '@/theme/color';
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
          <PlatformIcon name="check-circle" size={20} color={colors.status.success} />
          <Text style={[styles.completeTitle, { color: colors.text }]}>
            {snap.source === 'runwalk' ? 'Intervals complete' : 'Interval workout complete'}
          </Text>
        </View>
        <Text style={[styles.completeSub, { color: colors.textSecondary }]}>
          Keep cruising or stop the run when you&apos;re ready.
        </Text>
      </Card>
    );
  }

  const seg = snap.currentSegment;
  if (!seg) return null;

  const runWalk = snap.source === 'runwalk';
  const color = runWalk ? (seg.type === 'work' ? accent : colors.status.success) : themedSignal(colors, SEGMENT_COLORS[seg.type]);
  const trackColor = isDark ? white(0.08) : black(0.06);

  // Compute progress + countdown text based on segment mode
  let countdownText = '';
  if (seg.mode === 'time' && seg.durationSeconds) {
    countdownText = formatTime(snap.remainingInCurrentSec);
  } else if (seg.mode === 'distance' && seg.distanceMeters) {
    // Your own run/walk counts down in your unit; plan intervals are written in meters.
    countdownText = runWalk
      ? distanceLabel(snap.remainingInCurrentMeters, run.preferences.units)
      : formatMeters(snap.remainingInCurrentMeters);
  }

  const word = (seg.name ?? SEGMENT_LABELS[seg.type]).toUpperCase();
  const rounds = runWalk ? run.intervalSnapshot?.currentSegment?.totalReps : undefined;
  const subParts = [
    seg.repNumber ? (rounds ? `Round ${seg.repNumber} of ${rounds}` : `Round ${seg.repNumber}`) : `${snap.currentSegmentIndex + 1} of ${snap.totalSegments}`,
    snap.openEnded ? 'until you end' : null,
    snap.nextSegment ? `Next: ${snap.nextSegment.label}` : null,
  ].filter(Boolean);
  const doneRounds = runWalk && seg.repNumber ? seg.repNumber - 1 : 0;
  const showDots = runWalk && (rounds ? rounds <= 12 : true);
  const dotRounds = rounds ?? Math.min(doneRounds + 1, 6);

  return (
    <>
      <View style={styles.block}>
        <Text style={[styles.word, dense && styles.wordDense, { color }]} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${word}, ${countdownText} remaining`}>
          {word}
        </Text>
        <Text style={[styles.countdown, dense && styles.countdownDense, { color: colors.text }]} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no">
          {countdownText}
        </Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={2}>{subParts.join(' · ')}</Text>
        {seg.targetPaceSecPerMile ? (
          <Text style={[styles.sub, { color: colors.textSecondary }]}>target {formatPaceFromSec(seg.targetPaceSecPerMile)}/mi</Text>
        ) : null}
        {showDots ? (
          <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no">
            {Array.from({ length: dotRounds }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i < doneRounds && { backgroundColor: color },
                  i === doneRounds && { backgroundColor: 'transparent', borderColor: color, borderWidth: 3 },
                  i > doneRounds && { backgroundColor: trackColor },
                ]}
              />
            ))}
            {!rounds ? [0.5, 0.3, 0.15].map((o) => <View key={o} style={[styles.dash, { backgroundColor: color, opacity: o }]} />) : null}
          </View>
        ) : snap.openEnded ? null : (
          <View style={[styles.workoutProgressTrack, { backgroundColor: trackColor }]}>
            <View style={[styles.workoutProgressFill, { width: `${snap.workoutProgress * 100}%`, backgroundColor: color }]} />
          </View>
        )}
        {runWalk ? null : (
          <TouchableOpacity style={styles.action} onPress={() => setListVisible(true)} activeOpacity={0.7} hitSlop={10}>
            <Text style={[styles.link, { color: accent }]}>View workout</Text>
          </TouchableOpacity>
        )}
      </View>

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
                iconColor={isDone ? colors.textMuted : themedSignal(colors, SEGMENT_COLORS[s.type])}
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

/** Colour wash behind the live run: blue on a Run step, green on Walk. Render it under the content. */
export function IntervalWash() {
  const { colors, accent } = useZealTheme();
  const run = useRun();
  const snap = run.intervalSnapshot;
  const seg = snap?.currentSegment;
  if (!snap || !snap.hasIntervals || snap.isComplete || !seg) return null;
  const runWalk = snap.source === 'runwalk';
  const color = runWalk ? (seg.type === 'work' ? accent : colors.status.success) : themedSignal(colors, SEGMENT_COLORS[seg.type]);
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[accentSoft(color, 0), accentSoft(color, 0.22), accentSoft(color, 0.1)]}
      locations={[0, 0.4, 1]}
      style={styles.wash}
    />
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
  wash: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '38%' },
  block: { alignItems: 'center', gap: space[1], paddingVertical: space[2] },
  word: { fontSize: TYPE_SIZE.giant, lineHeight: TYPE_SIZE.giant + 6, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1 },
  wordDense: { fontSize: TYPE_SIZE.stat, lineHeight: TYPE_SIZE.stat + 4 },
  countdown: { ...text.statNumber, fontSize: TYPE_SIZE.timer, lineHeight: TYPE_SIZE.timer + 4 },
  countdownDense: { fontSize: TYPE_SIZE.stat, lineHeight: TYPE_SIZE.stat + 4 },
  sub: { ...text.footnote, textAlign: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[2] },
  dot: { width: space[2] + 2, height: space[2] + 2, borderRadius: radiusStep.r22, borderColor: 'transparent' },
  dash: { width: space[2] + 2, height: 3, borderRadius: radiusStep.r2 },
  action: { marginTop: space[1] },
  link: { ...text.sectionTitle },
  workoutProgressTrack: { alignSelf: 'stretch', height: 4, borderRadius: radiusStep.r2, overflow: 'hidden' },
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
