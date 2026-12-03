import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from '@react-navigation/native';
import Drawer from '@/components/ui/Drawer';
import Pill from '@/components/ui/Pill';
import Stat from '@/components/ui/Stat';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import Chip from '@/components/Chip';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, withAlpha } from '@/theme/color';
import { MUSCLE_GROUPS } from '@/constants/workoutStyles';
import { getWorkoutComparison } from '@/services/workoutComparison';
import { captureAndShareWorkout } from '@/services/workoutShareService';
import PostWorkoutShareCard from '@/components/PostWorkoutShareCard';
import type { View as RNView } from 'react-native';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { TYPE_SIZE } from '@/theme/type';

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
 *   - Share Workout Card button (PostWorkoutShareCard).
 *   - Soreness selections feed AppContext.applySoreness on Save.
 */
export default function PostWorkoutSheet() {
  const { colors, accent } = useZealTheme();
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

  // Re-seed each time the sheet opens for a (potentially different) log.
  useEffect(() => {
    if (!visible || !log) return;
    setMood(log.mood ?? null);
    setStars(log.starRating ?? 3);
    setRpe(log.rpe ?? 6);
    setChips(log.whatWentWell ?? []);
    setSore(log.soreMuscles ?? []);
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
      // TODO Phase 4: ctx.applySoreness(sore) to feed muscle readiness.
    } else {
      triggerHaptic('light');
    }
    tracking.dismissPostWorkout();
  }, [touched, stars, rpe, chips, mood, sore, tracking]);

  const shareCardRef = useRef<RNView | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const handleShareTap = useCallback(async () => {
    if (!log || isSharing) return;
    triggerHaptic('medium');
    setIsSharing(true);
    try {
      // Card is mounted in the off-screen overlay below. Give layout one
      // frame to settle before capture, especially on first share.
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      await captureAndShareWorkout({ viewRef: shareCardRef });
    } finally {
      setIsSharing(false);
    }
  }, [log, isSharing]);

  if (!visible || !log) return null;

  const styleColor = WORKOUT_STYLE_COLORS[log.workoutStyle] ?? accent;

  // ─── Render ─────────────────────────────────────────────────────────────

  const prs = tracking.confirmedPRs;
  const stats = [
    { label: 'Time', value: log.duration > 0 ? `${log.duration}m` : '<1m' },
    { label: 'Sets', value: String(log.totalSets) },
    { label: 'Volume', value: formatVolume(log.totalVolume) },
    { label: 'Score', value: String(log.trainingScore), color: accent },
  ];

  const chipGroup = (title: string, items: string[], selected: string[], onToggle: (item: string) => void) => (
    <GroupedSection title={title}>
      <View style={styles.chipGrid}>
        {items.map((item) => (
          <Chip key={item} label={item} variant="selectable" selected={selected.includes(item)} onPress={() => onToggle(item)} />
        ))}
      </View>
    </GroupedSection>
  );

  return (<>
    <Drawer
      visible={visible}
      onClose={handleClose}
      title="Workout Complete"
      groupedBackground
      footer={
        <View style={styles.footer}>
          <Button
            label={touched ? 'Save Feedback' : 'Skip'}
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleClose}
            testID="post-workout-footer-button"
          />
        </View>
      }
    >
      <GroupedSection title={log.workoutName} footer={comparison ?? undefined}>
        <View style={styles.hero}>
          <Pill text={log.workoutStyle} color={styleColor} />
          <View style={styles.statRow}>
            {stats.map((stat) => (
              <Stat key={stat.label} value={stat.value} label={stat.label} color={stat.color} />
            ))}
          </View>
        </View>
      </GroupedSection>

      {prs.length > 0 ? (
        <GroupedSection title={prs.length === 1 ? 'New Personal Record!' : `${prs.length} New Personal Records!`}>
          {prs.map((pr, i) => (
            <ListRow
              key={`${pr.exerciseName}-${pr.type}-${i}`}
              label={pr.exerciseName}
              icon="trophy"
              value={`${pr.value} ${pr.type === 'weight' ? 'lbs' : pr.type === 'reps' ? 'reps' : 'lbs vol'}`}
            />
          ))}
        </GroupedSection>
      ) : null}

      <GroupedSection title="How did it feel mentally?">
        <View style={styles.moodRow}>
          {MOOD_OPTIONS.map(opt => {
            const selected = mood === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => handleMoodPress(opt.id)}
                style={[styles.moodCell, selected && { backgroundColor: withAlpha(accent, 0.13), borderColor: accent }]}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                accessibilityState={{ selected }}
              >
                <Text style={styles.moodEmoji}>{opt.emoji}</Text>
              </Pressable>
            );
          })}
        </View>
      </GroupedSection>

      <GroupedSection title="Rate the workout">
        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map(n => (
            <Pressable
              key={n}
              onPress={() => handleStarPress(n)}
              style={styles.starButton}
              accessibilityRole="button"
              accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}
              accessibilityState={{ selected: stars === n }}
            >
              <PlatformIcon name="star" size={32} color={n <= stars ? accent : colors.textMuted} fill={n <= stars ? accent : 'transparent'} />
            </Pressable>
          ))}
        </View>
      </GroupedSection>

      <GroupedSection title="Effort (RPE)">
        <View style={styles.chipGrid}>
          {RPE_VALUES.map(v => (
            <Chip key={v} label={String(v)} variant="selectable" selected={rpe === v} onPress={() => handleRpePress(v)} />
          ))}
        </View>
      </GroupedSection>

      {chipGroup('What went well?', WHAT_WENT_WELL_CHIPS, chips, handleChipToggle)}
      {chipGroup('Anything sore? (helps us plan tomorrow)', [...MUSCLE_GROUPS], sore, handleSoreToggle)}

      <GroupedSection>
        <ListRow
          label="Share Workout Card"
          icon="image"
          onPress={handleShareTap}
          testID="post-workout-share-button"
          accessibilityLabel="Share workout card"
        />
      </GroupedSection>
    </Drawer>

    {/* Off-screen render target for the share card. CRITICAL: this lives as
        a SIBLING of the drawer (in the regular React tree, not inside the
        BottomSheetModal portal). view-shot cannot reliably capture refs
        that live inside the bottom-sheet portal — that was the bug behind
        "share didn't work like in run mode". The run flow does the same
        thing in components/run/RunSummary.tsx (the offscreen ShareCard is
        a sibling of the screen, not nested inside any modal). */}
    <View pointerEvents="none" style={styles.shareCardHost} collapsable={false}>
      <PostWorkoutShareCard ref={shareCardRef} log={log} accent={accent} />
    </View>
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
  moodRow: { flexDirection: 'row', gap: space[2], padding: space[3] },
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
  footer: { paddingHorizontal: drawerNative.gutter, paddingTop: space[3], paddingBottom: space[5] },
  // Off-screen render container — mirrors components/run/RunSummary.tsx's
  // `offscreen` style. Lives in the regular React tree (sibling of the drawer), NOT
  // inside the bottom-sheet portal.
  shareCardHost: { position: 'absolute', left: -9999, top: -9999, opacity: 0 },
});
