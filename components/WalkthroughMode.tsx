import { FunFocus, FunRest, FunWheel, type FocusMember } from '@/components/fun/FunFocus';
import { useFunOn } from '@/services/funMode';
import { useSimpleMode } from '@/services/simpleMode';
import { lbUnit } from '@/services/dumbbells';
import { showsCardio } from '@/services/goalRules';
import { FUN } from '@/theme/fun';
import { PartnerRestTime } from '@/components/PartnerRestPill';
import WorkoutBackdrop from '@/components/workout/WorkoutBackdrop';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFirstTimeTour, useTourTarget } from '@/context/AppTourContext';
import SpotlightTour from '@/components/tour/SpotlightTour';
import ToastHost from '@/components/ui/ToastHost';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  Platform,
  LayoutAnimation,
  UIManager,
  Animated,
  Easing,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Reanimated, { interpolateColor, runOnJS, useAnimatedProps, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import ExerciseVideo from './ExerciseVideo';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import WheelPicker from '@/components/WheelPicker';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import {
  CALORIES_VALUES,
  DISTANCE_VALUES_METERS,
  planSession,
  formatStepTarget,
  type SessionGroup,
  type SessionStep,
} from '@/services/workoutSession';
import { FONT, text, TYPE_SIZE } from '@/theme/type';
import { REST_COLOR_STOPS } from '@/utils/restColor';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { useNativeUI } from '@/services/breakers';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { space, radiusStep, radius } from '@/theme/shape';
import { WHITE, white, black } from '@/theme/color';
import { askChoice, confirm } from '@/services/confirm';
import { withAlpha } from '@/theme/color';
import { sayWorkout } from '@/services/workoutVoice';
import ExerciseDetailDrawer from '@/components/drawers/ExerciseDetailDrawer';
import MovementScrubber from '@/components/MovementScrubber';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─────────────────────────────────────────────────────────────────
// Walk-through mode — a guided, one-set-at-a-time view of a live workout.
//
//   top      Stop · elapsed · List
//   middle   exercise title, set dots, and either the rest ring (while resting)
//            or the movement's context (superset pair, circuit rail, last time)
//   bottom   weight/reps tiles (tap to open the wheel) · Up Next · Log Set ·
//            a bar with back, swap and a dot per movement you can drag along
//
// What's next always comes from the session engine (services/workoutSession),
// the same source the list and the Live Activity use. Supersets alternate A→B
// with no rest between them; rest starts after the round's last movement.
// EMOM blocks switch to a minute clock.
// ─────────────────────────────────────────────────────────────────

// Wheel ranges mirror the compact log panel in workout.tsx so both modes
// always present identical pickers.
const WEIGHT_VALUES = Array.from({ length: 201 }, (_, i) => i * 5);
const DUMBBELL_WEIGHT_VALUES = Array.from({ length: 401 }, (_, i) => i * 2.5);
const REPS_VALUES = Array.from({ length: 50 }, (_, i) => i + 1);
const TIME_VALUES_SECONDS = Array.from({ length: 121 }, (_, i) => i * 5);

// Circuits longer than this show the active movement, the next two, and a count.
const RAIL_VISIBLE = 4;
/** How long the check shows after a movement's last set, before the next one opens. */
const ADVANCE_MS = 1300;

/** Back, swap and next: one size of glass circle along the bottom. */
const NAV_H = 54;
const NAV_SLOT = 52;

interface Props {
  visible: boolean;
  workout: GeneratedWorkout;
  accent: string;
  onClose: () => void;
  /** Shows a stop square (top left): finish and save, or discard, each after a confirm. */
  onCancelWorkout?: () => void;
  /** Finish and save from the stop square. */
  onFinishWorkout?: () => void;
  /** The list's set-done handler (starts the workout, rest timer, superset rest skip). */
  onToggleSet: (exId: string, setIdx: number, exercise?: WorkoutExercise) => void;
  /** The swap button (bottom centre): open the swap picker for this movement. */
  onSwap?: (exercise: WorkoutExercise) => void;
  /** The Adjust button (top left): short on time, something hurts, equipment is taken. */
  onAdjust?: () => void;
  /** Its sheet, drawn over Focus. */
  adjustSheet?: React.ReactNode;
  /** Changes when the workout was adjusted: jump to the first movement with work left. */
  adjustedKey?: number;
  /** Hide the screen without losing its place (e.g. a drawer is open over it). */
  suspended?: boolean;
}

function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatHold(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}:${String(sec).padStart(2, '0')}` : `${sec}s`;
}

// Owns the per-second elapsed subscription so only the clock text re-renders each tick,
// not the whole walkthrough.
const ElapsedClock = React.memo(function ElapsedClock({ color }: { color: string }) {
  const elapsed = useWorkoutElapsed();
  return <Text style={[styles.clockValue, { color }]}>{formatClock(elapsed)}</Text>;
});

function tap(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (Platform.OS !== 'web') void Haptics.impactAsync(style);
}

function isEmomGroup(workout: GeneratedWorkout, group: SessionGroup): boolean {
  return (workout.metconFormat ?? '').toUpperCase() === 'EMOM'
    && group.exercises.length > 0
    && (group.groupType === 'rounds' || group.groupType === 'circuit');
}

export default function WalkthroughMode({ visible, workout, accent, onClose, onToggleSet, onSwap, onAdjust, adjustSheet, adjustedKey, suspended, onCancelWorkout, onFinishWorkout }: Props) {
  const { colors, isDark } = useZealTheme();
  const ctx = useAppContext();
  const insets = useSafeAreaInsets();
  const funOn = useFunOn();
  const simple = useSimpleMode((s) => s.simple);
  const tracking = useWorkoutTracking();
  const restRemaining = useRestTimeRemaining();
  const restActive = tracking.isRestActive && restRemaining > 0;
  // Inputs shrink while resting and spring back when it ends.
  const prevRest = useRef(restActive);
  if (prevRest.current !== restActive) {
    LayoutAnimation.configureNext(LayoutAnimation.create(280, 'easeInEaseOut', 'opacity'));
    prevRest.current = restActive;
  }

  const plan = useMemo(
    () => planSession(workout, tracking.previewSets, ctx.restBetweenSets, tracking.previewWarmups),
    [workout, tracking.previewSets, tracking.previewWarmups, ctx.restBetweenSets],
  );
  const groups = plan.groups;

  const stepsOf = useCallback(
    (g: SessionGroup) => plan.allSteps.filter(s => s.group.key === g.key),
    [plan],
  );
  const isGroupDone = useCallback((g: SessionGroup) => stepsOf(g).every(s => s.done), [stepsOf]);

  const [groupIndex, setGroupIndex] = useState(0);
  const [howToVisible, setHowToVisible] = useState(false);
  // Phase 42: the Focus mode tour the first time it opens.
  const howtoRef = useTourTarget('focus-howto');
  const logRef = useTourTarget('focus-log');
  const swapRef = useTourTarget('focus-swap');
  const closeRef = useTourTarget('focus-close');
  useFirstTimeTour('focus', visible && !suspended && !howToVisible, 1000);
  const nativeSheets = useNativeUI('sheets');

  // On open: jump to the first movement that still has work left.
  useEffect(() => {
    if (!visible) return;
    // A movement an adjustment cut short is not one you just finished: no moving on from it as well.
    clearAdvance();
    doneSeenRef.current = null;
    const firstIncomplete = groups.findIndex(g => !isGroupDone(g));
    setGroupIndex(firstIncomplete === -1 ? Math.max(0, groups.length - 1) : firstIncomplete);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, adjustedKey]);

  const index = Math.min(groupIndex, Math.max(0, groups.length - 1));
  const workoutDone = plan.allSteps.length > 0 && plan.allSteps.every(st => st.done);
  // Focus has no cardio screen, so the end of the lifting says what is left.
  const cardioLeft = showsCardio(workout, ctx.addCardio) ? workout.cardio : [];
  const group = groups[index];
  const isLast = index >= groups.length - 1;
  const groupSteps = useMemo(() => (group ? stepsOf(group) : []), [group, stepsOf]);
  const target = groupSteps.find(s => !s.done) ?? null;
  const allDone = !!group && !target;
  const emom = !!group && isEmomGroup(workout, group);

  // Make sure the on-screen movements have logs the wheels can edit.
  useEffect(() => {
    if (!visible || !group) return;
    group.exercises.forEach(ex => tracking.initExerciseLog(ex));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, group?.key]);

  // Auto-advance once a movement's last set is logged. The rest keeps running,
  // so the next movement's weight is on screen while setting up equipment.
  // Only when the last set is logged here: scrubbing onto an already finished
  // movement must not push you on to the next one.
  const doneSeenRef = useRef<{ key: string; done: boolean } | null>(null);
  // The timer lives in a ref: a re-render in the middle of the pause must not cancel it.
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAdvance = useCallback(() => {
    if (advanceTimer.current) { clearTimeout(advanceTimer.current); advanceTimer.current = null; }
  }, []);
  useEffect(() => clearAdvance, [clearAdvance]);
  useEffect(() => { if (!visible) clearAdvance(); }, [visible, clearAdvance]);
  useEffect(() => {
    if (!visible || !group) return;
    const prev = doneSeenRef.current;
    doneSeenRef.current = { key: group.key, done: allDone };
    if (!prev || prev.key !== group.key || prev.done || !allDone || isLast || emom) return;
    clearAdvance();
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      setGroupIndex(i => Math.min(i + 1, groups.length - 1));
      tap();
    }, ADVANCE_MS);
  }, [visible, group, allDone, isLast, emom, groups.length, clearAdvance]);

  // ── Editing the target set (tap a tile to open its wheel) ─────────────
  const [activeField, setActiveField] = useState<'weight' | 'reps' | null>(null);
  const [pendingApply, setPendingApply] = useState<{ exId: string; setIdx: number; field: 'weight' | 'reps'; value: number } | null>(null);
  useEffect(() => {
    setActiveField(null);
    setPendingApply(null);
  }, [target?.key]);
  // While resting the next set shows as one quiet line; tapping it brings the boxes back.
  const [restEdit, setRestEdit] = useState(false);
  useEffect(() => { if (!restActive) setRestEdit(false); }, [restActive]);

  const toggleField = useCallback((field: 'weight' | 'reps') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveField(prev => (prev === field ? null : field));
  }, []);

  // Each wheel reports for the set it was drawn for, never for whatever is on screen
  // when it settles: scrubbing quickly past a movement must not copy its numbers on.
  const editValue = useCallback((step: SessionStep, field: 'weight' | 'reps', value: number) => {
    // The wheel reports its value when it settles, including on mount: only real changes count.
    if ((field === 'weight' ? step.weight : step.reps) === value) return;
    tracking.updateSetLog(step.exercise.id, step.setIndex, field, value);
    // A lighter set's number is its own: nothing to copy to the working sets.
    if (!step.warmup) setPendingApply({ exId: step.exercise.id, setIdx: step.setIndex, field, value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking.updateSetLog]);

  const applyToRemaining = useCallback(() => {
    if (!pendingApply) return;
    tracking.applyValueToRemainingSets(pendingApply.exId, pendingApply.setIdx, pendingApply.field, pendingApply.value);
    setPendingApply(null);
    tap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingApply, tracking.applyValueToRemainingSets]);

  // The set just logged can be taken back until its rest is over, or the next one is logged.
  const [lastLogged, setLastLogged] = useState<string | null>(null);
  const undoStep = plan.allSteps.find(s => s.key === lastLogged && s.done) ?? null;
  const wasResting = useRef(false);
  useEffect(() => {
    if (wasResting.current && !restActive) setLastLogged(null);
    wasResting.current = restActive;
  }, [restActive]);
  useEffect(() => { if (!visible) setLastLogged(null); }, [visible]);

  /** Unlogs finished sets, stops the rest (the list's handler does that) and goes back to them. */
  const undoSteps = useCallback((steps: typeof plan.allSteps) => {
    const done = steps.filter(s => s.done);
    if (done.length === 0) return;
    clearAdvance();
    setLastLogged(null);
    setActiveField(null);
    tap(Haptics.ImpactFeedbackStyle.Medium);
    done.forEach(s => onToggleSet(s.exercise.id, s.setIndex, s.exercise));
    const at = groups.findIndex(g => g.key === done[0].group.key);
    if (at !== -1) setGroupIndex(at);
  }, [clearAdvance, onToggleSet, groups]);

  const handleLog = useCallback(() => {
    if (!target) return;
    setLastLogged(target.key);
    setActiveField(null);
    tap(Haptics.ImpactFeedbackStyle.Medium);
    onToggleSet(target.exercise.id, target.setIndex, target.exercise);
  }, [target, onToggleSet]);

  const goPrev = useCallback(() => { clearAdvance(); setGroupIndex(i => Math.max(0, i - 1)); tap(); }, [clearAdvance]);
  const goNext = useCallback(() => {
    if (isLast) { onClose(); return; }
    clearAdvance();
    setGroupIndex(i => Math.min(i + 1, groups.length - 1));
    tap();
  }, [isLast, onClose, groups.length, clearAdvance]);
  // Dragging along the dots: a crisp tick per movement, a firmer bump at either end.
  const scrubTo = useCallback((i: number) => {
    clearAdvance();
    setGroupIndex(i);
    if (i === 0 || i === groups.length - 1) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else Haptics.selectionAsync();
  }, [groups.length, clearAdvance]);
  // A swipe never closes focus mode: past either end it does nothing.
  const swipeNext = useCallback(() => { if (!isLast) goNext(); }, [isLast, goNext]);
  const swipePrev = useCallback(() => { if (index > 0) goPrev(); }, [index, goPrev]);

  const hasStageForAnim = restActive;
  useLayoutEffect(() => {
    // Ease the title/tiles block between centered and docked-low when a rest starts or ends.
    LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'));
  }, [hasStageForAnim]);


  if (!group) return null;

  const groupLabel = emom ? 'EMOM'
    : group.groupType === 'superset' ? 'SUPERSET'
    : group.groupType === 'circuit' ? 'CIRCUIT'
    : group.groupType === 'rounds' ? 'ROUNDS'
    : null;
  const isGroup = group.exercises.length > 1;

  const focusStep: SessionStep = target ?? groupSteps[groupSteps.length - 1];
  const title = focusStep?.exercise.name ?? group.exercises[0].name;

  // The movement on screen: the swap button and the exercise drawer act on it.
  const toolsEx = focusStep?.exercise;
  const canSwap = !emom && !!toolsEx && !!onSwap;
  const swap = () => { if (toolsEx && onSwap) { tap(); onSwap(toolsEx); } };

  // Swipe left or right across the screen to move between movements (the buttons still work).
  const swipe = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((e) => {
      if (e.translationX < -70) runOnJS(swipeNext)();
      else if (e.translationX > 70) runOnJS(swipePrev)();
    });

  // Dots: sets for a single movement, rounds for a superset/circuit.
  const rounds = Math.max(0, ...groupSteps.map(s => s.round + 1));
  const dots = isGroup
    ? Array.from({ length: rounds }, (_, r) => ({
        done: groupSteps.filter(s => s.round === r).every(s => s.done),
        current: !!target && target.round === r,
      }))
    : groupSteps.map(s => ({ done: s.done, current: !!target && target.key === s.key, warm: !!s.warmup }));

  // Tapping a finished dot unlogs that set, or that whole round.
  const undoDot = (i: number) => undoSteps(isGroup ? groupSteps.filter(s => s.round === i && !s.warmup) : groupSteps.slice(i, i + 1));
  const undoMember = (key: string) => undoSteps(groupSteps.filter(s => s.key === key));
  const undoTip = simple && !undoStep && dots.some(d => d.done) ? `Tap a finished ${isGroup ? 'round' : 'set'} to undo it` : null;
  const undoButton = undoStep && !emom ? (
    <TouchableOpacity
      onPress={() => undoSteps([undoStep])}
      style={[styles.undoBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
      activeOpacity={0.7}
      testID="walkthrough-undo-set"
      accessibilityRole="button"
      accessibilityLabel={`Undo set: ${undoStep.exercise.name}, ${formatStepTarget(undoStep)}`}
    >
      <PlatformIcon name="undo" size={14} color={colors.text} strokeWidth={2.4} />
      <Text style={[styles.undoText, { color: colors.text }]}>Undo set</Text>
    </TouchableOpacity>
  ) : null;

  // Up next: always shown, whether or not this set is logged. The superset partner / next
  // station when there is one, else the next movement with its sets and target.
  const upNext = ((): { label: string; title: string } | null => {
    const describe = (ex: WorkoutExercise): string => {
      const steps = plan.allSteps.filter(s => s.exercise.id === ex.id && !s.warmup);
      const step = steps.find(s => !s.done) ?? steps[0];
      // Name and weight only; bodyweight and timed moves show the name.
      return step && step.showWeight && step.weight > 0 ? `${ex.name} · ${step.weight} ${lbUnit(ex)}` : ex.name;
    };
    if (target && isGroup) {
      const after = plan.allSteps.slice(plan.allSteps.findIndex(s => s.key === target.key) + 1).find(s => !s.done && s.group.key === group.key && s.exercise.id !== target.exercise.id);
      if (after) return { label: group.groupType === 'superset' ? 'THEN' : 'NEXT STATION', title: describe(after.exercise) };
    }
    const here = plan.groups.findIndex(g => g.key === group.key);
    const nextGroup = plan.groups.slice(here + 1).find(g => plan.allSteps.some(s => s.group.key === g.key && !s.done));
    if (!nextGroup) return { label: 'LAST EXERCISE', title: '' };
    return { label: 'NEXT EXERCISE', title: describe(nextGroup.exercises[0]) };
  })();

  const lastTime = (() => {
    if (!target || isGroup) return null;
    const last = tracking.getLastSetsForExercise(target.exercise.name).find(s => s.done);
    if (!last) return null;
    return formatStepTarget({ exercise: target.exercise, weight: last.weight, reps: last.reps, showWeight: target.showWeight, metric: target.metric });
  })();

  const muted = isDark ? white(0.14) : black(0.1);

  const canEnd = !!(onCancelWorkout || onFinishWorkout);
  const endWorkout = () => {
    tap();
    askChoice('End workout?', 'Save this session, or discard it without logging anything.', [
      ...(onFinishWorkout ? [{
        label: 'Finish & Save',
        onPress: async () => {
          if (await confirm({ title: 'Finish workout?', message: 'Your session will be saved.', confirmLabel: 'Finish' })) onFinishWorkout();
        },
      }] : []),
      ...(onCancelWorkout ? [{
        label: 'Discard Workout',
        destructive: true,
        onPress: async () => {
          if (await confirm({ title: 'Discard workout?', message: 'Nothing will be logged. This can\'t be undone.', confirmLabel: 'Discard', destructive: true })) onCancelWorkout();
        },
      }] : []),
    ], undefined, 'Keep Going');
  };

  return (
    <Modal visible={visible && !suspended} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
      <View style={[styles.root, {
        backgroundColor: colors.background,
        paddingTop: Math.max(insets.top, 16) + 2,
        // A touch above the home-swipe edge so Log Set and the dots aren't hit by accident.
        paddingBottom: Math.max(insets.bottom, 12) + space[3],
      }]}>
        <WorkoutBackdrop color={accent} />
        {/* ── Header: elapsed time and the List button, top right ── */}
        <View style={styles.header}>
          {onAdjust && !workoutDone ? (
            <View style={styles.headerLeft}>
              {isGlassButtonAvailable ? (
                <GlassButton
                  title="Adjust"
                  symbol="slider.horizontal.3"
                  kind="secondary"
                  size="small"
                  onPress={() => { tap(); onAdjust(); }}
                  testID="walkthrough-adjust"
                  accessibilityLabel="Adjust workout"
                />
              ) : (
                <TouchableOpacity
                  onPress={() => { tap(); onAdjust(); }}
                  style={[styles.listBtn, { backgroundColor: colors.card }]}
                  activeOpacity={0.7}
                  testID="walkthrough-adjust"
                  accessibilityRole="button"
                  accessibilityLabel="Adjust workout"
                >
                  <PlatformIcon name="sliders-horizontal" size={15} color={colors.textSecondary} />
                  <Text style={[styles.listBtnText, { color: colors.textSecondary }]}>Adjust</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}
          {/* Elapsed sits just left of the mode switch, no pill around it. */}
          <ElapsedClock color={colors.textSecondary} />
          <View ref={closeRef} collapsable={false}>
          {isGlassButtonAvailable ? (
            <GlassButton
              title="List"
              symbol="checklist"
              kind="secondary"
              size="small"
              onPress={onClose}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            />
          ) : (
            <TouchableOpacity
              onPress={onClose}
              style={[styles.listBtn, { backgroundColor: colors.card }]}
              activeOpacity={0.7}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            >
              <PlatformIcon name="list-checks" size={15} color={colors.textSecondary} />
              <Text style={[styles.listBtnText, { color: colors.textSecondary }]}>List</Text>
            </TouchableOpacity>
          )}
          </View>
        </View>

        {/* ── Main: [stage] + the title/dots/tiles block ──
            Idle: the block is centered in the space. Resting (or a superset rail):
            the stage takes the top and the block docks low, next to the thumb. */}
        <GestureDetector gesture={swipe}>
        <View style={styles.flex}>
        {funOn && !emom && focusStep ? (() => {
          const ex = focusStep.exercise;
          const own = groupSteps.filter(st => st.exercise.id === ex.id && !st.warmup);
          const round = target?.round ?? rounds - 1;
          const members: FocusMember[] | undefined = isGroup ? groupSteps.filter(st => st.round === round).map((st, n) => ({
            key: st.key, mark: railMark(st, n), name: st.warmup ? formatStepTarget(st) : st.exercise.name, target: formatStepTarget(st), done: st.done, active: st.key === target?.key,
          })) : undefined;
          const at = Math.max(1, dots.findIndex(d => d.current) + 1);
          return (
            <FunFocus
              exercise={ex}
              weight={focusStep.showWeight ? focusStep.weight : 0}
              progress={own.length ? own.filter(st => st.done).length / own.length : 0}
              playing={visible && !suspended && !howToVisible}
              group={groupLabel ? groupLabel.charAt(0) + groupLabel.slice(1).toLowerCase() : null}
              members={members}
              lastTime={lastTime}
              beats={dots}
              beatsLabel={allDone ? `${dots.length} of ${dots.length} done` : target?.warmup ? 'Warm-up set' : `${isGroup ? 'Round' : 'Set'} ${at} of ${dots.length}`}
              onUndoBeat={undoDot}
              onUndoMember={undoMember}
              tip={undoTip}
              onAddSet={target && !isGroup ? () => tracking.addSet(target.exercise.id) : undefined}
              onTitle={() => { tap(); setHowToVisible(true); }}
              titleRef={howtoRef}
            >
              {restActive && !restEdit ? (
                <FunRest
                  clock={formatClock(restRemaining)}
                  next={target ? formatStepTarget(target) : null}
                  onNext={() => { tap(); setRestEdit(true); }}
                  onSkip={() => { tracking.cancelRestTimer(); tap(); }}
                  onAdjust={(d) => { tracking.adjustRestTimer(d); tap(); }}
                />
              ) : !target ? (
                <CompleteCheck accent={FUN.ready} label={workoutDone ? 'Workout complete' : isGroup ? 'Round complete' : 'Exercise complete'} />
              ) : (
                <>
                  {target.showWeight && (
                    <FunWheel
                      key={`w-${target.key}`}
                      label={`${lbUnit(target.exercise)}${target.warmup ? ', warm-up' : ''}`}
                      values={(target.exercise.equipment ?? '').toLowerCase().includes('dumbbell') ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
                      value={target.weight}
                      onChange={(v) => editValue(target, 'weight', v)}
                    />
                  )}
                  <FunWheel
                    key={`r-${target.key}`}
                    label={target.metric === 'hold' ? 'hold' : target.metric === 'cals' ? 'calories' : target.metric === 'dist' ? 'metres' : 'reps'}
                    values={target.metric === 'hold' ? TIME_VALUES_SECONDS
                      : target.metric === 'dist' ? DISTANCE_VALUES_METERS
                      : target.metric === 'cals' ? CALORIES_VALUES
                      : REPS_VALUES}
                    value={target.reps}
                    onChange={(v) => editValue(target, 'reps', v)}
                    format={target.metric === 'hold' ? formatHold : undefined}
                  />
                </>
              )}
            </FunFocus>
          );
        })() : (() => {
          const stage = emom ? (
            <EmomPanel
              workout={workout}
              group={group}
              steps={groupSteps}
              accent={accent}
              visible={visible}
              onFinished={() => { if (!isLast) setGroupIndex(i => i + 1); }}
            />
          ) : allDone ? (
            <CompleteCheck
              accent={accent}
              label={workoutDone ? 'Workout complete' : isGroup ? 'Round complete' : 'Exercise complete'}
            />
          ) : restActive ? (
            <RestRing
              remaining={restRemaining}
              endsAtRef={tracking.restEndsAtRef}
              total={tracking.restTimeTotal || restRemaining}
              accent={accent}
              onSkip={() => { tracking.cancelRestTimer(); tap(); }}
              onAdjust={(d) => { tracking.adjustRestTimer(d); tap(); }}
            />
          ) : isGroup && !target?.warmup ? (
            <GroupRail group={group} steps={groupSteps} target={target} accent={accent} onUndo={undoMember} />
          ) : null;

          const block = (
            <View style={styles.block}>
              {groupLabel && (
                <Text style={[styles.groupLabel, { color: accent }]}>{groupLabel}</Text>
              )}
              {emom ? (
                <View style={styles.titleRow}>
                  <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {`${workout.metconTimeCap ?? group.exercises.length} min EMOM`}
                  </Text>
                </View>
              ) : (
                // Tap the name for the exercise drawer: demo, how-to steps, muscles.
                <TouchableOpacity
                  ref={howtoRef}
                  style={styles.titleRow}
                  onPress={() => { tap(); setHowToVisible(true); }}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={`${title}. Show how to do it`}
                  testID="walkthrough-howto"
                >
                  <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {title}
                    <Text style={[styles.titleChevron, { color: colors.textMuted }]}>{'  \u203A'}</Text>
                  </Text>
                </TouchableOpacity>
              )}

              {!emom && dots.length > 0 && (
                <View style={styles.setBarWrap}>
                  <SetBar
                    label={isGroup ? 'Round' : 'Set'}
                    dots={dots}
                    accent={accent}
                    muted={muted}
                    onUndo={undoDot}
                    onAdd={target && !isGroup ? () => tracking.addSet(target.exercise.id) : undefined}
                  />
                  {undoTip ? <Text style={[styles.undoTip, { color: colors.textSecondary }]}>{undoTip}</Text> : null}
                </View>
              )}

              {!emom && !restActive && lastTime && !isGroup && !target?.warmup && (
                <Text style={[styles.lastTime, { color: withAlpha(colors.textMuted, 0.6) }]}>Last time · {lastTime}</Text>
              )}

              {!emom && target && restActive && !restEdit ? (
                <TouchableOpacity
                  onPress={() => { tap(); setRestEdit(true); }}
                  activeOpacity={0.6}
                  style={styles.restNext}
                  accessibilityRole="button"
                  accessibilityLabel={`Next set ${formatStepTarget(target)}. Tap to change`}
                  testID="walkthrough-rest-next"
                >
                  <Text style={[styles.restNextLabel, { color: colors.textMuted }]}>NEXT SET  </Text>
                  <Text style={[styles.restNextValue, { color: colors.textSecondary }]}>{formatStepTarget(target)}</Text>
                </TouchableOpacity>
              ) : !emom && target && (
                <View style={styles.tiles}>
                  {target.showWeight && (
                    <ValueTile
                      key={`w-${target.key}`}
                      label={target.warmup ? 'WARM-UP' : 'WEIGHT'}
                      unit={lbUnit(target.exercise)}
                      values={(target.exercise.equipment ?? '').toLowerCase().includes('dumbbell') ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
                      value={target.weight}
                      onChange={(v) => editValue(target, 'weight', v)}
                      open={activeField === 'weight'}
                      onToggle={() => toggleField('weight')}
                      accent={accent}
                      compact={restActive}
                    />
                  )}
                  <ValueTile
                    key={`r-${target.key}`}
                    label={target.metric === 'hold' ? 'HOLD' : target.metric === 'cals' ? 'CALS' : target.metric === 'dist' ? 'DIST' : 'REPS'}
                    values={target.metric === 'hold' ? TIME_VALUES_SECONDS
                      : target.metric === 'dist' ? DISTANCE_VALUES_METERS
                      : target.metric === 'cals' ? CALORIES_VALUES
                      : REPS_VALUES}
                    value={target.reps}
                    onChange={(v) => editValue(target, 'reps', v)}
                    open={activeField === 'reps'}
                    onToggle={() => toggleField('reps')}
                    accent={accent}
                    compact={restActive}
                    formatValue={target.metric === 'hold' ? formatHold : undefined}
                  />
                </View>
              )}
            </View>
          );

          if (emom) {
            return (
              <ScrollView style={styles.flex} contentContainerStyle={styles.emomScroll} showsVerticalScrollIndicator={false}>
                {block}
                {stage}
              </ScrollView>
            );
          }
          // A superset's A/B list rides near the top; the title, set bar and wheels centre in the space below it.
          const railStage = !allDone && !restActive && isGroup && !target?.warmup;
          if (stage && railStage) {
            return (
              <View style={styles.main}>
                <View style={styles.railTop}>{stage}</View>
                <View style={styles.railBlock}>{block}</View>
              </View>
            );
          }
          return stage ? (
            <View style={styles.main}>
              <ScrollView style={styles.flex} contentContainerStyle={styles.stage} showsVerticalScrollIndicator={false}>
                {stage}
              </ScrollView>
              {block}
            </View>
          ) : (
            <View style={[styles.main, styles.mainCentered]}>{block}</View>
          );
        })()}
        </View>
        </GestureDetector>

        {/* ── Bottom: apply · up next (while resting) · log ── */}
        {!emom && target && (
          <View style={styles.bottom}>
            {pendingApply && (
              <TouchableOpacity
                onPress={applyToRemaining}
                style={[styles.applyPill, { backgroundColor: `${accent}14` }]}
                activeOpacity={0.8}
              >
                <PlatformIcon name="copy" size={13} color={accent} />
                <Text style={[styles.applyPillText, { color: accent }]}>
                  Use {pendingApply.field === 'weight' ? `${pendingApply.value} ${lbUnit(plan.allSteps.find(s => s.exercise.id === pendingApply.exId)?.exercise)}` : `${pendingApply.value}`} for remaining sets
                </Text>
              </TouchableOpacity>
            )}

            {/* Up next: a quiet line above Log Set, always shown. */}
            {upNext && (
              <Text
                style={[styles.upNext, { color: colors.textMuted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                <Text style={styles.upNextLabel}>{upNext.label}  </Text>
                <Text style={{ color: colors.textSecondary }}>{upNext.title}</Text>
              </Text>
            )}

            {/* Undo sits beside Log Set, so the rest ring keeps its room. */}
            <View style={styles.logRow}>
            {undoButton}
            <TouchableOpacity
              ref={logRef}
              onPress={handleLog}
              style={[styles.logBtn, styles.flex, { backgroundColor: accent }]}
              activeOpacity={0.85}
              testID="walkthrough-log-set"
              accessibilityLabel={`Log set: ${formatStepTarget(target)}`}
            >
              <PlatformIcon name="check" size={22} color={funOn ? FUN.onLight : WHITE} strokeWidth={3} />
              <Text style={[styles.logBtnText, funOn && { color: FUN.onLight }]}>Log Set</Text>
            </TouchableOpacity>
            </View>
          </View>
        )}

        {!emom && !target && !workoutDone && undoButton ? <View style={styles.bottom}>{undoButton}</View> : null}

        {!emom && !target && workoutDone && onFinishWorkout && (
          <View style={styles.bottom}>
            {undoButton}
            {cardioLeft.length > 0 ? (
              <View style={styles.cardioLeft} testID="walkthrough-cardio">
                <Text style={[text.footnote, { color: colors.textSecondary }]}>Finish with</Text>
                {cardioLeft.map((c) => (
                  <Text key={c.name} style={[text.headline, { color: colors.text }]}>{`${c.name}, ${c.duration}`}</Text>
                ))}
              </View>
            ) : null}
            <FinishButton onPress={() => { tap(Haptics.ImpactFeedbackStyle.Medium); onFinishWorkout(); }} />
          </View>
        )}

        {/* ── Bottom: stop · a dot per movement you can drag along · swap ── */}
        <View style={[styles.navBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {canEnd ? (
            <TouchableOpacity onPress={endWorkout} style={styles.navSlot} activeOpacity={0.5} testID="walkthrough-stop" accessibilityRole="button" accessibilityLabel="End workout">
              <PlatformIcon name="stop" size={17} color={colors.text} fill={colors.text} strokeWidth={2.4} />
              {simple ? <Text style={[styles.navLabel, { color: colors.textSecondary }]}>End</Text> : null}
            </TouchableOpacity>
          ) : <View style={styles.navSlot} />}
          <View style={[styles.navDivider, { backgroundColor: colors.border }]} />
          <MovementScrubber
            count={groups.length}
            index={index}
            done={groups.map(isGroupDone)}
            accent={accent}
            doneColor={colors.textSecondary}
            idleColor={muted}
            onChange={scrubTo}
          />
          <View style={[styles.navDivider, { backgroundColor: colors.border }]} />
          {canSwap ? (
            <TouchableOpacity ref={swapRef} onPress={swap} style={styles.navSlot} activeOpacity={0.5} testID="walkthrough-swap" accessibilityRole="button" accessibilityLabel={`Swap ${title}`}>
              <PlatformIcon name="swap" size={simple ? 18 : 20} color={colors.text} />
              {simple ? <Text style={[styles.navLabel, { color: colors.textSecondary }]}>Swap</Text> : null}
            </TouchableOpacity>
          ) : <View style={styles.navSlot} />}
        </View>
      </View>
      {nativeSheets ? (
        // The full exercise drawer (demo, how-to steps, muscles) over focus mode.
        <ExerciseDetailDrawer
          visible={howToVisible}
          exercise={focusStep?.exercise ?? group.exercises[0]}
          workoutStyle={workout.style}
          onClose={() => setHowToVisible(false)}
        />
      ) : (
        // Older iOS and Android: their bottom sheet would open behind the full-screen focus mode.
        <HowToSheet
          visible={howToVisible}
          onClose={() => setHowToVisible(false)}
          exercise={focusStep?.exercise ?? group.exercises[0]}
          accent={accent}
        />
      )}
      {/* Focus mode is its own native screen, so its first-time tour draws in here. */}
      <SpotlightTour host="focus" />
      {adjustSheet}
      {/* The app's own toasts sit behind this screen. */}
      <ToastHost top={Math.max(insets.top, 16) + space[6] * 2} />
      </GestureHandlerRootView>
    </Modal>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────

/**
 * "How to" sheet for the movement on screen: its GIF/video still (mediaUrl) when
 * the exercise has one, plus its coaching notes. Exercises without media show the
 * notes alone, so the button always has something to open.
 */
function HowToSheet({
  visible, onClose, exercise, accent,
}: {
  visible: boolean;
  onClose: () => void;
  exercise: WorkoutExercise;
  accent: string;
}) {
  const { colors } = useZealTheme();
  const insets = useSafeAreaInsets();
  const cues = (exercise.notes ?? '').split(/\n|(?<=\.)\s+/).map(c => c.trim()).filter(c => c && c.toLowerCase() !== exercise.name.toLowerCase());
  const nativeSheets = useNativeUI('sheets');
  const media = exercise.mediaUrl ? (
    <View style={[styles.howToMedia, { backgroundColor: colors.card }]}>
      <ExerciseVideo mediaUrl={exercise.mediaUrl} visible={visible} label={exercise.name} fit="contain">
        <Image source={{ uri: exercise.mediaUrl }} style={StyleSheet.absoluteFill} contentFit="contain" autoplay />
      </ExerciseVideo>
    </View>
  ) : (
    <View style={[styles.howToMedia, styles.howToMediaEmpty, { backgroundColor: colors.card }]}>
      <PlatformIcon name="play" size={28} color={colors.textMuted} />
      <Text style={[styles.howToEmptyText, { color: colors.textMuted }]}>Form video coming soon</Text>
    </View>
  );
  const meta = [exercise.muscleGroup, exercise.equipment].filter(Boolean).join('  ·  ');

  if (nativeSheets) {
    return (
      <Drawer visible={visible} onClose={onClose} title="How to" expand groupedBackground>
        <GroupedSection title={exercise.name} footer={meta}>
          {media}
        </GroupedSection>
        {cues.length > 0 ? (
          <GroupedSection title="Coaching notes">
            <View style={styles.howToNotes}>
              {cues.map((c, i) => (
                <Text key={i} style={[styles.howToNote, { color: colors.text }]}>{c}</Text>
              ))}
            </View>
          </GroupedSection>
        ) : null}
      </Drawer>
    );
  }

  // Older iOS and Android: their bottom sheet would open behind the full-screen walk-through.
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.howToRoot, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.howToHeader}>
          <Text style={[styles.howToTitle, { color: colors.text }]} numberOfLines={2}>{exercise.name}</Text>
          <TouchableOpacity onPress={onClose} style={[styles.howToClose, { backgroundColor: colors.card }]} accessibilityLabel="Close">
            <PlatformIcon name="x" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.howToBody} showsVerticalScrollIndicator={false}>
          {media}
          <Text style={[styles.howToMeta, { color: accent }]}>
            {meta.toUpperCase()}
          </Text>
          {cues.map((c, i) => (
            <Text key={i} style={[styles.howToCue, { color: colors.textSecondary }]}>{c}</Text>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The current set's dot: breathes between full and 50% opacity. */
function PulsingDot({ color }: { color: string }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.dot, styles.dotCurrent, { backgroundColor: color, opacity }]} />;
}

/** A big value tile; tapping opens its wheel in place. */
function ValueTile({
  label, unit, values, value, onChange, open, onToggle, accent, formatValue, compact,
}: {
  label: string;
  unit?: string;
  values: number[];
  value: number;
  onChange: (v: number) => void;
  open: boolean;
  onToggle: () => void;
  accent: string;
  formatValue?: (v: number) => string;
  /** Shrunk and dimmed while the rest timer is up. */
  compact?: boolean;
}) {
  const { colors } = useZealTheme();
  // Drag the tile to change the value, open or closed; a quick tap opens a closed
  // tile and closes an open one. The tap is detected from raw touches (not a button
  // wrapper), so a drag can never be mistaken for a tap.
  const touch = useRef({ y: 0, t: 0 });
  return (
    <View style={[styles.tileWrap, compact && { opacity: 0.55 }]}>
      {/* The label sits above the tile; tapping it expands or collapses the wheel. */}
      <TouchableOpacity activeOpacity={0.7} onPress={onToggle} style={styles.tileHead}>
        <Text style={[styles.tileLabel, { color: colors.textMuted }]}>{label}</Text>
        {unit && <Text style={[styles.tileUnit, { color: colors.textMuted }]}>· {unit}</Text>}
      </TouchableOpacity>
      <View
        style={[styles.tile, { backgroundColor: colors.card, borderColor: open ? `${accent}99` : 'transparent' }]}
        onTouchStart={(e) => { touch.current = { y: e.nativeEvent.pageY, t: Date.now() }; }}
        onTouchEnd={(e) => {
          const moved = Math.abs(e.nativeEvent.pageY - touch.current.y);
          if (moved < 8 && Date.now() - touch.current.t < 300) onToggle();
        }}
        accessibilityLabel={`${label} ${formatValue ? formatValue(value) : value}${unit ? ` ${unit}` : ''}. Swipe up or down to change.`}
        accessibilityRole="adjustable"
      >
        <WheelPicker
          values={values}
          selectedValue={value}
          onValueChange={onChange}
          textColor={colors.text}
          visibleItems={open ? 3 : 1}
          itemHeight={compact ? 36 : open ? 50 : 58}
          selectedFontSize={compact ? 26 : open ? 34 : 42}
          scrollEnabled
          formatValue={formatValue}
        />
      </View>
    </View>
  );
}

/** Rest countdown woven into the flow: a ring that drains, with skip and ±15s. */
const AnimatedRingCircle = Reanimated.createAnimatedComponent(Circle);
const REST_STOP_POSITIONS = REST_COLOR_STOPS.map((s) => s[0]);
const REST_STOP_COLORS = REST_COLOR_STOPS.map((s) => s[1]);

function RestRing({
  remaining, endsAtRef, total, accent, onSkip, onAdjust,
}: {
  remaining: number;
  endsAtRef: React.MutableRefObject<number>;
  total: number;
  accent: string;
  onSkip: () => void;
  onAdjust: (deltaSeconds: number) => void;
}) {
  const { colors, isDark } = useZealTheme();
  const size = 230;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // The ring sweeps smoothly on the UI thread: the progress is worked out from the
  // rest's end time every frame without re-rendering this component 60 times a second.
  const endsAt = useSharedValue(endsAtRef.current);
  const totalMs = useSharedValue(total * 1000);
  const fallback = useSharedValue(total > 0 ? remaining / total : 0);
  const progress = useSharedValue(0);
  const syncTimes = useCallback(() => {
    endsAt.value = endsAtRef.current;
    totalMs.value = total * 1000;
    fallback.value = total > 0 ? remaining / total : 0;
  }, [endsAt, totalMs, fallback, endsAtRef, total, remaining]);
  useEffect(() => { syncTimes(); }, [syncTimes]);
  // ±15s moves the end time at once; pick it up without waiting for the next tick.
  const adjust = (d: number) => { onAdjust(d); endsAt.value = endsAtRef.current; };
  useFrameCallback(() => {
    const t = totalMs.value;
    if (t <= 0) { progress.value = 0; return; }
    const raw = endsAt.value > 0 ? (endsAt.value - Date.now()) / t : fallback.value;
    progress.value = Math.min(1, Math.max(0, raw));
  });
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: c * (1 - progress.value),
    // Green → yellow → red as the rest runs out (same stops as restProgressColor).
    stroke: interpolateColor(progress.value, REST_STOP_POSITIONS, REST_STOP_COLORS),
  }));
  return (
    <View style={styles.rest}>
      <View style={styles.restRow}>
        <TouchableOpacity onPress={() => adjust(-15)} hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }} activeOpacity={0.5} style={styles.restSide}>
          <Text style={[styles.restBtnText, { color: colors.textMuted }]}>−15s</Text>
        </TouchableOpacity>
        <View style={{ width: size, height: size }}>
          <Svg width={size} height={size}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={isDark ? white(0.08) : black(0.07)} strokeWidth={stroke} fill="none" />
            <AnimatedRingCircle
              cx={size / 2}
              cy={size / 2}
              r={r}
              animatedProps={ringProps}
              strokeWidth={stroke}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${c} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </Svg>
          <View style={styles.restCenter} pointerEvents="box-none">
            <Text style={[styles.restLabel, { color: colors.textMuted }]} pointerEvents="none">REST</Text>
            <Text style={[styles.restValue, { color: colors.text }]} pointerEvents="none">{formatClock(remaining)}</Text>
            <PartnerRestTime />
            <TouchableOpacity onPress={onSkip} hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }} activeOpacity={0.6} testID="walkthrough-skip-rest" style={styles.restSkip}>
              <Text style={[styles.restBtnText, { color: accent }]}>Skip</Text>
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity onPress={() => adjust(15)} hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }} activeOpacity={0.5} style={styles.restSide}>
          <Text style={[styles.restBtnText, { color: colors.textMuted }]}>+15s</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * Superset / circuit members for the current round. The active movement is
 * highlighted; done ones are checked. Long circuits show the active movement,
 * the next two, and how many more.
 */
/** The check shown for a moment when a movement or the whole workout is done. */
function CompleteCheck({ accent, label }: { accent: string; label: string }) {
  const { colors } = useZealTheme();
  const scale = useRef(new Animated.Value(0.6)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 8 }),
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [scale, fade]);
  return (
    <Animated.View style={[styles.complete, { opacity: fade, transform: [{ scale }] }]}>
      <View style={[styles.completeCircle, { backgroundColor: `${accent}20` }]}>
        <PlatformIcon name="check" size={44} color={accent} strokeWidth={2.5} />
      </View>
      <Text style={[styles.completeText, { color: colors.text }]}>{label}</Text>
    </Animated.View>
  );
}

/** With the row's own 24 points, a finger-sized target. */
const DASH_SLOP = { top: 8, bottom: 12, left: 2, right: 2 };

/** One quiet row: the word Set (or Round), a dash per set, and a + to add one. A finished dash unlogs it. */
function SetBar({ label, dots, accent, muted, onAdd, onUndo }: {
  label: string;
  dots: { done: boolean; current: boolean; warm?: boolean }[];
  accent: string;
  muted: string;
  onAdd?: () => void;
  onUndo: (index: number) => void;
}) {
  const { colors } = useZealTheme();
  const lit = withAlpha(accent, 0.7);
  return (
    <View style={styles.setBar}>
      <Text style={[styles.setBarLabel, { color: colors.textMuted }]} accessibilityLabel={`${label} ${Math.max(1, dots.findIndex(d => d.current) + 1)} of ${dots.length}`}>{label.toUpperCase()}</Text>
      <View style={styles.setBarDashes}>
        {dots.map((d, i) => (
          <TouchableOpacity
            key={i}
            disabled={!d.done}
            onPress={() => onUndo(i)}
            activeOpacity={0.4}
            hitSlop={DASH_SLOP}
            style={styles.dashTap}
            accessibilityRole="button"
            accessibilityLabel={d.done ? `Undo ${label.toLowerCase()} ${i + 1}` : `${label} ${i + 1}, not done`}
            testID={`undo-dot-${i}`}
          >
            <View
              style={[
                styles.dash,
                { backgroundColor: d.current ? accent : d.done ? lit : muted },
                d.current ? styles.dashCurrent : null,
                d.warm ? styles.dotWarm : null,
              ]}
            />
          </TouchableOpacity>
        ))}
      </View>
      {onAdd ? (
        <TouchableOpacity
          onPress={onAdd}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Add a set"
          style={[styles.setBarAdd, { backgroundColor: muted }]}
        >
          <PlatformIcon name="plus" size={12} color={colors.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Glass Finish workout button; the native glass where available, a frosted pill elsewhere. */
function FinishButton({ onPress }: { onPress: () => void }) {
  const { colors, isDark } = useZealTheme();
  if (isGlassButtonAvailable) {
    return <GlassButton title="Finish workout" symbol="checkmark" kind="secondary" size="large" fullWidth onPress={onPress} testID="walkthrough-finish" accessibilityLabel="Finish workout" />;
  }
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      testID="walkthrough-finish"
      accessibilityRole="button"
      accessibilityLabel="Finish workout"
      style={[styles.finishBtn, { backgroundColor: isDark ? white(0.14) : black(0.06), borderColor: isDark ? white(0.22) : black(0.1) }]}
    >
      <Text style={[styles.finishText, { color: colors.text }]}>Finish workout</Text>
    </TouchableOpacity>
  );
}

/** A, B, C for the exercises of a superset; 1, 2 for warm-up sets, which are all one exercise. */
const railMark = (step: SessionStep, at: number): string => (step.warmup ? `${at + 1}` : String.fromCharCode(65 + (at % 26)));

function GroupRail({
  group, steps, target, accent, onUndo,
}: {
  group: SessionGroup;
  steps: SessionStep[] & { done?: boolean }[];
  target: SessionStep | null;
  accent: string;
  /** Unlogs a finished member of this round. */
  onUndo: (key: string) => void;
}) {
  const { colors } = useZealTheme();
  const { isDark } = useZealTheme();
  const muted = isDark ? white(0.14) : black(0.1);
  const round = target?.round ?? 0;
  const roundSteps = (steps as (SessionStep & { done: boolean })[]).filter(s => s.round === round);
  const activeIdx = Math.max(0, roundSteps.findIndex(s => s.key === target?.key));
  const long = roundSteps.length > RAIL_VISIBLE;
  const shown = long ? roundSteps.slice(activeIdx, activeIdx + 3) : roundSteps;
  const doneBefore = long ? activeIdx : 0;
  const moreAfter = long ? Math.max(0, roundSteps.length - (activeIdx + 3)) : 0;

  return (
    <View style={styles.rail}>
      {doneBefore > 0 && (
        <Text style={[styles.railMore, { color: colors.textMuted }]}>{doneBefore} done this round</Text>
      )}
      {shown.map((s, n) => {
        const active = s.key === target?.key;
        const letter = railMark(s, long ? activeIdx + n : n);
        return (
          <TouchableOpacity key={s.key} disabled={!s.done} onPress={() => onUndo(s.key)} activeOpacity={0.6} style={[styles.railRow, { borderTopColor: colors.border }]}
            accessibilityLabel={`${s.exercise.name}, ${formatStepTarget(s)}${s.done ? ', done. Tap to undo' : ''}`}>
            <View style={[styles.railMark, { backgroundColor: s.done || active ? accent : muted }]}>
              {s.done
                ? <PlatformIcon name="check" size={12} color={WHITE} strokeWidth={3} />
                : <Text style={[styles.railLetter, { color: active ? WHITE : colors.textMuted }]}>{letter}</Text>}
            </View>
            <Text style={[styles.railName, { color: active ? colors.text : colors.textMuted, ...(active ? FONT.semibold : FONT.regular) }]}>
              {s.exercise.name}
            </Text>
            <Text style={[styles.railTarget, { color: active ? accent : colors.textMuted }]}>{formatStepTarget(s)}</Text>
          </TouchableOpacity>
        );
      })}
      {moreAfter > 0 && (
        <Text style={[styles.railMore, { color: colors.textMuted }]}>+{moreAfter} more</Text>
      )}
    </View>
  );
}

/**
 * EMOM: every minute on the minute. A ring fills each minute; the station for the
 * current minute is front and center with the next minute's below. "Done" logs the
 * station's work; when the clock runs out the whole block is logged.
 */
function EmomPanel({
  workout, group, steps, accent, visible, onFinished,
}: {
  workout: GeneratedWorkout;
  group: SessionGroup;
  steps: (SessionStep & { done?: boolean })[];
  accent: string;
  visible: boolean;
  onFinished: () => void;
}) {
  const { colors, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const totalMinutes = Math.max(1, workout.metconTimeCap ?? group.exercises.length);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [doneMinute, setDoneMinute] = useState(-1);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!startedAt || !visible) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt, visible]);

  const elapsedMs = startedAt ? now - startedAt : 0;
  const minute = Math.floor(elapsedMs / 60000);
  const secLeft = startedAt ? 60 - Math.floor((elapsedMs % 60000) / 1000) : 60;
  const finished = !!startedAt && minute >= totalMinutes;
  const station = group.exercises[minute % group.exercises.length];
  const stationStep = steps.find(s => s.exercise.id === station.id);

  // Haptic at each new minute.
  const lastMinuteRef = useRef(-1);
  useEffect(() => {
    if (!startedAt || finished) return;
    if (minute !== lastMinuteRef.current) {
      lastMinuteRef.current = minute;
      if (minute > 0) tap(Haptics.ImpactFeedbackStyle.Heavy);
    }
  }, [minute, startedAt, finished]);

  const logEntries = useCallback((exercises: WorkoutExercise[]) => {
    const entries = exercises.flatMap(ex => steps
      .filter(s => s.exercise.id === ex.id && !(s as { done?: boolean }).done)
      .map(s => ({ exercise: ex, setIndex: s.setIndex })));
    if (entries.length) tracking.applyExternalSetLogs(entries, null);
  }, [steps, tracking]);

  useEffect(() => {
    if (!finished || finishedRef.current) return;
    finishedRef.current = true;
    sayWorkout('timerDone', 'Time. Block complete.');
    logEntries(group.exercises);
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const t = setTimeout(onFinished, 900);
    return () => clearTimeout(t);
  }, [finished, group.exercises, logEntries, onFinished]);

  const size = 196;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = startedAt ? 1 - secLeft / 60 : 0;

  return (
    <View style={styles.rest}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={isDark ? white(0.08) : black(0.07)} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2} cy={size / 2} r={r}
            stroke={accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - progress)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={styles.restCenter} pointerEvents="none">
          <Text style={[styles.restLabel, { color: colors.textMuted }]}>
            {finished ? 'DONE' : startedAt ? `MINUTE ${minute + 1} / ${totalMinutes}` : `${totalMinutes} MINUTES`}
          </Text>
          <Text style={[styles.restValue, { color: colors.text }]}>{finished ? '✓' : secLeft >= 60 ? '1:00' : `0:${String(secLeft).padStart(2, '0')}`}</Text>
        </View>
      </View>

      {!finished && (
        <>
          <Text style={[styles.emomStation, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{station.name}</Text>
          {stationStep && <Text style={[styles.emomTarget, { color: accent }]}>{formatStepTarget(stationStep)}</Text>}
          {group.exercises.length > 1 && [1, 2].map((ahead) => {
            const ex = group.exercises[(minute + ahead) % group.exercises.length];
            const st = steps.find(x => x.exercise.id === ex.id);
            return (
              <Text key={ahead} style={[styles.emomNext, { color: ahead === 1 ? colors.textSecondary : colors.textMuted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {ahead === 1 ? 'Next' : 'After'} · {ex.name}{st ? `  ${formatStepTarget(st)}` : ''}
              </Text>
            );
          })}
          {startedAt ? (
            <TouchableOpacity
              onPress={() => { setDoneMinute(minute); logEntries([station]); tap(Haptics.ImpactFeedbackStyle.Medium); }}
              disabled={doneMinute === minute}
              style={[styles.emomBtn, { backgroundColor: doneMinute === minute ? colors.card : accent }]}
              activeOpacity={0.85}
            >
              <Text style={[styles.logBtnText, doneMinute === minute && { color: colors.textSecondary }]}>
                {doneMinute === minute ? 'Rest until the minute' : 'Done'}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => { setStartedAt(Date.now()); setNow(Date.now()); tap(Haptics.ImpactFeedbackStyle.Heavy); }}
              style={[styles.emomBtn, { backgroundColor: accent }]}
              activeOpacity={0.85}
              testID="walkthrough-start-emom"
            >
              <Text style={styles.logBtnText}>Start EMOM</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14, paddingHorizontal: 16, paddingTop: 10 },
  headerLeft: { flex: 1, alignItems: 'flex-start' },
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill },
  listBtnText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  clockValue: { fontSize: TYPE_SIZE.body, ...FONT.semibold, fontVariant: ['tabular-nums'], letterSpacing: 0.2 },
  main: { flex: 1 },
  mainCentered: { justifyContent: 'center' },
  railTop: { paddingHorizontal: 22, marginTop: -6 },
  railBlock: { flex: 1, justifyContent: 'center' },
  block: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14 },
  stage: { paddingHorizontal: 22, paddingTop: 16, alignItems: 'center', flexGrow: 1, justifyContent: 'center' },
  emomScroll: { paddingHorizontal: 22, paddingTop: 30, paddingBottom: 12, alignItems: 'center', flexGrow: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'stretch', paddingHorizontal: 6 },
  addDot: { width: 16, height: 16, borderRadius: radius.meta, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  groupLabel: { fontSize: TYPE_SIZE.mini, ...FONT.bold, letterSpacing: 1.6, marginBottom: 6 },
  title: { flexShrink: 1, fontSize: TYPE_SIZE.largeTitle, lineHeight: 40, ...FONT.bold, letterSpacing: -0.8, textAlign: 'center' },
  setBarWrap: { alignSelf: 'center', width: 230, marginTop: 8 },
  setBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  setBarLabel: { fontSize: TYPE_SIZE.micro, ...FONT.semibold, letterSpacing: 1.2 },
  setBarDashes: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  dashTap: { flex: 1, height: space[6], justifyContent: 'center' },
  dash: { height: 4, borderRadius: radius.pill },
  undoTip: { ...text.caption, textAlign: 'center' },
  undoBtn: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space[2], height: 62, paddingHorizontal: space[5], borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  undoText: { fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  navLabel: { fontSize: TYPE_SIZE.micro, ...FONT.medium },
  dashCurrent: { height: 6 },
  setBarAdd: { width: 22, height: 22, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  finishBtn: { height: 62, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  cardioLeft: { alignItems: 'center', gap: space[1], marginBottom: space[4] },
  finishText: { fontSize: TYPE_SIZE.heading, ...FONT.semibold },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  dot: { width: 9, height: 9, borderRadius: radiusStep.r4_5 },
  dotWarm: { opacity: 0.45 },
  dotCurrent: { width: 11, height: 11, borderRadius: radiusStep.r5_5 },
  calm: { flex: 1, justifyContent: 'center', paddingVertical: 24 },
  lastTime: { fontSize: TYPE_SIZE.small, ...FONT.medium, marginTop: 12 },
  complete: { alignItems: 'center', gap: 10, paddingVertical: 32 },
  completeCircle: { width: 76, height: 76, borderRadius: radiusStep.r38, alignItems: 'center', justifyContent: 'center' },
  completeText: { fontSize: TYPE_SIZE.title3, ...FONT.bold },
  completeSub: { fontSize: TYPE_SIZE.small, ...FONT.regular },
  rest: { alignItems: 'center', gap: 16, paddingVertical: 18 },
  restCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  restLabel: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.4 },
  restValue: { fontSize: TYPE_SIZE.huge, ...FONT.bold, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  restRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  restSide: { width: 64, alignItems: 'center', justifyContent: 'center' },
  restSkip: { marginTop: 4 },
  restBtnText: { fontSize: TYPE_SIZE.small, ...FONT.semibold },
  rail: { alignSelf: 'stretch', gap: 8, marginTop: 22 },
  railRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  railMark: { width: 24, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  railLetter: { fontSize: TYPE_SIZE.mini, ...FONT.semibold },
  railName: { flex: 1, fontSize: TYPE_SIZE.title3, lineHeight: 26 },
  railTarget: { fontSize: TYPE_SIZE.callout, ...FONT.semibold, fontVariant: ['tabular-nums'], marginTop: 3 },
  railMore: { fontSize: TYPE_SIZE.caption, ...FONT.medium, textAlign: 'center' },
  railHint: { fontSize: TYPE_SIZE.caption, ...FONT.regular, textAlign: 'center', marginTop: 4 },
  emomStation: { fontSize: TYPE_SIZE.timer, ...FONT.bold, letterSpacing: -0.8, textAlign: 'center' },
  emomTarget: { fontSize: TYPE_SIZE.headline, ...FONT.semibold, marginTop: -6 },
  emomNext: { fontSize: TYPE_SIZE.body, ...FONT.medium, textAlign: 'center' },
  emomBtn: { alignSelf: 'stretch', height: 58, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  bottom: { paddingHorizontal: 16, gap: 10 },
  // The extra bottom margin lifts the tiles toward the middle of the screen.
  tiles: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 34 },
  tileWrap: { flex: 1, gap: 8 },
  tile: { borderRadius: radiusStep.r34, borderCurve: 'continuous', borderWidth: 1.5, paddingVertical: 8, overflow: 'hidden' },
  tileHead: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'baseline', gap: 6, paddingHorizontal: 18 },
  tileLabel: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.2 },
  tileUnit: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 0.6 },
  applyPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, borderRadius: radius.pill },
  applyPillText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  upNext: { fontSize: TYPE_SIZE.footnote, ...FONT.medium, textAlign: 'center', paddingHorizontal: 8 },
  upNextLabel: { fontSize: TYPE_SIZE.micro, ...FONT.semibold, letterSpacing: 1.2 },
  logRow: { flexDirection: 'row', gap: 10 },
  logBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 62, borderRadius: radius.pill },
  logBtnText: { color: WHITE, fontSize: TYPE_SIZE.heading, ...FONT.bold, letterSpacing: -0.3 },
  navBar: { flexDirection: 'row', alignItems: 'center', height: NAV_H, paddingHorizontal: space[1], marginHorizontal: 16, marginTop: 14, borderRadius: radius.pill, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  navSlot: { width: NAV_SLOT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  navDivider: { width: StyleSheet.hairlineWidth, height: NAV_H / 2, marginHorizontal: space[1] },
  titleChevron: { fontSize: TYPE_SIZE.title, ...FONT.semibold },
  restNext: { flexDirection: 'row', alignItems: 'baseline', marginTop: 18, paddingVertical: 8, paddingHorizontal: 14 },
  restNextLabel: { fontSize: TYPE_SIZE.micro, ...FONT.semibold, letterSpacing: 1.2 },
  restNextValue: { fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  howToRoot: { flex: 1 },
  howToHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 12 },
  howToTitle: { flex: 1, fontSize: TYPE_SIZE.title1, ...FONT.bold, letterSpacing: -0.4 },
  howToClose: { width: 34, height: 34, borderRadius: radiusStep.r17, alignItems: 'center', justifyContent: 'center' },
  howToBody: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  howToMedia: { width: '100%', aspectRatio: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  howToMediaEmpty: { alignItems: 'center', justifyContent: 'center', gap: 10 },
  howToEmptyText: { fontSize: TYPE_SIZE.small, ...FONT.medium },
  howToMeta: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.2, marginTop: 6 },
  howToCue: { fontSize: TYPE_SIZE.callout, lineHeight: 23, ...FONT.regular },
  howToNotes: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], gap: space[3] },
  howToNote: { ...text.body },
});
