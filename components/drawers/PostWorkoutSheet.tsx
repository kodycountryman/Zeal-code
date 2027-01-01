import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from '@react-navigation/native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow, NotesRow } from '@/components/drawers/GroupedList';
import HeartRateSections from '@/components/health/HeartRateSections';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';
import CustomSlider from '@/components/CustomSlider';
import MuscleMap from '@/components/exercise/MuscleMap';
import FloatingActionBar from '@/components/ui/FloatingActionBar';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, withAlpha, MUSCLE_MAP } from '@/theme/color';
import { getWorkoutComparison } from '@/services/workoutComparison';
import { lbUnit } from '@/services/dumbbells';
import ShareViewer from '@/components/share/ShareViewer';
import { workoutSharePages } from '@/components/share/workoutSharePages';
import { confirm } from '@/services/confirm';
import { drawerNative, FLOATING_BAR_CLEARANCE } from '@/theme/drawer';
import { radius, radiusStep, circle, space } from '@/theme/shape';
import { TYPE_SIZE, text } from '@/theme/type';

type Mood = 'rough' | 'low' | 'neutral' | 'good' | 'great';

const MOOD_OPTIONS: { id: Mood; emoji: string; label: string }[] = [
  { id: 'rough',   emoji: '😖', label: 'Rough' },
  { id: 'low',     emoji: '🙁', label: 'Low' },
  { id: 'neutral', emoji: '😐', label: 'Neutral' },
  { id: 'good',    emoji: '😊', label: 'Good' },
  { id: 'great',   emoji: '😄', label: 'Great' },
];

const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// Same 8 chip strings the old PostWorkoutFlow used. Kept inline (not lifted
// to constants) until a second consumer needs them — premature abstraction
// otherwise.
const WHAT_WENT_WELL_CHIPS = [
  'Weight felt right', 'Good energy', 'Strong focus', 'Great pump',
  'Hit PRs', 'Good form', 'Fast recovery', 'Pushed hard',
];

function formatVolume(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
}

function triggerHaptic(kind: 'select' | 'success' | 'light' | 'medium') {
  if (Platform.OS === 'web') return;
  switch (kind) {
    case 'select':  Haptics.selectionAsync().catch(() => {}); break;
    case 'success': Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); break;
    case 'light':   Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); break;
    case 'medium':  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); break;
  }
}

/**
 * Single-screen post-workout reflection sheet. Replaces the old multi-step
 * PostWorkoutFlow modal.
 *
 * Lifecycle assumption: by the time this renders, the WorkoutLog has already
 * been persisted (see beginPostWorkout in WorkoutTrackingContext). Tapping
 * Skip just dismisses. Tapping "Save Feedback" (after touching any input)
 * patches the saved log via applyFeedbackPatch.
 *
 * Two modes, same UI:
 *   - LIVE (default after Finish): seeds defaults, shows PR celebration
 *     when confirmedPRs.length > 0.
 *   - RETROACTIVE (opened via openFeedbackForLog from WorkoutLogDetail):
 *     seeds inputs from the existing log so the user sees what they
 *     previously saved.
 *
 * Phase 4 hooks (TODO):
 *   - Comparison line under the hero stats (workoutComparison helper).
 *   - Share Workout Card row (opens the share viewer).
 *   - Soreness selections feed AppContext.applySoreness on Save.
 */
export default function PostWorkoutSheet() {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();

  // Mounted on both Home and Workout; only the tab in front presents it.
  const isFocused = useIsFocused();
  const visible = isFocused && tracking.postWorkoutStep === 'feedback';
  const log = useMemo(
    () => tracking.workoutHistory.find(l => l.id === tracking.lastSavedLogId) ?? null,
    [tracking.workoutHistory, tracking.lastSavedLogId],
  );

  // One-line context: how today stacks up vs the last comparable session.
  // Null when no comparable history exists yet (first-of-its-kind workout).
  const comparison = useMemo(
    () => log ? getWorkoutComparison(log, tracking.workoutHistory) : null,
    [log, tracking.workoutHistory],
  );

  // Local form state — seeded from the log on open.
  const [mood, setMood] = useState<Mood | null>(null);
  const [stars, setStars] = useState<number>(3);
  const [rpe, setRpe] = useState<number>(6);
  const [chips, setChips] = useState<string[]>([]);
  const [sore, setSore] = useState<string[]>([]);
  const [touched, setTouched] = useState<boolean>(false);
  const [notes, setNotes] = useState('');
  const isPast = tracking.postWorkoutIsPast;

  // Re-seed each time the sheet opens for a (potentially different) log.
  useEffect(() => {
    if (!visible || !log) return;
    setMood(log.mood ?? null);
    setStars(log.starRating ?? 3);
    setRpe(log.rpe ?? 6);
    setChips(log.whatWentWell ?? []);
    setSore(log.soreMuscles ?? []);
    setNotes(log.notes ?? '');
    setTouched(false);
  }, [visible, log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // One-shot success haptic when a PR celebration appears (live mode only).
  const prHapticFiredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) {
      prHapticFiredRef.current = null;
      return;
    }
    if (tracking.confirmedPRs.length > 0 && prHapticFiredRef.current !== log?.id) {
      triggerHaptic('success');
      prHapticFiredRef.current = log?.id ?? null;
    }
  }, [visible, tracking.confirmedPRs.length, log?.id]);

  const markTouched = useCallback(() => setTouched(true), []);

  const handleMoodPress = useCallback((m: Mood) => {
    triggerHaptic('select');
    setMood(prev => (prev === m ? null : m));
    markTouched();
  }, [markTouched]);

  const handleStarPress = useCallback((n: number) => {
    triggerHaptic('select');
    setStars(n);
    markTouched();
  }, [markTouched]);

  const handleRpePress = useCallback((n: number) => {
    triggerHaptic('select');
    setRpe(n);
    markTouched();
  }, [markTouched]);

  const handleChipToggle = useCallback((chip: string) => {
    triggerHaptic('select');
    setChips(prev => prev.includes(chip) ? prev.filter(c => c !== chip) : [...prev, chip]);
    markTouched();
  }, [markTouched]);

  const handleSoreToggle = useCallback((muscle: string) => {
    triggerHaptic('select');
    setSore(prev => prev.includes(muscle) ? prev.filter(m => m !== muscle) : [...prev, muscle]);
    markTouched();
  }, [markTouched]);

  const handleClose = useCallback(() => {
    if (touched) {
      triggerHaptic('success');
      tracking.applyFeedbackPatch({
        starRating: stars,
        rpe,
        whatWentWell: chips,
        mood: mood ?? undefined,
        soreMuscles: sore,
      });
      if (log) {
        // Heart rate and calories are Health's: they may land while this is open.
        tracking.updateWorkoutLog(log.id, { notes: notes.trim() || undefined });
      }
    } else {
      triggerHaptic('light');
    }
    tracking.dismissPostWorkout();
  }, [touched, stars, rpe, chips, mood, sore, notes, log, tracking]);

  const [sharing, setSharing] = useState(false);
  const handleShareTap = useCallback(() => {
    triggerHaptic('medium');
    setSharing(true);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!log) return;
    const ok = await confirm({
      title: 'Delete this workout?',
      message: 'It will be removed from your history. This can\'t be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    tracking.removeWorkoutLog(log.id);
    tracking.dismissPostWorkout();
  }, [log, tracking]);

  if (!visible || !log) return null;

  const styleColor = WORKOUT_STYLE_COLORS[log.workoutStyle] ?? accent;

  // ─── Render ─────────────────────────────────────────────────────────────

  const prs = tracking.confirmedPRs;
  const records: { name: string; value: string }[] = !isPast && prs.length > 0
    ? prs.map((pr) => ({ name: pr.exerciseName, value: `${pr.value} ${pr.type === 'weight' ? 'lbs' : pr.type === 'reps' ? 'reps' : 'lbs vol'}` }))
    : log.exercises.filter((ex) => ex.prHit).map((ex) => {
        const done = ex.sets.filter((st) => st.done);
        const best = done.reduce((m, st) => (st.weight > m.weight || (st.weight === m.weight && st.reps > m.reps) ? st : m), done[0]);
        return { name: ex.exerciseName, value: best ? (best.weight > 0 ? `${best.weight} ${lbUnit({ name: ex.exerciseName })} × ${best.reps}` : `${best.reps} reps`) : '' };
      });
  const tileFill = drawerNative[isDark ? 'dark' : 'light'].group;
  const divider = drawerNative[isDark ? 'dark' : 'light'].divider;
  const doneExercises = log.exercises.filter((ex) => ex.sets.some((st) => st.done));
  const tiles = [
    { label: 'lb moved', value: Math.round(log.totalVolume).toLocaleString() },
    { label: 'sets', value: String(log.totalSets) },
    { label: 'records', value: String(records.length), color: accent },
    { label: 'kcal', value: log.calories != null ? String(log.calories) : '—' },
  ];
  const headDate = new Date(log.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  const mapTone = MUSCLE_MAP[isDark ? 'dark' : 'light'];
  const muscleCounts = log.muscleSetCounts ?? {};
  const maxSets = Math.max(1, ...Object.values(muscleCounts));
  const muscleWeights: Record<string, number> = {};
  Object.entries(muscleCounts).forEach(([m, n]) => { muscleWeights[m] = n / maxSets; });
  // Helper muscles (triceps on a bench press) glow at up to a third, never above a muscle the sets aimed at.
  Object.entries(log.muscleHelperSets ?? {}).forEach(([m, n]) => {
    const w = Math.min(0.35, (n / maxSets) * 0.35);
    if (w > (muscleWeights[m] ?? 0)) muscleWeights[m] = w;
  });
  const hasMuscles = Object.keys(muscleWeights).length > 0;
  const legend = Object.entries(muscleCounts).map(([m]) => [m, muscleWeights[m]] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, w]) => ({ name, w }));
  const stats = [
    { label: 'Time', value: log.duration > 0 ? `${log.duration}m` : '<1m' },
    { label: 'Sets', value: String(log.totalSets) },
    { label: 'Volume', value: formatVolume(log.totalVolume) },
    { label: 'Score', value: String(log.trainingScore), color: accent },
  ];

  return (<>
    <Drawer
      visible={visible}
      onClose={handleClose}
      title=""
      groupedBackground
      pinnedFooter={
        <FloatingActionBar
          primaryLabel={touched ? 'Save Workout' : 'Done'}
          onPrimary={handleClose}
          onShare={handleShareTap}
          onDelete={handleDelete}
          deleteLabel="Delete workout"
          testID="post-workout-bar"
        />
      }
    >
      {/* ── Header block ── */}
      <View style={styles.headBlock}>
        <Text style={[styles.eyebrow, { color: accent }]}>{isPast ? headDate.toUpperCase() : 'WORKOUT COMPLETE'}</Text>
        <Text style={[styles.headTitle, { color: colors.text }]} numberOfLines={2}>{log.workoutName}</Text>
        <Text style={[text.subhead, { color: colors.textMuted }]}>{log.workoutStyle}{log.split ? ` · ${log.split}` : ''}</Text>
        <View style={styles.bigRow}>
          <Text style={[styles.bigTime, { color: colors.text }]}>{log.duration > 0 ? log.duration : '<1'}</Text>
          <Text style={[styles.bigUnit, { color: colors.textMuted }]}> min</Text>
        </View>
        <Text style={[text.footnote, { color: colors.textMuted }]}>Total time</Text>
      </View>

      {/* ── Stat tiles ── */}
      <View style={styles.tiles}>
        {tiles.map((t) => (
          <View key={t.label} style={[styles.tile, { backgroundColor: tileFill }]}>
            <Text style={[styles.tileValue, { color: t.color ?? colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text>
            <Text style={[text.caption, { color: colors.textMuted }]}>{t.label}</Text>
          </View>
        ))}
      </View>

      {/* ── Heart rate, from whatever watch recorded it ── */}
      <HeartRateSections
        startTime={log.startTime}
        durationMin={log.duration}
        endTime={log.endTime}
        refreshKey={log.averageHeartRate}
        fallback={log.averageHeartRate ? (
          <GroupedSection title="Heart rate">
            <ListRow label="Average" value={`${log.averageHeartRate} bpm`} />
            {log.maxHeartRate ? <ListRow label="Highest" value={`${log.maxHeartRate} bpm`} /> : null}
          </GroupedSection>
        ) : null}
      />

      {/* ── Muscle map ── */}
      {hasMuscles ? (
        <View style={[styles.mapCard, { backgroundColor: mapTone.card }]}>
          <MuscleMap weights={muscleWeights} accent={accent} base={mapTone.silhouette} idle={mapTone.idle} labelColor={colors.textMuted} figureWidth={132} hideLabels />
          <View style={styles.legend}>
            {legend.map((m) => (
              <View key={m.name} style={[styles.legendChip, { backgroundColor: tileFill }]}>
                <View style={[styles.legendDot, { backgroundColor: accent, opacity: 0.3 + 0.7 * m.w }]} />
                <Text style={[text.footnote, { color: colors.text }]}>{m.name} <Text style={{ color: colors.textMuted }}>{Math.round(m.w * 100)}%</Text></Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* ── Records ── */}
      {records.length > 0 ? (
        <>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>RECORDS</Text>
          <View style={[styles.group, { backgroundColor: tileFill }]}>
            {records.map((r, i) => (
              <View key={`${r.name}-${i}`} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
                <View style={styles.rowMain}>
                  <Text style={[text.body, { color: colors.text, flexShrink: 1 }]} numberOfLines={1}>{r.name}</Text>
                  <View style={[styles.prBadge, { backgroundColor: withAlpha(accent, 0.16) }]}><Text style={[styles.prText, { color: accent }]}>PR</Text></View>
                </View>
                <Text style={[text.body, { color: colors.textSecondary, flexShrink: 0 }]}>{r.value}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {/* ── Exercises ── */}
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>EXERCISES</Text>
      <View style={[styles.group, { backgroundColor: tileFill }]}>
        {doneExercises.map((ex, i) => {
          const done = ex.sets.filter((st) => st.done);
          const best = done.reduce((m, st) => (st.weight > m.weight || (st.weight === m.weight && st.reps > m.reps) ? st : m), done[0]);
          return (
            <View key={ex.exerciseId + ex.exerciseName} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
              <View style={styles.rowMain}>
                <View style={{ flexShrink: 1 }}>
                  <Text style={[text.body, { color: colors.text }]} numberOfLines={1}>{ex.exerciseName}</Text>
                  <Text style={[text.footnote, { color: colors.textSecondary }]}>{best.weight > 0 ? `Best ${best.weight} × ${best.reps}` : `Best ${best.reps} reps`}</Text>
                </View>
              </View>
              <Text style={[text.body, { color: colors.textSecondary }]}>{done.length} {done.length === 1 ? 'set' : 'sets'}</Text>
            </View>
          );
        })}
      </View>

      {/* ── Effort ── */}
      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>EFFORT</Text>
      <View style={[styles.group, styles.rpeBox, { backgroundColor: tileFill }]}>
        <View style={styles.rpeHead}>
          <Text style={[text.body, { color: colors.text }]}>Rate of perceived effort</Text>
          <Text style={[text.statNumber, { color: accent }]}>{rpe}</Text>
        </View>
        <CustomSlider
          value={rpe}
          minimumValue={1}
          maximumValue={10}
          step={1}
          onValueChange={(v) => handleRpePress(Math.round(v))}
          minimumTrackColor={accent}
          maximumTrackColor={divider}
          thumbColor={accent}
        />
        <View style={styles.rpeEnds}>
          <Text style={[text.caption, { color: colors.textMuted }]}>Easy</Text>
          <Text style={[text.caption, { color: colors.textMuted }]}>Max effort</Text>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>NOTES</Text>
      <GroupedSection>
        <NotesRow value={notes} onChangeText={(t) => { setNotes(t); markTouched(); }} placeholder="How did it go?" />
      </GroupedSection>

      <GroupedSection>
        <InsightsLinkRow tab="stats" label="See strength insights" />
      </GroupedSection>


      <View style={{ height: FLOATING_BAR_CLEARANCE }} />
    </Drawer>

    <ShareViewer visible={sharing} onClose={() => setSharing(false)} pages={sharing ? workoutSharePages(log, accent) : []} />
  </>);
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[4] },
  statRow: { flexDirection: 'row' },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: space[4],
  },
  moodRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: space[4], paddingHorizontal: 10 },
  moodCell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radius.sub,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodEmoji: { fontSize: TYPE_SIZE.stat }, // theme-ignore: emoji size, not text
  starRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: space[3] },
  starButton: { padding: space[1] },
  rpeBox: { paddingVertical: space[4], paddingHorizontal: space[4], gap: space[2] },
  rpeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rpeEnds: { flexDirection: 'row', justifyContent: 'space-between' },
  headBlock: { paddingHorizontal: space[2], gap: 2 },
  eyebrow: { fontSize: TYPE_SIZE.footnote, fontWeight: '600', letterSpacing: 0.6 },
  headTitle: { fontSize: TYPE_SIZE.largeTitle, lineHeight: 40, fontWeight: '700', letterSpacing: -0.6, marginTop: 2 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: space[3] },
  bigTime: { ...text.finishTime },
  bigUnit: { fontSize: TYPE_SIZE.title1, fontWeight: '600' },
  mapCard: { borderRadius: radiusStep.r26, paddingVertical: space[4], paddingHorizontal: space[2], alignItems: 'center', marginTop: drawerNative.sectionGap },
  legend: { flexDirection: 'row', gap: space[2], marginTop: space[2], flexWrap: 'wrap', justifyContent: 'center' },
  legendChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radiusStep.r14, paddingVertical: 6, paddingHorizontal: 11 },
  legendDot: { ...circle(8) },
  sectionLabel: { fontSize: TYPE_SIZE.footnote, letterSpacing: 0.4, marginTop: drawerNative.sectionGap, marginBottom: space[2], marginLeft: space[2] },
  group: { borderRadius: radiusStep.r22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 18, gap: space[3] },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 1 },
  prBadge: { flexShrink: 0, borderRadius: radiusStep.r7, paddingVertical: 3, paddingHorizontal: 7 },
  prText: { fontSize: TYPE_SIZE.micro, fontWeight: '700' },
  moodDot: { ...circle(48), alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: drawerNative.sectionGap, marginBottom: space[3] },
  tiles: { flexDirection: 'row', gap: 10, marginTop: space[5] },
  tile: { flex: 1, borderRadius: radius.group, paddingVertical: 14, paddingHorizontal: space[2], alignItems: 'center', gap: 3 },
  tileValue: { ...text.statNumber },
  comparison: { paddingHorizontal: space[1], marginTop: space[3] },
  mapWrap: { alignItems: 'center', paddingVertical: space[4] },
});
