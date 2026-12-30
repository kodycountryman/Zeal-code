/**
 * Live Track: a freestyle logbook.
 *
 * Two states. Set up: no clock running, add exercises and their sets × reps ahead of time, then
 * tap Start (or tap Start straight away and add as you go). Live: the clock runs, each set is a
 * row with rolling weight and reps boxes (the same boxes Focus mode and the workout list use),
 * a rest bar sits at the bottom, exercises can be linked as a superset or given a note, and you
 * can minimise to a floating pill. Finish opens a summary (time, volume, sets, PRs, muscles) with
 * a Save to Favorites switch, then goes through the normal save pipeline so PRs, muscle readiness,
 * training score and Health sync behave exactly like a planned session.
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, cancelAnimation, runOnJS,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { supersetMembers } from '@/services/workoutSession';
import { useWorkoutTracking, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Button } from '@/components/ui';
import Blur from '@/components/ui/Blur';
import RollingValueBox from '@/components/RollingValueBox';
import ExerciseCatalogDrawer from '@/components/drawers/ExerciseCatalogDrawer';
import { zealToWorkoutExercise } from '@/components/live-track/ExercisePicker';
import type { ZealExercise } from '@/mocks/exerciseDatabase';
import FinishSheet from '@/components/live-track/FinishSheet';
import type { WorkoutExercise, GeneratedWorkout } from '@/services/workoutEngine';
import { showProGate } from '@/services/proGate';
import { keepPlace, useSessionScreen } from '@/services/sessionScreen';
import { weightIsEach } from '@/services/dumbbells';
import { askChoice, askText, confirm, notice } from '@/services/confirm';
import { SWIFT_REANIMATED_SPRING, haptic } from '@/theme/motion';
import { text } from '@/theme/type';
import { WHITE, withAlpha } from '@/theme/color';
import { circle, radius, radiusStep, space, TOUCH_MIN } from '@/theme/shape';
import { themed, workoutInk } from '@/theme/workout';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function defaultTitle(): string {
  const now = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hour = now.getHours();
  const period = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
  return `${days[now.getDay()]} ${period} Workout`;
}

// An empty workout shell: the engine's shape is reused so PRs, readiness and score all work.
function makeShell(title: string): GeneratedWorkout {
  return {
    warmup: [], workout: [], cardio: [], cooldown: [], recovery: [],
    estimatedDuration: 60, style: 'Freestyle', split: title,
    metconFormat: null, metconTimeCap: null, metconRounds: null,
  };
}

const firstInt = (s: string, fallback: number) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const CHIP_H = TOUCH_MIN;
const PICKER_H = CHIP_H * 3;
const CHIP_SPRING = { damping: 22, stiffness: 280, mass: 0.8 } as const;
/** 0, 5, 10, … 1000 lb */
const WEIGHT_VALUES = Array.from({ length: 201 }, (_, i) => i * 5);
/** 1 – 50 reps */
const REPS_VALUES = Array.from({ length: 50 }, (_, i) => i + 1);

// ─── Pieces ──────────────────────────────────────────────────────────────────

function CheckCircle({ done, accent, borderColor, onPress, next }: {
  done: boolean; accent: string; borderColor: string; onPress: () => void; next: boolean;
}) {
  const scale = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    cancelAnimation(scale);
    if (done) { scale.value = 0.5; scale.value = withSpring(1, SWIFT_REANIMATED_SPRING); } else { scale.value = 0; }
  }, [done, scale]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable onPress={onPress} hitSlop={space[2]} style={styles.checkHit} accessibilityRole="button" accessibilityLabel={done ? 'Set done' : 'Log set'}>
      <View style={[styles.check, {
        borderWidth: done ? 0 : 2,
        borderColor: next && !done ? accent : borderColor,
        backgroundColor: done ? accent : 'transparent',
      }]}>
        <Animated.View style={iconStyle}>
          <PlatformIcon name="check" size={space[4]} color={WHITE} strokeWidth={3} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

function Stepper({ label, value, onChange, min = 1, max = 30, color, muted, chipBg }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number;
  color: string; muted: string; chipBg: string;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={[text.caption, { color: muted }]}>{label}</Text>
      <View style={[styles.stepperRow, { backgroundColor: chipBg }]}>
        <Pressable hitSlop={space[2]} onPress={() => { haptic.select(); onChange(Math.max(min, value - 1)); }} style={styles.stepBtn} accessibilityLabel={`Fewer ${label}`}>
          <PlatformIcon name="minus" size={space[4]} color={muted} />
        </Pressable>
        <Text style={[text.headline, styles.stepValue, { color }]}>{value}</Text>
        <Pressable hitSlop={space[2]} onPress={() => { haptic.select(); onChange(Math.min(max, value + 1)); }} style={styles.stepBtn} accessibilityLabel={`More ${label}`}>
          <PlatformIcon name="plus" size={space[4]} color={muted} />
        </Pressable>
      </View>
    </View>
  );
}

/** The rest countdown as a slim glass bar at the bottom: time, -15s, +15s, Skip. */
function RestBar({ bottom }: { bottom: number }) {
  const { colors, accent } = useZealTheme();
  const tracking = useWorkoutTracking();
  const remaining = useRestTimeRemaining();
  const active = tracking.isRestActive && remaining > 0;
  const progress = useSharedValue(0);
  useEffect(() => {
    const ratio = active && tracking.restTimeTotal > 0 ? remaining / tracking.restTimeTotal : 0;
    progress.value = withTiming(ratio, { duration: 900 });
  }, [remaining, active, tracking.restTimeTotal, progress]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` as `${number}%` }));
  if (!active) return null;
  return (
    <View style={[styles.restBar, { bottom, borderColor: withAlpha(accent, 0.35) }]} testID="live-rest-bar">
      <Blur style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.restFill, { backgroundColor: withAlpha(accent, 0.18) }, fill]} />
      <Text style={[text.title, styles.restTime, { color: colors.text }]}>{clock(remaining)}</Text>
      <Text style={[text.footnote, { color: colors.textSecondary }]}>Rest</Text>
      <View style={styles.restSpacer} />
      <Pressable onPress={() => { haptic.light(); tracking.adjustRestTimer(-15); }} hitSlop={space[2]} style={styles.restBtn} accessibilityLabel="15 seconds less">
        <Text style={[text.headline, { color: colors.text }]}>−15</Text>
      </Pressable>
      <Pressable onPress={() => { haptic.light(); tracking.adjustRestTimer(15); }} hitSlop={space[2]} style={styles.restBtn} accessibilityLabel="15 seconds more">
        <Text style={[text.headline, { color: colors.text }]}>+15</Text>
      </Pressable>
      <Pressable onPress={() => { haptic.light(); tracking.cancelRestTimer(); }} hitSlop={space[2]} style={styles.restBtn} accessibilityLabel="Skip rest">
        <Text style={[text.headline, { color: accent }]}>Skip</Text>
      </Pressable>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function LiveTrackScreen() {
  const { colors, accent, isDark } = useZealTheme();
  const router = useRouter();
  const tracking = useWorkoutTracking();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();

  const resuming = tracking.isWorkoutActive && tracking.activeWorkout?.style === 'Freestyle';
  const [live, setLive] = useState(resuming);
  const [title, setTitle] = useState(() => (resuming ? tracking.activeWorkout?.split ?? defaultTitle() : defaultTitle()));
  const [editingTitle, setEditingTitle] = useState(false);
  const [exercises, setExercises] = useState<WorkoutExercise[]>(() => (resuming ? (useSessionScreen.getState().workout ?? tracking.activeWorkout)?.workout ?? [] : []));
  const [pickerVisible, setPickerVisible] = useState(false);
  const [finishVisible, setFinishVisible] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [activeEditCell, setActiveEditCell] = useState<{ exId: string; setIdx: number; field: 'weight' | 'reps' } | null>(null);

  // One open wheel at a time, animated by one shared spring (as in the workout list).
  const chipExpandHeight = useSharedValue(CHIP_H);
  const chipExpandStyle = useAnimatedStyle(() => ({ height: chipExpandHeight.value, overflow: 'hidden' as const }));
  const openChip = useCallback((cell: { exId: string; setIdx: number; field: 'weight' | 'reps' }) => {
    chipExpandHeight.value = CHIP_H;
    setActiveEditCell(cell);
  }, [chipExpandHeight]);
  useEffect(() => {
    if (activeEditCell) chipExpandHeight.value = withSpring(PICKER_H, CHIP_SPRING);
  }, [activeEditCell, chipExpandHeight]);
  const closeChip = useCallback(() => {
    chipExpandHeight.value = withSpring(CHIP_H, CHIP_SPRING, (finished) => {
      if (finished) runOnJS(setActiveEditCell)(null);
    });
  }, [chipExpandHeight]);

  const lastActivityRef = useRef(Date.now());
  const inactivityAlertShownRef = useRef(false);

  const completedSets = useMemo(() =>
    Object.values(tracking.exerciseLogs).reduce((n, l) => n + l.sets.filter((s) => s.done).length, 0),
  [tracking.exerciseLogs]);

  // Clock for the header.
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setElapsed(Math.floor(tracking.workoutElapsedRef.current)), 1000);
    setElapsed(Math.floor(tracking.workoutElapsedRef.current));
    return () => clearInterval(id);
  }, [live, tracking.workoutElapsedRef]);

  // ── Start: begin the clock, then hand every planned exercise to the tracker ──
  const handleStart = useCallback(() => {
    if (live) return;
    haptic.medium();
    tracking.startWorkout(makeShell(title));
    for (const ex of exercises) {
      tracking.addExerciseToActiveWorkout(ex);
      tracking.initExerciseLog(ex);
    }
    lastActivityRef.current = Date.now();
    setLive(true);
  }, [live, title, exercises, tracking]);

  // Brought back after the app closed: the clock carries on now that it is open.
  const { broughtBack, resumeBroughtBack, isWorkoutActive, activeWorkout } = tracking;
  useEffect(() => { if (broughtBack && live) resumeBroughtBack(); }, [broughtBack, live, resumeBroughtBack]);
  // Moves taken out, linked, or given a note here are only known here: keep them with the workout.
  useEffect(() => {
    if (live && isWorkoutActive && activeWorkout) keepPlace({ workout: { ...activeWorkout, workout: exercises } });
  }, [live, isWorkoutActive, activeWorkout, exercises]);

  // ── Inactivity prompt after 45 quiet minutes ──
  const finishNow = useCallback(() => {
    tracking.beginPostWorkout();
    router.back();
    router.navigate('/(tabs)/workout' as any);
  }, [tracking, router]);

  useEffect(() => {
    if (!live || exercises.length === 0) return;
    const INACTIVITY_MS = 45 * 60 * 1000;
    const id = setInterval(() => {
      if (!inactivityAlertShownRef.current && Date.now() - lastActivityRef.current > INACTIVITY_MS) {
        inactivityAlertShownRef.current = true;
        askChoice('Still working out?', 'Your Live Track session has been inactive for 45 minutes.', [
          { label: 'Finish & Save', onPress: finishNow },
          { label: 'Discard', destructive: true, onPress: () => { tracking.resetWorkout(); router.back(); } },
        ], () => {
          lastActivityRef.current = Date.now();
          inactivityAlertShownRef.current = false;
        }, 'Keep Going');
      }
    }, 60_000);
    return () => clearInterval(id);
  }, [live, exercises.length, tracking, router, finishNow]);

  const commitTitle = useCallback((value: string) => {
    const trimmed = value.trim() || defaultTitle();
    setTitle(trimmed);
    if (live) tracking.setActiveWorkoutName(trimmed);
    setEditingTitle(false);
  }, [tracking, live]);

  // ── Exercises ──
  // The catalog is a tick-to-pick list: the same tap adds or takes away. pickedRef maps a catalog id to the id of the exercise it added.
  const pickedRef = useRef<Record<string, string>>({});
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const handleToggleCatalog = useCallback((ze: ZealExercise) => {
    const existing = pickedRef.current[ze.id];
    if (existing && exercisesRef.current.some((e) => e.id === existing)) {
      delete pickedRef.current[ze.id];
      setExercises((prev) => prev.filter((e) => e.id !== existing));
      tracking.clearExerciseLog(existing);
      return;
    }
    const exercise = zealToWorkoutExercise(ze);
    pickedRef.current[ze.id] = exercise.id;
    setExercises((prev) => [...prev, exercise]);
    if (live) {
      tracking.addExerciseToActiveWorkout(exercise);
      tracking.initExerciseLog(exercise);
    }
  }, [tracking, live]);

  const patchExercise = useCallback((id: string, patch: Partial<WorkoutExercise>) => {
    setExercises((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const removeExercise = useCallback((ex: WorkoutExercise) => {
    void confirm({ title: 'Remove exercise', message: `Remove "${ex.name}" from this workout?`, confirmLabel: 'Remove', destructive: true }).then((yes) => {
      if (!yes) return;
      setExercises((prev) => prev.filter((e) => e.id !== ex.id));
      tracking.clearExerciseLog(ex.id);
    });
  }, [tracking]);

  const toggleSuperset = useCallback((idx: number) => {
    const ex = exercises[idx];
    const prev = exercises[idx - 1];
    if (!prev) return;
    if (ex.groupType === 'superset') {
      patchExercise(ex.id, { groupType: null, groupId: null });
      return;
    }
    const gid = prev.groupId ?? `ss_${prev.id}`;
    setExercises((list) => list.map((e) => (e.id === prev.id || e.id === ex.id ? { ...e, groupType: 'superset', groupId: gid } : e)));
  }, [exercises, patchExercise]);

  const editNote = useCallback((ex: WorkoutExercise) => {
    askText({
      title: 'Note',
      message: `A note for ${ex.name}.`,
      confirmLabel: 'Save',
      defaultValue: ex.notes ?? '',
      onSubmit: (value) => {
        patchExercise(ex.id, { notes: value.trim() });
        if (live) tracking.updateExerciseResult(ex.id, 'notes', value.trim());
      },
    });
  }, [patchExercise, tracking, live]);

  const openExerciseMenu = useCallback((idx: number) => {
    const ex = exercises[idx];
    const options = [
      { label: ex.notes ? 'Edit note' : 'Add note', onPress: () => editNote(ex) },
      ...(idx > 0 ? [{
        label: ex.groupType === 'superset' ? 'Remove from superset' : 'Superset with previous',
        onPress: () => toggleSuperset(idx),
      }] : []),
      { label: 'Remove exercise', destructive: true, onPress: () => removeExercise(ex) },
    ];
    askChoice(ex.name, '', options, undefined, 'Cancel');
  }, [exercises, editNote, toggleSuperset, removeExercise]);

  // ── Sets ──
  const handleMarkSet = useCallback((exerciseId: string, setIndex: number) => {
    closeChip();
    const set = tracking.exerciseLogs[exerciseId]?.sets[setIndex];
    if (!set) return;
    // Rest: the exercise's own, else what you last set on the rest bar, else 90 s.
    const ex = exercisesRef.current.find((e) => e.id === exerciseId);
    const rest = ex?.restSec ?? (ex ? firstInt(ex.rest, 0) : 0) ?? 0;
    // Mid-superset: straight on to the other movement, no rest until each has done this set.
    const partnerLeft = !!ex && supersetMembers(ex, exercisesRef.current)
      .some((e) => e.id !== ex.id && tracking.previewSets(e)[setIndex]?.done === false);
    tracking.markSetDone(exerciseId, setIndex, partnerLeft ? 0 : rest > 0 ? rest : tracking.restTimeTotal > 0 ? tracking.restTimeTotal : 90);
    lastActivityRef.current = Date.now();
    inactivityAlertShownRef.current = false;
    haptic.medium();
  }, [tracking, closeChip]);

  // ── Finish ──
  const handleFinishPress = useCallback(() => {
    if (completedSets === 0) {
      void notice('Nothing logged', 'Log at least one set before finishing.');
      return;
    }
    closeChip();
    setFinishVisible(true);
  }, [completedSets, closeChip]);

  const handleFinishConfirm = useCallback((saveToFavorites: boolean) => {
    if (saveToFavorites) {
      if (!hasPro && ctx.savedWorkouts.length >= 1) {
        showProGate('savedWorkouts', openPaywall);
      } else {
        const now = new Date().toISOString();
        ctx.saveSavedWorkouts([
          {
            id: `saved_${Date.now()}`,
            name: title,
            exercises: exercises.map((e) => ({ exerciseId: e.id, name: e.name, sets: e.sets, reps: String(firstInt(e.reps, 10)) })),
            defaultFocus: 'Custom',
            createdAt: now,
            lastUsed: now,
          },
          ...ctx.savedWorkouts,
        ]);
      }
    }
    setFinishVisible(false);
    // Let the sheet leave first, then end the session.
    setTimeout(finishNow, 250);
  }, [hasPro, ctx, openPaywall, title, exercises, finishNow]);

  const handleClose = useCallback(() => {
    if (live) {
      router.back(); // minimise: the session stays alive behind the floating pill
      return;
    }
    tracking.resetWorkout();
    router.back();
  }, [live, router, tracking]);

  // ─── Render ───────────────────────────────────────────────────────────────

  const logCardBg = themed(workoutInk.logCard, isDark);
  const logCardBorder = withAlpha(colors.border, isDark ? 0.33 : 0.25);
  const chipBg = colors.cardSecondary;
  const wheelBg = themed(workoutInk.wheel, isDark);
  const hasRestBar = tracking.isRestActive;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={handleClose} hitSlop={space[3]} style={styles.headerSide} accessibilityRole="button" accessibilityLabel={live ? 'Minimise' : 'Close'} testID="live-track-close">
          <PlatformIcon name={live ? 'chevron-down' : 'x'} size={space[5]} color={colors.textSecondary} />
        </Pressable>

        <View style={styles.headerCenter}>
          {editingTitle ? (
            <TextInput
              style={[text.headline, styles.titleInput, { color: colors.text, borderBottomColor: accent }]}
              value={title}
              onChangeText={setTitle}
              onBlur={() => commitTitle(title)}
              onSubmitEditing={() => commitTitle(title)}
              returnKeyType="done"
              autoFocus
              selectTextOnFocus
            />
          ) : (
            <Pressable onPress={() => setEditingTitle(true)} accessibilityRole="button" accessibilityLabel="Rename workout">
              <Text style={[text.headline, styles.center, { color: colors.text }]} numberOfLines={1}>{title}</Text>
              <Text style={[text.caption, styles.center, { color: colors.textMuted }]}>
                {live ? `${clock(elapsed)}${completedSets > 0 ? ` · ${completedSets} ${completedSets === 1 ? 'set' : 'sets'}` : ''}` : 'Set up'}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.headerSide}>
          {live && completedSets > 0 ? (
            <Pressable onPress={handleFinishPress} style={[styles.finishBtn, { backgroundColor: accent }]} accessibilityRole="button" testID="live-track-finish">
              <Text style={[text.footnote, styles.finishText]}>Finish</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {exercises.length === 0 ? (
            <Pressable style={styles.empty} onPress={() => setPickerVisible(true)} accessibilityRole="button" testID="live-track-empty">
              <View style={[styles.emptyIcon, { backgroundColor: withAlpha(accent, 0.14) }]}>
                <PlatformIcon name="dumbbell" size={space[6]} color={accent} />
              </View>
              <Text style={[text.title, styles.center, { color: colors.text }]}>
                {live ? 'Add your first exercise' : 'Build as you go'}
              </Text>
              <Text style={[text.subhead, styles.center, { color: colors.textSecondary }]}>
                {live
                  ? 'Pick a lift and log your sets.'
                  : 'Add exercises now to plan the session, or tap Start and add them as you train.'}
              </Text>
            </Pressable>
          ) : null}

          {exercises.map((ex, idx) => {
            const sets = tracking.exerciseLogs[ex.id]?.sets ?? [];
            const nextIdx = sets.findIndex((s) => !s.done);
            const linked = ex.groupType === 'superset';
            const linkedNext = exercises[idx + 1]?.groupType === 'superset' && exercises[idx + 1]?.groupId === ex.groupId;
            return (
              <View key={ex.id} style={styles.exerciseCard}>
                <View style={styles.exerciseHeader}>
                  <View style={styles.flex}>
                    <Text style={[text.headline, { color: colors.text }]} numberOfLines={1}>{ex.name}</Text>
                    <Text style={[text.caption, { color: colors.textMuted }]}>
                      {linked ? 'Superset · ' : ''}{ex.muscleGroup}
                    </Text>
                  </View>
                  <Pressable onPress={() => openExerciseMenu(idx)} hitSlop={space[3]} accessibilityRole="button" accessibilityLabel={`Options for ${ex.name}`} testID={`live-exercise-menu-${idx}`}>
                    <PlatformIcon name="more-horizontal" size={space[5]} color={colors.textSecondary} />
                  </Pressable>
                </View>
                {ex.notes ? (
                  <Pressable onPress={() => editNote(ex)}>
                    <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={2}>{ex.notes}</Text>
                  </Pressable>
                ) : null}

                <View style={[styles.logCard, { backgroundColor: logCardBg, borderColor: logCardBorder }, linked && { borderLeftColor: accent, borderLeftWidth: 3 }, linkedNext && styles.linkedNext]}>
                  {!live ? (
                    <View style={styles.setupRow}>
                      <Stepper label="Sets" value={ex.sets} onChange={(v) => patchExercise(ex.id, { sets: v })} max={10} color={colors.text} muted={colors.textSecondary} chipBg={chipBg} />
                      <Stepper label="Reps" value={firstInt(ex.reps, 10)} onChange={(v) => patchExercise(ex.id, { reps: String(v) })} max={50} color={colors.text} muted={colors.textSecondary} chipBg={chipBg} />
                      <Pressable onPress={() => setExercises((p) => p.filter((e) => e.id !== ex.id))} hitSlop={space[3]} accessibilityLabel={`Remove ${ex.name}`}>
                        <PlatformIcon name="trash" size={space[5]} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <View style={styles.setHeaderRow}>
                        <Text style={[text.caption, styles.colSet, { color: colors.textSecondary }]}>Set</Text>
                        <Text style={[text.caption, styles.colWeight, { color: colors.textSecondary }]}>{weightIsEach(ex) ? 'Weight ea' : 'Weight'}</Text>
                        <Text style={[text.caption, styles.colReps, { color: colors.textSecondary }]}>Reps</Text>
                        <View style={styles.checkHit} />
                      </View>
                      {sets.map((set, setIdx) => {
                        const isNext = setIdx === nextIdx;
                        const weightOpen = activeEditCell?.exId === ex.id && activeEditCell.setIdx === setIdx && activeEditCell.field === 'weight';
                        const repsOpen = activeEditCell?.exId === ex.id && activeEditCell.setIdx === setIdx && activeEditCell.field === 'reps';
                        const interactive = !set.done;
                        const valueColor = set.done ? colors.textMuted : colors.text;
                        return (
                          <View key={setIdx} style={[styles.setRow, isNext && { backgroundColor: withAlpha(accent, 0.06), borderRadius: radius.sub }]}>
                            <Text style={[text.headline, styles.colSet, { color: colors.textMuted }]}>{set.setNumber}</Text>
                            <RollingValueBox
                              value={set.weight}
                              values={WEIGHT_VALUES}
                              onCommit={(v) => tracking.updateSetLog(ex.id, setIdx, 'weight', v)}
                              open={weightOpen}
                              onToggle={weightOpen ? closeChip : () => openChip({ exId: ex.id, setIdx, field: 'weight' })}
                              interactive={interactive}
                              rowHeight={CHIP_H}
                              flex={2}
                              chipBg={chipBg}
                              borderColor={colors.border}
                              openBorderColor={withAlpha(accent, 0.53)}
                              textColor={valueColor}
                              mutedColor={colors.textMuted}
                              wheelBg={wheelBg}
                              expandStyle={chipExpandStyle}
                            />
                            <RollingValueBox
                              value={set.reps}
                              values={REPS_VALUES}
                              onCommit={(v) => tracking.updateSetLog(ex.id, setIdx, 'reps', v)}
                              open={repsOpen}
                              onToggle={repsOpen ? closeChip : () => openChip({ exId: ex.id, setIdx, field: 'reps' })}
                              interactive={interactive}
                              rowHeight={CHIP_H}
                              flex={1}
                              chipBg={chipBg}
                              borderColor={colors.border}
                              openBorderColor={withAlpha(accent, 0.53)}
                              textColor={valueColor}
                              mutedColor={colors.textMuted}
                              wheelBg={wheelBg}
                              expandStyle={chipExpandStyle}
                            />
                            <CheckCircle done={set.done} accent={accent} borderColor={colors.border} next={isNext} onPress={() => handleMarkSet(ex.id, setIdx)} />
                          </View>
                        );
                      })}
                      <Pressable
                        style={[styles.addSet, { borderColor: colors.border }]}
                        onPress={() => { closeChip(); tracking.addSet(ex.id); }}
                        accessibilityRole="button"
                      >
                        <PlatformIcon name="plus" size={space[4]} color={colors.textSecondary} />
                        <Text style={[text.footnote, { color: colors.textSecondary }]}>Add set</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              </View>
            );
          })}

          <View style={styles.bottomSpace} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom: rest bar while resting, otherwise the main action */}
      <RestBar bottom={space[4] + TOUCH_MIN + space[4]} />
      <View style={styles.actions} pointerEvents="box-none">
        {live ? (
          <Pressable style={[styles.fab, { backgroundColor: accent }]} onPress={() => setPickerVisible(true)} accessibilityRole="button" testID="live-track-add">
            <PlatformIcon name="plus" size={space[5]} color={WHITE} />
            <Text style={[text.headline, styles.fabText]}>Add exercise</Text>
          </Pressable>
        ) : (
          <View style={styles.setupActions}>
            <Pressable style={[styles.addGhost, { borderColor: colors.border, backgroundColor: colors.card }]} onPress={() => setPickerVisible(true)} accessibilityRole="button" testID="live-track-add">
              <PlatformIcon name="plus" size={space[5]} color={colors.text} />
              <Text style={[text.headline, { color: colors.text }]}>Add exercises</Text>
            </Pressable>
            <Button label="Start" onPress={handleStart} variant="primary" size="lg" icon="play" testID="live-track-start" />
          </View>
        )}
      </View>

      {pickerVisible ? (
        <ExerciseCatalogDrawer
          visible
          onClose={() => setPickerVisible(false)}
          pick={{ selectedIds: Object.entries(pickedRef.current).filter(([, id]) => exercises.some((e) => e.id === id)).map(([k]) => k), onToggle: handleToggleCatalog }}
        />
      ) : null}
      <FinishSheet visible={finishVisible} onClose={() => setFinishVisible(false)} onFinish={handleFinishConfirm} elapsedSeconds={elapsed} />
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[4], paddingVertical: space[3], gap: space[3] },
  headerSide: { width: 72, alignItems: 'flex-start', justifyContent: 'center' },
  headerCenter: { flex: 1, alignItems: 'center' },
  titleInput: { textAlign: 'center', borderBottomWidth: 1.5, paddingBottom: space[1], minWidth: 160 },
  finishBtn: { alignSelf: 'flex-end', paddingHorizontal: space[4], paddingVertical: space[2], borderRadius: radius.pill },
  finishText: { color: WHITE, fontWeight: '700' },
  scrollContent: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
  empty: { alignItems: 'center', gap: space[3], paddingVertical: space[6] * 2, paddingHorizontal: space[5] },
  emptyIcon: { ...circle(72), alignItems: 'center', justifyContent: 'center' },
  exerciseCard: { gap: space[2] },
  exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[1] },
  logCard: { borderRadius: radiusStep.r26, borderWidth: 1, padding: space[3] },
  linkedNext: { borderBottomLeftRadius: radius.sub, borderBottomRightRadius: radius.sub },
  setupRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[4] },
  stepper: { flex: 1, gap: space[1] },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.sub, height: CHIP_H },
  stepBtn: { width: CHIP_H, height: CHIP_H, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: space[6] },
  setHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[1] },
  colSet: { width: space[6] + space[2], textAlign: 'center' },
  colWeight: { flex: 2, textAlign: 'center' },
  colReps: { flex: 1, textAlign: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[1] },
  checkHit: { width: TOUCH_MIN, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  check: { width: space[6] + space[2], height: space[6] + space[2], borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  addSet: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: space[1], borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[2], marginTop: space[2] },
  bottomSpace: { height: 160 },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingBottom: space[4] },
  fab: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[6], height: TOUCH_MIN + space[2], borderRadius: radius.pill },
  fabText: { color: WHITE },
  setupActions: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4] },
  addGhost: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderWidth: 1, borderRadius: radius.pill, height: TOUCH_MIN + space[2] },
  restBar: { position: 'absolute', left: space[4], right: space[4], height: TOUCH_MIN + space[4], flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  restTime: { fontVariant: ['tabular-nums'] },
  restSpacer: { flex: 1 },
  restBtn: { paddingHorizontal: space[2], paddingVertical: space[2] },
});
