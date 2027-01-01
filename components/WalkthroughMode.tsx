import { FunFocus, FunRest, FunWheel, type FocusMember } from '@/components/fun/FunFocus';
import { useFunOn } from '@/services/funMode';
import { useSimpleMode } from '@/services/simpleMode';
import { lbUnit } from '@/services/dumbbells';
import { showsCardio } from '@/services/goalRules';
import { FUN } from '@/theme/fun';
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
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { runOnJS } from 'react-native-reanimated';
import ExerciseVideo from './ExerciseVideo';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed, useRestTimeRemaining } from '@/context/WorkoutTrackingContext';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import {
  CALORIES_VALUES,
  DISTANCE_VALUES_METERS,
  planSession,
  formatStepTarget,
  stepTargetParts,
  type SessionGroup,
  type SessionStep,
} from '@/services/workoutSession';
import { FONT, text, TYPE_SIZE } from '@/theme/type';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { useNativeUI } from '@/services/breakers';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { circle, iconSize, space, radiusStep, radius, TOUCH_MIN } from '@/theme/shape';
import { WHITE, white, black } from '@/theme/color';
import { askChoice, confirm } from '@/services/confirm';
import { sayWorkout } from '@/services/workoutVoice';
import ExerciseDetailDrawer from '@/components/drawers/ExerciseDetailDrawer';
import MovementScrubber from '@/components/MovementScrubber';
import DialFocus, { type DialFocusProps, type FocusPage, type StackRow } from '@/components/focus/DialFocus';
import { type DialFace } from '@/components/focus/SetDial';
import { stackWindow } from '@/services/dialFocus';
import { weightIsEach } from '@/services/dumbbells';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ─────────────────────────────────────────────────────────────────
// Walk-through mode — a guided, one-set-at-a-time view of a live workout.
//
//   top      Adjust · elapsed · List
//   middle   the name (a superset lists every name), the set line, and the dial:
//            drag it for the weight, the ring around it has a piece per set
//   below    reps (−/+ while resting: 15 seconds less or more rest)
//   bottom   a dot per movement you can drag along, then Stop · Log set · Swap
//
// The layout is components/focus (Phase 58); this file decides what it shows.
// Fun Mode and EMOM blocks (a minute clock) keep their own screens.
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
  /** The Back button: leave Focus for Home. The workout keeps going. */
  onHome: () => void;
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

export default function WalkthroughMode({ visible, workout, accent, onClose, onHome, onToggleSet, onSwap, onAdjust, adjustSheet, adjustedKey, suspended, onCancelWorkout, onFinishWorkout }: Props) {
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
  // A superset runs A then B, unless you tapped the other name to do it first.
  const [picked, setPicked] = useState<{ group: string; ex: string } | null>(null);
  const firstOpen = groupSteps.find(s => !s.done) ?? null;
  const target = (firstOpen && picked && picked.group === group?.key
    ? groupSteps.find(s => !s.done && s.exercise.id === picked.ex && s.round === firstOpen.round)
    : null) ?? firstOpen;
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

  // ── Editing the target set (Fun Mode's wheels) ────────────────────────
  const [pendingApply, setPendingApply] = useState<{ exId: string; setIdx: number; field: 'weight' | 'reps'; value: number } | null>(null);
  useEffect(() => {
    setPendingApply(null);
  }, [target?.key]);
  // While resting the next set shows as one quiet line; tapping it brings the boxes back.
  const [restEdit, setRestEdit] = useState(false);
  useEffect(() => { if (!restActive) setRestEdit(false); }, [restActive]);
  // Moving to another exercise goes back to the timer.
  useEffect(() => { setRestEdit(false); }, [group?.key]);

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

  // The dial's weight also moves the later sets that had the same weight, so straight sets
  // change together and a planned ramp keeps its heavier sets.
  const followers = useRef<{ key: string; sets: number[] } | null>(null);
  const [carried, setCarried] = useState(false);
  useEffect(() => { followers.current = null; setCarried(false); }, [target?.key, visible]);
  const editWeight = (value: number) => {
    if (!target) return;
    const id = target.exercise.id;
    if (!target.warmup) {
      if (followers.current?.key !== target.key) {
        followers.current = {
          key: target.key,
          sets: groupSteps.filter(s => s.exercise.id === id && !s.warmup && !s.done && s.setIndex > target.setIndex && s.weight === target.weight).map(s => s.setIndex),
        };
      }
      followers.current.sets.forEach(i => tracking.updateSetLog(id, i, 'weight', value));
      setCarried(followers.current.sets.length > 0);
    }
    tracking.updateSetLog(id, target.setIndex, 'weight', value);
  };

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
    tap(Haptics.ImpactFeedbackStyle.Medium);
    done.forEach(s => onToggleSet(s.exercise.id, s.setIndex, s.exercise));
    const at = groups.findIndex(g => g.key === done[0].group.key);
    if (at !== -1) setGroupIndex(at);
    setPicked({ group: done[0].group.key, ex: done[0].exercise.id });
  }, [clearAdvance, onToggleSet, groups]);

  const handleLog = useCallback(() => {
    if (!target) return;
    setLastLogged(target.key);
    setPicked(null);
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

  // ── The dial screen (everything but Fun Mode and EMOM) ────────────────
  // Fun Mode keeps its own buttons; everywhere else Focus has just Back and List.
  const plain = !(funOn && focusStep);
  /** Advanced mode's Back and View are icons alone, so they need a size of their own. */
  const iconsOnly = plain && !simple;
  const showDial = !emom && plain;
  /** One exercise as its page shows it. The ones either side of it look the same but can't be changed. */
  const pageOf = (at: number): FocusPage | null => {
    const g = groups[at];
    if (!g) return null;
    const live = at === index;
    const steps = live ? groupSteps : stepsOf(g);
    const goal = live ? target : steps.find(st => !st.done) ?? null;
    const shown = goal ?? steps[steps.length - 1];
    if (!shown) return null;
    const grouped = g.exercises.length > 1;
    const finished = !goal;
    const ex = shown.exercise;
    const resting = restActive && !(live && restEdit) && !!goal;
    const metric = shown.metric;
    const amounts = metric === 'hold' ? TIME_VALUES_SECONDS : metric === 'dist' ? DISTANCE_VALUES_METERS : metric === 'cals' ? CALORIES_VALUES : REPS_VALUES;
    const amountUnit = metric === 'hold' ? 'hold' : metric === 'cals' ? 'cal' : metric === 'dist' ? 'm' : shown.reps === 1 ? 'rep' : 'reps';
    const amount = metric === 'hold' ? formatClock(shown.reps) : String(shown.reps);
    const pounds = (ex.equipment ?? '').toLowerCase().includes('dumbbell') ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES;

    const face: DialFace = finished
      ? { kind: 'done', label: workoutDone ? 'Workout complete' : grouped ? 'All rounds done' : 'Exercise complete' }
      : resting
        ? { kind: 'rest', clock: formatClock(restRemaining) }
        : shown.showWeight
          ? { kind: 'value', text: String(shown.weight), unit: weightIsEach(ex) ? 'lb each' : 'lb' }
          : { kind: 'value', text: amount, unit: amountUnit };

    const editing = face.kind === 'value' ? goal : null;
    const amountStepper = editing
      ? { key: `${editing.key}:amount`, values: amounts, value: editing.reps, format: metric === 'hold' ? formatClock : undefined, onChange: (v: number) => tracking.updateSetLog(editing.exercise.id, editing.setIndex, 'reps', v) }
      : null;
    const stepper = editing?.showWeight
      ? { key: `${editing.key}:weight`, values: pounds, value: editing.weight, onChange: editWeight }
      : amountStepper;

    const roundCount = Math.max(0, ...steps.map(st => st.round + 1));
    const piece = (st: SessionStep & { done: boolean }) => ({ key: st.key, done: st.done, current: st.key === goal?.key });
    const units = grouped
      ? [
        ...steps.filter(st => st.warmup).map(st => [piece(st)]),
        ...Array.from({ length: roundCount }, (_, r) => steps.filter(st => st.round === r).map(piece)),
      ]
      : steps.map(st => [piece(st)]);

    const openHowTo = () => { tap(); setHowToVisible(true); };
    /** While resting, a tap on the coming set's numbers brings the dial back to change them. */
    const editNext = live && resting ? () => { tap(); setRestEdit(true); } : undefined;
    const round = goal ? goal.round : roundCount - 1;
    const stack: StackRow[] | null = grouped ? g.exercises.map((member, i) => {
      const mine = steps.filter(st => st.exercise.id === member.id);
      const here = mine.filter(st => st.round === round);
      const active = member.id === ex.id;
      const step = (active ? goal : null) ?? here.find(st => !st.done) ?? here[here.length - 1] ?? mine[mine.length - 1];
      const done = active ? finished : !!step && mine.some(st => st.key === step.key && st.done);
      const parts = step ? stepTargetParts(step) : { weight: null, amount: '' };
      return {
        key: `${member.id}:${i}`,
        mark: String.fromCharCode(65 + (i % 26)),
        name: member.name,
        ...parts,
        active,
        done,
        onPress: active ? openHowTo
          : !done && !finished ? () => { tap(); setPicked({ group: g.key, ex: member.id }); }
          : undefined,
        onEdit: active ? editNext : undefined,
      };
    }) : null;
    const [from, to] = stackWindow(stack?.length ?? 0, Math.max(0, stack?.findIndex(r => r.active) ?? 0));

    const lastSet = goal && !grouped && !goal.warmup ? tracking.getLastSetsForExercise(ex.name).find(st => st.done) : undefined;
    const sub = goal && resting
      ? { text: formatStepTarget(goal), strong: true, onPress: editNext }
      : goal && lastSet
        ? { text: `Last time \u00B7 ${formatStepTarget({ exercise: ex, weight: lastSet.weight, reps: lastSet.reps, showWeight: goal.showWeight, metric })}`, strong: false }
        : null;

    const note = !live ? null
      : restActive && restEdit && goal
        ? { text: `Resting ${formatClock(restRemaining)} \u00B7 back to timer`, onPress: () => { tap(); setRestEdit(false); } }
        : face.kind !== 'value' ? null
          : carried ? { text: `Also used for your later ${grouped ? 'rounds' : 'sets'}` }
            : undoTip ? { text: 'Tap a finished piece of the ring to undo it' }
              : null;

    return {
      key: g.key,
      index: at,
      title: ex.name,
      stack: stack ? stack.slice(from, to) : null,
      onTitle: openHowTo,
      sub,
      dial: { units, face, stepper, onUndoPiece: undoMember, timer: restActive && !(live && restEdit) ? { endsAt: tracking.restEndsAtRef.current, total: tracking.restTimeTotal } : null },
      note,
      reps: amountStepper && editing?.showWeight
        ? { ...amountStepper, text: metric === 'hold' ? `${amount} hold` : `${amount} ${amountUnit}` }
        : null,
      onAdjustRest: face.kind === 'rest' ? (d) => { tracking.adjustRestTimer(d); tap(); } : undefined,
      finishWith: workoutDone ? cardioLeft.map(c => `${c.name}, ${c.duration}`) : undefined,
    };
  };
  const dialProps = ((): DialFocusProps | null => {
    if (!showDial || !focusStep) return null;
    const resting = restActive && !restEdit && !!target;

    const goToOpen = () => {
      const open = (g: SessionGroup) => !isGroupDone(g);
      const after = groups.findIndex((g, i) => i > index && open(g));
      const to = after !== -1 ? after : groups.findIndex(open);
      if (to === -1) return;
      clearAdvance();
      setGroupIndex(to);
      tap();
    };
    const undoing = restActive || allDone;
    const lastDone = undoStep
      ?? [...groupSteps].reverse().find(st => st.done)
      ?? [...plan.allSteps].reverse().find(st => st.done)
      ?? null;
    const primary: DialFocusProps['primary'] = workoutDone
      ? (onFinishWorkout
        ? { label: 'Finish workout', icon: 'flag', testID: 'walkthrough-finish', onPress: () => { tap(Haptics.ImpactFeedbackStyle.Medium); onFinishWorkout(); } }
        : { label: 'Done', icon: 'check', testID: 'walkthrough-finish', onPress: onClose })
      : allDone
        ? { label: 'Next exercise', icon: 'arrow-right', testID: 'walkthrough-next', onPress: goToOpen }
        : resting
          ? { label: 'Skip rest', icon: 'skip-forward', testID: 'walkthrough-skip-rest', onPress: () => { tracking.cancelRestTimer(); tap(); } }
          : target
            ? { label: 'Log set', spoken: `Log set: ${formatStepTarget(target)}`, icon: 'check', testID: 'walkthrough-log-set', onPress: handleLog }
            : null;

    return {
      accent,
      pages: [index - 1, index, index + 1].map(pageOf).filter((page): page is FocusPage => page !== null),
      index,
      count: groups.length,
      onPage: (i) => { clearAdvance(); setGroupIndex(i); tap(); },
      titleRef: howtoRef,
      onStop: canEnd && !workoutDone ? endWorkout : undefined,
      onSwap: canSwap && !allDone ? swap : undefined,
      swapRef,
      simple,
      undoing,
      dots: { count: groups.length, index, done: groups.map(isGroupDone), onChange: scrubTo },
      // Only while resting or finished: otherwise the ring is where you undo.
      onUndo: undoing && lastDone ? () => undoSteps([lastDone]) : undefined,
      undoLabel: lastDone ? `Undo set: ${lastDone.exercise.name}, ${formatStepTarget(lastDone)}` : undefined,
      primary,
      primaryRef: logRef,
    };
  })();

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
        {/* ── Header: Back or Adjust, elapsed time, and View top right ── */}
        <View style={[styles.header, plain && styles.headerTall]}>
          {plain ? (
            <View style={styles.headerLeft}>
              {isGlassButtonAvailable ? (
                <GlassButton
                  title={simple ? 'Back' : undefined}
                  symbol="chevron.left"
                  kind="secondary"
                  size="medium"
                  diameter={simple ? undefined : TOUCH_MIN}
                  style={simple ? styles.tall : undefined}
                  onPress={() => { tap(); onHome(); }}
                  testID="walkthrough-back"
                  accessibilityLabel="Back to Home"
                />
              ) : (
                <TouchableOpacity
                  onPress={() => { tap(); onHome(); }}
                  style={[simple ? [styles.listBtn, styles.tall] : styles.iconBtn, { backgroundColor: colors.card }]}
                  activeOpacity={0.7}
                  testID="walkthrough-back"
                  accessibilityRole="button"
                  accessibilityLabel="Back to Home"
                >
                  <PlatformIcon name="chevron-left" size={simple ? 15 : iconSize.md} color={colors.textSecondary} />
                  {simple ? <Text style={[styles.listBtnText, { color: colors.textSecondary }]}>Back</Text> : null}
                </TouchableOpacity>
              )}
            </View>
          ) : onAdjust && !workoutDone ? (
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
          {/* Elapsed, no pill around it. */}
          <ElapsedClock color={colors.textSecondary} />
          <View ref={closeRef} collapsable={false} style={plain ? styles.headerRight : undefined}>
          {isGlassButtonAvailable ? (
            <GlassButton
              title={iconsOnly ? undefined : 'View'}
              symbol="checklist"
              kind="secondary"
              size={plain ? 'medium' : 'small'}
              diameter={iconsOnly ? TOUCH_MIN : undefined}
              style={plain && !iconsOnly ? styles.tall : undefined}
              onPress={onClose}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            />
          ) : (
            <TouchableOpacity
              onPress={onClose}
              style={[iconsOnly ? styles.iconBtn : [styles.listBtn, plain && styles.tall], { backgroundColor: colors.card }]}
              activeOpacity={0.7}
              testID="walkthrough-close"
              accessibilityLabel="Back to list"
            >
              <PlatformIcon name="list-checks" size={iconsOnly ? iconSize.md : 15} color={colors.textSecondary} />
              {!iconsOnly ? <Text style={[styles.listBtnText, { color: colors.textSecondary }]}>View</Text> : null}
            </TouchableOpacity>
          )}
          </View>
        </View>

        {dialProps ? <DialFocus {...dialProps} /> : (<>
        {/* ── Fun Mode, or the EMOM clock ── */}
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
        })() : (
          <ScrollView style={styles.flex} contentContainerStyle={styles.emomScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.block}>
              <Text style={[styles.groupLabel, { color: accent }]}>EMOM</Text>
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {`${workout.metconTimeCap ?? group.exercises.length} min EMOM`}
                </Text>
              </View>
            </View>
            <EmomPanel
              workout={workout}
              group={group}
              steps={groupSteps}
              accent={accent}
              visible={visible}
              onFinished={() => { if (!isLast) setGroupIndex(i => i + 1); }}
            />
          </ScrollView>
        )}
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
              {simple && !plain ? <Text style={[styles.navLabel, { color: colors.textSecondary }]}>End</Text> : null}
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
              {simple && !plain ? <Text style={[styles.navLabel, { color: colors.textSecondary }]}>Swap</Text> : null}
            </TouchableOpacity>
          ) : <View style={styles.navSlot} />}
        </View>
        </>)}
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
  // Back and View are full-size to tap, so the row starts higher and the clock stays put.
  headerTall: { paddingTop: 0 },
  headerLeft: { flex: 1, alignItems: 'flex-start' },
  headerRight: { flex: 1, alignItems: 'flex-end' },
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: radius.pill },
  tall: { height: TOUCH_MIN },
  iconBtn: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center' },
  listBtnText: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold },
  clockValue: { fontSize: TYPE_SIZE.body, ...FONT.semibold, fontVariant: ['tabular-nums'], letterSpacing: 0.2 },
  block: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14 },
  emomScroll: { paddingHorizontal: 22, paddingTop: 30, paddingBottom: 12, alignItems: 'center', flexGrow: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'stretch', paddingHorizontal: 6 },
  groupLabel: { fontSize: TYPE_SIZE.mini, ...FONT.bold, letterSpacing: 1.6, marginBottom: 6 },
  title: { flexShrink: 1, fontSize: TYPE_SIZE.largeTitle, lineHeight: 40, ...FONT.bold, letterSpacing: -0.8, textAlign: 'center' },
  undoBtn: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space[2], height: 62, paddingHorizontal: space[5], borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  undoText: { fontSize: TYPE_SIZE.callout, ...FONT.semibold },
  navLabel: { fontSize: TYPE_SIZE.micro, ...FONT.medium },
  finishBtn: { height: 62, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  cardioLeft: { alignItems: 'center', gap: space[1], marginBottom: space[4] },
  finishText: { fontSize: TYPE_SIZE.heading, ...FONT.semibold },
  complete: { alignItems: 'center', gap: 10, paddingVertical: 32 },
  completeCircle: { width: 76, height: 76, borderRadius: radiusStep.r38, alignItems: 'center', justifyContent: 'center' },
  completeText: { fontSize: TYPE_SIZE.title3, ...FONT.bold },
  rest: { alignItems: 'center', gap: 16, paddingVertical: 18 },
  restCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  restLabel: { fontSize: TYPE_SIZE.mini, ...FONT.semibold, letterSpacing: 1.4 },
  restValue: { fontSize: TYPE_SIZE.huge, ...FONT.bold, fontVariant: ['tabular-nums'], letterSpacing: -1 },
  emomStation: { fontSize: TYPE_SIZE.timer, ...FONT.bold, letterSpacing: -0.8, textAlign: 'center' },
  emomTarget: { fontSize: TYPE_SIZE.headline, ...FONT.semibold, marginTop: -6 },
  emomNext: { fontSize: TYPE_SIZE.body, ...FONT.medium, textAlign: 'center' },
  emomBtn: { alignSelf: 'stretch', height: 58, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  bottom: { paddingHorizontal: 16, gap: 10 },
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
