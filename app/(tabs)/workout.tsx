import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, withRepeat, withSequence, cancelAnimation, runOnJS } from 'react-native-reanimated';
import ExpandingPanel from '@/components/ExpandingPanel';
import * as Haptics from 'expo-haptics';

import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Alert,
  ActionSheetIOS,
  LayoutAnimation,
  Platform,
  UIManager,
  Modal,
  RefreshControl,
  useWindowDimensions,
  Animated as RNAnimated,
  PanResponder,
  InteractionManager,
  TextInput,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { useZealTheme, useAppContext, type ExercisePreference } from '@/context/AppContext';
import { resolvePushPullLegs, isAutoPPL } from '@/utils/training';
import { useAffinityStore } from '@/services/exerciseAffinity';
import { feelFactor, roundLoad } from '@/services/loadSuggestion';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking, useWorkoutElapsed, type ExerciseLog } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, getContrastTextColor } from '@/constants/colors';
import {
  generateWorkoutFromSavedExercises,
  workoutExercisesFromSavedRefs,
  generateWorkout,
  calculateRest,
  buildWarmupCooldownRecovery,
  type GeneratedWorkout,
  type WorkoutExercise,
  type SeventyFiveHardSession,
} from '@/services/workoutEngine';
import type { MovementType } from '@/mocks/exerciseDatabase';
import { generateWorkoutAsync } from '@/services/aiWorkoutGenerator';
import { generateCoreFinisherFromEngine } from '@/services/workoutEngine';
import { buildCreativeWorkoutTitle } from '@/services/workoutTitle';
import { buildTrainingLog, buildFeedbackData } from '@/services/feedbackProjection';
import { maybeAdaptiveDeload } from '@/services/adaptivePlanOverride';
import ModifyWorkoutDrawer from '@/components/drawers/ModifyWorkoutDrawer';
import AddToWorkoutSheet, { type AddMode } from '@/components/AddToWorkoutSheet';
import SwipeableExerciseRow from '@/components/SwipeableExerciseRow';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { GlassButton, isGlassButtonAvailable } from '@/modules/zeal-native-sheet/src';
import LoggedTodayRows from '@/components/LoggedTodayRows';
import RestEditorSheet, { formatRest } from '@/components/RestEditorSheet';
import SwipeableSetRow from '@/components/SwipeableSetRow';
import ExerciseDetailDrawer from '@/components/drawers/ExerciseDetailDrawer';
import AthleteProfileDrawer from '@/components/drawers/AthleteProfileDrawer';
import AboutMeDrawer from '@/components/drawers/AboutMeDrawer';
import InsightsDrawer from '@/components/drawers/InsightsDrawer';
import SettingsDrawer from '@/components/drawers/SettingsDrawer';
import ColorThemeDrawer from '@/components/drawers/ColorThemeDrawer';
import EquipmentDrawer from '@/components/drawers/EquipmentDrawer';
import AmbientGlow from '@/components/AmbientGlow';
import ZealBackground from '@/components/ZealBackground';
import WorkoutTimerCard from '@/components/WorkoutTimerCard';
import PartnerSetLine from '@/components/PartnerSetLine';
import PartnerRestPill from '@/components/PartnerRestPill';
import { useActivePartner, usePartnerSession, usePartnerStore } from '@/services/partners';
import WalkthroughMode from '@/components/WalkthroughMode';
import { getExerciseTrackingType, type ExerciseTrackingType } from '@/services/exerciseTracking';
import { restAfterSet, nextPlannedSession as nextPlannedSessionFor } from '@/services/workoutSession';
import FrostReveal from '@/components/train/FrostReveal';
import PostWorkoutSheet from '@/components/drawers/PostWorkoutSheet';
import HealthImportBanner from '@/components/HealthImportBanner';
import HealthImportSheet from '@/components/HealthImportSheet';
import WorkoutLogDetail from '@/components/WorkoutLogDetail';
import FullCalendarModal from '@/components/FullCalendarModal';
import ExerciseCatalogDrawer from '@/components/drawers/ExerciseCatalogDrawer';
import HelpFaqDrawer from '@/components/drawers/HelpFaqDrawer';
import WheelPicker from '@/components/WheelPicker';
import WheelGuideModal from '@/components/WheelGuideModal';
import StartAnotherWorkoutSheet from '@/components/StartAnotherWorkoutSheet';
import { PlatformIcon } from '@/components/PlatformIcon';
import TabHeader from '@/components/TabHeader';
import Chip from '@/components/Chip';
import Button from '@/components/Button';
import ModeToggleIcons from '@/components/train/ModeToggleIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import GlassCard from '@/components/GlassCard';
import { SWIFT_REANIMATED_SPRING } from '@/constants/animation';
import { useTourTarget, useAppTour } from '@/context/AppTourContext';
import { FONT } from '@/constants/typography';

const WEIGHT_TIP_KEY = '@zeal_weight_chip_tip_seen_v1';
/** Date (YYYY-MM-DD) the rest-day workout was revealed; it stays revealed for that day. */
const REST_REVEAL_KEY = '@zeal_rest_reveal_v1';
const ZEAL_ORANGE = BRAND_ORANGE;


const SPRING_BTN = { damping: 15, stiffness: 400, mass: 0.5 } as const;
const CHIP_H = 44;
const PICKER_H = 132;
const CHIP_SPRING = { damping: 22, stiffness: 280, mass: 0.8 } as const;

import { PRO_STYLES_SET, showProGate } from '@/services/proGate';
import { PHASE_COLORS, PHASE_DISPLAY_NAMES } from '@/services/planConstants';
import type { PlanPhase } from '@/services/planConstants';
import { BRAND_ORANGE, SEMANTIC } from '@/theme';

const WEIGHT_VALUES = Array.from({ length: 201 }, (_, i) => i * 5);
const DUMBBELL_WEIGHT_VALUES = Array.from({ length: 401 }, (_, i) => i * 2.5);
const REPS_VALUES = Array.from({ length: 50 }, (_, i) => i + 1);

const DISTANCE_VALUES_METERS = Array.from({ length: 201 }, (_, i) => i * 10); // 0..2000m
const CALORIES_VALUES = Array.from({ length: 151 }, (_, i) => i); // 0..150 cal
const TIME_VALUES_SECONDS = Array.from({ length: 121 }, (_, i) => i * 5); // 0..600s

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PRESET_DURATIONS = [30, 45, 60, 75, 90] as const;

function TabContentSpring({ children }: { children: React.ReactNode }) {
  const anim = useRef(new RNAnimated.Value(0)).current;
  useEffect(() => {
    RNAnimated.spring(anim, {
      toValue: 1,
      tension: 120,
      friction: 14,
      useNativeDriver: true,
    }).start();
  }, []);
  return (
    <RNAnimated.View style={{
      opacity: anim,
      transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
    }}>
      {children}
    </RNAnimated.View>
  );
}
// resolvePushPullLegs lives in utils/training.ts — imported below.

function snapToPreset(d: number): number {
  return (PRESET_DURATIONS as readonly number[]).reduce((prev, curr) =>
    Math.abs(curr - d) < Math.abs(prev - d) ? curr : prev
  );
}

/** Convert rest strings like "1m 30s", "2m", "60s" → plain seconds "90s", "120s", "60s" */
function formatRestPlain(rest: string | undefined): string {
  if (!rest || rest.toLowerCase() === 'none') return '';
  const secOnly = rest.match(/^(\d+)\s*s$/i);
  if (secOnly) return `${secOnly[1]}s`;
  let totalSecs = 0;
  const minPart = rest.match(/(\d+)\s*m/i);
  const secPart = rest.match(/(\d+)\s*s/i);
  if (minPart) totalSecs += parseInt(minPart[1], 10) * 60;
  if (secPart) totalSecs += parseInt(secPart[1], 10);
  return totalSecs > 0 ? `${totalSecs}s` : rest;
}

function formatDate(): string {
  const today = new Date();
  return today.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}


/** Returns a suffix like " /side" or " alt" based on execution_logic, or empty string for bilateral. */
function getExecutionSuffix(ex: WorkoutExercise): string {
  const logic = (ex as any).executionLogic as string | undefined;
  if (logic === 'per_side') return ' /side';
  if (logic === 'alternating') return ' alt';
  return '';
}

function parseNumberPrefix(raw: string): number | null {
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Math.round(Number(m[1]));
}

const TopBarElapsedTimer = React.memo(function TopBarElapsedTimer({ elapsed, isPaused }: { elapsed: number; isPaused: boolean }) {
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  const label = isPaused ? 'PAUSED' : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return (
    <Text style={{ fontSize: isPaused ? 13 : 22, ...(isPaused ? FONT.semibold : { fontFamily: 'Outfit_800ExtraBold' }), letterSpacing: isPaused ? 2 : -1.2, color: isPaused ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.72)' }}>
      {label}
    </Text>
  );
});

type SetCheckmarkCircleProps = {
  done: boolean;
  accent: string;
  borderColor: string;
  onPress: () => void;
  isNextUp?: boolean;
};
function SetCheckmarkCircle({ done, accent, borderColor, onPress, isNextUp }: SetCheckmarkCircleProps) {
  const scale = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    if (done) {
      cancelAnimation(scale);
      scale.value = 0.5;
      scale.value = withSpring(1, SWIFT_REANIMATED_SPRING);
    } else {
      cancelAnimation(scale);
      scale.value = 0;
    }
  }, [done]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <TouchableOpacity
      onPress={() => {
        // A light tap when a set is checked off (not when it's un-checked).
        if (!done && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      activeOpacity={0.8}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', width: 76, height: 48, gap: 2 }}
    >
      {isNextUp && !done ? (
        <Text style={{ fontSize: 12, ...FONT.semibold, color: accent, letterSpacing: 0.2, marginRight: 2 }}>Log</Text>
      ) : (
        <View style={{ width: 1 }} />
      )}
      {/* Quiet column: finished sets are solid accent discs, the live set is an accent
          ring with a soft wash and an accent check, and the rest are faint hairline rings. */}
      {(() => {
        const live = isNextUp && !done;
        return (
          <View style={{
            width: 32, height: 32, borderRadius: 16,
            borderWidth: done ? 0 : live ? 2 : 1.5,
            borderColor: live ? accent : borderColor,
            // Finished sets are muted (the row's text is already dimmed); the live set stays bright.
            opacity: done ? 0.4 : live ? 1 : 0.55,
            backgroundColor: done ? accent : live ? `${accent}26` : 'transparent',
            alignItems: 'center', justifyContent: 'center',
          }}>
            {live ? (
              <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} />
            ) : (
              <Animated.View style={iconStyle}>
                <PlatformIcon name="check" size={18} color="#fff" strokeWidth={3} />
              </Animated.View>
            )}
          </View>
        );
      })()}
    </TouchableOpacity>
  );
}

type SetRowPressableProps = {
  done: boolean;
  flashColor: string;
  onPress: () => void;
  style?: any;
  children: React.ReactNode;
};
function SetRowPressable({ done, flashColor, onPress, style, children }: SetRowPressableProps) {
  const flashOpacity = useSharedValue(0);
  const prevDoneRef = useRef(done); // init to current value so mount doesn't flash
  useEffect(() => {
    if (done && !prevDoneRef.current) {
      cancelAnimation(flashOpacity);
      flashOpacity.value = 0.12;
      flashOpacity.value = withTiming(0, { duration: 300 });
    }
    prevDoneRef.current = done;
  }, [done]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flashOpacity.value }));
  return (
    <Pressable onPress={onPress} style={style}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: flashColor }, flashStyle]} pointerEvents="none" />
      {children}
    </Pressable>
  );
}

function SetDot({ done, isCurrent, accent, borderColor }: { done: boolean; isCurrent: boolean; accent: string; borderColor: string }) {
  const scale = useSharedValue(done ? 1 : 1);
  const pulseOpacity = useSharedValue(isCurrent ? 0.4 : done ? 1 : 1);
  const prevDoneRef = useRef(done);

  useEffect(() => {
    if (done && !prevDoneRef.current) {
      scale.value = 0;
      scale.value = withSpring(1, SWIFT_REANIMATED_SPRING);
    }
    prevDoneRef.current = done;
  }, [done]);

  useEffect(() => {
    if (isCurrent) {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.7, { duration: 750 }),
          withTiming(0.4, { duration: 750 }),
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = withTiming(done ? 1 : 0.25, { duration: 200 });
    }
  }, [isCurrent, done]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: isCurrent ? pulseOpacity.value : done ? 1 : 0.25,
  }));

  const bg = done || isCurrent ? accent : borderColor;
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: bg }, animStyle]} />;
}

function SetProgressDots({ setsData, accent, borderColor }: { setsData: Array<{ done: boolean }>; accent: string; borderColor: string }) {
  const done = setsData.filter(s => s.done).length;
  const total = setsData.length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontSize: 12, ...FONT.semibold, color: 'rgba(128,128,128,0.8)', minWidth: 24 }}>
        {done}/{total}
      </Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {setsData.map((set, i) => (
          <SetDot key={i} done={set.done} isCurrent={i === done} accent={accent} borderColor={borderColor} />
        ))}
      </View>
    </View>
  );
}

// --- Superset auto-advance helpers ---
const ADVANCE_GROUP_TYPES = new Set<string>(['superset']);

function getNextGroupExercise(
  workout: import('@/services/workoutEngine').GeneratedWorkout,
  currentExId: string,
  groupId: string,
  completedIds: Set<string>
): import('@/services/workoutEngine').WorkoutExercise | null {
  const group = workout.workout.filter(ex => ex.groupId === groupId);
  const currentIdx = group.findIndex(ex => ex.id === currentExId);
  for (let i = currentIdx + 1; i < group.length; i++) {
    if (!completedIds.has(group[i].id)) return group[i];
  }
  return null;
}

function getFirstRemainingGroupExercise(
  workout: import('@/services/workoutEngine').GeneratedWorkout,
  groupId: string,
  exerciseLogs: Record<string, ExerciseLog>
): import('@/services/workoutEngine').WorkoutExercise | null {
  const group = workout.workout.filter(ex => ex.groupId === groupId);
  return group.find(ex => !exerciseLogs[ex.id]?.completed) ?? null;
}
// --- end superset helpers ---

function getRowTranslateAnim(exId: string, map: Map<string, RNAnimated.Value>): RNAnimated.Value {
  if (!map.has(exId)) map.set(exId, new RNAnimated.Value(0));
  return map.get(exId)!;
}

function constrainInsertIdx(
  rawIdx: number,
  allEx: WorkoutExercise[],
  movingIds: string[]
): number {
  const movingEx = allEx.find(e => movingIds.includes(e.id));
  const movingGroupId = movingEx?.groupId ?? null;
  const isGroupMove = movingIds.length > 1;

  // A single member may be dragged anywhere: out of its superset (leaving it)
  // or into another one (joining it). handleDropToIndex resolves membership.
  if (!isGroupMove && movingGroupId) return rawIdx;

  // Full group move — skip positions inside other groups. A single
  // standalone exercise MAY land inside a group: releasing there opens the
  // "which movement should it replace?" prompt in handleDropToIndex.
  if (isGroupMove && rawIdx > 0 && rawIdx < allEx.length) {
    const atEx = allEx[rawIdx];
    const prevEx = allEx[rawIdx - 1];
    if (
      atEx.groupId &&
      prevEx.groupId === atEx.groupId &&
      !movingIds.includes(atEx.id) &&
      !movingIds.includes(prevEx.id)
    ) {
      const gid = atEx.groupId;
      const gIndices = allEx
        .map((e, i) => (e.groupId === gid && !movingIds.includes(e.id) ? i : -1))
        .filter(i => i >= 0);
      const gFirst = gIndices[0];
      const gLast = gIndices[gIndices.length - 1];
      return (rawIdx - gFirst) <= (gLast + 1 - rawIdx) ? gFirst : gLast + 1;
    }
  }

  return rawIdx;
}

function parseSecondsFromRepsLabel(reps: string): number {
  const v = parseNumberPrefix(reps);
  if (v == null) return 30;
  const lower = reps.toLowerCase();
  if (lower.includes('min')) return Math.max(5, v * 60);
  return Math.max(5, v);
}

function getBreathCue(name: string): string {
  const l = name.toLowerCase();
  if (l.includes('roll') || l.includes('curl')) return 'Exhale on the curl, inhale to return';
  if (l.includes('plank')) return 'Maintain steady breath, engage core on exhale';
  if (l.includes('bridge')) return 'Inhale to prepare, exhale to lift';
  if (l.includes('leg') || l.includes('kick')) return 'Exhale on the lift, inhale to lower';
  if (l.includes('twist') || l.includes('rotation')) return 'Exhale as you rotate, inhale to center';
  if (l.includes('stretch') || l.includes('extend')) return 'Inhale to lengthen, exhale to deepen';
  if (l.includes('squat') || l.includes('lunge')) return 'Inhale down, exhale to rise';
  if (l.includes('push') || l.includes('press')) return 'Exhale on the push, inhale on the return';
  if (l.includes('dead') || l.includes('pull')) return 'Brace core, exhale at the top';
  return 'Maintain controlled breathing throughout';
}

function getMobilityPhase(idx: number, total: number): string | null {
  if (total <= 0) return null;
  const t = total / 3;
  if (idx === 0) return 'JOINT PREP';
  if (idx === Math.floor(t)) return 'DYNAMIC FLOW';
  if (idx === Math.floor(t * 2)) return 'END RANGE CONTROL';
  return null;
}

function getPilatesPhase(idx: number, total: number): string | null {
  if (total <= 0) return null;
  const q = total / 4;
  if (idx === 0) return 'ACTIVATION';
  if (idx === Math.floor(q)) return 'CORE SERIES';
  if (idx === Math.floor(q * 2)) return 'HIP SERIES';
  if (idx === Math.floor(q * 3) && Math.floor(q * 3) !== 0) return 'FULL BODY';
  return null;
}

function getInfoContent(label: string): { title: string; body: string } {
  const l = label.toUpperCase();
  if (l.includes('AMRAP')) return {
    title: 'AMRAP',
    body: 'As Many Rounds/Reps As Possible. Complete the movements back-to-back for the full time cap without stopping. Track your rounds — try to beat it next time.',
  };
  if (l.includes('EMOM')) return {
    title: 'EMOM',
    body: 'Every Minute On the Minute. Start each movement at the top of the minute and rest for whatever time remains. The faster you move, the more rest you earn.',
  };
  if (l.includes('FOR TIME')) return {
    title: 'For Time',
    body: 'Complete the prescribed work as fast as possible. Move with intensity but maintain safe form. Your finishing time is your score — chase it.',
  };
  if (l.includes('CHIPPER')) return {
    title: 'Chipper',
    body: 'Work through a long list of movements one at a time, "chipping away" at the reps. You only do each movement once — pace yourself for the full effort.',
  };
  if (l.includes('LADDER')) return {
    title: 'Ladder',
    body: 'Work through a sequence of ascending or descending rep counts across movements. In an ascending ladder the reps increase each round; descending starts high and drops. Pace your transitions — the total volume adds up fast.',
  };
  if (l.includes('WOD')) return {
    title: 'WOD — Workout of the Day',
    body: 'The signature CrossFit conditioning block. Performed after the strength segment, the WOD is where intensity peaks. Push hard, move efficiently, and record your score.',
  };
  if (l.includes('CROSSFIT')) return {
    title: 'CrossFit WOD',
    body: 'A two-part session: strength first, then a timed metcon. The strength block builds capacity, the WOD tests it. Approach each part with its own strategy.',
  };
  if (l === 'STRENGTH' || l.includes('STRENGTH BLOCK')) return {
    title: 'Strength Block',
    body: 'The foundational strength segment. Focus on heavy, controlled lifts with full rest between sets. Quality of movement matters more than speed here.',
  };
  if (l.includes('SUPERSET')) return {
    title: 'Superset',
    body: 'Two exercises performed back-to-back with no rest between them. Rest only after both are complete. Supersets increase volume and metabolic stress efficiently.',
  };
  if (l.includes('CIRCUIT')) return {
    title: 'Circuit',
    body: 'Move through all exercises in sequence with minimal rest between movements. Rest only after completing the full round. Great for conditioning and time efficiency.',
  };
  if (l.includes('ROUNDS')) return {
    title: 'Rounds',
    body: 'Complete each exercise block for the prescribed number of rounds. Rest between rounds as noted. Focus on consistent effort and form across all rounds.',
  };
  if (l.includes('RUN')) return {
    title: 'Run Segment',
    body: 'A mandatory running segment between Hyrox stations. Maintain a sustainable pace — you have more stations ahead. Most athletes target 5:00–6:00/km pace between efforts.',
  };
  if (l.includes('WARM')) return {
    title: 'Warm-Up',
    body: 'Prepares your joints, muscles, and nervous system for the work ahead. Never skip it — a proper warm-up improves performance and significantly reduces injury risk.',
  };
  if (l.includes('COOL')) return {
    title: 'Cool-Down',
    body: 'Gradually lowers your heart rate and begins the recovery process. Holds and light movement here accelerate muscle repair and reduce next-day soreness.',
  };
  if (l.includes('RECOVERY')) return {
    title: 'Recovery Protocol',
    body: "Evidence-based recovery recommendations to maximize adaptation from today's session. Follow these in the hours after your workout for best results.",
  };
  if (l.includes('CARDIO')) return {
    title: 'Cardio Block',
    body: 'An additional cardio component to complement your strength work. Focus on the prescribed intensity zone — not too easy, not all-out. Keep RPE consistent.',
  };
  if (l.includes('CORE FINISHER')) return {
    title: 'Core Finisher',
    body: "An AI-generated core and ab circuit added at the end of your workout. These exercises are designed to challenge your midsection after the main session. They don't count toward your main workout time — they're a bonus add-on for extra core development.",
  };
  if (l.includes('HIIT') || l.includes('HIIT SESSION')) return {
    title: 'HIIT Session',
    body: 'High-Intensity Interval Training. Alternate between maximal effort work intervals and brief rest. The goal is to push hard during work and recover just enough to repeat.',
  };
  if (l.includes('HYROX')) return {
    title: 'Hyrox Race Format',
    body: 'Alternating 1km runs and functional fitness stations, modeled on the official HYROX race format. Pace the runs — the stations demand power and endurance.',
  };
  if (l.includes('JOINT PREP')) return {
    title: 'Joint Prep',
    body: 'Mobilize key joints through their full range of motion before loading them. Especially important for hips, shoulders, and ankles before any strength or mobility work.',
  };
  if (l.includes('DYNAMIC FLOW')) return {
    title: 'Dynamic Flow',
    body: 'Controlled movement through ranges of motion with tempo. This phase builds coordination between mobility and strength, preparing end ranges for the work ahead.',
  };
  if (l.includes('END RANGE')) return {
    title: 'End Range Control',
    body: 'Training stability and strength at the limits of your flexibility. This is where injury prevention happens — control every position you can reach.',
  };
  if (l.includes('ACTIVATION')) return {
    title: 'Activation',
    body: 'Wake up the deep stabilizers and postural muscles before the main work. Focus on feeling the right muscles engage before loading or moving into bigger patterns.',
  };
  if (l.includes('CORE SERIES')) return {
    title: 'Core Series',
    body: 'The central block of Pilates practice. Breathe intentionally through every rep — exhale on exertion, inhale to prepare. Quality of contraction over speed.',
  };
  if (l.includes('HIP SERIES')) return {
    title: 'Hip Series',
    body: 'Targets hip stability, glute activation, and pelvic control. These movements carry over directly to running, lifting, and daily movement quality.',
  };
  if (l.includes('FULL BODY')) return {
    title: 'Full Body',
    body: 'Integrates everything — core, hips, spine, and limbs working together. Focus on coordination and breath as you connect the movement patterns from the session.',
  };
  if (l.includes('MAIN BLOCK')) return {
    title: 'Main Block',
    body: 'The primary training stimulus of this session. Follow the prescribed pace, RPE, or intervals as written. This is where today\'s fitness gains are earned.',
  };
  if (l.includes('MOBILITY FLOW')) return {
    title: 'Mobility Flow',
    body: 'A structured sequence of mobility work targeting joint prep, dynamic movement, and end range control. Move with intention — feel each position before progressing.',
  };
  if (l.includes('PILATES')) return {
    title: 'Pilates Sequence',
    body: 'A continuous flow of controlled movements emphasizing core stability, breath, and body awareness. Each movement builds on the last — there are no breaks, only transitions.',
  };
  return {
    title: label,
    body: 'This section is part of your structured workout. Follow the prescribed reps, rest, and intensity. Quality movement and consistent effort are always the goal.',
  };
}

function generateItemDetail(name: string, type: 'warmup' | 'cooldown' | 'recovery'): { setup: string; steps: string[] } {
  const l = name.toLowerCase();

  if (type === 'warmup') {
    if (l.includes('high knee')) return {
      setup: 'Stand tall with feet hip-width apart, core lightly braced.',
      steps: ['Drive your right knee up toward your chest while pushing off your left foot.', 'Quickly alternate legs in a running-in-place motion.', 'Pump your arms in sync — opposite arm to opposite knee.', 'Land softly on the balls of your feet to reduce impact.', 'Maintain an upright torso; keep shoulders relaxed throughout.'],
    };
    if (l.includes('arm circle') || l.includes('shoulder circle')) return {
      setup: 'Stand with feet shoulder-width apart, arms fully extended to your sides at shoulder height.',
      steps: ['Begin making small circles forward with both arms simultaneously.', 'Gradually increase the diameter of the circles over 10 reps.', 'Reverse direction after 10 large circles — backward for another 10.', 'Keep your shoulders down and away from your ears throughout.', 'Feel the shoulder joint warming through its full range of motion.'],
    };
    if (l.includes('hip circle') || l.includes('hip rotation')) return {
      setup: 'Stand with feet shoulder-width apart, hands on hips, knees slightly soft.',
      steps: ['Begin rotating your hips in a large, controlled circle clockwise.', 'Move through the full range — forward, side, back, other side.', 'Keep your upper body relatively still; isolate the hip movement.', 'Complete 10 rotations, then reverse counterclockwise for 10 more.', 'Gradually increase range with each rotation as the joint loosens.'],
    };
    if (l.includes('butt kick')) return {
      setup: 'Stand tall with feet hip-width apart, arms relaxed at your sides.',
      steps: ['Begin jogging in place, actively kicking your heels toward your glutes.', 'Alternate legs rapidly, keeping the motion controlled.', 'Keep your torso upright and core lightly engaged.', 'Let your arms swing naturally in rhythm with your legs.', 'Focus on the hamstring contraction as each heel comes up.'],
    };
    if (l.includes('leg swing')) return {
      setup: 'Stand beside a wall or support, holding lightly with one hand for balance.',
      steps: ['Swing your outer leg forward and back like a pendulum.', 'Start with a small range and gradually increase the arc.', 'Keep the motion controlled — don\'t force range with momentum.', 'Perform 10–12 swings per side in the sagittal (forward-back) plane.', 'Optionally add lateral swings for hip abductor prep.'],
    };
    if (l.includes('jumping jack') || l.includes('jump')) return {
      setup: 'Stand with feet together, arms relaxed at your sides.',
      steps: ['Jump your feet out to shoulder-width while raising your arms overhead.', 'Immediately reverse — feet together, arms return to sides.', 'Land softly with knees slightly bent to absorb impact.', 'Maintain a steady rhythm; coordinate arms and legs together.', 'Keep your core lightly braced to protect the lower back.'],
    };
    if (l.includes('inchworm')) return {
      setup: 'Stand tall with feet hip-width apart, arms at your sides.',
      steps: ['Hinge at the hips and place hands on the floor in front of your feet.', 'Walk your hands out in small steps until you\'re in a high plank.', 'Hold the plank for 1–2 seconds, then walk hands back to your feet.', 'Stand tall, squeezing glutes at the top.', 'Keep legs as straight as possible throughout the movement.'],
    };
    if (l.includes('lunge') || l.includes('world greatest')) return {
      setup: 'Begin standing tall. You\'ll need space to step forward.',
      steps: ['Step into a deep forward lunge with your right leg.', 'Place both hands on the floor inside your right foot.', 'Rotate your right arm up toward the ceiling, opening the chest.', 'Hold briefly, then return the hand to the floor and step back.', 'Alternate sides for the prescribed reps — this is full-body prep.'],
    };
    return {
      setup: 'Find an open space. Stand tall with feet hip-width apart, shoulders relaxed.',
      steps: ['Begin the movement slowly — allow joints to lubricate and muscles to warm.', 'Focus on controlled range of motion; don\'t force any position.', 'Breathe steadily — exhale on the exertion portion.', 'Gradually increase your range of motion over the first few reps.', 'Complete all prescribed reps before moving to the next exercise.'],
    };
  }

  if (type === 'cooldown') {
    if (l.includes('quad')) return {
      setup: 'Stand near a wall for balance. Shift your weight to one leg.',
      steps: ['Bend the non-standing knee, bringing your heel toward your glutes.', 'Grasp the ankle with the same-side hand.', 'Keep knees together and stand tall — don\'t lean forward.', 'Feel the stretch along the front of the thigh (quadricep).', 'Hold 30–45 seconds, then switch legs. Breathe slowly throughout.'],
    };
    if (l.includes('hamstring')) return {
      setup: 'Sit on a mat with both legs extended straight in front of you.',
      steps: ['Sit tall with your spine long and neutral, not rounded.', 'Hinge at the hips and reach toward your toes — keep the back flat.', 'Go only as far as you can while maintaining a neutral spine.', 'Hold the furthest comfortable position and breathe steadily.', 'On each exhale, allow yourself to sink slightly deeper. Hold 45–60 sec.'],
    };
    if (l.includes('child')) return {
      setup: 'Begin on all fours on a mat with knees hip-width or slightly wider.',
      steps: ['Sink your hips back toward your heels, extending arms forward.', 'Rest your forehead on the mat and let your spine lengthen.', 'Take slow, deep breaths — feel the back expand on each inhale.', 'Walk hands further forward to deepen the side-body stretch.', 'Hold 45–90 seconds, focusing on breathing and releasing tension.'],
    };
    if (l.includes('pigeon')) return {
      setup: 'From a downward dog or hands-and-knees position on a mat.',
      steps: ['Bring one shin forward, roughly parallel to the front of your mat.', 'Extend the back leg straight behind you with the foot flat.', 'Square your hips toward the front of the mat as much as possible.', 'Either stay upright on hands or lower torso over the front leg.', 'Hold 60–90 seconds per side, breathing deeply into the hip.'],
    };
    if (l.includes('hip flexor') || l.includes('kneeling')) return {
      setup: 'Begin in a kneeling position on a mat, one knee on the floor.',
      steps: ['Step one foot forward into a lunge — front knee at 90 degrees.', 'Shift your hips forward while keeping your torso upright.', 'Feel the stretch along the front of the back hip and thigh.', 'For a deeper stretch, reach the same-side arm overhead.', 'Hold 30–45 seconds per side. Breathe steadily throughout.'],
    };
    if (l.includes('cat') || l.includes('cow')) return {
      setup: 'Begin on all fours — hands under shoulders, knees under hips on a mat.',
      steps: ['Inhale: drop the belly toward the floor, lift the head and tailbone (Cow).', 'Exhale: round the spine toward the ceiling, tuck chin and pelvis (Cat).', 'Move slowly with full breath coordination.', 'Let the movement originate from the spine, not the hips or neck.', 'Complete 8–10 full breath cycles to mobilize the entire spine.'],
    };
    if (l.includes('shoulder') || l.includes('chest')) return {
      setup: 'Stand tall or sit upright with a neutral spine.',
      steps: ['Bring one arm across your body at shoulder height.', 'Use the opposite hand to gently press the arm toward the chest.', 'Keep your shoulder down and away from your ear.', 'Feel the stretch through the posterior shoulder and rear delt.', 'Hold 30 seconds each side, breathing slowly throughout.'],
    };
    return {
      setup: 'Find a comfortable position on a mat or open floor space.',
      steps: ['Move into the stretch slowly — never force range of motion.', 'Breathe deeply — inhale to lengthen, exhale to deepen.', 'Never push through pain; work at the edge of comfortable tension.', 'Hold the position for the prescribed duration without bouncing.', 'Focus on the muscle being stretched — mind-muscle connection matters.'],
    };
  }

  // Recovery
  if (l.includes('sleep') || l.includes('bed')) return {
    setup: 'Create a cool, dark environment. Avoid screens 30–60 minutes before bed.',
    steps: ['Aim for 7–9 hours of uninterrupted sleep after a hard training day.', 'Keep your room between 60–67°F (15–19°C) for optimal sleep quality.', 'Avoid caffeine after 2pm on heavy training days.', 'Use a consistent sleep and wake schedule — your body adapts to rhythm.', 'The majority of muscle repair and growth hormone release occurs during deep sleep.'],
  };
  if (l.includes('foam') || l.includes('roll') || l.includes('massage')) return {
    setup: 'Grab a foam roller or lacrosse ball. Find a clear area on the floor.',
    steps: ['Position the roller under the target muscle group.', 'Apply moderate pressure by supporting some weight through your hands.', 'Slowly roll 1–2 inches per second along the length of the muscle.', 'When you find a tender spot, pause and hold 5–10 seconds.', 'Spend 60–90 seconds per muscle group. Never roll directly on a joint.'],
  };
  if (l.includes('cold') || l.includes('ice') || l.includes('shower')) return {
    setup: 'Access cold water (10–15°C / 50–59°F). Do this within an hour of finishing.',
    steps: ['Begin with 30 seconds of cold exposure to allow the body to adapt.', 'Focus on slow, controlled breathing — resist the urge to tense up.', 'Gradually work toward 2–3 minutes of cold water exposure.', 'Immerse the trained muscle groups for maximum vasoconstriction benefit.', 'Upon finishing, allow natural rewarming rather than immediately switching to hot.'],
  };
  if (l.includes('protein') || l.includes('nutrition') || l.includes('meal')) return {
    setup: 'Within the post-workout anabolic window — ideally 30–60 minutes after your session.',
    steps: ['Consume 25–40g of high-quality protein within 60 minutes of finishing.', 'Include fast-digesting carbs to replenish glycogen (0.5g per kg bodyweight).', 'Prioritize whole food sources — chicken, rice, eggs, sweet potato are ideal.', 'Hydrate with at least 500ml of water alongside your post-workout meal.', 'Avoid high-fat meals immediately post-workout as they slow nutrient absorption.'],
  };
  if (l.includes('water') || l.includes('hydrat')) return {
    setup: 'Have a 500ml+ bottle of water ready immediately after your session.',
    steps: ['Begin rehydrating immediately — don\'t wait until you feel thirsty.', 'Target at least 500ml within the first 30 minutes post-workout.', 'Add electrolytes if your session was longer than 60 minutes or very intense.', 'Monitor urine color — pale yellow is the target (dark = dehydrated).', 'Continue hydrating all day; aim for 3+ litres total on training days.'],
  };
  if (l.includes('stretch') || l.includes('static')) return {
    setup: 'Find a quiet, open space. Allow at least 10 minutes for a full session.',
    steps: ['Begin with the largest muscle groups used in today\'s session.', 'Hold each stretch for a minimum of 30 seconds — 60 seconds is optimal.', 'Never bounce or force range of motion; work at mild tension.', 'Breathe into each stretch — oxygen helps the tissue relax and lengthen.', 'Finish with full-body deep breathing to bring the nervous system down.'],
  };
  if (l.includes('walk')) return {
    setup: 'Step outside or onto a treadmill at a comfortable, conversational pace.',
    steps: ['Begin at a slow, easy pace — the goal is active recovery, not exertion.', 'Maintain a pace where you can speak full sentences comfortably.', 'Walk for 10–20 minutes to bring your heart rate back to baseline.', 'Focus on deep, relaxed breathing throughout.', 'Light movement improves circulation and accelerates metabolic waste clearance.'],
  };
  return {
    setup: 'Schedule this recovery protocol within 2 hours of completing your training session.',
    steps: ['Commit to this protocol — recovery is where actual adaptation happens.', 'Approach it with the same intentionality as the workout itself.', 'Consistency in recovery compounds significantly over weeks and months.', 'Listen to your body — soreness indicates the stimulus worked.', 'Track how you feel after each recovery session to refine what works best.'],
  };
}

/**
 * Module-scoped handler registry for TrainScreen's static overlay header.
 *
 * The overlay's avatar press needs to open the profile drawer living inside
 * WorkoutScreen without lifting the drawer state up. We register the
 * handler on mount and expose a named helper so TrainScreen can fire it.
 *
 * Why not `forwardRef` on the default export? expo-router registers this
 * file as a Tabs.Screen route — its static analysis of route components
 * doesn't play well with forwardRef's `$$typeof` marker, which triggered
 * React's "Expected static flag was missing" internal assertion when
 * HomeScreen rendered. A plain function default export sidesteps this.
 */
let _openWorkoutProfileDrawer: (() => void) | null = null;
export function openWorkoutProfileDrawer() {
  _openWorkoutProfileDrawer?.();
}

/** Opens Focus mode (the one-set-at-a-time view) on the workout in progress. Used by the Train header's pill. */
let _openWorkoutFocus: (() => void) | null = null;
export function openWorkoutFocus() {
  _openWorkoutFocus?.();
}

export default function WorkoutScreen() {
  const { colors, accent, isZeal, isDark } = useZealTheme();
  const ctx = useAppContext();
  const currentWorkoutTitleRef = useRef(ctx.currentWorkoutTitle);
  currentWorkoutTitleRef.current = ctx.currentWorkoutTitle;
  const tracking = useWorkoutTracking();
  const workoutElapsed = useWorkoutElapsed();
  const { hasPro, openPaywall } = useSubscription();

  const [workout, setWorkout] = useState<GeneratedWorkout | null>(null);
  const [warmupHidden, setWarmupHidden] = useState(false);
  const [warmupModalVisible, setWarmupModalVisible] = useState(false);
  const [warmupChecked, setWarmupChecked] = useState<Set<number>>(new Set());
  const [warmupComplete, setWarmupComplete] = useState(false);
  const [cooldownModalVisible, setCooldownModalVisible] = useState(false);
  const [cooldownChecked, setCooldownChecked] = useState<Set<number>>(new Set());
  const [cooldownComplete, setCooldownComplete] = useState(false);
  const [recoveryModalVisible, setRecoveryModalVisible] = useState(false);
  const [recoveryChecked, setRecoveryChecked] = useState<Set<number>>(new Set());

  const [modifyVisible, setModifyVisible] = useState(false);
  const partner = useActivePartner();
  const [detailExercise, setDetailExercise] = useState<WorkoutExercise | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [addMenuVisible, setAddMenuVisible] = useState(false);
  const [addSheetVisible, setAddSheetVisible] = useState(false);
  const [addSheetMode, setAddSheetMode] = useState<AddMode>('exercise');
  const [trackedExercises, setTrackedExercises] = useState<Set<string>>(new Set());
  const [doneExercises, setDoneExercises] = useState<Set<string>>(new Set());
  const [expandedTrack, setExpandedTrack] = useState<string | null>(null);
  const [activeEditCell, setActiveEditCell] = useState<{ exId: string; setIdx: number; field: 'weight' | 'reps' } | null>(null);
  const [completedSets, setCompletedSets] = useState<Record<string, Set<number>>>({});
  const [profileVisible, setProfileVisible] = useState(false);
  // Register the drawer opener with the module-scoped registry so
  // TrainScreen's overlay header can trigger it. See openWorkoutProfileDrawer.
  useEffect(() => {
    const handler = () => setProfileVisible(true);
    _openWorkoutProfileDrawer = handler;
    return () => {
      if (_openWorkoutProfileDrawer === handler) _openWorkoutProfileDrawer = null;
    };
  }, []);
  const [aboutMeVisible, setAboutMeVisible] = useState(false);
  const [insightsVisible, setInsightsVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [helpFaqVisible, setHelpFaqVisible] = useState(false);
  const tourInfoRef = useTourTarget('workout-info-card');
  const tourModifyRef = useTourTarget('modify-workout-card');
  const tourStartRef = useTourTarget('start-workout-card');
  const tourShuffleRef = useTourTarget('shuffle-workout');
  const { resetTour, startTour } = useAppTour();
  const [colorThemeVisible, setColorThemeVisible] = useState(false);
  const [equipmentVisible, setEquipmentVisible] = useState(false);
  const [infoLabel, setInfoLabel] = useState<string | null>(null);
  const [regenCounter, setRegenCounter] = useState<number>(() => Math.floor(Math.random() * 9999) + 1);
  const [walkthroughVisible, setWalkthroughVisible] = useState(false);
  // Edit mode: drag handles, delete minus and rest chips are only shown while editing.
  const [editMode, setEditMode] = useState(false);
  const [restEditor, setRestEditor] = useState<{ title: string; ids: string[]; seconds: number } | null>(null);
  useEffect(() => {
    const handler = () => setWalkthroughVisible(true);
    _openWorkoutFocus = handler;
    return () => {
      if (_openWorkoutFocus === handler) _openWorkoutFocus = null;
    };
  }, []);
  // In-app prompt for superset membership edits. System Alert buttons are a
  // no-op on react-native-web, so these flows use a real modal sheet.
  const [supersetPrompt, setSupersetPrompt] = useState<
    | { kind: 'replace'; moving: WorkoutExercise; members: WorkoutExercise[]; allowPlaceAbove: boolean }
    | { kind: 'delete'; ex: WorkoutExercise; otherName: string }
    | null
  >(null);
  const [startAnotherVisible, setStartAnotherVisible] = useState(false);
  const [postWorkoutDismissed, setPostWorkoutDismissed] = useState(false);
  const wasWorkoutActiveRef = useRef(false);
  const [planChoiceVisible, setPlanChoiceVisible] = useState(false);
  const [coreStyleBannerDismissed, setCoreStyleBannerDismissed] = useState(false);
  const [planLapseBannerDismissed, setPlanLapseBannerDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
  const [logEditMode, setLogEditMode] = useState(false);
  const [weightToast, setWeightToast] = useState<{ exId: string; weight: number; count: number } | null>(null);
  // "How did that feel?" after the first set of a weighted exercise; asked once per exercise per workout.
  const [feelPrompt, setFeelPrompt] = useState<{ exId: string; setIdx: number; weight: number; step: number } | null>(null);
  const feelAskedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!tracking.isWorkoutActive) { feelAskedRef.current = new Set(); setFeelPrompt(null); usePartnerSession.getState().reset(); }
  }, [tracking.isWorkoutActive]);
  const [showWeightTip, setShowWeightTip] = useState(false);
  const weightTipCheckedRef = useRef(false);
  const [swipeOpenSetKey, setSwipeOpenSetKey] = useState<string | null>(null);
  const [swapTargetExercise, setSwapTargetExercise] = useState<WorkoutExercise | null>(null);
  const [addSheetMuscleFilter, setAddSheetMuscleFilter] = useState<string>('');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [scrollEnabled, setScrollEnabled] = useState<boolean>(true);
  // Safety net: the list may only stay locked while a row is actually being dragged (or a hold
  // is about to arm). If it is still locked with no drag after a few seconds, unlock it.
  useEffect(() => {
    if (scrollEnabled) return;
    const t = setTimeout(() => {
      if (activeDragIdRef.current === null) setScrollEnabled(true);
    }, 2500);
    return () => clearTimeout(t);
  }, [scrollEnabled]);
  const [activePanel, setActivePanel] = useState<0 | 1 | 2>(1);
  const activePanelRef = useRef<0 | 1 | 2>(1);
  const tab0Anim = useRef(new RNAnimated.Value(0)).current;
  const tab1Anim = useRef(new RNAnimated.Value(1)).current;
  const tab2Anim = useRef(new RNAnimated.Value(0)).current;
  const pillAnim = useRef(new RNAnimated.Value(1)).current;

  // Dynamic flex ratios: [pre, workout, post]
  const TAB_FLEX: Record<number, [number, number, number]> = {
    0: [2, 1.5, 1.5],   // Pre active: 40% / 30% / 30%
    1: [1, 3, 1],        // Workout active: 20% / 60% / 20%
    2: [1.5, 1.5, 2],   // Post active: 30% / 30% / 40%
  };

  const labelFadeTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const switchPanelTab = useCallback((tab: 0 | 1 | 2) => {
    const prev = activePanelRef.current;
    if (prev === tab) return;
    activePanelRef.current = tab;

    // Cancel any pending label fade-in from a previous quick tap
    if (labelFadeTimeout.current) clearTimeout(labelFadeTimeout.current);

    // Smoothly fade out the outgoing label
    const prevAnim = prev === 0 ? tab0Anim : prev === 1 ? tab1Anim : tab2Anim;
    RNAnimated.timing(prevAnim, {
      toValue: 0,
      duration: 90,
      useNativeDriver: true,
    }).start();

    // Pill slides on the native thread — won't be blocked by heavy React mounts
    RNAnimated.spring(pillAnim, {
      toValue: tab,
      useNativeDriver: true,
      tension: 72,
      friction: 11,
    }).start();

    // Defer the heavy panel mount until the pill animation has started —
    // gives the native driver 1-2 frames to begin the slide before React
    // commits the new panel tree (which blocks the JS thread briefly).
    requestAnimationFrame(() => {
      setActivePanel(tab);
    });

    // Fade in the new label midway through the slide (overlapping feel)
    const targetAnim = tab === 0 ? tab0Anim : tab === 1 ? tab1Anim : tab2Anim;
    labelFadeTimeout.current = setTimeout(() => {
      RNAnimated.spring(targetAnim, {
        toValue: 1,
        useNativeDriver: true,
        speed: 18,
        bounciness: 3,
      }).start();
    }, 150);

    if (Platform.OS !== 'web') {
      Haptics.selectionAsync();
    }
  }, [pillAnim, tab0Anim, tab1Anim, tab2Anim]);

  const [tabBarWidth, setTabBarWidth] = useState(0); // kept for walkthrough refs
  const [tabXOffsets, setTabXOffsets] = useState<[number, number, number]>([0, 0, 0]);
  const [tabItemWidth, setTabItemWidth] = useState(0);
  const activeDragIdRef = useRef<string | null>(null);
  const [dragInsertIdx, setDragInsertIdx] = useState<number | null>(null);
  const [dragGhostItems, setDragGhostItems] = useState<WorkoutExercise[]>([]);
  // Drag measurement: where every row sat on screen when the drag began, and where the
  // screen's coordinate origin is, so the floating card lines up with the finger.
  const rowWrapRefs = useRef<Map<string, any>>(new Map());
  const dragRectsRef = useRef<Map<string, { top: number; height: number }> | null>(null);
  const dragRootRef = useRef<View>(null);
  const dragRootOffsetRef = useRef(0);
  const prevJoinRef = useRef<string | null | undefined>(undefined);
  const [dragJoinGroupId, setDragJoinGroupId] = useState<string | null>(null);
  const [itemDetail, setItemDetail] = useState<{ name: string; description: string; color: string; benefit?: string; type?: 'warmup' | 'cooldown' | 'recovery' } | null>(null);
  const [showWheelGuide, setShowWheelGuide] = useState(false);
  const wheelGuideSeen = useRef(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showGeneratingOverlay, setShowGeneratingOverlay] = useState(false);
  const [generatingIsAI, setGeneratingIsAI] = useState(false);
  const [generatingElapsed, setGeneratingElapsed] = useState(0);
  const generatingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const generateReqIdRef = useRef(0);
  const overlayFadeAnim = useRef(new RNAnimated.Value(1)).current;
  const dumbbellRotateAnim = useRef(new RNAnimated.Value(0)).current;
  const dumbbellPulseAnim = useRef(new RNAnimated.Value(1)).current;
  const workoutRef = useRef<GeneratedWorkout | null>(null);
  const dragMovingIds = useRef<string[]>([]);
  const dragGhostAnim = useRef(new RNAnimated.Value(0)).current;
  const sectionPageY = useRef(0);
  const baseSectionPageY = useRef(0);
  const scrollOffsetRef = useRef(0);
  const rowLayoutsRef = useRef<Map<string, { y: number; height: number }>>(new Map());
  const rowTranslateAnims = useRef<Map<string, RNAnimated.Value>>(new Map());
  const dragOriginIdxRef = useRef<number>(-1);
  const prevInsertIdxRef = useRef<number | null>(null);
  const exercisesSectionRef = useRef<View | null>(null);
  const gripPanResponderMap = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  const groupGripPanResponderMap = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  const dragStartPageY = useRef(0);
  const handleDropToIndexRef = useRef<(ids: string[], insertIdx: number, joinGroupId?: string | null) => void>(() => {});

  const lastResetToken = useRef(ctx.newUserResetToken);
  const preTabRef = useRef<View | null>(null);
  const postTabRef = useRef<View | null>(null);
  const workoutTabRef = useRef<View | null>(null);
  const firstExRowRef = useRef<View | null>(null);
  const trackPanelRef = useRef<View | null>(null);
  const modifyBtnRef = useRef<View | null>(null);
  const addBtnRef = useRef<View | null>(null);
  const finishBtnRef = useRef<View | null>(null);
  const scrollViewRef = useRef<ScrollView | null>(null);
  // Superset auto-advance refs
  const pendingGroupRestRef = useRef<{ groupId: string } | null>(null);
  const autoAdvanceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevIsRestActiveRef = useRef<boolean>(false);
  const trackedExercisesRef = useRef<Set<string>>(new Set());
  const exerciseLogsRef = useRef<Record<string, ExerciseLog>>({});
  const scrollGesture = useMemo(() => Gesture.Native(), []);
  useEffect(() => {
    AsyncStorage.getItem('@zeal_wheel_guide_seen_v1').then((val) => {
      if (val === 'true') {
        wheelGuideSeen.current = true;
      }
    });
  }, []);

  useEffect(() => {
    workoutRef.current = workout;
  }, [workout]);

  // Superset auto-advance: after rest timer expires, re-open first remaining exercise in group
  useEffect(() => {
    const wasActive = prevIsRestActiveRef.current;
    prevIsRestActiveRef.current = tracking.isRestActive;

    if (wasActive && !tracking.isRestActive && pendingGroupRestRef.current) {
      const { groupId } = pendingGroupRestRef.current;
      pendingGroupRestRef.current = null;

      if (!workoutRef.current) return;
      const firstEx = getFirstRemainingGroupExercise(workoutRef.current, groupId, exerciseLogsRef.current);
      if (firstEx) {
        setTimeout(() => advanceToExercise(firstEx.id), 200);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking.isRestActive]);

  useEffect(() => {
    gripPanResponderMap.current.clear();
    groupGripPanResponderMap.current.clear();
    rowLayoutsRef.current.clear();
    rowTranslateAnims.current.clear();
  }, [workout]);

  useEffect(() => {
    if (activeDragId !== null) {
      setSwipeOpenId(null);
    }
  }, [activeDragId]);

  const startWorkoutScale = useSharedValue(1);
  const completeWorkoutScale = useSharedValue(1);
  const startWorkoutAnimStyle = useAnimatedStyle(() => ({ transform: [{ scale: startWorkoutScale.value }] }));
  const completeWorkoutAnimStyle = useAnimatedStyle(() => ({ transform: [{ scale: completeWorkoutScale.value }] }));

  const chipExpandHeight = useSharedValue(CHIP_H);
  const chipExpandStyle = useAnimatedStyle(() => ({
    height: chipExpandHeight.value,
    overflow: 'hidden' as const,
  }));


  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const wheelWeightW = screenWidth < 400 ? 80 : 96;
  const wheelRepsW = screenWidth < 400 ? 50 : 60;
  /** Shorter wheels in log sets; must match WheelPicker default width for single-column headers. */
  const logWheelItemH = 38;
  const logWheelSingleColW = 80;

  const cardBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

  const hasCompletedToday = !tracking.isWorkoutActive && tracking.todayLogs.length > 0;
  const latestTodayLog = hasCompletedToday ? tracking.todayLogs[0] : null;

  // Post-workout plan card precomputed vars (only meaningful when ctx.activePlan is set)
  const pwPlan = ctx.activePlan;
  // Freeze the week counter at the pause date so a paused plan doesn't advance past where it stopped
  const pwEffectiveNow = (pwPlan?.pausedAt
    ? new Date(pwPlan.pausedAt + 'T00:00:00')
    : new Date()
  ).getTime();
  const pwApWeek = pwPlan ? Math.max(1, Math.ceil((pwEffectiveNow - new Date(pwPlan.startDate + 'T00:00:00').getTime()) / (7 * 24 * 60 * 60 * 1000))) : 0;

  // Plan prescription for today — used for rest day detection and workout tab context
  const todayPrescription = ctx.getTodayPrescription();
  const isPlanRestDay = !!pwPlan && !!todayPrescription && todayPrescription.is_rest;
  const isPlanPaused = !!pwPlan && !!pwPlan.pausedAt;

  // Rest day: the screen is never empty. The next planned training session is
  // pulled forward (else a fresh workout) and sits behind a frost the user can
  // tap away; once revealed it stays revealed until local midnight.
  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const nextPlannedSession = useMemo(
    () => (isPlanRestDay ? nextPlannedSessionFor(ctx.planSchedule, todayDateStr) : null),
    [isPlanRestDay, ctx.planSchedule, todayDateStr],
  );
  const [restRevealDate, setRestRevealDate] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(REST_REVEAL_KEY).then(setRestRevealDate).catch(() => {});
  }, []);
  const revealRestDayWorkout = useCallback(() => {
    setRestRevealDate(todayDateStr);
    AsyncStorage.setItem(REST_REVEAL_KEY, todayDateStr).catch(() => {});
  }, [todayDateStr]);
  // Re-read on focus so a reset elsewhere (Test Panel) brings the frost back.
  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(REST_REVEAL_KEY).then(setRestRevealDate).catch(() => {});
  }, []));

  // `/train?walkthrough=1` opens the walk-through on the workout in progress
  // (e.g. a session started elsewhere, like the Test Panel demos).
  const routeParams = useLocalSearchParams<{ walkthrough?: string }>();
  useEffect(() => {
    if (routeParams.walkthrough !== '1' || !tracking.isWorkoutActive || !tracking.activeWorkout) return;
    setWorkout(tracking.activeWorkout);
    setWalkthroughVisible(true);
    router.setParams({ walkthrough: undefined });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeParams.walkthrough, tracking.isWorkoutActive, tracking.activeWorkout]);

  const rotateLoopRef = useRef<RNAnimated.CompositeAnimation | null>(null);
  const pulseLoopRef = useRef<RNAnimated.CompositeAnimation | null>(null);

  const startDumbbellAnim = useCallback(() => {
    dumbbellRotateAnim.setValue(0);
    rotateLoopRef.current = RNAnimated.loop(
      RNAnimated.timing(dumbbellRotateAnim, {
        toValue: 1,
        duration: 1400,
        useNativeDriver: true,
      })
    );
    pulseLoopRef.current = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.spring(dumbbellPulseAnim, { toValue: 1.18, useNativeDriver: true, speed: 20, bounciness: 4 }),
        RNAnimated.spring(dumbbellPulseAnim, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 4 }),
      ])
    );
    rotateLoopRef.current.start();
    pulseLoopRef.current.start();
  }, [dumbbellRotateAnim, dumbbellPulseAnim]);

  const stopDumbbellAnim = useCallback(() => {
    rotateLoopRef.current?.stop();
    pulseLoopRef.current?.stop();
    rotateLoopRef.current = null;
    pulseLoopRef.current = null;
  }, []);

  useEffect(() => {
    if (!isGenerating) {
      if (elapsedIntervalRef.current) {
        clearInterval(elapsedIntervalRef.current);
        elapsedIntervalRef.current = null;
      }
      RNAnimated.timing(overlayFadeAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }).start(() => {
        stopDumbbellAnim();
        setShowGeneratingOverlay(false);
      });
    } else {
      overlayFadeAnim.setValue(1);
      setShowGeneratingOverlay(true);
      setGeneratingElapsed(0);
      startDumbbellAnim();
      elapsedIntervalRef.current = setInterval(() => {
        setGeneratingElapsed(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (elapsedIntervalRef.current) {
        clearInterval(elapsedIntervalRef.current);
        elapsedIntervalRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGenerating]);

  const doGenerate = useCallback(async (
    style?: string,
    split?: string,
    duration?: number,
    muscles?: string[],
    rest?: number,
    seedOffset?: number,
  ) => {
    const ov = ctx.workoutOverride;
    const todayPrescription = ctx.getTodayPrescription();
    const lm = ctx.lastModifyState;
    const hasPlan = !!ctx.activePlan;

    // Priority: explicit param > workoutOverride > lastModifyState > plan prescription > user settings
    // lastModifyState represents explicit user action (Modify → Apply) and overrides plan defaults.
    let effectiveStyle = style ?? ov?.style ?? lm?.style ?? (
      hasPlan && todayPrescription?.style
        ? todayPrescription.style
        : ctx.workoutStyle
    );
    const rawSplit = split ?? ov?.split ?? lm?.split ?? (
      hasPlan && todayPrescription?.session_type
        ? todayPrescription.session_type
        : ctx.trainingSplit
    );
    const effectiveSplit = isAutoPPL(rawSplit, effectiveStyle)
      ? resolvePushPullLegs(ctx.muscleReadiness)
      : rawSplit;
    const effectiveDuration = duration ?? ov?.duration ?? lm?.duration ?? (
      hasPlan && todayPrescription?.target_duration
        ? todayPrescription.target_duration
        : ctx.targetDuration
    );
    const effectiveRest = rest ?? ov?.rest ?? (lm?.rest ?? ctx.restBetweenSets);
    const effectiveMuscles = muscles ?? ov?.muscles ?? lm?.muscles ?? (hasPlan ? [] : []);

    if (!hasPro && PRO_STYLES_SET.has(effectiveStyle)) {
      __DEV__ && console.log(`[WorkoutScreen] Core user has Pro style "${effectiveStyle}", falling back to Strength`);
      effectiveStyle = 'Strength';
    }

    if (hasPlan && todayPrescription && !ov && !style && !lm) {
      __DEV__ && console.log(`[WorkoutScreen] Plan prescription active: phase=${todayPrescription.phase} style=${todayPrescription.style} session=${todayPrescription.session_type} vol=${todayPrescription.volume_modifier} int=${todayPrescription.intensity_modifier}`);
    }

    __DEV__ && console.log(`[WorkoutScreen] doGenerate: style=${effectiveStyle} split=${effectiveSplit} duration=${effectiveDuration} rest=${effectiveRest} muscles=${effectiveMuscles.join(',')} override=${!!ov} hasPlan=${hasPlan} usedModify=${!!lm} seedOffset=${seedOffset ?? 0}`);

    // Keep the tab generation path aligned with WorkoutTrackingContext so
    // readiness, RPE feedback, and adaptive deloads affect every workout start.
    const basePrescription = (!ov && !style && !lm && hasPlan) ? todayPrescription : null;
    const adaptive = maybeAdaptiveDeload(basePrescription, tracking.workoutHistory, ctx.muscleReadiness);
    const prescription = adaptive.prescription;
    tracking.recordAdaptiveOverride?.(adaptive.overridden, adaptive.reason);
    if (adaptive.overridden) {
      __DEV__ && console.log('[WorkoutScreen] Adaptive deload override applied:', adaptive.reason);
    }

    // Use plan's stored equipment if generating a plan workout, otherwise user's global settings
    const effectiveEquipment = (prescription && hasPlan)
      ? (ctx.activePlan?.equipment ?? ctx.selectedEquipment)
      : ctx.selectedEquipment;

    const params = {
      style: effectiveStyle,
      split: effectiveSplit,
      targetDuration: effectiveDuration,
      restSlider: effectiveRest,
      availableEquipment: effectiveEquipment,
      fitnessLevel: ctx.fitnessLevel,
      sex: ctx.sex,
      specialLifeCase: ctx.specialLifeCase,
      specialLifeCaseDetail: ctx.specialLifeCaseDetail,
      warmUp: ctx.warmUp,
      coolDown: ctx.coolDown,
      recovery: ctx.recovery,
      addCardio: ctx.addCardio,
      specificMuscles: effectiveMuscles,
      seedOffset: seedOffset ?? 0,
      planPhase: prescription?.phase,
      volumeModifier: prescription?.volume_modifier,
      bodyweightLbs: ctx.weight,
      exercisePreferences: ctx.exercisePreferences,
      trainingLog: buildTrainingLog(tracking.workoutHistory),
      feedbackData: buildFeedbackData(tracking.workoutHistory),
      muscleReadiness: Object.fromEntries(
        ctx.muscleReadiness.map(m => [m.name, m.value]),
      ),
    } as const;

    setIsGenerating(true);

    // Rule engine generates instantly (<100ms) — no AI, no cache, no timeout needed.
    // Split enforcement is structural: exercises are filtered by primary_muscles
    // against SPLIT_TO_MUSCLES before scoring even begins.
    const result = generateWorkoutAsync(params as any, prescription, hasPro);

    // CrossFit format, time cap, and rounds come from the rule engine
    // (pinned to the user's WOD style, or deterministically selected on
    // Auto). No AI involvement — the engine's structure is authoritative
    // and the local title generator names the session.

    // Core finisher — synchronous engine selection, instant and reliable
    const suppressCoreFinisher = (params.volumeModifier ?? 1.0) < 0.75;
    if (ctx.coreFinisher && !suppressCoreFinisher) {
      result.coreFinisher = generateCoreFinisherFromEngine({
        fitnessLevel: ctx.fitnessLevel,
        availableEquipment: effectiveEquipment,
      });
    }

    const finalWorkout = result;
    setWorkout(finalWorkout);
    tracking.setCurrentGeneratedWorkout(finalWorkout);
    ctx.setCurrentWorkoutTitle(
      buildCreativeWorkoutTitle({
        style: finalWorkout.style,
        split: finalWorkout.split,
        metconFormat: finalWorkout.metconFormat,
        duration: finalWorkout.estimatedDuration,
        previousTitle: currentWorkoutTitleRef.current,
      })
    );
    setWarmupHidden(false);
    setTrackedExercises(new Set());
    setDoneExercises(new Set());
    setExpandedTrack(null);
    setCompletedSets({});
    setIsGenerating(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, hasPro]);

  // When a plan is activated or deactivated, clear the local workout so the tab
  // picks up the plan workout (or reverts to modify flow) via doGenerate()
  const activePlanId = ctx.activePlan?.id ?? null;
  const prevPlanIdRef = useRef(activePlanId);
  useEffect(() => {
    if (activePlanId !== prevPlanIdRef.current) {
      prevPlanIdRef.current = activePlanId;
      if (!tracking.isWorkoutActive) {
        setWorkout(null);
      }
    }
  }, [activePlanId, tracking.isWorkoutActive]);

  useFocusEffect(
    useCallback(() => {
      // Re-hydrate local workout state when this screen remounts mid-session.
      // WorkoutTrackingContext retains activeWorkout + isWorkoutActive across
      // component unmounts (e.g. swiping between Train-tab modes), but this
      // screen's local `workout` state is lost on unmount. Without this
      // branch, remount shows the pre-workout start card instead of the
      // in-progress session. Exercise logs themselves live in
      // tracking.exerciseLogs (global) so set data isn't lost either.
      // UI flags (expanded tracks, etc.) reset to empty on remount —
      // acceptable since set data survives and the user can re-expand.
      if (!workout && tracking.isWorkoutActive && tracking.activeWorkout) {
        setWorkout(tracking.activeWorkout);
        return;
      }

      if (!workout && !tracking.isWorkoutActive) {
        // A pre-generated workout with no exercises (e.g. built from a rest-day
        // prescription) is never shown: fall through and generate a real one.
        if (tracking.currentGeneratedWorkout && tracking.currentGeneratedWorkout.workout.length > 0) {
          __DEV__ && console.log('[WorkoutScreen] Using pre-generated workout (from preview trigger)');
          setIsGenerating(false);
          setGeneratingIsAI(false);
          setGeneratingElapsed(0);
          setWorkout(tracking.currentGeneratedWorkout);
          ctx.setCurrentWorkoutTitle(
            buildCreativeWorkoutTitle({
              style: tracking.currentGeneratedWorkout.style,
              split: tracking.currentGeneratedWorkout.split,
              metconFormat: tracking.currentGeneratedWorkout.metconFormat,
              duration: tracking.currentGeneratedWorkout.estimatedDuration,
              previousTitle: currentWorkoutTitleRef.current,
            })
          );
          setWarmupHidden(false);
          setTrackedExercises(new Set());
          setDoneExercises(new Set());
          setExpandedTrack(null);
          setCompletedSets({});
        } else if (tracking.isGeneratingWorkout) {
          // Background generation is already running; show the animation while we wait.
          setGeneratingIsAI(false);
          setGeneratingElapsed(0);
          setIsGenerating(true);
        } else if (isPlanRestDay) {
          // Rest day: pull the next planned session forward, else a fresh workout.
          // It's shown behind the rest-day frost.
          if (nextPlannedSession) {
            doGenerate(nextPlannedSession.style, nextPlannedSession.session_type, nextPlannedSession.target_duration);
          } else {
            doGenerate(ctx.workoutStyle);
          }
        } else if (!isPlanPaused) {
          // Use the synchronous doGenerate path — it produces the enabled
          // workout sections instantly via the rule engine. The async ensureTodayWorkoutGenerated path could
          // leave workout null while waiting for the promise chain, causing
          // every supplementary section to disappear.
          doGenerate();
        }
        // Paused plans: skip generation entirely
      }
    }, [workout, tracking.isWorkoutActive, tracking.activeWorkout, tracking.currentGeneratedWorkout, tracking.isGeneratingWorkout, doGenerate, ctx, isPlanRestDay, isPlanPaused, nextPlannedSession])
  );

  // Sync local workout state when context workout changes (e.g. PlanDayPreviewDrawer
  // or ensureTodayWorkoutGenerated sets a new plan workout via setCurrentGeneratedWorkout)
  useEffect(() => {
    if (
      tracking.currentGeneratedWorkout &&
      !tracking.isWorkoutActive &&
      workout !== tracking.currentGeneratedWorkout
    ) {
      setWorkout(tracking.currentGeneratedWorkout);
      setIsGenerating(false);
      setGeneratingIsAI(false);
      setGeneratingElapsed(0);
      ctx.setCurrentWorkoutTitle(
        buildCreativeWorkoutTitle({
          style: tracking.currentGeneratedWorkout.style,
          split: tracking.currentGeneratedWorkout.split,
          metconFormat: tracking.currentGeneratedWorkout.metconFormat,
          duration: tracking.currentGeneratedWorkout.estimatedDuration,
          previousTitle: currentWorkoutTitleRef.current,
        })
      );
      setWarmupHidden(false);
      setTrackedExercises(new Set());
      setDoneExercises(new Set());
      setExpandedTrack(null);
      setCompletedSets({});
    }
  }, [tracking.currentGeneratedWorkout]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ctx.newUserResetToken !== 0 && ctx.newUserResetToken !== lastResetToken.current) {
      lastResetToken.current = ctx.newUserResetToken;
      if (!tracking.isWorkoutActive) {
        setWorkout(null);
        setIsGenerating(false);
        setGeneratingIsAI(false);
        setGeneratingElapsed(0);
        setWarmupHidden(false);
        setTrackedExercises(new Set());
        setDoneExercises(new Set());
        setExpandedTrack(null);
        setCompletedSets({});
      }
    }
  }, [ctx.newUserResetToken, tracking.isWorkoutActive]);

  useEffect(() => {
    if (ctx.workoutOverride) {
      __DEV__ && console.log('[WorkoutScreen] Workout override detected, regenerating with override params:', ctx.workoutOverride);
      doGenerate(
        ctx.workoutOverride.style,
        ctx.workoutOverride.split,
        ctx.workoutOverride.duration,
        ctx.workoutOverride.muscles,
        ctx.workoutOverride.rest,
      );
      ctx.clearWorkoutOverride();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.workoutOverride]);

  useEffect(() => {
    if (ctx.settingsSaveVersion > 0 && workout) {
      __DEV__ && console.log('[WorkoutScreen] Settings saved (version', ctx.settingsSaveVersion, '), regenerating workout with new settings');
      doGenerate();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.settingsSaveVersion]);

  // Reset postWorkoutDismissed when a workout ends so the completed state returns
  useEffect(() => {
    if (wasWorkoutActiveRef.current && !tracking.isWorkoutActive) {
      setPostWorkoutDismissed(false);
    }
    wasWorkoutActiveRef.current = tracking.isWorkoutActive;
  }, [tracking.isWorkoutActive]);

  useEffect(() => {
    if (ctx.loadedWorkout) {
      __DEV__ && console.log('[WorkoutScreen] Loaded saved workout detected:', ctx.loadedWorkout.name, 'with', ctx.loadedWorkout.exercises.length, 'exercises');
      setGeneratingIsAI(false);
      setGeneratingElapsed(0);
      setIsGenerating(true);
      const genStart = Date.now();
      const loadedName = ctx.loadedWorkout.name;
      const mappedExercises = workoutExercisesFromSavedRefs(
        ctx.loadedWorkout.exercises,
        ctx.workoutStyle,
      );
      const w = generateWorkoutFromSavedExercises(
        mappedExercises,
        ctx.restBetweenSets,
        ctx.sex,
        ctx.fitnessLevel,
        ctx.warmUp,
        ctx.coolDown,
        ctx.recovery,
      );
      ctx.setLoadedWorkout(null);
      const elapsed = Date.now() - genStart;
      const remaining = Math.max(0, 1500 - elapsed);
      if (generatingTimerRef.current) clearTimeout(generatingTimerRef.current);
      generatingTimerRef.current = setTimeout(() => {
        setWorkout(w);
        tracking.setCurrentGeneratedWorkout(w);
        ctx.setCurrentWorkoutTitle(loadedName);
        setWarmupHidden(false);
        setTrackedExercises(new Set());
        setDoneExercises(new Set());
        setExpandedTrack(null);
        setCompletedSets({});
        setIsGenerating(false);
      }, remaining);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.loadedWorkout]);

  const handleModifyChanged = useCallback((style: string, split: string, duration: number, muscles: string[], rest: number) => {
    doGenerate(style, split, duration, muscles, rest);
  }, [doGenerate]);

  const handleRegenerate = useCallback(() => {
    Alert.alert(
      'Generate New Workout?',
      'This will replace your current workout plan.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Generate',
          style: 'destructive',
          onPress: () => {
            const next = regenCounter + 1;
            setRegenCounter(next);
            __DEV__ && console.log(`[WorkoutScreen] Regenerate pressed, seedOffset=${next}`);
            doGenerate(undefined, undefined, undefined, undefined, undefined, next);
          },
        },
      ]
    );
  }, [doGenerate, regenCounter]);

  const handlePullRefresh = useCallback(() => {
    if (tracking.isWorkoutActive) {
      setIsRefreshing(false);
      return;
    }
    Alert.alert(
      'Generate New Workout?',
      'This will replace your current workout plan.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => { setIsRefreshing(false); } },
        {
          text: 'Generate',
          style: 'destructive',
          onPress: () => {
            setIsRefreshing(true);
            const next = regenCounter + 1;
            setRegenCounter(next);
            __DEV__ && console.log(`[WorkoutScreen] Pull-to-refresh, seedOffset=${next}`);
            doGenerate(undefined, undefined, undefined, undefined, undefined, next);
            setTimeout(() => setIsRefreshing(false), 600);
          },
        },
      ]
    );
  }, [doGenerate, regenCounter, tracking.isWorkoutActive]);

  const handleWarmupDone = useCallback(() => {
    setWarmupComplete(true);
    setWarmupModalVisible(false);
  }, []);

  const handleToggleWarmupItem = useCallback((idx: number) => {
    setWarmupChecked(prev => {
      const n = new Set(prev);
      if (n.has(idx)) n.delete(idx);
      else n.add(idx);
      return n;
    });
  }, []);

  const handleExerciseTap = useCallback((ex: WorkoutExercise) => {
    setDetailExercise(ex);
    setDetailVisible(true);
  }, []);

  const handleExerciseLongPress = useCallback((ex: WorkoutExercise) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDetailExercise(ex);
    setDetailVisible(true);
  }, []);

  const expandedTrackRef = useRef<string | null>(null);
  expandedTrackRef.current = expandedTrack;
  trackedExercisesRef.current = trackedExercises;
  exerciseLogsRef.current = tracking.exerciseLogs;

  const handleToggleTrackPanel = useCallback((exId: string, exercise?: WorkoutExercise) => {
    // Cancel any pending superset auto-advance if user manually navigates
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }
    // Use the ref to read the current value without adding it to deps,
    // avoiding stale-callback recreation on every panel toggle.
    const isOpening = expandedTrackRef.current !== exId;
    if (!wheelGuideSeen.current && isOpening) {
      wheelGuideSeen.current = true;
      setTimeout(() => setShowWheelGuide(true), 320);
    }
    setSwipeOpenId(null);
    if (isOpening) {
      if (exercise && !tracking.exerciseLogs[exId]) {
        tracking.initExerciseLog(exercise);
      }
    } else {
      setActiveEditCell(null);
      chipExpandHeight.value = CHIP_H;
    }
    setExpandedTrack((prev) => {
      const willOpen = prev !== exId;
      // Show weight-chip tip on first-ever expand
      if (willOpen && !weightTipCheckedRef.current) {
        weightTipCheckedRef.current = true;
        AsyncStorage.getItem(WEIGHT_TIP_KEY).then(val => {
          if (!val) {
            setShowWeightTip(true);
            AsyncStorage.setItem(WEIGHT_TIP_KEY, 'true').catch(() => {});
            setTimeout(() => setShowWeightTip(false), 4000);
          }
        }).catch(() => {});
      }
      return prev === exId ? null : exId;
    });
    setLogEditMode(false);
    setSwipeOpenSetKey(null);
  }, [tracking]);

  const scrollToExercise = useCallback((exId: string) => {
    const layout = rowLayoutsRef.current.get(exId);
    if (!layout || !scrollViewRef.current) return;
    const targetY = Math.max(0, layout.y - Math.floor(screenHeight * 0.3));
    scrollViewRef.current.scrollTo({ y: targetY, animated: true });
  }, [screenHeight]);

  // Staggered superset advance: close → scroll → open → haptic
  // Creates a breathing rhythm between exercises instead of an abrupt snap
  const advanceToExercise = useCallback((targetExId: string) => {
    // Step 1: close current panel
    setExpandedTrack(null);
    // Step 2: after close fade (150ms), init log + scroll into view
    setTimeout(() => {
      if (!exerciseLogsRef.current[targetExId]) {
        const w = workoutRef.current;
        const targetEx = w?.workout.find(ex => ex.id === targetExId);
        if (targetEx) tracking.initExerciseLog(targetEx);
      }
      scrollToExercise(targetExId);
      // Step 3: after scroll settles (250ms), open the panel + haptic
      setTimeout(() => {
        setExpandedTrack(targetExId);
        if (Platform.OS !== 'web') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      }, 250);
    }, 150);
  }, [scrollToExercise, tracking]);

  const openChip = useCallback((cell: { exId: string; setIdx: number; field: 'weight' | 'reps' }) => {
    chipExpandHeight.value = CHIP_H;
    setActiveEditCell(cell);
    // expand animation deferred to useEffect so React commits first —
    // prevents the old chip (still using chipExpandStyle) from expanding too
  }, [chipExpandHeight]);

  useEffect(() => {
    if (activeEditCell) {
      chipExpandHeight.value = withSpring(PICKER_H, CHIP_SPRING);
    }
  }, [activeEditCell]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeChip = useCallback(() => {
    chipExpandHeight.value = withSpring(CHIP_H, CHIP_SPRING, (finished) => {
      if (finished) runOnJS(setActiveEditCell)(null);
    });
  }, [chipExpandHeight]);

  const handleMarkExerciseDoneRef = useRef<(exId: string, exercise?: WorkoutExercise) => void>(() => {});

  const handleToggleSet = useCallback((exId: string, setIdx: number, exercise?: WorkoutExercise) => {
    closeChip();
    if (!tracking.isWorkoutActive && workout) {
      tracking.startWorkout(workout, true);
    }
    setCompletedSets((prev) => {
      const s = new Set(prev[exId] ?? []);
      if (s.has(setIdx)) s.delete(setIdx);
      else s.add(setIdx);
      return { ...prev, [exId]: s };
    });
    if (exercise) {
      // Capture toggle direction before markSetDone mutates the log
      const isMarkingDone = !(tracking.exerciseLogs[exId]?.sets[setIdx]?.done ?? false);
      if (isMarkingDone && !feelAskedRef.current.has(exId)) {
        const sets = tracking.exerciseLogs[exId]?.sets ?? [];
        const justDone = sets[setIdx];
        const nothingDoneYet = !sets.some((st, i) => i !== setIdx && st.done);
        const setsLeft = sets.some((st, i) => i > setIdx && !st.done);
        if (justDone && justDone.weight > 0 && nothingDoneYet && setsLeft) {
          feelAskedRef.current.add(exId);
          setFeelPrompt({ exId, setIdx, weight: justDone.weight, step: exercise.equipment?.toLowerCase().includes('dumbbell') ? 2.5 : 5 });
        }
      }
      // Rest comes from the session engine so the list, walk-through and Live
      // Activity agree (no rest between the movements of a superset).
      const effectiveRestSec = workout
        ? restAfterSet(exercise, workout, ctx.restBetweenSets)
        : calculateRest(exercise.movementType as MovementType, Math.round(ctx.restBetweenSets * 100));
      let isLastInGroup = false;
      if (exercise.groupType === 'superset' && exercise.groupId && workout) {
        const groupExercises = workout.workout.filter(ex => ex.groupId === exercise.groupId);
        isLastInGroup = groupExercises[groupExercises.length - 1]?.id === exId;
      }
      requestAnimationFrame(() => {
        tracking.markSetDone(exId, setIdx, effectiveRestSec);
        if (isMarkingDone && usePartnerStore.getState().activeId) usePartnerSession.getState().startRest(effectiveRestSec + (effectiveRestSec < 90 ? 15 : 30));

        // Auto-complete: if this was the last undone set, collapse the card
        // Guard updatedSets.length > 0 to avoid vacuous allDone=true on uninitialized logs
        const updatedSets = tracking.exerciseLogs[exId]?.sets ?? [];
        const allDone = updatedSets.length > 0 && updatedSets.every((s, i) => i === setIdx ? true : s.done);
        if (allDone) {
          setTimeout(() => handleMarkExerciseDoneRef.current(exId, exercise), 400);
        }
        // Un-complete: if a set was unchecked on a completed exercise, revert completion
        if (!isMarkingDone && tracking.exerciseLogs[exId]?.completed) {
          tracking.unmarkExerciseComplete(exId);
          setTrackedExercises(prev => {
            const n = new Set(prev);
            n.delete(exId);
            return n;
          });
        }
        // Superset auto-advance
        __DEV__ && console.log('[AutoAdvance] Check:', { isMarkingDone, groupId: exercise.groupId, groupType: exercise.groupType, isLastInGroup, allDone });
        if (isMarkingDone && exercise.groupId && ADVANCE_GROUP_TYPES.has(exercise.groupType ?? '')) {
          if (autoAdvanceTimeoutRef.current) clearTimeout(autoAdvanceTimeoutRef.current);
          if (!isLastInGroup) {
            // Advance to next exercise in group
            const delay = allDone ? 450 : 300;
            __DEV__ && console.log('[AutoAdvance] Mid-group → scheduling open next in', delay, 'ms');
            autoAdvanceTimeoutRef.current = setTimeout(() => {
              autoAdvanceTimeoutRef.current = null;
              const w = workoutRef.current;
              if (!w) { __DEV__ && console.log('[AutoAdvance] No workout ref'); return; }
              const nextEx = getNextGroupExercise(w, exId, exercise.groupId!, trackedExercisesRef.current);
              __DEV__ && console.log('[AutoAdvance] Next exercise:', nextEx?.name ?? 'null', 'tracked:', [...trackedExercisesRef.current]);
              if (nextEx) {
                advanceToExercise(nextEx.id);
              }
            }, delay);
          } else {
            // Last in group — immediately open first exercise for next round (rest timer runs in bg)
            pendingGroupRestRef.current = { groupId: exercise.groupId! };
            const openDelay = allDone ? 500 : 300;
            __DEV__ && console.log('[AutoAdvance] Last in group → scheduling open first in', openDelay, 'ms');
            autoAdvanceTimeoutRef.current = setTimeout(() => {
              autoAdvanceTimeoutRef.current = null;
              const w = workoutRef.current;
              if (!w) { __DEV__ && console.log('[AutoAdvance] No workout ref'); return; }
              const firstEx = getFirstRemainingGroupExercise(w, exercise.groupId!, exerciseLogsRef.current);
              __DEV__ && console.log('[AutoAdvance] First remaining:', firstEx?.name ?? 'null (all done)');
              if (firstEx) {
                advanceToExercise(firstEx.id);
              } else {
                setExpandedTrack(null);
              }
            }, openDelay);
          }
        } else {
          __DEV__ && console.log('[AutoAdvance] Skipped:', { isMarkingDone, groupId: exercise.groupId, groupType: exercise.groupType, hasType: ADVANCE_GROUP_TYPES.has(exercise.groupType ?? '') });
        }
      });
    }
  }, [tracking, ctx.restBetweenSets, workout, closeChip, advanceToExercise]);

  const handleMarkExerciseDone = useCallback((exId: string, exercise?: WorkoutExercise) => {
    if (!tracking.isWorkoutActive && workout) {
      tracking.startWorkout(workout, true);
    }
    const newTracked = new Set(trackedExercises);
    newTracked.add(exId);
    const exerciseCount = workout?.workout.length ?? 0;
    const isLastExercise = newTracked.size >= exerciseCount && exerciseCount > 0;
    setTrackedExercises(newTracked);
    const restSec = exercise
      ? (exercise.restSec ?? calculateRest(exercise.movementType as MovementType, Math.round(ctx.restBetweenSets * 100)))
      : 90;
    requestAnimationFrame(() => {
      tracking.markExerciseComplete(exId, isLastExercise ? 0 : restSec);
    });

    // Auto-collapse after 1s, then auto-expand next exercise
    setTimeout(() => {
      if (Platform.OS !== 'web') {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      }
      // Use refs for latest state (closure would be stale after 1s)
      const w = workoutRef.current;
      const logs = exerciseLogsRef.current;
      const allExs = w?.workout ?? [];
      const currentIdx = allExs.findIndex(e => e.id === exId);
      let nextEx: WorkoutExercise | null = null;
      for (let i = currentIdx + 1; i < allExs.length; i++) {
        if (!logs[allExs[i].id]?.completed) {
          nextEx = allExs[i];
          break;
        }
      }
      // Also check core finisher if no main exercises left
      if (!nextEx && w?.coreFinisher) {
        for (const cf of w.coreFinisher) {
          if (!logs[cf.id]?.completed) { nextEx = cf; break; }
        }
      }

      if (nextEx) {
        setExpandedTrack(nextEx.id);
        if (!logs[nextEx.id]) {
          tracking.initExerciseLog(nextEx);
        }
        setTimeout(() => scrollToExercise(nextEx!.id), 200);
      } else {
        setExpandedTrack(null);
      }
    }, 1000);
  }, [tracking, ctx.restBetweenSets, workout, trackedExercises, scrollToExercise]);

  useEffect(() => {
    handleMarkExerciseDoneRef.current = handleMarkExerciseDone;
  }, [handleMarkExerciseDone]);

  const handleToggleMobilityDone = useCallback((exId: string) => {
    setDoneExercises((prev) => {
      const n = new Set(prev);
      if (n.has(exId)) n.delete(exId);
      else n.add(exId);
      return n;
    });
    setTrackedExercises((prev) => {
      const n = new Set(prev);
      if (n.has(exId)) n.delete(exId);
      else n.add(exId);
      return n;
    });
  }, []);

  const handleAddExercises = useCallback((exercises: WorkoutExercise[]) => {
    if (!workout) return;
    if (swapTargetExercise !== null && exercises.length === 1) {
      __DEV__ && console.log('[WorkoutScreen] Swapping exercise:', swapTargetExercise.name, '->', exercises[0].name);
      useAffinityStore.getState().recordSwapped(swapTargetExercise.name); // swapped out = a small step down
      const inCoreFinisher = workout.coreFinisher?.some(ex => ex.id === swapTargetExercise.id);
      const inCardio = swapTargetExercise.id.startsWith('cardio-');
      let updated: GeneratedWorkout;
      if (inCardio) {
        const cardioIdx = parseInt(swapTargetExercise.id.replace('cardio-', ''), 10);
        const existingCardio = workout.cardio[cardioIdx];
        updated = {
          ...workout,
          cardio: workout.cardio.map((c, i) =>
            i === cardioIdx ? { ...existingCardio, name: exercises[0].name } : c
          ),
        };
      } else if (inCoreFinisher) {
        updated = {
          ...workout,
          coreFinisher: workout.coreFinisher!.map(ex =>
            ex.id === swapTargetExercise.id ? { ...exercises[0], id: swapTargetExercise.id } : ex
          ),
        };
      } else {
        updated = {
          ...workout,
          workout: workout.workout.map(ex =>
            ex.id === swapTargetExercise.id
              ? {
                  ...exercises[0],
                  id: swapTargetExercise.id,
                  // Preserve superset/circuit membership through a swap
                  groupId: swapTargetExercise.groupId ?? null,
                  groupType: swapTargetExercise.groupType ?? null,
                }
              : ex
          ),
        };
      }
      setWorkout(updated);
      tracking.setCurrentGeneratedWorkout(updated);
      // The replacement keeps the old exercise id — drop the old log so the
      // wheels re-initialize from the new movement's metadata.
      tracking.clearExerciseLog(swapTargetExercise.id);
      setSwapTargetExercise(null);
    } else {
      __DEV__ && console.log('[WorkoutScreen] Adding', exercises.length, 'exercise(s) to workout');
      const updated = { ...workout, workout: [...workout.workout, ...exercises] };
      setWorkout(updated);
      tracking.setCurrentGeneratedWorkout(updated);
      setSwapTargetExercise(null);
    }
  }, [workout, swapTargetExercise, tracking]);

  const handleOpenAddSheet = useCallback((mode: AddMode) => {
    setSwapTargetExercise(null);
    setAddSheetMuscleFilter('');
    setAddMenuVisible(false);
    setAddSheetMode(mode);
    setTimeout(() => setAddSheetVisible(true), 100);
  }, []);

  const performDeleteExercise = useCallback((exId: string) => {
    const workout = workoutRef.current;
    if (!workout) return;
    const inMain = workout.workout.some(ex => ex.id === exId);
    const inCoreFinisher = workout.coreFinisher?.some(ex => ex.id === exId);
    let updated: GeneratedWorkout;
    if (inMain) {
      // Remove, then dissolve any group left with a single member — an
      // orphaned "superset of one" renders as a broken group header.
      const remaining = workout.workout.filter(ex => ex.id !== exId);
      const groupCounts = new Map<string, number>();
      remaining.forEach(ex => {
        if (ex.groupId) groupCounts.set(ex.groupId, (groupCounts.get(ex.groupId) ?? 0) + 1);
      });
      updated = {
        ...workout,
        workout: remaining.map(ex =>
          ex.groupId && (groupCounts.get(ex.groupId) ?? 0) < 2
            ? { ...ex, groupId: null, groupType: null }
            : ex
        ),
      };
    } else if (inCoreFinisher) {
      updated = { ...workout, coreFinisher: workout.coreFinisher!.filter(ex => ex.id !== exId) };
    } else {
      const sessions75 = (workout as any).sessions75Hard;
      if (sessions75) {
        const updatedSessions = sessions75.map((s: any) => ({
          ...s,
          exercises: s.exercises.filter((ex: any) => ex.id !== exId),
        }));
        updated = { ...workout, sessions75Hard: updatedSessions } as GeneratedWorkout;
      } else {
        return;
      }
    }
    setWorkout(updated);
    tracking.setCurrentGeneratedWorkout(updated);
    tracking.clearExerciseLog(exId);
    setSwipeOpenId(null);
    __DEV__ && console.log('[WorkoutScreen] Deleted exercise:', exId);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [tracking]);


  const handleSwapExercise = useCallback((ex: WorkoutExercise) => {
    __DEV__ && console.log('[WorkoutScreen] Initiating swap for:', ex.name);
    setSwapTargetExercise(ex);
    const firstMuscle = ex.muscleGroup.split(',')[0].trim().toLowerCase();
    setAddSheetMuscleFilter(firstMuscle);
    setAddSheetMode('exercise');
    setSwipeOpenId(null);
    setTimeout(() => setAddSheetVisible(true), 100);
  }, []);
  const handleDeleteExercise = useCallback((exId: string) => {
    const w = workoutRef.current;
    if (!w) return;
    const ex = w.workout.find(e => e.id === exId);
    // Deleting from a 2-member superset would orphan the partner — ask
    // whether to swap in a replacement instead. Larger groups just shrink.
    if (ex?.groupId) {
      const members = w.workout.filter(e => e.groupId === ex.groupId);
      if (members.length === 2) {
        const other = members.find(m => m.id !== exId);
        setSupersetPrompt({ kind: 'delete', ex, otherName: other?.name ?? 'The other movement' });
        return;
      }
    }
    performDeleteExercise(exId);
  }, [performDeleteExercise, handleSwapExercise]);

  // Overflow ("…") menu on each log panel. Exposes Delete / Swap / Recommend
  // more / Recommend less. The "recommend" options write to the existing
  // `exercisePreferences` map in AppContext (same system ExerciseDetailDrawer
  // uses) — the engine reads those at generation time via
  // workoutEngine.ts scoring stage, so selections persist and bias future
  // generations. We key on the stable engine ID (exerciseRef.id) because the
  // engine scoring looks up by ZealExercise.id, not the per-session
  // WorkoutExercise id.
  const handleExerciseMenu = useCallback((ex: WorkoutExercise) => {
    const stableId = (ex.exerciseRef as any)?.id ?? ex.id;
    const currentPref: ExercisePreference = (ctx.exercisePreferences[stableId] ?? 'neutral') as ExercisePreference;
    const isLiked = currentPref === 'liked';
    const isDisliked = currentPref === 'disliked';

    const applyPref = (next: 'liked' | 'disliked') => {
      // Pro gate — matches the ExerciseDetailDrawer behavior.
      if (!hasPro) {
        showProGate('exercisePrefs', openPaywall);
        return;
      }
      const final: ExercisePreference = currentPref === next ? 'neutral' : next;
      ctx.saveExercisePreferences({ ...ctx.exercisePreferences, [stableId]: final });
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
    };

    const moreLabel = isLiked ? 'Recommend more often ✓' : 'Recommend more often';
    const lessLabel = isDisliked ? 'Recommend less often ✓' : 'Recommend less often';

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: ex.name,
          options: ['Cancel', 'Swap', 'Delete', moreLabel, lessLabel],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 2,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) handleSwapExercise(ex);
          else if (buttonIndex === 2) handleDeleteExercise(ex.id);
          else if (buttonIndex === 3) applyPref('liked');
          else if (buttonIndex === 4) applyPref('disliked');
        },
      );
    } else {
      Alert.alert(ex.name, undefined, [
        { text: 'Swap', onPress: () => handleSwapExercise(ex) },
        { text: 'Delete', style: 'destructive', onPress: () => handleDeleteExercise(ex.id) },
        { text: moreLabel, onPress: () => applyPref('liked') },
        { text: lessLabel, onPress: () => applyPref('disliked') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }, [ctx, hasPro, openPaywall, handleSwapExercise, handleDeleteExercise]);

  const commitWorkoutList = useCallback((list: WorkoutExercise[]) => {
    const cur = workoutRef.current;
    if (!cur) return;
    const updatedW = { ...cur, workout: list };
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setWorkout(updatedW);
    tracking.setCurrentGeneratedWorkout(updatedW);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [tracking]);

  // The incoming exercise takes the member's superset slot; the member moves
  // out as a standalone directly below the group.
  const applySupersetReplace = useCallback((moving: WorkoutExercise, memberId: string) => {
    const cur = workoutRef.current;
    if (!cur) return;
    const list = cur.workout.filter(e => e.id !== moving.id);
    const memberIdx = list.findIndex(e => e.id === memberId);
    if (memberIdx === -1) return;
    const member = list[memberIdx];
    list[memberIdx] = { ...moving, groupId: member.groupId, groupType: member.groupType };
    let end = memberIdx;
    while (end + 1 < list.length && list[end + 1].groupId === member.groupId) end++;
    list.splice(end + 1, 0, { ...member, groupId: null, groupType: null });
    commitWorkoutList(list);
    setSupersetPrompt(null);
  }, [commitWorkoutList]);

  // Boundary drop resolved as a plain reorder: standalone directly above the group.
  const applySupersetPlaceAbove = useCallback((moving: WorkoutExercise, groupId: string) => {
    const cur = workoutRef.current;
    if (!cur) return;
    const list = cur.workout.filter(e => e.id !== moving.id);
    const firstIdx = list.findIndex(e => e.groupId === groupId);
    list.splice(firstIdx === -1 ? list.length : firstIdx, 0, moving);
    commitWorkoutList(list);
    setSupersetPrompt(null);
  }, [commitWorkoutList]);

  const handleDropToIndex = useCallback((movingIds: string[], insertIdx: number, joinGroupId?: string | null) => {
    const w = workoutRef.current;
    if (!w) return;
    const exercises = [...w.workout];
    const movingExercises = exercises.filter(e => movingIds.includes(e.id));
    const remaining = exercises.filter(e => !movingIds.includes(e.id));
    let targetId: string | null = null;
    for (let i = insertIdx; i < exercises.length; i++) {
      if (!movingIds.includes(exercises[i].id)) {
        targetId = exercises[i].id;
        break;
      }
    }
    if (targetId) {
      const targetNewIdx = remaining.findIndex(e => e.id === targetId);
      remaining.splice(targetNewIdx, 0, ...movingExercises);
    } else {
      remaining.push(...movingExercises);
    }

    // Membership follows where it lands. Dropped between two members of a
    // superset/circuit, it joins that group. Dropped anywhere else, it stands
    // alone (a member dragged out leaves its group). A group left with a single
    // movement dissolves.
    if (movingExercises.length === 1) {
      const moving = movingExercises[0];
      const newIdx = remaining.findIndex(e => e.id === moving.id);
      const prevEx = remaining[newIdx - 1];
      const nextEx = remaining[newIdx + 1];
      if (joinGroupId !== undefined) {
        // The drag already decided: join that group, or stand alone.
        if (joinGroupId) {
          const member = remaining.find(e => e.id !== moving.id && e.groupId === joinGroupId);
          remaining[newIdx] = member
            ? { ...moving, groupId: joinGroupId, groupType: member.groupType }
            : { ...moving, groupId: null, groupType: null };
        } else if (moving.groupId) {
          remaining[newIdx] = { ...moving, groupId: null, groupType: null };
        }
      } else {
        const inside = !!prevEx?.groupId && prevEx.groupId === nextEx?.groupId;
        if (inside) {
          if (moving.groupId !== prevEx.groupId) {
            remaining[newIdx] = { ...moving, groupId: prevEx.groupId, groupType: prevEx.groupType };
          }
        } else if (moving.groupId) {
          remaining[newIdx] = { ...moving, groupId: null, groupType: null };
        }
      }
      // Dissolve any group that now has a lone member.
      const counts = new Map<string, number>();
      remaining.forEach(e => { if (e.groupId) counts.set(e.groupId, (counts.get(e.groupId) ?? 0) + 1); });
      remaining.forEach((e, i) => {
        if (e.groupId && (counts.get(e.groupId) ?? 0) < 2) remaining[i] = { ...e, groupId: null, groupType: null };
      });
    }

    const updated = { ...w, workout: remaining };
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setWorkout(updated);
    tracking.setCurrentGeneratedWorkout(updated);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [tracking]);
  handleDropToIndexRef.current = handleDropToIndex;

  const handleMoveExercise = useCallback((exId: string, direction: 'up' | 'down') => {
    if (!workout) return;
    const exercises = [...workout.workout];
    const idx = exercises.findIndex(e => e.id === exId);
    if (idx === -1) return;
    const ex = exercises[idx];

    if (ex.groupId) {
      const groupIndices: number[] = [];
      exercises.forEach((e, i) => { if (e.groupId === ex.groupId) groupIndices.push(i); });
      const first = groupIndices[0];
      const last = groupIndices[groupIndices.length - 1];
      const groupLen = groupIndices.length;

      if (direction === 'up' && first > 0) {
        const prevEx = exercises[first - 1];
        if (prevEx.groupId && prevEx.groupId !== ex.groupId) {
          const prevStart = exercises.findIndex(e => e.groupId === prevEx.groupId);
          const items = exercises.splice(first, groupLen);
          exercises.splice(prevStart, 0, ...items);
        } else {
          const items = exercises.splice(first, groupLen);
          exercises.splice(first - 1, 0, ...items);
        }
      } else if (direction === 'down' && last < exercises.length - 1) {
        const nextEx = exercises[last + 1];
        if (nextEx.groupId && nextEx.groupId !== ex.groupId) {
          const nextGroupIndices: number[] = [];
          exercises.forEach((e, i) => { if (e.groupId === nextEx.groupId) nextGroupIndices.push(i); });
          const nextLast = nextGroupIndices[nextGroupIndices.length - 1];
          const items = exercises.splice(first, groupLen);
          exercises.splice(nextLast - groupLen + 1, 0, ...items);
        } else {
          const items = exercises.splice(first, groupLen);
          exercises.splice(first + 1, 0, ...items);
        }
      }
    } else {
      if (direction === 'up' && idx > 0) {
        const prevEx = exercises[idx - 1];
        if (prevEx.groupId) {
          const prevStart = exercises.findIndex(e => e.groupId === prevEx.groupId);
          exercises.splice(idx, 1);
          exercises.splice(prevStart, 0, ex);
        } else {
          [exercises[idx - 1], exercises[idx]] = [exercises[idx], exercises[idx - 1]];
        }
      } else if (direction === 'down' && idx < exercises.length - 1) {
        const nextEx = exercises[idx + 1];
        if (nextEx.groupId) {
          const nextGroupIndices: number[] = [];
          exercises.forEach((e, i) => { if (e.groupId === nextEx.groupId) nextGroupIndices.push(i); });
          const nextLast = nextGroupIndices[nextGroupIndices.length - 1];
          exercises.splice(idx, 1);
          exercises.splice(nextLast, 0, ex);
        } else {
          [exercises[idx], exercises[idx + 1]] = [exercises[idx + 1], exercises[idx]];
        }
      }
    }

    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setWorkout({ ...workout, workout: exercises });
  }, [workout]);

  const _handleSwapWarmup = useCallback((idx: number) => {
    if (!workout) return;
    const newWarmup = [...workout.warmup];
    const alternatives = [
      { name: 'High Knees', description: '30 seconds of high knees to elevate heart rate.', swappable: true },
      { name: 'Butt Kicks', description: '30 seconds of butt kicks for hamstring activation.', swappable: true },
      { name: 'Shoulder Circles', description: 'Large arm circles, 10 each direction.', swappable: true },
    ];
    newWarmup[idx] = alternatives[idx % alternatives.length];
    setWorkout({ ...workout, warmup: newWarmup });
  }, [workout]);

  const _handleRemoveWarmup = useCallback((idx: number) => {
    if (!workout) return;
    setWorkout({ ...workout, warmup: workout.warmup.filter((_, i) => i !== idx) });
  }, [workout]);

  const handleStartWorkout = useCallback(() => {
    if (!workout) return;
    tracking.startWorkout(workout);
    // Starting goes straight into the guided walk-through; the list is one tap away.
    // The Live Activity follows the session automatically (LiveActivitySync).
    setWalkthroughVisible(true);
  }, [workout, tracking]);

  const handleCompleteWorkout = useCallback(() => {
    Alert.alert(
      'Finish Workout?',
      'Save this session, or discard it without logging anything.',
      [
        { text: 'Keep Going', style: 'cancel' },
        {
          text: 'Discard Workout',
          style: 'destructive',
          onPress: () => {
            tracking.resetWorkout();
          },
        },
        {
          text: 'Finish & Save',
          onPress: () => {
            tracking.beginPostWorkout();
          },
        },
      ],
    );
  }, [tracking]);

  const trackedCount = trackedExercises.size;
  const totalExercises = workout?.workout.length ?? 0;
  const currentStyle = workout?.style ?? ctx.workoutStyle;
  const currentAccent = WORKOUT_STYLE_COLORS[currentStyle] ?? accent;

  const hasCardio = ctx.addCardio && (workout?.cardio.length ?? 0) > 0;
  if (workout) {
    __DEV__ && console.log('[WorkoutScreen] Component visibility:', {
      hasCardio,
      addCardioToggle: ctx.addCardio,
      cardioCount: workout.cardio?.length ?? 0,
      coreFinisherToggle: ctx.coreFinisher,
      coreFinisherCount: workout.coreFinisher?.length ?? 0,
      showCore: ctx.coreFinisher && (workout.coreFinisher?.length ?? 0) > 0,
    });
  }

  const playCircleBg = currentAccent;
  const playIconColor = '#fff';

  const sessions75Hard = workout?.sessions75Hard ?? null;

  /**
   * Where a dragged exercise would land for a finger at `pageY`, using the rows' on-screen
   * rects measured when the drag started. For a single exercise it also says whether the
   * drop joins a superset/circuit (`join` = its group id) or stands alone (`join` = null):
   *  - over the block (below its top edge, down to the last member's bottom) → joins, in the
   *    gap under the finger;
   *  - on the block's top edge, or past its bottom edge → stands alone, just outside it.
   * A whole group being moved never joins another.
   */
  const resolveDragTarget = (pageY: number): { insertIdx: number; join: string | null } => {
    const all = workoutRef.current?.workout ?? [];
    const rects = dragRectsRef.current;
    const moving = dragMovingIds.current;
    const rest = all.filter(e => !moving.includes(e.id));
    let insertIdx = all.length;
    for (const e of rest) {
      const r = rects?.get(e.id);
      if (!r) continue;
      if (pageY < r.top + r.height / 2) { insertIdx = all.findIndex(x => x.id === e.id); break; }
    }
    let join: string | null = null;
    if (moving.length === 1 && rects) {
      const groups = new Map<string, WorkoutExercise[]>();
      rest.forEach(e => { if (e.groupId) groups.set(e.groupId, [...(groups.get(e.groupId) ?? []), e]); });
      groups.forEach((members, gid) => {
        if (members.length < 2) return;
        const first = rects.get(members[0].id);
        const last = rects.get(members[members.length - 1].id);
        if (!first || !last) return;
        const EDGE = 14;
        if (pageY > first.top + EDGE && pageY <= last.top + last.height) {
          join = gid;
          // The gap under the finger, among this block's members only.
          let at = all.findIndex(x => x.id === members[members.length - 1].id) + 1;
          for (const m of members) {
            const r = rects.get(m.id);
            if (r && pageY < r.top + r.height / 2) { at = all.findIndex(x => x.id === m.id); break; }
          }
          insertIdx = at;
        }
      });
    }
    return { insertIdx: moving.length > 1 ? constrainInsertIdx(insertIdx, all, moving) : insertIdx, join };
  };

  const createDragPanResponder = useCallback((exId: string, moveGroup: boolean, lift = false) => {
    // `lift` mode: the whole row (or a superset header) is the handle after a short
    // press-and-hold. The responder only claims the touch once armed, so taps and
    // scrolling behave as before. Handles (edit mode) grab immediately.
    let armed = false;
    let armTimer: ReturnType<typeof setTimeout> | null = null;
    let lockedScroll = false;
    let touchStart: { x: number; y: number } | null = null;
    const disarm = () => {
      armed = false;
      if (armTimer) { clearTimeout(armTimer); armTimer = null; }
      if (lockedScroll) { lockedScroll = false; if (activeDragIdRef.current === null) setScrollEnabled(true); }
    };

    const moveGhost = (pageY: number) => {
      dragGhostAnim.setValue(pageY - dragRootOffsetRef.current - 30);
    };
    const resetDrag = () => {
      workoutRef.current?.workout?.forEach(ex => { rowTranslateAnims.current.get(ex.id)?.setValue(0); });
      prevInsertIdxRef.current = null;
      prevJoinRef.current = undefined;
      dragRectsRef.current = null;
      dragMovingIds.current = [];
      setActiveDragId(null);
      activeDragIdRef.current = null;
      setScrollEnabled(true);
      setDragInsertIdx(null);
      setDragJoinGroupId(null);
      setDragGhostItems([]);
    };

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => !lift,
      onStartShouldSetPanResponderCapture: (evt) => {
        if (!lift) return true;
        disarm();
        touchStart = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
        armTimer = setTimeout(() => {
          armed = true;
          // Lock the list now (the finger is still), so the native scroll can't steal the drag.
          lockedScroll = true; setScrollEnabled(false);
          if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }, 320);
        return false;
      },
      onMoveShouldSetPanResponder: () => !lift || armed,
      onMoveShouldSetPanResponderCapture: () => !lift || armed,
      onPanResponderTerminationRequest: () => !lift,
      onPanResponderGrant: (evt) => {
        const allExNow = workoutRef.current?.workout ?? [];
        const ex = allExNow.find(e => e.id === exId);
        const ids = (moveGroup && ex?.groupId)
          ? allExNow.filter(e => e.groupId === ex.groupId).map(e => e.id)
          : [exId];
        dragMovingIds.current = ids;
        const items = ids.map(id => allExNow.find(e => e.id === id)).filter(Boolean) as WorkoutExercise[];
        setDragGhostItems(items);
        dragStartPageY.current = evt.nativeEvent.pageY;
        dragOriginIdxRef.current = allExNow.findIndex(e => e.id === exId);
        prevInsertIdxRef.current = null;
        prevJoinRef.current = undefined;

        // Measure every row (and the screen origin) once, at grab, before any row has been
        // slid aside (measuring mid-slide would bake the offsets into the rects). The list
        // is already locked from the moment the hold armed, so it can't shift under us.
        const measureAll = () => {
          const rects = new Map<string, { top: number; height: number }>();
          let pending = allExNow.length + 1;
          const settle = () => {
            if (--pending > 0) return;
            const sectionPgY = baseSectionPageY.current - scrollOffsetRef.current;
            allExNow.forEach(e => {
              if (rects.has(e.id)) return;
              const l = rowLayoutsRef.current.get(e.id);
              if (l) rects.set(e.id, { top: sectionPgY + l.y, height: l.height });
            });
            dragRectsRef.current = rects;
          };
          allExNow.forEach(e => {
            const node = rowWrapRefs.current.get(e.id);
            if (node?.measureInWindow) node.measureInWindow((_x: number, y: number, _w: number, h: number) => { rects.set(e.id, { top: y, height: h }); settle(); });
            else settle();
          });
          if (dragRootRef.current?.measureInWindow) dragRootRef.current.measureInWindow((_x, y) => { dragRootOffsetRef.current = y; settle(); });
          else settle();
        };
        dragRectsRef.current = null;
        measureAll();

        moveGhost(evt.nativeEvent.pageY);
        setActiveDragId(exId);
        activeDragIdRef.current = exId;
        setScrollEnabled(false);
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      },
      onPanResponderMove: (evt) => {
        const pageY = evt.nativeEvent.pageY;
        moveGhost(pageY);
        if (!dragRectsRef.current) return;
        const allExNow = workoutRef.current?.workout ?? [];
        const { insertIdx, join } = resolveDragTarget(pageY);
        if (insertIdx === prevInsertIdxRef.current && join === prevJoinRef.current) return;
        if (join !== prevJoinRef.current && Platform.OS !== 'web') Haptics.selectionAsync();
        prevInsertIdxRef.current = insertIdx;
        prevJoinRef.current = join;
        setDragInsertIdx(insertIdx);
        setDragJoinGroupId(join);
        // Open a gap where it will land: rows between the origin and the target slide aside.
        const rects = dragRectsRef.current;
        const originIdx = dragOriginIdxRef.current;
        const draggedHeight = dragMovingIds.current.reduce((sum, id) => sum + (rects.get(id)?.height ?? 0), 0) || 60;
        allExNow.forEach((ex, i) => {
          if (dragMovingIds.current.includes(ex.id)) return;
          let shift = 0;
          if (originIdx < insertIdx && i > originIdx && i < insertIdx) shift = -draggedHeight;
          else if (originIdx >= insertIdx && i >= insertIdx && i < originIdx) shift = draggedHeight;
          RNAnimated.spring(getRowTranslateAnim(ex.id, rowTranslateAnims.current), {
            toValue: shift, tension: 260, friction: 24, useNativeDriver: true,
          }).start();
        });
      },
      onPanResponderRelease: (evt) => {
        disarm();
        const moving = dragMovingIds.current;
        if (moving.length > 0 && dragRectsRef.current) {
          const { insertIdx, join } = resolveDragTarget(evt.nativeEvent.pageY);
          (workoutRef.current?.workout ?? []).forEach(ex => { rowTranslateAnims.current.get(ex.id)?.setValue(0); });
          handleDropToIndexRef.current(moving, insertIdx, moving.length === 1 ? join : undefined);
        }
        resetDrag();
      },
      onPanResponderTerminate: () => {
        disarm();
        resetDrag();
      },
    });

    // Raw touch events reach the row even when the responder was never granted (a tap, or a
    // scroll that took over). Without these, the 320 ms hold timer kept running through a
    // scroll or after a lifted finger, locked the list, and nothing ever unlocked it: the list
    // would stop scrolling after a few uses.
    (responder as any).touchGuards = {
      onTouchMove: (evt: any) => {
        if (!lift || armed || !armTimer || !touchStart) return;
        const dx = evt.nativeEvent.pageX - touchStart.x;
        const dy = evt.nativeEvent.pageY - touchStart.y;
        // Finger is travelling: that's a scroll, not a press-and-hold.
        if (dx * dx + dy * dy > 64) disarm();
      },
      onTouchEnd: () => { if (lift && activeDragIdRef.current === null) disarm(); },
      onTouchCancel: () => { if (lift && activeDragIdRef.current === null) disarm(); },
    };
    return responder;
  }, [dragGhostAnim]);

  // Press-and-hold anywhere on a row to lift it (see createDragPanResponder).
  const liftResponderMap = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  const groupLiftMap = useRef<Map<string, ReturnType<typeof PanResponder.create>>>(new Map());
  const getGroupLiftHandlers = useCallback((exId: string) => {
    if (!groupLiftMap.current.has(exId)) {
      groupLiftMap.current.set(exId, createDragPanResponder(exId, true, true));
    }
    const r = groupLiftMap.current.get(exId)!;
    return { ...r.panHandlers, ...(r as any).touchGuards };
  }, [createDragPanResponder]);
  const getLiftHandlers = useCallback((exId: string) => {
    if (!liftResponderMap.current.has(exId)) {
      liftResponderMap.current.set(exId, createDragPanResponder(exId, false, true));
    }
    const r = liftResponderMap.current.get(exId)!;
    return { ...r.panHandlers, ...(r as any).touchGuards };
  }, [createDragPanResponder]);

  const renderGripDots = useCallback((ex: WorkoutExercise) => {
    if (!editMode) return null;
    if (!gripPanResponderMap.current.has(ex.id)) {
      gripPanResponderMap.current.set(ex.id, createDragPanResponder(ex.id, false));
    }
    const pr = gripPanResponderMap.current.get(ex.id)!;
    const isMoving = activeDragIdRef.current !== null && dragMovingIds.current.includes(ex.id);
    return (
      <View
        {...pr.panHandlers}
        style={[styles.gripDots, isMoving && { opacity: 0.25 }]}
      >
        <View style={styles.menuIconContainer}>
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
        </View>
      </View>
    );
  }, [colors.textMuted, createDragPanResponder, editMode]);

  const renderGroupGripDots = useCallback((ex: WorkoutExercise) => {
    if (!editMode) return null;
    if (!groupGripPanResponderMap.current.has(ex.id)) {
      groupGripPanResponderMap.current.set(ex.id, createDragPanResponder(ex.id, true));
    }
    const pr = groupGripPanResponderMap.current.get(ex.id)!;
    const isMoving = activeDragIdRef.current !== null && dragMovingIds.current.includes(ex.id);
    return (
      <View
        {...pr.panHandlers}
        style={[styles.gripDots, isMoving && { opacity: 0.25 }]}
      >
        <View style={styles.menuIconContainer}>
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
          <View style={[styles.hamburgerLine, { backgroundColor: colors.textMuted }]} />
        </View>
      </View>
    );
  }, [currentAccent, createDragPanResponder, editMode]);

  const cfData = useMemo(() => {
    if (!workout || currentStyle !== 'CrossFit') return null;
    const strength = workout.workout.filter((ex) => ex.groupType !== 'circuit');
    const metcon = workout.workout.filter((ex) => ex.groupType === 'circuit');
    return { strength, metcon };
  }, [workout, currentStyle]);

  const hiitRounds = useMemo(() => {
    if (!workout || currentStyle !== 'HIIT') return 3;
    const first = workout.workout[0];
    return first ? first.sets : 3;
  }, [workout, currentStyle]);

  const hiitTotalTime = useMemo(() => {
    if (!workout || currentStyle !== 'HIIT') return 0;
    let total = 0;
    for (const ex of workout.workout) {
      const workSec = parseInt(ex.reps, 10) || 40;
      const restMatch = ex.rest.match(/(\d+)/);
      const restSec = restMatch ? parseInt(restMatch[1], 10) : 20;
      total += workSec + restSec;
    }
    return Math.round((total * hiitRounds) / 60);
  }, [workout, currentStyle, hiitRounds]);

  const restFor = useCallback((ex: WorkoutExercise) => (
    ex.restSec ?? calculateRest(ex.movementType as MovementType, Math.round(ctx.restBetweenSets * 100))
  ), [ctx.restBetweenSets]);

  const renderTrackButton = useCallback((ex: WorkoutExercise) => {
    const isExpanded = expandedTrack === ex.id;
    const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
    // Edit mode: no chevron; the minus sits on the left and the handle on the right.
    if (editMode) return null;
    return (
      <Pressable
        onPress={() => handleToggleTrackPanel(ex.id, ex)}
        hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
        style={({ pressed }) => [
          styles.trackDisclosureButton,
          {
            opacity: isCompleted ? 0.48 : pressed ? 0.78 : 1,
          },
        ]}
      >
        <PlatformIcon
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={colors.textMuted}
          strokeWidth={2.4}
        />
      </Pressable>
    );
  }, [expandedTrack, tracking.exerciseLogs, colors.textMuted, handleToggleTrackPanel, editMode]);

  const renderTrackingPanel = useCallback((ex: WorkoutExercise) => {
    if (expandedTrack !== ex.id) return null;
    const trackStyle = currentStyle;
    const isStrengthStyle = ['Strength', 'Bodybuilding'].includes(trackStyle);
    const isCrossFit = trackStyle === 'CrossFit';
    const isCFStrengthEx = isCrossFit && (cfData?.strength.some(s => s.id === ex.id) ?? false);
    const isCFMetconEx = isCrossFit && !isCFStrengthEx;
    const isHIIT = trackStyle === 'HIIT';
    const isCardioStyle = trackStyle === 'Cardio';
    const isHyrox = trackStyle === 'Hyrox';
    const isMobility = ['Mobility', 'Pilates'].includes(trackStyle);

    const log = tracking.exerciseLogs[ex.id];
    const suggestion = tracking.getExerciseSuggestion(ex);
    const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
    const isInSuperset = ex.groupType === 'superset';
    const mutedWheelColor = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    const wheelBg = isDark ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.30)';

    if (!isHyrox) {
      const targetReps = parseInt(ex.reps, 10) || 8;
      const isDumbbell = ex.equipment.toLowerCase().includes('dumbbell');
      const exName = (ex.name ?? '').toLowerCase();
      const { isRepsOnly, isHoldForTime, isCaloriesMovement, isDistanceOnly, isWeightDistance } = getExerciseTrackingType(ex);

      const metricDefault = isHoldForTime
        ? parseSecondsFromRepsLabel(ex.reps ?? '')
        : isCaloriesMovement
          ? (parseNumberPrefix(ex.reps ?? '') ?? 10)
          : isDistanceOnly || isWeightDistance
            ? (parseNumberPrefix(ex.reps ?? '') ?? 100)
            : targetReps;

      const setsData = log?.sets ?? Array.from({ length: ex.sets }, (_, i) => ({
        setNumber: i + 1,
        weight: isRepsOnly ? 0 : isDumbbell
          ? Math.round(suggestion.suggestedWeight / 2.5) * 2.5
          : Math.round(suggestion.suggestedWeight / 5) * 5,
        reps: metricDefault,
        done: false,
      }));
      const lastSets = tracking.getLastSetsForExercise(ex.name);
      const panelTitle = isCaloriesMovement ? 'Log calories'
        : isHoldForTime ? 'Log holds'
        : isDistanceOnly ? 'Log distance'
        : isWeightDistance ? 'Log carries'
        : isRepsOnly ? 'Log reps'
        : 'Log sets';
      const formatHoldTime = (s: number): string => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return m > 0 ? `${m}:${sec.toString().padStart(2, '0')}` : `${sec}s`;
      };
      return (
        <View style={[
          styles.trackPanel,
          { backgroundColor: 'transparent', borderTopColor: `${colors.border}30` },
        ]}>
          <Pressable
            onPress={() => { if (activeEditCell) closeChip(); }}
            style={[
              styles.logSetsCard,
              {
                backgroundColor: isDark ? 'rgba(20,20,20,0.98)' : 'rgba(0,0,0,0.04)',
                borderColor: isDark ? `${colors.border}55` : `${colors.border}40`,
              },
            ]}
          >
            <View style={styles.trackPanelHeader}>
              <View style={styles.trackPanelTitleRow}>
                <TouchableOpacity
                  onPress={() => handleExerciseTap(ex)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <PlatformIcon name="info" size={14} color={colors.textMuted} strokeWidth={2} />
                  <Text style={{ fontSize: 11, ...FONT.medium, color: colors.textMuted }}>Details</Text>
                </TouchableOpacity>
                {isRepsOnly && (
                  <View style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 6 }}>
                    <Text style={{ fontSize: 10, color: colors.textMuted, ...FONT.medium }}>Bodyweight</Text>
                  </View>
                )}
                <View style={{ flex: 1 }} />
                {setsData.length > 0 && (
                  <SetProgressDots setsData={setsData} accent={currentAccent} borderColor={colors.border} />
                )}
                {/* Overflow menu — swap / delete / recommend more / less. Writes
                    to AppContext.exercisePreferences (same system used by the
                    ExerciseDetailDrawer + engine scoring), so selections bias
                    future generations of this style/split. */}
                <TouchableOpacity
                  onPress={() => handleExerciseMenu(ex)}
                  activeOpacity={0.6}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ marginLeft: 8, padding: 2 }}
                  accessibilityLabel="Exercise options"
                  accessibilityRole="button"
                >
                  <PlatformIcon name="more-horizontal" size={18} color={colors.textMuted} strokeWidth={2} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.trackTableHeader}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.trackTableCol, styles.trackSetNumCol, { color: colors.textSecondary }]}>Set</Text>
                {!isRepsOnly && !isHoldForTime && !isCaloriesMovement && !isDistanceOnly && (
                  <Text style={[styles.trackTableCol, { color: colors.textSecondary, flex: 2, textAlign: 'center' as const }]}>
                    {`Weight${isDumbbell ? ' ea.' : ''}`}
                  </Text>
                )}
                <Text style={[styles.trackTableCol, { color: colors.textSecondary, flex: 1, textAlign: 'center' as const }]}>
                  {isHoldForTime ? 'Time (mm:ss)' : isCaloriesMovement ? 'Cals' : (isDistanceOnly || isWeightDistance) ? 'Dist (m)' : 'Reps'}
                </Text>
              </View>
              <View style={{ width: 76 }} />
            </View>

            {/* First-time weight chip tooltip */}
            {showWeightTip && !isRepsOnly && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 8,
                paddingHorizontal: 14,
                marginBottom: 4,
                borderRadius: 10,
                backgroundColor: `${currentAccent}18`,
              }}>
                <Text style={{ fontSize: 12, ...FONT.medium, color: currentAccent }}>
                  Tap any weight or reps to adjust
                </Text>
              </View>
            )}

            {setsData.map((set, setIdx) => {
              const hasWeight = !isRepsOnly && !isHoldForTime && !isCaloriesMovement && !isDistanceOnly;
              const isWeightActive = activeEditCell?.exId === ex.id && activeEditCell?.setIdx === setIdx && activeEditCell?.field === 'weight';
              const isRepsActive = activeEditCell?.exId === ex.id && activeEditCell?.setIdx === setIdx && activeEditCell?.field === 'reps';
              const repsPickerValues = isHoldForTime ? TIME_VALUES_SECONDS
                : isCaloriesMovement ? CALORIES_VALUES
                : (isDistanceOnly || isWeightDistance) ? DISTANCE_VALUES_METERS
                : REPS_VALUES;
              const setKey = `${ex.id}_${setIdx}`;
              // Set-input chip surface — matches STYLE.md § 10 input convention
              // so the set inputs share visual language with the rest of the app.
              const chipBg = colors.cardSecondary;
              // First uncompleted set = active/"next up" row
              const firstUndoneIdx = setsData.findIndex(s => !s.done);
              const isNextUp = setIdx === firstUndoneIdx;
              const chipInteractive = !set.done; // lock chips after logging
              return (
                <React.Fragment key={setIdx}>
                <SwipeableSetRow
                  id={setKey}
                  isOpen={swipeOpenSetKey === setKey}
                  onOpen={setSwipeOpenSetKey}
                  onDelete={() => tracking.removeSet(ex.id, setIdx)}
                  onLog={set.done || logEditMode ? undefined : () => handleToggleSet(ex.id, setIdx, ex)}
                  logColor={currentAccent}
                >
                  <SetRowPressable
                    done={set.done}
                    flashColor={currentAccent}
                    onPress={() => handleToggleSet(ex.id, setIdx, ex)}
                    style={[
                      styles.trackSetRow,
                      isNextUp && !set.done && { borderLeftWidth: 3, borderLeftColor: currentAccent, backgroundColor: `${currentAccent}08` },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8, opacity: set.done ? 0.5 : 1 }}>
                      <Text style={[styles.trackSetNumCol, { color: colors.textMuted, fontSize: 16, fontWeight: '700' as const, textAlign: 'center' as const }]}>
                        {set.setNumber}
                      </Text>
                      {hasWeight && (
                        isWeightActive && chipInteractive ? (
                          <TouchableOpacity
                            onPress={closeChip}
                            activeOpacity={0.85}
                            style={{ flex: 2 }}
                          >
                            <Animated.View
                              style={[
                                {
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: `${currentAccent}88`,
                                  backgroundColor: chipBg,
                                  alignItems: 'center' as const,
                                  justifyContent: 'center' as const,
                                },
                                chipExpandStyle,
                              ]}
                            >
                              <WheelPicker
                                values={isDumbbell ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
                                selectedValue={set.weight}
                                onValueChange={(v) => {
                                  tracking.updateSetLog(ex.id, setIdx, 'weight', v);
                                  // Show propagation toast if remaining undone sets have different weight
                                  const remaining = setsData.filter((s, i) => i > setIdx && !s.done);
                                  if (remaining.length > 0 && remaining.some(s => s.weight !== v)) {
                                    setWeightToast({ exId: ex.id, weight: v, count: remaining.length });
                                  } else {
                                    setWeightToast(null);
                                  }
                                }}
                                textColor={colors.text}
                                mutedColor={mutedWheelColor}
                                accentColor={currentAccent}
                                bgColor={isDark ? '#1c1c1c' : '#f0f0f0'}
                                visibleItems={3}
                              />
                            </Animated.View>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            onPress={chipInteractive ? () => openChip({ exId: ex.id, setIdx, field: 'weight' }) : undefined}
                            activeOpacity={chipInteractive ? 0.85 : 1}
                            style={{ flex: 2 }}
                            disabled={!chipInteractive}
                          >
                            <View
                              style={{
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: colors.border,
                                backgroundColor: chipBg,
                                alignItems: 'center' as const,
                                justifyContent: 'center' as const,
                                height: CHIP_H,
                                overflow: 'hidden' as const,
                              }}
                            >
                              <WheelPicker
                                values={isDumbbell ? DUMBBELL_WEIGHT_VALUES : WEIGHT_VALUES}
                                selectedValue={set.weight}
                                onValueChange={(v) => tracking.updateSetLog(ex.id, setIdx, 'weight', v)}
                                textColor={colors.text}
                                visibleItems={1}
                              />
                              {chipInteractive && <PlatformIcon name="chevron-down" size={12} color={`${colors.textMuted}50`} style={{ position: 'absolute', right: 5, bottom: 3 }} />}
                            </View>
                          </TouchableOpacity>
                        )
                      )}
                      {isRepsActive && chipInteractive ? (
                        <TouchableOpacity
                          onPress={closeChip}
                          activeOpacity={0.85}
                          style={{ flex: 1 }}
                        >
                          <Animated.View
                            style={[
                              {
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: `${currentAccent}88`,
                                backgroundColor: chipBg,
                                alignItems: 'center' as const,
                                justifyContent: 'center' as const,
                              },
                              chipExpandStyle,
                            ]}
                          >
                            <WheelPicker
                              values={repsPickerValues}
                              selectedValue={set.reps}
                              onValueChange={(v) => tracking.updateSetLog(ex.id, setIdx, 'reps', v)}
                              textColor={colors.text}
                              mutedColor={mutedWheelColor}
                              accentColor={currentAccent}
                              bgColor={isDark ? '#1c1c1c' : '#f0f0f0'}
                              visibleItems={3}
                              formatValue={isHoldForTime ? formatHoldTime : undefined}
                            />
                          </Animated.View>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          onPress={chipInteractive ? () => openChip({ exId: ex.id, setIdx, field: 'reps' }) : undefined}
                          activeOpacity={chipInteractive ? 0.85 : 1}
                          style={{ flex: 1 }}
                          disabled={!chipInteractive}
                        >
                          <View
                            style={{
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: colors.border,
                              backgroundColor: chipBg,
                              alignItems: 'center' as const,
                              justifyContent: 'center' as const,
                              height: CHIP_H,
                              overflow: 'hidden' as const,
                            }}
                          >
                            <WheelPicker
                              values={repsPickerValues}
                              selectedValue={set.reps}
                              onValueChange={(v) => tracking.updateSetLog(ex.id, setIdx, 'reps', v)}
                              textColor={colors.text}
                              visibleItems={1}
                              formatValue={isHoldForTime ? formatHoldTime : undefined}
                            />
                            {chipInteractive && <PlatformIcon name="chevron-down" size={12} color={`${colors.textMuted}50`} style={{ position: 'absolute', right: 5, bottom: 3 }} />}
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>
                    {logEditMode ? (
                      setsData.length > 1 ? (
                        <TouchableOpacity
                          onPress={() => tracking.removeSet(ex.id, setIdx)}
                          style={styles.trackSetDoneBtn}
                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                          activeOpacity={0.6}
                        >
                          <PlatformIcon name="minus" size={15} color={SEMANTIC.danger} />
                        </TouchableOpacity>
                      ) : (
                        <View style={styles.trackSetDoneBtn} />
                      )
                    ) : (
                      <SetCheckmarkCircle
                        done={set.done}
                        accent={currentAccent}
                        borderColor={colors.border}
                        onPress={() => handleToggleSet(ex.id, setIdx, ex)}
                        isNextUp={isNextUp}
                      />
                    )}
                  </SetRowPressable>
                </SwipeableSetRow>
                {partner ? (
                  <PartnerSetLine
                    partner={partner}
                    exId={ex.id}
                    setIdx={setIdx}
                    userWeight={set.weight}
                    reps={set.reps}
                    done={set.done}
                    equipment={ex.equipment ?? ''}
                    accent={currentAccent}
                  />
                ) : null}
                </React.Fragment>
              );
            })}

            {/* Weight propagation toast */}
            {weightToast && weightToast.exId === ex.id && (
              <TouchableOpacity
                onPress={() => {
                  tracking.applyWeightToAllSets(ex.id, weightToast.weight);
                  setWeightToast(null);
                }}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  marginHorizontal: 4,
                  marginBottom: 4,
                  borderRadius: 12,
                  backgroundColor: `${currentAccent}15`,
                  borderWidth: 1,
                  borderColor: `${currentAccent}30`,
                }}
              >
                <Text style={{ fontSize: 13, ...FONT.medium, color: currentAccent }}>
                  Apply {weightToast.weight} lb to remaining sets?
                </Text>
              </TouchableOpacity>
            )}

            {/* "How did that feel?" after the first set: nudges the remaining sets toward failure-ish effort */}
            {feelPrompt && feelPrompt.exId === ex.id && (
              <View
                style={{
                  marginHorizontal: 4,
                  marginBottom: 6,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  backgroundColor: `${currentAccent}12`,
                  borderWidth: 1,
                  borderColor: `${currentAccent}30`,
                  gap: 8,
                }}
                testID="feel-check"
              >
                <Text style={{ fontSize: 13, ...FONT.medium, color: colors.textSecondary, textAlign: 'center' }}>
                  How did that set feel?
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {([['light', 'Too light'], ['right', 'Just right'], ['heavy', 'Too heavy']] as const).map(([key, label]) => (
                    <TouchableOpacity
                      key={key}
                      activeOpacity={0.75}
                      onPress={() => {
                        const factor = feelFactor(key);
                        if (factor !== 1) {
                          // Scale the weight the remaining sets are planned at (the first set may have been a lighter ramp set).
                          const planned = tracking.exerciseLogs[ex.id]?.sets.find((st, i) => i > feelPrompt.setIdx && !st.done)?.weight ?? feelPrompt.weight;
                          const next = Math.max(feelPrompt.step, roundLoad(planned * factor, feelPrompt.step, feelPrompt.step === 2.5));
                          tracking.applyValueToRemainingSets(ex.id, feelPrompt.setIdx + 1, 'weight', next);
                        }
                        setFeelPrompt(null);
                      }}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: colors.cardSecondary,
                      }}
                    >
                      <Text style={{ fontSize: 13, ...FONT.semibold, color: colors.text }}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <View style={[styles.trackActions, { justifyContent: 'center' }]}>
              <TouchableOpacity
                onPress={() => {
                  closeChip();
                  if (ex.groupId && workout) {
                    workout.workout
                      .filter(g => g.groupId === ex.groupId)
                      .forEach(g => tracking.addSet(g.id));
                  } else {
                    tracking.addSet(ex.id);
                  }
                }}
                activeOpacity={0.7}
                style={[styles.trackBtn, { borderColor: colors.border }]}
              >
                <PlatformIcon name="plus" size={11} color={colors.textSecondary} />
                <Text style={[styles.trackBtnText, { color: colors.textSecondary }]}>Add Set</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </View>
      );
    }

    if (isCFMetconEx || isHIIT) {
      return (
        <View style={[styles.trackPanel, { backgroundColor: 'transparent', borderTopColor: `${colors.border}30` }]}>
          <View style={[styles.logSetsCard, { backgroundColor: isDark ? 'rgba(20,20,20,0.98)' : 'rgba(0,0,0,0.04)', borderColor: isDark ? `${colors.border}55` : `${colors.border}40` }]}>
            <Text style={[styles.trackPanelLabel, { color: colors.textSecondary }]}>LOG RESULT</Text>
            <View style={styles.trackResultRow}>
              <View style={styles.trackResultField}>
                <Text style={[styles.trackFieldLabel, { color: colors.textMuted }]}>TIME / CAP</Text>
                <TextInput
                  style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
                  value={log?.timeCap ?? ''}
                  placeholder="12:30"
                  placeholderTextColor={colors.textMuted}
                  onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'timeCap', v)}
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="done"
                />
              </View>
              <View style={styles.trackResultField}>
                <Text style={[styles.trackFieldLabel, { color: colors.textMuted }]}>SCORE / ROUNDS</Text>
                <TextInput
                  style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
                  value={log?.scoreRounds ?? ''}
                  placeholder="e.g. 5+2"
                  placeholderTextColor={colors.textMuted}
                  onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'scoreRounds', v)}
                  returnKeyType="done"
                />
              </View>
            </View>
            <Text style={[styles.trackFieldLabel, { color: colors.textMuted, marginTop: 8 }]}>NOTES (OPTIONAL)</Text>
            <TextInput
              style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
              value={log?.notes ?? ''}
              placeholder="Rx / Scaled, notes..."
              placeholderTextColor={colors.textMuted}
              onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'notes', v)}
              multiline
              returnKeyType="default"
            />
            <TouchableOpacity
              style={[styles.trackSaveBtn, { backgroundColor: isCrossFit ? '#06b6d4' : '#60a5fa' }]}
              onPress={() => handleMarkExerciseDone(ex.id, ex)}
              activeOpacity={0.8}
            >
              <PlatformIcon name="check" size={12} color={getContrastTextColor(isCrossFit ? '#06b6d4' : '#60a5fa')} />
              <Text style={[styles.trackDoneBtnText, { color: getContrastTextColor(isCrossFit ? '#06b6d4' : '#60a5fa') }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    const _logSetsCardStyle: ViewStyle[] = [styles.logSetsCard, { backgroundColor: isDark ? 'rgba(20,20,20,0.98)' : 'rgba(0,0,0,0.04)', borderColor: isDark ? `${colors.border}55` : `${colors.border}40` }];
    const _trackPanelStyle: ViewStyle[] = [styles.trackPanel, { backgroundColor: 'transparent', borderTopColor: `${colors.border}30` }];

    if (isCardioStyle) {
      return (
        <View style={_trackPanelStyle}>
          <View style={_logSetsCardStyle}>
            <Text style={[styles.trackPanelLabel, { color: colors.textSecondary }]}>LOG SESSION</Text>
            <View style={styles.trackResultRow}>
              <View style={styles.trackResultField}>
                <Text style={[styles.trackFieldLabel, { color: colors.textMuted }]}>DURATION (MM:SS)</Text>
                <TextInput
                  style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
                  value={log?.duration ?? ''}
                  placeholder="30:00"
                  placeholderTextColor={colors.textMuted}
                  onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'duration', v)}
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="done"
                />
              </View>
              <View style={styles.trackResultField}>
                <Text style={[styles.trackFieldLabel, { color: colors.textMuted }]}>DISTANCE (KM)</Text>
                <TextInput
                  style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
                  value={log?.distance ?? ''}
                  placeholder="5.0"
                  placeholderTextColor={colors.textMuted}
                  onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'distance', v)}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>
            </View>
            <TouchableOpacity
              style={[styles.trackSaveBtn, { backgroundColor: SEMANTIC.recovery }]}
              onPress={() => handleMarkExerciseDone(ex.id, ex)}
              activeOpacity={0.8}
            >
              <PlatformIcon name="check" size={12} color={getContrastTextColor(SEMANTIC.recovery)} />
              <Text style={[styles.trackDoneBtnText, { color: getContrastTextColor(SEMANTIC.recovery) }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (isHyrox) {
      return (
        <View style={_trackPanelStyle}>
          <View style={_logSetsCardStyle}>
            <Text style={[styles.trackPanelLabel, { color: colors.textSecondary }]}>LOG TIME</Text>
            <View style={styles.trackResultField}>
              <Text style={[styles.trackFieldLabel, { color: colors.textMuted }]}>TIME (MM:SS)</Text>
              <TextInput
                style={[styles.trackInputWrapLarge, styles.trackInputTextLg, { backgroundColor: isDark ? '#1e1e1e' : '#f0f0f0', color: colors.text }]}
                value={log?.timeCap ?? ''}
                placeholder="2:45"
                placeholderTextColor={colors.textMuted}
                onChangeText={(v) => tracking.updateExerciseResult(ex.id, 'timeCap', v)}
                keyboardType="numbers-and-punctuation"
                returnKeyType="done"
              />
            </View>
            <TouchableOpacity
              style={[styles.trackSaveBtn, { backgroundColor: SEMANTIC.warning }]}
              onPress={() => handleMarkExerciseDone(ex.id, ex)}
              activeOpacity={0.8}
            >
              <PlatformIcon name="check" size={12} color={getContrastTextColor(SEMANTIC.warning)} />
              <Text style={[styles.trackDoneBtnText, { color: getContrastTextColor(SEMANTIC.warning) }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    const setsArr = Array.from({ length: ex.sets }, (_, i) => i);
    // Done-state derives from the shared exercise logs (single source of
    // truth) so walk-through mode, mark-exercise-done, and restored sessions
    // all reflect here; completedSets remains only a same-frame fallback for
    // the instant between tap and the rAF'd markSetDone commit.
    const doneLog = tracking.exerciseLogs[ex.id];
    const done = doneLog
      ? new Set<number>(doneLog.sets.flatMap((s, i) => (s.done ? [i] : [])))
      : (completedSets[ex.id] ?? new Set<number>());
    return (
      <View style={_trackPanelStyle}>
      <View style={_logSetsCardStyle}>
        {setsArr.map((setIdx) => {
          const isDone = done.has(setIdx);
          return (
            <SetRowPressable
              key={setIdx}
              done={isDone}
              flashColor={currentAccent}
              onPress={() => handleToggleSet(ex.id, setIdx, ex)}
              style={styles.trackSetRow}
            >
              <SetCheckmarkCircle
                done={isDone}
                accent={currentAccent}
                borderColor={colors.border}
                onPress={() => handleToggleSet(ex.id, setIdx, ex)}
              />
              <Text style={[styles.trackSetLabel, { color: colors.text }]}>
                Set {setIdx + 1}
              </Text>
              <Text style={[styles.trackSetValue, { color: colors.text }]}>
                {ex.suggestedWeight} × {ex.reps}
              </Text>
            </SetRowPressable>
          );
        })}
        <TouchableOpacity
          style={[styles.trackDoneBtn, { backgroundColor: currentAccent }]}
          onPress={() => handleMarkExerciseDone(ex.id, ex)}
          activeOpacity={0.8}
        >
          <PlatformIcon name="check" size={12} color="#fff" />
          <Text style={styles.trackDoneBtnText}>Complete</Text>
        </TouchableOpacity>
      </View>
      </View>
    );
  }, [expandedTrack, completedSets, currentAccent, colors, isDark, currentStyle, cfData, tracking, handleToggleSet, handleMarkExerciseDone, wheelRepsW, wheelWeightW, logWheelItemH, logWheelSingleColW, accent, handleExerciseTap, activeEditCell, setActiveEditCell, openChip, closeChip, chipExpandStyle, logEditMode, swipeOpenSetKey, scrollGesture, partner]);

  const renderGroupSeparator = useCallback((ex: WorkoutExercise, prevEx: WorkoutExercise | null) => {
    const isGroupStart = ex.groupType && (!prevEx || prevEx.groupId !== ex.groupId);
    const isGroupLink = ex.groupType && prevEx && prevEx.groupId === ex.groupId;

    if (isGroupStart) {
      let icon: React.ReactNode;
      let label: string;
      if (ex.groupType === 'superset') {
        icon = <PlatformIcon name="link" size={13} color={colors.textSecondary} />;
        label = 'Superset';
      } else if (ex.groupType === 'circuit') {
        icon = <PlatformIcon name="rotate-ccw" size={13} color={colors.textSecondary} />;
        label = 'Circuit';
      } else {
        icon = <PlatformIcon name="circle" size={13} color={colors.textSecondary} />;
        label = 'Rounds';
      }
      return (
        // Whole header is tappable so users discover the explainer without
        // having to hit the tiny label text. A help-circle icon sits next to
        // the label as the visual affordance.
        <TouchableOpacity
          onPress={() => setInfoLabel(label)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${label} — tap for explanation`}
          style={[styles.groupHeader, { backgroundColor: colors.card }]}
          {...getGroupLiftHandlers(ex.id)}
        >
          {renderGroupGripDots(ex)}
          {icon}
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>{label}</Text>
          <PlatformIcon name="help-circle" size={12} color={`${colors.textMuted}B3`} style={{ marginLeft: 4 }} />
          <View style={{ flex: 1 }} />
          {editMode ? (
            <TouchableOpacity
              onPress={() => {
                const ids = (workoutRef.current?.workout ?? []).filter(e => e.groupId === ex.groupId).map(e => e.id);
                setRestEditor({ title: `${label} rest`, ids, seconds: restFor(ex) });
              }}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 999, backgroundColor: `${currentAccent}1f` }}
            >
              <PlatformIcon name="clock" size={12} color={currentAccent} strokeWidth={2.4} />
              <Text style={{ fontSize: 13, ...FONT.semibold, color: currentAccent }}>{formatRest(restFor(ex))}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.groupRest, { color: colors.textSecondary }]}>{ex.rest}</Text>
          )}
        </TouchableOpacity>
      );
    }

    if (isGroupLink) {
      const isSuperset = ex.groupType === 'superset';
      return (
        <View
          style={[
            styles.groupLinkRow,
            { backgroundColor: colors.card },
            isSuperset && { borderLeftWidth: 2, borderLeftColor: `${currentAccent}66` },
          ]}
        >
          <PlatformIcon name="link"
            size={14}
            color={`${currentAccent}66`}
            style={{ transform: [{ rotate: '90deg' }] }}
          />
        </View>
      );
    }

    return null;
  }, [currentAccent, colors, renderGroupGripDots, editMode, restFor]);

  const renderStrengthRow = useCallback((ex: WorkoutExercise, idx: number, isExpanded: boolean, hideRest?: boolean) => {
    const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
    const reps = ex.reps && ex.reps !== 'NaN' ? ex.reps : '—';
    const exSuffix = getExecutionSuffix(ex);
    const weight = ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? ex.suggestedWeight : null;
    return (
      <>
        <View style={[styles.exerciseInfo, isCompleted && { opacity: 0.5 }]}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => handleExerciseTap(ex)} hitSlop={{ top: 4, bottom: 4, left: 0, right: 16 }} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {isCompleted && <PlatformIcon name="check" size={14} color={SEMANTIC.success} strokeWidth={2.5} />}
            <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (isExpanded ? FONT.bold : FONT.semibold)) }]}>{ex.name}</Text>
          </TouchableOpacity>
          {!isCompleted && (
            <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
              {weight ? `${weight} · ` : ''}{ex.sets}×{reps}{exSuffix}
            </Text>
          )}
          {/* Edit mode: this exercise's rest, as a quiet tappable line. Group members have none (the group has one). */}
          {editMode && !ex.groupId && (
            <TouchableOpacity
              onPress={() => setRestEditor({ title: ex.name, ids: [ex.id], seconds: restFor(ex) })}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 0, right: 16 }}
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}
              accessibilityLabel={`Rest ${formatRest(restFor(ex))}. Tap to change.`}
            >
              <PlatformIcon name="clock" size={12} color={currentAccent} strokeWidth={2.4} />
              <Text style={{ fontSize: 13, ...FONT.medium, color: currentAccent }}>Rest {formatRest(restFor(ex))}</Text>
              <PlatformIcon name="chevron-right" size={11} color={currentAccent} strokeWidth={2.6} />
            </TouchableOpacity>
          )}
        </View>
      </>
    );
  }, [colors, tracking.exerciseLogs, handleExerciseTap, editMode, restFor, currentAccent]);

  const renderBodybuildingRow = useCallback((ex: WorkoutExercise, idx: number, isExpanded: boolean, hideRest?: boolean) => {
    const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
    const repsNum = parseInt(ex.reps, 10);
    const repRange = !isNaN(repsNum) ? `${repsNum}–${repsNum + 2}` : (ex.reps && ex.reps !== 'NaN' ? ex.reps : '—');
    const exSuffix = getExecutionSuffix(ex);
    const weight = ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? ex.suggestedWeight : null;
    return (
      <>
        <View style={[styles.exerciseInfo, isCompleted && { opacity: 0.5 }]}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => handleExerciseTap(ex)} hitSlop={{ top: 4, bottom: 4, left: 0, right: 16 }} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {isCompleted && <PlatformIcon name="check" size={14} color={SEMANTIC.success} strokeWidth={2.5} />}
            <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (isExpanded ? FONT.bold : FONT.semibold)) }]}>{ex.name}</Text>
          </TouchableOpacity>
          {!isCompleted && (
            <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
              {weight ? `${weight} · ` : ''}{ex.sets}×{repRange}{exSuffix}
            </Text>
          )}
          {/* Edit mode: this exercise's rest, as a quiet tappable line. Group members have none (the group has one). */}
          {editMode && !ex.groupId && (
            <TouchableOpacity
              onPress={() => setRestEditor({ title: ex.name, ids: [ex.id], seconds: restFor(ex) })}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 0, right: 16 }}
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}
              accessibilityLabel={`Rest ${formatRest(restFor(ex))}. Tap to change.`}
            >
              <PlatformIcon name="clock" size={12} color={currentAccent} strokeWidth={2.4} />
              <Text style={{ fontSize: 13, ...FONT.medium, color: currentAccent }}>Rest {formatRest(restFor(ex))}</Text>
              <PlatformIcon name="chevron-right" size={11} color={currentAccent} strokeWidth={2.6} />
            </TouchableOpacity>
          )}
        </View>
      </>
    );
  }, [colors, tracking.exerciseLogs, handleExerciseTap, editMode, restFor, currentAccent]);

  const renderDefaultRow = useCallback((ex: WorkoutExercise, idx: number, isExpanded: boolean, hideRest?: boolean) => {
    const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
    const reps = ex.reps && ex.reps !== 'NaN' ? ex.reps : '—';
    const exSuffix = getExecutionSuffix(ex);
    const weight = ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? ex.suggestedWeight : null;
    return (
      <>
        <View style={[styles.exerciseInfo, isCompleted && { opacity: 0.5 }]}>
          <TouchableOpacity activeOpacity={0.7} onPress={() => handleExerciseTap(ex)} hitSlop={{ top: 4, bottom: 4, left: 0, right: 16 }} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {isCompleted && <PlatformIcon name="check" size={14} color={SEMANTIC.success} strokeWidth={2.5} />}
            <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (isExpanded ? FONT.bold : FONT.semibold)) }]}>{ex.name}</Text>
          </TouchableOpacity>
          {!isCompleted && (
            <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
              {weight ? `${weight} · ` : ''}{ex.sets}×{reps}{exSuffix}
            </Text>
          )}
          {/* Edit mode: this exercise's rest, as a quiet tappable line. Group members have none (the group has one). */}
          {editMode && !ex.groupId && (
            <TouchableOpacity
              onPress={() => setRestEditor({ title: ex.name, ids: [ex.id], seconds: restFor(ex) })}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 0, right: 16 }}
              style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}
              accessibilityLabel={`Rest ${formatRest(restFor(ex))}. Tap to change.`}
            >
              <PlatformIcon name="clock" size={12} color={currentAccent} strokeWidth={2.4} />
              <Text style={{ fontSize: 13, ...FONT.medium, color: currentAccent }}>Rest {formatRest(restFor(ex))}</Text>
              <PlatformIcon name="chevron-right" size={11} color={currentAccent} strokeWidth={2.6} />
            </TouchableOpacity>
          )}
        </View>
      </>
    );
  }, [colors, tracking.exerciseLogs, handleExerciseTap, editMode, restFor, currentAccent]);

  const renderExerciseRow = useCallback((ex: WorkoutExercise, idx: number, allExercises: WorkoutExercise[]) => {
    const prevEx = idx > 0 ? allExercises[idx - 1] : null;
    const nextEx = idx < allExercises.length - 1 ? allExercises[idx + 1] : null;
    const groupSep = renderGroupSeparator(ex, prevEx);

    const isInSuperset = ex.groupType === 'superset';
    const isFollowedBySameGroup = nextEx && nextEx.groupId === ex.groupId && !!ex.groupId;

    const isExpanded = expandedTrack === ex.id;
    let infoContent: React.ReactNode;
    switch (currentStyle) {
      case 'Strength':
        infoContent = renderStrengthRow(ex, idx, isExpanded, !!isFollowedBySameGroup);
        break;
      case 'Bodybuilding':
        infoContent = renderBodybuildingRow(ex, idx, isExpanded, !!isFollowedBySameGroup);
        break;
      default:
        infoContent = renderDefaultRow(ex, idx, isExpanded, !!isFollowedBySameGroup);
        break;
    }

    const dragging = activeDragId !== null;
    const joining = dragging && dragJoinGroupId != null;
    const inJoinedBlock = joining && ex.groupId === dragJoinGroupId;
    const isDropTarget = dragInsertIdx === idx && dragging && (!joining || inJoinedBlock);
    const isDropAfterJoined = inJoinedBlock && dragInsertIdx === idx + 1 && allExercises[idx + 1]?.groupId !== dragJoinGroupId;
    const isDropTargetAfterLast = !joining && dragInsertIdx === allExercises.length && idx === allExercises.length - 1 && dragging;
    const joinLine = joining ? { marginLeft: 34, marginRight: 14 } : null;
    const isRowBeingDragged = activeDragId !== null && dragMovingIds.current.includes(ex.id);
    const isFirstExercise = idx === 0;
    return (
      <RNAnimated.View
        key={ex.id}
        {...getLiftHandlers(ex.id)}
        ref={(n: any) => {
          if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id);
          if (isFirstExercise) (firstExRowRef as any).current = n;
        }}
        collapsable={false}
        style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }}
        onLayout={(e) => {
          rowLayoutsRef.current.set(ex.id, {
            y: e.nativeEvent.layout.y,
            height: e.nativeEvent.layout.height,
          });
        }}
      >
        {inJoinedBlock && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `${currentAccent}2e`, borderLeftWidth: 3, borderLeftColor: currentAccent }]} />}
        {isDropTarget && <View style={[styles.dropIndicator, joinLine, { backgroundColor: currentAccent }]} />}
        {groupSep}
        <SwipeableExerciseRow
          id={ex.id}
          isOpen={swipeOpenId === ex.id}
          onOpen={setSwipeOpenId}
          onInfo={() => handleExerciseTap(ex)}
          onSwap={() => handleSwapExercise(ex)}
          onDelete={() => handleDeleteExercise(ex.id)}
          rowBg={colors.card}

          enabled={activeDragId === null}
        >
          <Pressable
            style={({ pressed }) => [
              styles.exerciseRow,
              isInSuperset && { borderLeftWidth: 2, borderLeftColor: `${currentAccent}66` },
              isRowBeingDragged && { opacity: 0.3 },
              pressed && { backgroundColor: `${colors.border}22` },
            ]}
            onPress={() => handleToggleTrackPanel(ex.id, ex)}
          >
            {editMode && (
              <TouchableOpacity
                onPress={() => handleDeleteExercise(ex.id)}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: SEMANTIC.danger, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}
                accessibilityLabel={`Delete ${ex.name}`}
              >
                <PlatformIcon name="minus" size={13} color="#fff" strokeWidth={3} />
              </TouchableOpacity>
            )}
            {infoContent}
            {renderTrackButton(ex)}
            {renderGripDots(ex)}
          </Pressable>
        </SwipeableExerciseRow>
        {!isFollowedBySameGroup && <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />}
        <View ref={isFirstExercise && isExpanded ? trackPanelRef : undefined} collapsable={false}>
          <ExpandingPanel visible={isExpanded}>
            {renderTrackingPanel(ex)}
          </ExpandingPanel>
        </View>
        {isDropAfterJoined && <View style={[styles.dropIndicator, joinLine, { backgroundColor: currentAccent }]} />}
        {isDropTargetAfterLast && <View style={[styles.dropIndicator, { backgroundColor: currentAccent }]} />}
      </RNAnimated.View>
    );
  }, [currentStyle, colors, currentAccent, renderGroupSeparator, renderStrengthRow, renderBodybuildingRow, renderDefaultRow, renderTrackButton, renderTrackingPanel, renderGripDots, handleToggleTrackPanel, dragInsertIdx, dragJoinGroupId, activeDragId, swipeOpenId, handleDeleteExercise, handleSwapExercise, handleExerciseTap, handleExerciseLongPress, expandedTrack]);

  const renderCrossFitContent = useCallback(() => {
    if (!cfData || !workout) return null;
    return (
      <>
        {cfData.strength.length > 0 && (
          <>
            <TouchableOpacity
              style={styles.cfSectionHeader}
              onPress={() => setInfoLabel('STRENGTH')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Strength block — tap for explanation"
            >
              <PlatformIcon name="dumbbell" size={15} color={colors.textSecondary} />
              <Text style={[styles.cfSectionLabel, { color: colors.textSecondary }]}>Strength</Text>
              <PlatformIcon name="help-circle" size={12} color={`${colors.textMuted}B3`} style={{ marginLeft: 4 }} />
            </TouchableOpacity>
            {cfData.strength.map((ex, exIdx) => {
              const isCFExpanded = expandedTrack === ex.id;
              return (
                <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
                  <SwipeableExerciseRow
                    id={ex.id}
                    isOpen={swipeOpenId === ex.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(ex)}
                    onSwap={() => handleSwapExercise(ex)}
                    onDelete={() => handleDeleteExercise(ex.id)}
                    rowBg={colors.card}
          
                    enabled={activeDragId === null}
                  >
                    <TouchableOpacity
                      style={styles.exerciseRow}
                      onPress={() => handleToggleTrackPanel(ex.id, ex)}
                      activeOpacity={1}
                    >
                      <View style={styles.exerciseInfo}>
                        <Text style={[styles.exerciseName, { color: colors.text, ...(isCFExpanded ? FONT.bold : FONT.semibold) }]}>{ex.name}</Text>
                        <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                          {ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? `${ex.suggestedWeight} · ` : ''}{ex.sets}×{ex.reps && ex.reps !== 'NaN' ? ex.reps : '—'}{getExecutionSuffix(ex)}
                        </Text>
                      </View>
                      {renderTrackButton(ex)}
                      {renderGripDots(ex)}
                    </TouchableOpacity>
                  </SwipeableExerciseRow>
                  <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
                  <ExpandingPanel visible={isCFExpanded}>
                    {renderTrackingPanel(ex)}
                  </ExpandingPanel>
                </RNAnimated.View>
              );
            })}
          </>
        )}
        {cfData.metcon.length > 0 && (
          <>
            <TouchableOpacity
              style={[styles.cfSectionHeader, { marginTop: 4, flexDirection: 'column', alignItems: 'flex-start', gap: 5 }]}
              onPress={() => setInfoLabel(`WOD — ${workout.metconFormat?.toUpperCase() ?? 'AMRAP'}`)}
              activeOpacity={0.7}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <PlatformIcon name="zap" size={15} color={colors.textSecondary} />
                <Text style={[styles.cfSectionLabel, { color: colors.textSecondary }]}>WOD</Text>
                <PlatformIcon name="help-circle" size={12} color={`${colors.textMuted}B3`} />
              </View>
              {(() => {
                const fmt = workout.metconFormat ?? 'AMRAP';
                const cap = workout.metconTimeCap;
                const rds = workout.metconRounds;
                const chips: string[] = [fmt];
                if (cap) chips.push(`${cap} min`);
                if (fmt === 'For Time' && rds && rds > 1) chips.push(`${rds} rds`);
                if (fmt === 'EMOM' && rds) chips.push(`${rds} min`);
                if (fmt === 'Chipper' && cfData.metcon.length > 0) chips.push(`${cfData.metcon.length} ex`);
                if (fmt === 'Ladder' && rds) chips.push(`+${rds}/rd`);
                return (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingLeft: 21 }}>
                    {chips.map((chip) => (
                      <View key={chip} style={[styles.wodChip, { backgroundColor: `${colors.textSecondary}18` }]}>
                        <Text style={[styles.wodChipText, { color: colors.textSecondary }]}>{chip}</Text>
                      </View>
                    ))}
                  </View>
                );
              })()}
            </TouchableOpacity>
            {cfData.metcon.map((ex, exIdx) => {
              const isCFMetconExpanded = expandedTrack === ex.id;
              const fmt = workout.metconFormat ?? 'AMRAP';
              const rds = workout.metconRounds;
              const repsStr = ex.reps ?? '';
              const isTimeBased = /sec|s$|min/i.test(repsStr);
              const isDistanceOrCals = /\bm$|\bcal\b/i.test(repsStr);
              // Per-format exercise subtitle so the rep scheme is unambiguous
              let repsMeta: string;
              if (isTimeBased || isDistanceOrCals) {
                repsMeta = `${repsStr} · ${ex.muscleGroup}`;
              } else if (fmt === 'For Time' && rds && rds > 1) {
                repsMeta = `${repsStr} reps × ${rds} rds · ${ex.muscleGroup}`;
              } else if (fmt === 'EMOM') {
                repsMeta = `${repsStr} reps/min · ${ex.muscleGroup}`;
              } else if (fmt === 'Chipper') {
                repsMeta = `${repsStr} reps total · ${ex.muscleGroup}`;
              } else if (fmt === 'Ladder') {
                repsMeta = rds
                  ? `start ${repsStr} · +${rds}/rd · ${ex.muscleGroup}`
                  : `start ${repsStr} · ${ex.muscleGroup}`;
              } else {
                repsMeta = `${repsStr} reps · ${ex.muscleGroup}`;
              }
              return (
                <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
                  <SwipeableExerciseRow
                    id={ex.id}
                    isOpen={swipeOpenId === ex.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(ex)}
                    onSwap={() => handleSwapExercise(ex)}
                    onDelete={() => handleDeleteExercise(ex.id)}
                    rowBg={colors.card}
          
                    enabled={activeDragId === null}
                  >
                    <TouchableOpacity
                      style={styles.exerciseRow}
                      onPress={() => handleToggleTrackPanel(ex.id, ex)}
                      activeOpacity={1}
                    >
                      <View style={styles.exerciseInfo}>
                        <Text style={[styles.exerciseName, { color: colors.text, ...(isCFMetconExpanded ? FONT.bold : FONT.semibold) }]}>{ex.name}</Text>
                        <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>{repsMeta}</Text>
                      </View>
                      {renderTrackButton(ex)}
                      {renderGripDots(ex)}
                    </TouchableOpacity>
                  </SwipeableExerciseRow>
                  <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
                  <ExpandingPanel visible={isCFMetconExpanded}>
                    {renderTrackingPanel(ex)}
                  </ExpandingPanel>
                </RNAnimated.View>
              );
            })}
          </>
        )}
      </>
    );
  }, [cfData, workout, currentAccent, colors, handleExerciseTap, handleExerciseLongPress, handleToggleTrackPanel, renderTrackButton, renderTrackingPanel, renderGripDots, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise, expandedTrack]);

  const renderHyroxContent = useCallback(() => {
    if (!workout) return null;
    const exercises = workout.workout;
    const isSimulation = workout.metconFormat?.toLowerCase().includes('simulation') ?? false;
    let stationIdx = 0;
    return (
      <>
        {exercises.map((ex) => {
          const isRun = ex.type === 'hyroxRun';
          if (isRun) {
            // Extract "Leg N" from name "Run — Leg N"
            const legMatch = ex.name.match(/Leg\s+(\d+)/i);
            const legLabel = legMatch ? `Leg ${legMatch[1]}` : '';
            return (
              <TouchableOpacity
                key={ex.id}
                style={[styles.hyroxRunDivider, { borderBottomColor: `${colors.border}40` }]}
                onPress={() => setInfoLabel(`RUN — ${ex.reps}`)}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[`${colors.border}30`, 'transparent']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
                <PlatformIcon name="footprints" size={16} color={colors.textSecondary} />
                <Text style={[styles.hyroxRunText, { color: colors.textSecondary }]}>
                  RUN — {ex.reps}
                </Text>
                {legLabel !== '' && (
                  <Text style={[styles.hyroxRunLeg, { color: colors.textMuted }]}>{legLabel}</Text>
                )}
                <View style={{ flex: 1 }} />
                <Text style={[styles.hyroxRunTarget, { color: colors.textSecondary }]}>
                  Moderate pace
                </Text>
              </TouchableOpacity>
            );
          }
          const currentStationIdx = stationIdx++;
          const isHyroxExpanded = expandedTrack === ex.id;
          // For simulation, reps field contains the work volume (e.g. "1000m", "100 reps").
          // For training splits, reps is a numeric count.
          const metaLine = isSimulation
            ? ex.reps
            : `${ex.reps} reps · ${ex.muscleGroup}`;
          return (
            <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
              <SwipeableExerciseRow
                id={ex.id}
                isOpen={swipeOpenId === ex.id}
                onOpen={setSwipeOpenId}
                onInfo={() => handleExerciseTap(ex)}
                onSwap={() => handleSwapExercise(ex)}
                onDelete={() => handleDeleteExercise(ex.id)}
                rowBg={colors.card}
      
                enabled={activeDragId === null}
              >
                <TouchableOpacity
                  style={[styles.exerciseRow, { borderBottomColor: `${colors.border}40` }]}
                  onPress={() => handleToggleTrackPanel(ex.id, ex)}
                  activeOpacity={1}
                >
                  <View style={styles.exerciseInfo}>
                    <Text style={[styles.exerciseName, { color: colors.text, ...(isHyroxExpanded ? FONT.bold : FONT.semibold) }]}>{ex.name}</Text>
                    <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>{metaLine}</Text>
                  </View>
                  {renderTrackButton(ex)}
                  {renderGripDots(ex)}
                </TouchableOpacity>
              </SwipeableExerciseRow>
              <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
              <ExpandingPanel visible={isHyroxExpanded}>
                {renderTrackingPanel(ex)}
              </ExpandingPanel>
            </RNAnimated.View>
          );
        })}
      </>
    );
  }, [workout, currentAccent, colors, handleToggleTrackPanel, renderTrackButton, renderTrackingPanel, renderGripDots, handleExerciseTap, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise, expandedTrack]);

  const renderHIITContent = useCallback(() => {
    if (!workout) return null;
    return (
      <>
        <TouchableOpacity
          style={styles.hiitCircuitHeader}
          onPress={() => setInfoLabel(`CIRCUIT — ${hiitRounds} ROUNDS`)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Circuit — tap for explanation"
        >
          <PlatformIcon name="rotate-ccw" size={15} color={colors.textSecondary} />
          <Text style={[styles.hiitCircuitLabel, { color: colors.textSecondary }]}>
            CIRCUIT — {hiitRounds} ROUNDS
          </Text>
          <PlatformIcon name="help-circle" size={12} color={`${colors.textMuted}B3`} style={{ marginLeft: 4 }} />
          <View style={{ flex: 1 }} />
          <Text style={[styles.hiitTimeEst, { color: colors.textSecondary }]}>
            ~{hiitTotalTime} min
          </Text>
        </TouchableOpacity>
        {workout.workout.map((ex) => (
          <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
            <SwipeableExerciseRow
              id={ex.id}
              isOpen={swipeOpenId === ex.id}
              onOpen={setSwipeOpenId}
              onInfo={() => handleExerciseTap(ex)}
              onSwap={() => handleSwapExercise(ex)}
              onDelete={() => handleDeleteExercise(ex.id)}
              rowBg={colors.card}
    
              enabled={activeDragId === null}
            >
              <View style={[styles.compactMovementRow, { borderBottomColor: `${colors.border}40` }]}>
                <TouchableOpacity onPress={() => handleExerciseTap(ex)} activeOpacity={0.7} style={{ flex: 1 }}>
                  <Text style={[styles.compactMovementText, { color: colors.text }]}>
                    {ex.reps} {ex.name}
                  </Text>
                </TouchableOpacity>
                {renderGripDots(ex)}
              </View>
            </SwipeableExerciseRow>
          </RNAnimated.View>
        ))}
      </>
    );
  }, [workout, currentAccent, colors, hiitRounds, hiitTotalTime, renderGripDots, handleExerciseTap, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise]);

  const renderCardioContent = useCallback(() => {
    if (!workout) return null;
    const exercises = workout.workout;
    const cardio = workout.cardio;
    return (
      <>
        {exercises.length > 0 && (
          <>
            <TouchableOpacity
              style={styles.cardioBlockHeader}
              onPress={() => setInfoLabel('MAIN BLOCK')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Main block — tap for explanation"
            >
              <Text style={[styles.cardioBlockLabel, { color: colors.textSecondary }]}>MAIN BLOCK</Text>
              <PlatformIcon name="help-circle" size={12} color={`${colors.textMuted}B3`} style={{ marginLeft: 4 }} />
              {cardio.length > 0 && (
                <Text style={[styles.cardioFormatBadge, { color: colors.textSecondary }]}>
                  {cardio[0]?.format}
                </Text>
              )}
            </TouchableOpacity>
            {exercises.map((ex, exIdx) => {
              const isCardioExpanded = expandedTrack === ex.id;
              return (
                <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
                  <SwipeableExerciseRow
                    id={ex.id}
                    isOpen={swipeOpenId === ex.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(ex)}
                    onSwap={() => handleSwapExercise(ex)}
                    onDelete={() => handleDeleteExercise(ex.id)}
                    rowBg={colors.card}
          
                    enabled={activeDragId === null}
                  >
                    <TouchableOpacity
                      style={styles.exerciseRow}
                      onPress={() => handleToggleTrackPanel(ex.id, ex)}
                      activeOpacity={1}
                    >
                      <View style={styles.exerciseInfo}>
                        <Text style={[styles.exerciseName, { color: colors.text, ...(isCardioExpanded ? FONT.bold : FONT.semibold) }]}>{ex.name}</Text>
                        <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                          {ex.reps} · {ex.muscleGroup}
                        </Text>
                        <Text style={[styles.rpeText, { color: colors.textMuted }]}>RPE 6–7</Text>
                      </View>
                      {renderTrackButton(ex)}
                      {renderGripDots(ex)}
                    </TouchableOpacity>
                  </SwipeableExerciseRow>
                  <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
                  <ExpandingPanel visible={isCardioExpanded}>
                    {renderTrackingPanel(ex)}
                  </ExpandingPanel>
                </RNAnimated.View>
              );
            })}
          </>
        )}
      </>
    );
  }, [workout, currentAccent, colors, handleToggleTrackPanel, renderTrackButton, renderTrackingPanel, renderGripDots, handleExerciseTap, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise, expandedTrack]);

  const renderMobilityContent = useCallback(() => {
    if (!workout) return null;
    const exercises = workout.workout;
    const total = exercises.length;
    return (
      <>
        {exercises.map((ex, idx) => {
          const phase = getMobilityPhase(idx, total);
          const isDone = doneExercises.has(ex.id);
          const holdDuration = ex.movementType === 'isolation' ? '45 sec each side' : '30 sec hold';
          return (
            <View key={ex.id}>
              {phase && (
                <TouchableOpacity
                  style={styles.phaseHeader}
                  onPress={() => setInfoLabel(phase)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.phaseLabel, { color: colors.textSecondary }]}>{phase}</Text>
                </TouchableOpacity>
              )}
              <SwipeableExerciseRow
                id={ex.id}
                isOpen={swipeOpenId === ex.id}
                onOpen={setSwipeOpenId}
                onInfo={() => handleExerciseTap(ex)}
                onSwap={() => handleSwapExercise(ex)}
                onDelete={() => handleDeleteExercise(ex.id)}
                rowBg={colors.card}
      
                enabled={activeDragId === null}
              >
                <View style={styles.exerciseRow}>
                  <View style={styles.exerciseInfo}>
                    <Text style={[styles.exerciseName, { color: isDone ? colors.textMuted : colors.text, ...(isDone ? FONT.medium : FONT.semibold) }]}>
                      {ex.name}
                    </Text>
                    <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                      {holdDuration}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.doneCheckbox, { borderColor: isDone ? currentAccent : colors.border }]}
                    onPress={() => handleToggleMobilityDone(ex.id)}
                    activeOpacity={0.7}
                  >
                    {isDone ? (
                      <PlatformIcon name="check" size={15} color={currentAccent} />
                    ) : null}
                  </TouchableOpacity>
                </View>
              </SwipeableExerciseRow>
              <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
            </View>
          );
        })}
      </>
    );
  }, [workout, currentAccent, colors, doneExercises, handleExerciseTap, handleToggleMobilityDone, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise]);

  const renderPilatesContent = useCallback(() => {
    if (!workout) return null;
    const exercises = workout.workout;
    const total = exercises.length;
    return (
      <>
        {exercises.map((ex, idx) => {
          const phase = getPilatesPhase(idx, total);
          const breathCue = getBreathCue(ex.name);
          const repsNum = parseInt(ex.reps, 10);
          const repsDisplay = !isNaN(repsNum) ? `${repsNum} reps` : ex.reps;
          return (
            <View key={ex.id}>
              {phase && (
                <TouchableOpacity
                  style={styles.phaseHeader}
                  onPress={() => setInfoLabel(phase)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.phaseLabel, { color: colors.textSecondary }]}>{phase}</Text>
                </TouchableOpacity>
              )}
              <SwipeableExerciseRow
                id={ex.id}
                isOpen={swipeOpenId === ex.id}
                onOpen={setSwipeOpenId}
                onInfo={() => handleExerciseTap(ex)}
                onSwap={() => handleSwapExercise(ex)}
                onDelete={() => handleDeleteExercise(ex.id)}
                rowBg={colors.card}
      
                enabled={activeDragId === null}
              >
                <TouchableOpacity
                  style={[styles.exerciseRow, { borderBottomColor: `${colors.border}40` }]}
                  onPress={() => handleToggleTrackPanel(ex.id, ex)}
                  activeOpacity={1}
                >
                  <View style={styles.exerciseInfo}>
                    <Text style={[styles.exerciseName, { color: colors.text, ...(expandedTrack === ex.id ? FONT.bold : FONT.semibold) }]}>{ex.name}</Text>
                    <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                      {repsDisplay}
                    </Text>
                    <Text style={[styles.breathCue, { color: colors.textMuted }]}>
                      {breathCue}
                    </Text>
                  </View>
                  {renderTrackButton(ex)}
                  {renderGripDots(ex)}
                </TouchableOpacity>
              </SwipeableExerciseRow>
              <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
              <ExpandingPanel visible={expandedTrack === ex.id}>
                {renderTrackingPanel(ex)}
              </ExpandingPanel>
            </View>
          );
        })}
      </>
    );
  }, [workout, currentAccent, colors, handleToggleTrackPanel, renderTrackButton, renderTrackingPanel, renderGripDots, handleExerciseTap, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise, expandedTrack]);

  const render75HardContent = useCallback(() => {
    if (!workout || !sessions75Hard) return null;
    const monoColor = isDark ? '#ffffff' : '#111111';
    return (
      <>
        <View style={[hardStyles.mentalHeader, { borderBottomColor: `${colors.border}40` }]}>
          <Text style={[hardStyles.mentalText, { color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)' }]}>
            MENTAL TOUGHNESS REQUIRED
          </Text>
        </View>
        {sessions75Hard.map((session: SeventyFiveHardSession, sIdx: number) => (
          <View key={sIdx}>
            <View style={hardStyles.sessionHeader as any}>
              <Text style={[hardStyles.sessionLabel, { color: monoColor }]}>
                {session.label}
              </Text>
              <Text style={[hardStyles.sessionMeta, { color: colors.textSecondary }]}>
                {session.modality.toUpperCase()} · {session.estimatedDuration}min
              </Text>
            </View>
            {session.exercises.map((ex: WorkoutExercise, exIdx: number) => {
              const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
              const is75HardExpanded = expandedTrack === ex.id;
              return (
                <RNAnimated.View key={ex.id} {...getLiftHandlers(ex.id)} ref={(n: any) => { if (n) rowWrapRefs.current.set(ex.id, n); else rowWrapRefs.current.delete(ex.id); }} collapsable={false} style={{ transform: [{ translateY: getRowTranslateAnim(ex.id, rowTranslateAnims.current) }] }} onLayout={(e) => { rowLayoutsRef.current.set(ex.id, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); }}>
                  <SwipeableExerciseRow
                    id={ex.id}
                    isOpen={swipeOpenId === ex.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(ex)}
                    onSwap={() => handleSwapExercise(ex)}
                    onDelete={() => handleDeleteExercise(ex.id)}
                    rowBg={colors.card}
          
                    enabled={activeDragId === null}
                  >
                    <TouchableOpacity
                      style={styles.exerciseRow}
                      onPress={() => handleToggleTrackPanel(ex.id, ex)}
                      activeOpacity={1}
                    >
                      <View style={styles.exerciseInfo}>
                        <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (is75HardExpanded ? FONT.bold : FONT.semibold)) }]}>
                          {ex.name}
                        </Text>
                        {!isCompleted && (
                          <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                            {ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? `${ex.suggestedWeight} · ` : ''}{ex.sets}×{ex.reps && ex.reps !== 'NaN' ? ex.reps : '—'}{getExecutionSuffix(ex)}
                          </Text>
                        )}
                      </View>
                      {renderTrackButton(ex)}
                      {renderGripDots(ex)}
                    </TouchableOpacity>
                  </SwipeableExerciseRow>
                  <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />
                  <ExpandingPanel visible={is75HardExpanded}>
                    {renderTrackingPanel(ex)}
                  </ExpandingPanel>
                </RNAnimated.View>
              );
            })}
          </View>
        ))}
      </>
    );
  }, [workout, sessions75Hard, isDark, colors, tracking.exerciseLogs, handleToggleTrackPanel, renderTrackButton, renderGripDots, renderTrackingPanel, handleExerciseTap, swipeOpenId, activeDragId, handleDeleteExercise, handleSwapExercise, expandedTrack]);

  const renderWorkoutExercises = useCallback(() => {
    if (!workout) return null;
    switch (currentStyle) {
      case 'CrossFit': return renderCrossFitContent();
      case 'Hyrox': return renderHyroxContent();
      case 'HIIT': return renderHIITContent();
      case 'Cardio': return renderCardioContent();
      case 'Mobility': return renderMobilityContent();
      case 'Pilates': return renderPilatesContent();
      default:
        return workout.workout.map((ex, idx) => renderExerciseRow(ex, idx, workout.workout));
    }
  }, [workout, currentStyle, renderCrossFitContent, renderHyroxContent, renderHIITContent, renderCardioContent, renderMobilityContent, renderPilatesContent, renderExerciseRow]);

  const displayDuration = snapToPreset(ctx.workoutOverride?.duration ?? ctx.lastModifyState?.duration ?? ctx.targetDuration);
  const displaySplit = workout?.split ?? ctx.workoutOverride?.split ?? ctx.trainingSplit;

  const targetedMuscles = useMemo(() => {
    if (!workout) return [];
    const groups = new Set<string>();
    for (const ex of workout.workout) {
      const parts = ex.muscleGroup.split(',').map(s => s.trim());
      for (const p of parts) {
        if (p) groups.add(p.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
      }
    }
    return Array.from(groups).slice(0, 5);
  }, [workout]);


  const totalSets = useMemo(() => {
    if (!workout) return 0;
    return workout.workout.reduce((sum, ex) => sum + (ex.sets ?? 0), 0);
  }, [workout]);

  const displayRest = useMemo(() => {
    const r = ctx.lastModifyState?.rest ?? ctx.restBetweenSets;
    if (r >= 60) return `${Math.round(r / 60)}m`;
    return `${r}s`;
  }, [ctx.lastModifyState?.rest, ctx.restBetweenSets]);

  const hasPostContent = useMemo(() => {
    return (ctx.coolDown && (workout?.cooldown?.length ?? 0) > 0) ||
           (ctx.recovery && (workout?.recovery?.length ?? 0) > 0);
  }, [ctx.coolDown, ctx.recovery, workout?.cooldown?.length, workout?.recovery?.length]);

  // Only offer the panels that have something in them: Warm-Up and Cool-Down tabs
  // appear when the workout actually has that content; a workout alone shows no tab bar.
  const hasWarmupTab = !!ctx.warmUp && !warmupHidden && (workout?.warmup?.length ?? 0) > 0;
  const visibleTabs = useMemo<(0 | 1 | 2)[]>(
    () => [...(hasWarmupTab ? [0 as const] : []), 1 as const, ...(hasPostContent ? [2 as const] : [])],
    [hasWarmupTab, hasPostContent],
  );
  useEffect(() => {
    // If the panel on screen just lost its content, fall back to the workout.
    if (!visibleTabs.includes(activePanelRef.current)) switchPanelTab(1);
  }, [visibleTabs, switchPanelTab]);

  // Overall exercise progress — count only what's actually rendered on screen
  const exerciseProgress = useMemo(() => {
    if (!workout) return { done: 0, total: 0 };
    // Main exercises + only the first core finisher (rendering uses .slice(0,1)) + cardio items
    const mainExs = workout.workout ?? [];
    const renderedCF = (ctx.coreFinisher && workout.coreFinisher?.length) ? workout.coreFinisher.slice(0, 1) : [];
    const cardioCount = (ctx.addCardio && workout.cardio?.length) ? workout.cardio.length : 0;
    const trackable = [...mainExs, ...renderedCF];
    const total = trackable.length + cardioCount;
    const done = trackable.filter(ex => tracking.exerciseLogs[ex.id]?.completed === true).length;
    // Cardio doesn't use exerciseLogs, so just count trackable completions
    return { done, total: trackable.length };
  }, [workout, tracking.exerciseLogs, ctx.coreFinisher, ctx.addCardio]);

  const handleCancelGenerate = useCallback(() => {
    if (!workout) return;
    if (generatingTimerRef.current) {
      clearTimeout(generatingTimerRef.current);
      generatingTimerRef.current = null;
    }
    setIsGenerating(false);
  }, [workout]);

  const dumbbellSpin = dumbbellRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View ref={dragRootRef} collapsable={false} style={[styles.root, { backgroundColor: colors.background }]}>
      <AmbientGlow color={currentAccent} opacity={0.06} />
      {isZeal && <ZealBackground />}

      <SafeAreaView edges={['top']}>
        <TabHeader
          title="Workout"
          onAvatarPress={() => setProfileVisible(true)}
          avatarTestID="workout-profile-avatar"
          rightSlot={<ModeToggleIcons />}
          centerOverlay={
            tracking.isWorkoutActive ? (
              <TouchableOpacity
                activeOpacity={0.7}
                style={{ position: 'absolute', left: 0, right: 0, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 }}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  if (!tracking.isPaused) {
                    tracking.pauseWorkout();
                  }
                  Alert.alert(
                    'Workout Paused',
                    'Your workout timer is paused.',
                    [
                      {
                        text: 'End',
                        style: 'destructive',
                        onPress: tracking.resetWorkout,
                      },
                      {
                        text: 'Resume',
                        onPress: tracking.pauseWorkout,
                      },
                    ]
                  );
                }}
              >
                <TopBarElapsedTimer elapsed={workoutElapsed} isPaused={tracking.isPaused} />
                <PlatformIcon name="rotate-ccw" size={16} color="rgba(255,255,255,0.55)" strokeWidth={2} />
              </TouchableOpacity>
            ) : null
          }
        />
        {tracking.isWorkoutActive && <WorkoutTimerCard accent={currentAccent} />}
        {tracking.isWorkoutActive && partner ? <PartnerRestPill accent={currentAccent} /> : null}
      </SafeAreaView>

      <GestureDetector gesture={scrollGesture}>
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={true}
        testID="workout-scroll"
        scrollEventThrottle={16}
        scrollEnabled={scrollEnabled}
        onScroll={(e) => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={tracking.isWorkoutActive ? undefined : handlePullRefresh}
            tintColor={currentAccent}
            colors={[currentAccent]}
          />
        }
      >
        {/* Rest day: the pulled-forward workout sits behind a frost covering the
            whole Train content until the user taps to reveal it. */}
        {isPlanRestDay && !!workout && !tracking.isWorkoutActive && !hasCompletedToday && restRevealDate !== todayDateStr && (
          <FrostReveal
            eyebrow="Plan says rest today"
            onReveal={revealRestDayWorkout}
            testID="rest-day-frost"
          />
        )}
        <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>

        <LoggedTodayRows />

        {/* ── POST-WORKOUT COMPLETED STATE ── */}
        {hasCompletedToday && !tracking.isWorkoutActive && !postWorkoutDismissed && (
          <View style={styles.postWorkoutWrap}>
            {/* Big completed card — sized so both cards fit on screen together */}
            <TouchableOpacity
              style={[styles.postWorkoutHeroCard, {
                backgroundColor: colors.card,
                borderColor: cardBorder,
                height: Math.max(280, Math.min(screenHeight * 0.38, 400)),
              }]}
              onPress={() => {
                if (latestTodayLog) {
                  tracking.setSelectedLogId(latestTodayLog.id);
                  tracking.setWorkoutLogDetailVisible(true);
                }
              }}
              activeOpacity={0.7}
              testID="post-workout-hero"
            >
              <View style={[styles.postWorkoutHeroCheck, { backgroundColor: `${currentAccent}20` }]}>
                <PlatformIcon name="check" size={44} color={currentAccent} strokeWidth={2.5} />
              </View>
              <Text style={[styles.postWorkoutHeroTitle, { color: colors.text }]}>Workout Complete</Text>
              <Text style={[styles.postWorkoutHeroSub, { color: colors.textSecondary }]}>
                {latestTodayLog?.workoutStyle ?? currentStyle}
                {latestTodayLog?.duration ? ` · ${latestTodayLog.duration} min` : ''}
                {(latestTodayLog?.exercises?.length ?? 0) > 0 ? ` · ${latestTodayLog!.exercises.length} exercises` : ''}
              </Text>
              {tracking.todayLogs.length > 1 && (
                <Text style={[styles.postWorkoutHeroExtra, { color: colors.textMuted }]}>
                  +{tracking.todayLogs.length - 1} more today
                </Text>
              )}
              <View style={styles.postWorkoutHeroHint}>
                <Text style={[styles.postWorkoutHeroHintText, { color: colors.textMuted }]}>View details</Text>
                <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            {/* Start-another card — sized so both cards fit on screen together */}
            <View style={[styles.postWorkoutStartCard, {
              backgroundColor: colors.card,
              borderColor: cardBorder,
              height: Math.max(210, Math.min(screenHeight * 0.27, 290)),
            }]}>
              <Text style={[styles.postWorkoutStartTitle, { color: colors.text }]}>Start Another Workout</Text>
              <View style={styles.postWorkoutStartActions}>
                <TouchableOpacity
                  style={[styles.postWorkoutStartBtn, { backgroundColor: currentAccent }]}
                  onPress={() => {
                    const next = regenCounter + 1;
                    setRegenCounter(next);
                    setPostWorkoutDismissed(true);
                    // Pass user's default style explicitly to bypass any active plan prescription
                    doGenerate(ctx.workoutStyle, undefined, undefined, undefined, undefined, next);
                  }}
                  activeOpacity={0.8}
                >
                  <PlatformIcon name="zap" size={17} color="#fff" fill="#fff" />
                  <Text style={styles.postWorkoutStartBtnText}>Quick Workout</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.postWorkoutStartBtnOutline, { borderColor: `${currentAccent}50` }]}
                  onPress={() => setStartAnotherVisible(true)}
                  activeOpacity={0.7}
                >
                  <PlatformIcon name="sliders-horizontal" size={16} color={currentAccent} />
                  <Text style={[styles.postWorkoutStartBtnOutlineText, { color: currentAccent }]}>Custom Workout</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {(!hasCompletedToday || postWorkoutDismissed) && !hasPro && !planLapseBannerDismissed && ctx.activePlan && PRO_STYLES_SET.has(ctx.activePlan.style) && !tracking.isWorkoutActive && (
          <View style={[styles.coreStyleBanner, styles.proPlanBanner, { backgroundColor: colors.card, borderColor: cardBorder }]}>
            <View style={styles.proPlanBannerContent}>
              <View style={[styles.proPlanBannerIcon, { backgroundColor: '#f59e0b18' }]}>
                <PlatformIcon name="info" size={14} color="#f59e0b" />
              </View>
              <View style={styles.proPlanBannerCopy}>
                <Text style={[styles.proPlanBannerTitle, { color: colors.text }]} numberOfLines={1}>
                  {ctx.activePlan.style} is Pro
                </Text>
                <Text style={[styles.proPlanBannerSubtitle, { color: colors.textSecondary }]} numberOfLines={2}>
                  Upgrade to keep this plan, or switch styles in Settings.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={openPaywall}
              style={[styles.proPlanBannerCta, { backgroundColor: '#f59e0b1F', borderColor: '#f59e0b45' }]}
              activeOpacity={0.78}
            >
              <Text style={styles.proPlanBannerCtaText}>Upgrade</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setPlanLapseBannerDismissed(true)}
              style={styles.proPlanBannerClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <PlatformIcon name="x" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {(!hasCompletedToday || postWorkoutDismissed) && !hasPro && !coreStyleBannerDismissed && PRO_STYLES_SET.has(ctx.workoutStyle) && !tracking.isWorkoutActive && (
          <View style={[styles.coreStyleBanner, { backgroundColor: colors.card, borderColor: cardBorder }]}>
            <View style={styles.coreStyleBannerContent}>
              <PlatformIcon name="info" size={14} color={colors.textSecondary} />
              <Text style={[styles.coreStyleBannerText, { color: colors.text }]}>
                You selected{' '}
                <Text style={{ fontWeight: '700' as const, color: colors.text }}>{ctx.workoutStyle}</Text>
                {' '}during setup. As a{' '}
                <Text style={{ fontWeight: '700' as const }}>Zeal Core</Text>
                {' '}member, your workouts use{' '}
                <Text style={{ fontWeight: '700' as const }}>Strength</Text>
                {' '}mode.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setCoreStyleBannerDismissed(true)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <PlatformIcon name="x" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        {!tracking.isWorkoutActive && (!hasCompletedToday || postWorkoutDismissed) && (
          <>
            <HealthImportBanner />

            {isPlanPaused ? (
              /* ── Plan Paused Card ── */
              <GlassCard
                style={[styles.workoutInfoCard, { borderWidth: 1 }]}
                variant={isDark ? 'glass' : 'solid'}
              >
                <View style={{ alignItems: 'center', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 }}>
                  <Text style={{ fontSize: 36, marginBottom: 10 }}>⏸️</Text>
                  <Text style={{ fontSize: 22, ...FONT.bold, color: colors.text, marginBottom: 4 }}>Plan Paused</Text>
                  <Text style={{ fontSize: 14, ...FONT.regular, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 4 }}>
                    {'Your training plan is on hold. Resume it in the Plan drawer when you\'re ready.'}
                  </Text>
                </View>
                <View style={styles.workoutInfoActions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="tertiary"
                      icon="sliders-horizontal"
                      label="Custom"
                      fullWidth
                      onPress={() => setStartAnotherVisible(true)}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Button
                      variant="primary"
                      icon="zap"
                      label="Quick Workout"
                      fullWidth
                      onPress={() => {
                        const next = regenCounter + 1;
                        setRegenCounter(next);
                        doGenerate(ctx.workoutStyle, undefined, undefined, undefined, undefined, next);
                      }}
                    />
                  </View>
                </View>
              </GlassCard>
            ) : isPlanRestDay && !workout ? (
              /* ── Rest Day Card ── (hidden once an override workout is generated) */
              <GlassCard
                style={[styles.workoutInfoCard, { borderWidth: 1 }]}
                variant={isDark ? 'glass' : 'solid'}
                testID="rest-day-card"
              >
                <View style={{ alignItems: 'center', paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 }}>
                  <Text style={{ fontSize: 36, marginBottom: 10 }}>🌙</Text>
                  <Text style={{ fontSize: 22, ...FONT.bold, color: colors.text, marginBottom: 4 }}>Recovery Day</Text>
                  {ctx.activePlan && todayPrescription && (
                    <Text style={{ fontSize: 13, ...FONT.medium, color: colors.textMuted, marginBottom: 12 }}>
                      {`Week ${pwApWeek} · ${PHASE_DISPLAY_NAMES[todayPrescription.phase as PlanPhase] ?? todayPrescription.phase}`}
                    </Text>
                  )}
                  {!!todayPrescription?.rest_suggestion && (
                    <Text style={{ fontSize: 14, ...FONT.regular, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 4 }}>
                      {todayPrescription.rest_suggestion}
                    </Text>
                  )}
                </View>
                <View style={styles.workoutInfoActions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      variant="tertiary"
                      icon="sliders-horizontal"
                      label="Custom"
                      fullWidth
                      onPress={() => setStartAnotherVisible(true)}
                    />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Button
                      variant="primary"
                      icon="zap"
                      label="Quick Workout"
                      fullWidth
                      onPress={() => {
                        const next = regenCounter + 1;
                        setRegenCounter(next);
                        doGenerate(ctx.workoutStyle, undefined, undefined, undefined, undefined, next);
                      }}
                    />
                  </View>
                </View>
              </GlassCard>
            ) : (
              /* ── Normal Workout Card ── */
              <View ref={tourInfoRef} collapsable={false}>
              <GlassCard
                style={[styles.workoutInfoCard, { borderWidth: 1 }]}
                variant={isDark ? 'glass' : 'solid'}
                testID="workout-info-card"
              >
                <View style={styles.workoutInfoTop}>
                  <View style={styles.workoutInfoLabelRow}>
                    <View style={styles.workoutInfoLabelLeft}>
                      <Text style={[styles.workoutInfoLabel, { color: colors.textSecondary }]}>Today&apos;s Workout</Text>
                    </View>
                    <View style={{ flex: 1 }} />
                    <View ref={tourShuffleRef as any} collapsable={false}>
                      {isGlassButtonAvailable ? (
                        // A real system glass capsule: orange icon, primary-color label.
                        <GlassButton
                          title="Shuffle"
                          symbol="arrow.triangle.2.circlepath"
                          iconTint={ZEAL_ORANGE}
                          kind="secondary"
                          size="small"
                          onPress={handleRegenerate}
                          testID="shuffle-workout"
                          accessibilityLabel="Shuffle workout"
                        />
                      ) : (
                      <TouchableOpacity
                        style={[
                          styles.shufflePill,
                          {
                            backgroundColor: colors.cardSecondary,
                            borderColor: `${colors.border}66`,
                          },
                        ]}
                        testID="shuffle-workout"
                        onPress={handleRegenerate}
                        activeOpacity={0.78}
                        accessibilityRole="button"
                        accessibilityLabel="Shuffle workout"
                      >
                        <PlatformIcon name="refresh" size={12} color={ZEAL_ORANGE} strokeWidth={2.4} />
                        <Text style={[styles.shufflePillText, { color: colors.textSecondary }]}>Shuffle</Text>
                      </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  <View style={styles.workoutInfoTitleRow}>
                    <Text style={styles.workoutInfoTitle} numberOfLines={1}>
                      {displaySplit || 'Auto'}
                    </Text>
                  </View>

                  <View style={styles.workoutInfoMetaRow}>
                    <Chip variant="neutral" label={currentStyle} />
                    <Text style={[styles.workoutInfoSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                      {`${displayDuration} min`}
                      {targetedMuscles.length > 0 && <Text style={{ color: colors.text, opacity: 0.45 }}>{' · '}</Text>}
                      {targetedMuscles.length > 0 && targetedMuscles.slice(0, 2).join(', ')}
                      {totalExercises > 0 && <Text style={{ color: colors.text, opacity: 0.45 }}>{' · '}</Text>}
                      {totalExercises > 0 && `${totalExercises} exercises`}
                    </Text>
                  </View>

                </View>

                <View style={styles.workoutInfoActions}>
                  <View ref={modifyBtnRef} collapsable={false} style={{ flex: 1 }}>
                    {ctx.activePlan ? (
                      <Button
                        variant="secondary"
                        icon="sparkles"
                        label="Plan"
                        fullWidth
                        testID="modify-workout-card"
                        onPress={() => {
                          if (Platform.OS === 'ios') {
                            ActionSheetIOS.showActionSheetWithOptions(
                              {
                                options: ['Cancel', 'Modify Workout', 'View Workout Plan'],
                                cancelButtonIndex: 0,
                              },
                              (buttonIndex) => {
                                if (buttonIndex === 1) setModifyVisible(true);
                                if (buttonIndex === 2) tracking.setActivePlanVisible(true);
                              }
                            );
                          } else {
                            Alert.alert('Workout Options', undefined, [
                              { text: 'Modify Workout', onPress: () => setModifyVisible(true) },
                              { text: 'View Workout Plan', onPress: () => tracking.setActivePlanVisible(true) },
                              { text: 'Cancel', style: 'cancel' },
                            ]);
                          }
                        }}
                      />
                    ) : (
                      <View ref={tourModifyRef as any} collapsable={false}>
                        <Button
                          variant="secondary"
                          icon="sliders-horizontal"
                          label="Modify"
                          fullWidth
                          testID="modify-workout-card"
                          onPress={() => setModifyVisible(true)}
                        />
                      </View>
                    )}
                  </View>

                  <Animated.View style={[startWorkoutAnimStyle, { flex: 2 }]}>
                    <View ref={tourStartRef as any} collapsable={false}>
                      <Button
                        variant="primary"
                        icon="play"
                        label="Start Workout"
                        fullWidth
                        testID="start-workout-card"
                        onPress={handleStartWorkout}
                        onPressIn={() => { startWorkoutScale.value = withSpring(0.97, SPRING_BTN); }}
                        onPressOut={() => { startWorkoutScale.value = withSpring(1, SPRING_BTN); }}
                      />
                    </View>
                  </Animated.View>
                </View>
              </GlassCard>
              </View>
            )}
          </>
        )}

        </View>

        {/* Unified tab card — tab bar header + content.
            On rest days the panel is hidden until the user generates an
            override workout (Quick Workout / Custom). Once `workout` is set,
            show the panel so the exercises actually render. */}
        {(!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && <View style={[styles.tabPanel, {
          marginHorizontal: 16,
          marginTop: 14,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: cardBorder,
          alignSelf: 'flex-start' as const,
          width: screenWidth - 32,
        }]}>
          {/* Tab Bar — three equal segments, glass active pill */}
          {visibleTabs.length > 1 && <View style={styles.tabBarOuter}>
            {/* Glass pill — position measured directly from each tab's onLayout */}
            {tabItemWidth > 0 && (() => {
              const pillLeft = pillAnim.interpolate({
                inputRange: [0, 1, 2],
                outputRange: tabXOffsets,
              });
              return (
                <RNAnimated.View
                  pointerEvents="none"
                  style={[styles.tabIndicator, {
                    width: tabItemWidth,
                    transform: [{ translateX: pillLeft }],
                  }]}
                />
              );
            })()}

            {/* Pre-Workout */}
            {visibleTabs.includes(0) && <View ref={preTabRef} collapsable={false} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setTabXOffsets(prev => [x, prev[1], prev[2]]); setTabItemWidth(width); }}>
              <TouchableOpacity
                style={styles.tabBtn}
                onPress={() => switchPanelTab(0)}
                activeOpacity={0.7}
                testID="tab-pre-workout"
              >
                <PlatformIcon name="flame" size={15} color={activePanel === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)'} />
                <Text style={[styles.tabLabel, {
                  color: activePanel === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)',
                  ...(activePanel === 0 ? FONT.semibold : FONT.medium),
                }]}>
                  Warm-Up
                </Text>
              </TouchableOpacity>
            </View>}

            {/* Workout */}
            <View ref={workoutTabRef} collapsable={false} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setTabXOffsets(prev => [prev[0], x, prev[2]]); setTabItemWidth(width); }}>
              <TouchableOpacity
                style={styles.tabBtn}
                onPress={() => switchPanelTab(1)}
                activeOpacity={0.7}
                testID="tab-workout"
              >
                <PlatformIcon name="dumbbell" size={15} color={activePanel === 1 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)'} />
                <Text style={[styles.tabLabel, {
                  color: activePanel === 1 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)',
                  ...(activePanel === 1 ? FONT.semibold : FONT.medium),
                }]}>
                  Workout
                </Text>
              </TouchableOpacity>
            </View>

            {/* Post-Workout */}
            {visibleTabs.includes(2) && <View ref={postTabRef} collapsable={false} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setTabXOffsets(prev => [prev[0], prev[1], x]); setTabItemWidth(width); }}>
              <TouchableOpacity
                style={styles.tabBtn}
                onPress={() => switchPanelTab(2)}
                activeOpacity={0.7}
                testID="tab-post-workout"
              >
                <PlatformIcon name="heart" size={15} color={activePanel === 2 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)'} />
                <Text style={[styles.tabLabel, {
                  color: activePanel === 2 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)',
                  ...(activePanel === 2 ? FONT.semibold : FONT.medium),
                }]}>
                  Cool-Down
                </Text>
              </TouchableOpacity>
            </View>}
          </View>}

          {/* One quiet line: summary / progress on the left, plain Edit / Done on the right. */}
          {activePanel === 1 && !!workout && (
            <View style={styles.editRow}>
              <View style={styles.editRowProgress}>
                {tracking.isWorkoutActive && exerciseProgress.total > 0 && !editMode && (
                  <View style={styles.progressDots}>
                    {Array.from({ length: exerciseProgress.total }, (_, i) => (
                      <View
                        key={i}
                        style={[
                          styles.progressDot,
                          { backgroundColor: i < exerciseProgress.done ? currentAccent : `${colors.textMuted}40` },
                        ]}
                      />
                    ))}
                  </View>
                )}
                <Text style={[styles.progressHint, { color: colors.textMuted }]} numberOfLines={1}>
                  {editMode
                    ? 'Drag to reorder · tap a rest to change it'
                    : tracking.isWorkoutActive && exerciseProgress.total > 0
                      ? `${exerciseProgress.done} of ${exerciseProgress.total} exercises`
                      : `${workout.workout.length} exercises`}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (Platform.OS !== 'web') Haptics.selectionAsync();
                  setEditMode(v => !v);
                  setAddMenuVisible(false);
                }}
                activeOpacity={0.6}
                hitSlop={{ top: 12, bottom: 12, left: 16, right: 8 }}
                style={styles.editTextBtn}
                testID="edit-workout"
                accessibilityRole="button"
                accessibilityLabel={editMode ? 'Finish editing' : 'Edit workout'}
              >
                <Text style={{ fontSize: 16, color: currentAccent, ...(editMode ? FONT.bold : FONT.medium) }}>
                  {editMode ? 'Done' : 'Edit'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View
            style={{ paddingTop: 0, gap: 12, paddingBottom: 0 }}
          >
          {/* Pre-Workout Panel */}
          {activePanel === 0 && null}

        {activePanel === 1 && (
          <TabContentSpring>
          <View style={styles.tabContentOuter}>
            <View style={styles.tabContent}>
              <View style={[styles.workoutSection, {
                backgroundColor: 'transparent',
                borderWidth: 0,
                borderTopLeftRadius: 0,
                borderTopRightRadius: 0,
              }]}>
                <View
                  ref={(ref) => { exercisesSectionRef.current = ref; }}
                  collapsable={false}
                  onLayout={() => {
                    exercisesSectionRef.current?.measureInWindow((x, y) => {
                      baseSectionPageY.current = y + scrollOffsetRef.current;
                    });
                  }}
                >
                  {renderWorkoutExercises()}
                </View>
                {/* The empty row at the end of the list: add an exercise, superset or circuit. */}
                <View style={styles.addRowWrap}>
                  <TouchableOpacity
                    onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setAddMenuVisible(v => !v); }}
                    activeOpacity={0.75}
                    style={[styles.addRow, { borderColor: `${colors.textMuted}55` }]}
                    testID="add-to-workout"
                    accessibilityLabel="Add to workout"
                  >
                    <PlatformIcon name="plus" size={16} color={colors.textMuted} strokeWidth={2.4} />
                    <Text style={{ fontSize: 15, ...FONT.semibold, color: colors.textMuted }}>Add to workout</Text>
                  </TouchableOpacity>
                  {/* Tapping the row expands it in place into matching dotted rows. */}
                  {addMenuVisible && (
                    <View style={{ gap: 8, marginTop: 8 }}>
                      {([
                        { label: 'Add Exercise', icon: 'plus' as const, mode: 'exercise' as AddMode },
                        { label: 'Add Superset', icon: 'link' as const, mode: 'superset' as AddMode },
                        { label: 'Add Circuit', icon: 'refresh' as const, mode: 'circuit' as AddMode },
                      ]).map((item) => (
                        <TouchableOpacity
                          key={item.mode}
                          onPress={() => handleOpenAddSheet(item.mode)}
                          activeOpacity={0.75}
                          style={[styles.addRow, { borderColor: `${colors.textMuted}55` }]}
                          testID={`add-${item.mode}`}
                        >
                          <PlatformIcon name={item.icon} size={15} color={colors.textMuted} strokeWidth={2.2} />
                          <Text style={{ fontSize: 15, ...FONT.semibold, color: colors.textMuted }}>{item.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              </View>

            </View>
          </View>
          </TabContentSpring>
        )}

        {activePanel === 2 && null}

          </View>
        </View>}

        {/* ── Warm-Up — standalone card below unified tab card ── */}
        {activePanel === 0 && (!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && ctx.warmUp && !warmupHidden && (workout?.warmup?.length ?? 0) > 0 && (
          <View style={[styles.checklistCard, {
            marginHorizontal: 16,
            marginTop: 10,
            backgroundColor: isDark ? 'rgba(248,113,22,0.06)' : 'rgba(248,113,22,0.05)',
            borderColor: isDark ? 'rgba(248,113,22,0.18)' : 'rgba(248,113,22,0.15)',
          }]}>
            <View style={[styles.checklistAccentBar, { backgroundColor: BRAND_ORANGE }]} />
            <View style={[styles.checklistSectionHeader, warmupChecked.size === (workout?.warmup?.length ?? 0) && warmupChecked.size > 0 && { opacity: 0.5 }]}>
              <View style={[styles.checklistSectionIconBadge, { backgroundColor: 'rgba(248,113,22,0.15)' }]}>
                <PlatformIcon name="flame" size={13} color={BRAND_ORANGE} />
              </View>
              <Text style={[styles.checklistSectionLabel, { color: colors.text }]}>WARM-UP</Text>
              <View style={{ flex: 1 }} />
              {warmupChecked.size === (workout?.warmup?.length ?? 0) && warmupChecked.size > 0 ? (
                <View style={styles.checklistProgressPillDone}>
                  <PlatformIcon name="check" size={11} color="#fff" />
                </View>
              ) : (
                <View style={[styles.checklistProgressPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                  <Text style={[styles.checklistProgressText, { color: colors.textSecondary }]}>
                    {warmupChecked.size}/{workout?.warmup?.length ?? 0}
                  </Text>
                </View>
              )}
            </View>
            {workout?.warmup.map((item, idx) => {
              const isChecked = warmupChecked.has(idx);
              const isLast = idx === (workout?.warmup?.length ?? 1) - 1;
              return (
                <TouchableOpacity
                  key={idx}
                  style={[styles.checklistRow, !isLast && { borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}
                  onPress={() => {
                    handleToggleWarmupItem(idx);
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.checklistCheckbox,
                    { borderColor: isChecked ? BRAND_ORANGE : isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)' },
                    isChecked && { backgroundColor: 'rgba(248,113,22,0.15)' },
                  ]}>
                    {isChecked && <PlatformIcon name="check" size={11} color={BRAND_ORANGE} strokeWidth={3} />}
                  </View>
                  <View style={styles.checklistRowInfo}>
                    <Text style={[
                      styles.checklistRowName,
                      { color: isChecked ? colors.textMuted : colors.text },
                      isChecked && { textDecorationLine: 'line-through' as const },
                    ]}>{item.name}</Text>
                    <Text style={[styles.checklistRowDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.description}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setItemDetail({ name: item.name, description: item.description, color: BRAND_ORANGE, type: 'warmup' })}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <View style={styles.checklistInfoPill}>
                      <PlatformIcon name="info" size={13} color={colors.textMuted} />
                    </View>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* ── Core Finisher — standalone card below unified tab card ── */}
        {activePanel === 1 && (!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && ctx.coreFinisher && workout?.coreFinisher && workout.coreFinisher.length > 0 && (
          <View style={[
            styles.coreFinisherCard,
            {
              marginHorizontal: 16,
              marginTop: 10,
              backgroundColor: isDark ? 'rgba(34,34,34,0.98)' : 'rgba(235,235,235,0.98)',
              borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            },
          ]}>
            <TouchableOpacity
              style={styles.coreFinisherHeader}
              onPress={() => setInfoLabel('CORE FINISHER')}
              activeOpacity={0.7}
            >
              <View style={[styles.coreFinisherIconBadge, { backgroundColor: 'rgba(34,197,94,0.1)' }]}>
                <PlatformIcon name="target" size={13} color="rgba(34,197,94,0.7)" />
              </View>
              <Text style={[styles.coreFinisherLabel, { color: 'rgba(255,255,255,0.9)' }]}>Core Finisher</Text>
            </TouchableOpacity>
            {workout.coreFinisher.slice(0, 1).map((ex, idx) => {
              const isCompleted = tracking.exerciseLogs[ex.id]?.completed === true;
              const isExpanded = expandedTrack === ex.id;
              const isLast = idx === workout.coreFinisher!.length - 1;
              return (
                <View
                  key={ex.id}
                  onLayout={(e) => {
                    rowLayoutsRef.current.set(ex.id, {
                      y: e.nativeEvent.layout.y,
                      height: e.nativeEvent.layout.height,
                    });
                  }}
                >
                  <SwipeableExerciseRow
                    id={ex.id}
                    isOpen={swipeOpenId === ex.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(ex)}
                    onSwap={() => handleSwapExercise(ex)}
                    onDelete={() => handleDeleteExercise(ex.id)}
                    rowBg={colors.card}
                    enabled={activeDragId === null}
                  >
                    <TouchableOpacity
                      style={[styles.exerciseRow, { borderBottomColor: isLast ? 'transparent' : `${colors.border}40` }]}
                      onPress={() => handleToggleTrackPanel(ex.id, ex)}
                      activeOpacity={1}
                    >
                      <View style={styles.exerciseInfo}>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => handleExerciseTap(ex)} hitSlop={{ top: 4, bottom: 4, left: 0, right: 16 }} style={{ alignSelf: 'flex-start' }}>
                          <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (isExpanded ? FONT.bold : FONT.semibold)) }]}>
                            {ex.name}
                          </Text>
                        </TouchableOpacity>
                        {!isCompleted && (
                          <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                            {ex.suggestedWeight && !ex.suggestedWeight.includes('NaN') && ex.suggestedWeight !== 'BW' && ex.suggestedWeight !== '0 lb' ? `${ex.suggestedWeight} · ` : ''}{ex.sets}×{ex.reps && ex.reps !== 'NaN' ? ex.reps : '—'}{getExecutionSuffix(ex)}
                          </Text>
                        )}
                      </View>
                      {renderTrackButton(ex)}
                    </TouchableOpacity>
                  </SwipeableExerciseRow>
                  {!isLast && <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />}
                  <ExpandingPanel visible={isExpanded}>
                    {renderTrackingPanel(ex)}
                  </ExpandingPanel>
                </View>
              );
            })}
          </View>
        )}

        {/* ── Cardio — standalone card below unified tab card ── */}
        {activePanel === 1 && (!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && hasCardio && (
          <View style={[
            styles.cardioStandaloneCard,
            {
              marginHorizontal: 16,
              marginTop: 10,
              backgroundColor: isDark ? 'rgba(34,34,34,0.98)' : 'rgba(235,235,235,0.98)',
              borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            },
          ]}>
            <View style={[styles.cardioStandaloneHeader, { borderBottomWidth: 1, borderBottomColor: 'rgba(139,92,246,0.2)' }]}>
              <View style={[styles.cardioStandaloneIconBadge, { backgroundColor: 'rgba(139,92,246,0.15)' }]}>
                <PlatformIcon name="activity" size={13} color={SEMANTIC.recovery} />
              </View>
              <TouchableOpacity onPress={() => setInfoLabel('Cardio')} activeOpacity={0.7}>
                <Text style={[styles.cardioStandaloneLabel, { color: colors.text }]}>Cardio</Text>
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
            </View>
            {workout!.cardio.map((c, idx) => {
              const isLast = idx === workout!.cardio.length - 1;
              const cardioEx: WorkoutExercise = {
                id: `cardio-${idx}`,
                name: c.name,
                sets: 1,
                reps: c.duration,
                rest: c.rpe ? `RPE ${c.rpe}` : 'None',
                muscleGroup: 'Cardio',
                equipment: 'None',
                notes: c.notes ?? '',
                type: 'cardio',
                movementType: 'cardio',
                groupType: null,
                groupId: null,
                suggestedWeight: 'BW',
                lastSessionWeight: '',
                lastSessionReps: '',
                exerciseRef: {
                  movement_pattern: 'cardio',
                  equipment_required: [],
                },
              };
              const isExpanded = expandedTrack === cardioEx.id;
              const isCompleted = tracking.exerciseLogs[cardioEx.id]?.completed === true;
              return (
                <View key={idx}>
                  <SwipeableExerciseRow
                    id={cardioEx.id}
                    isOpen={swipeOpenId === cardioEx.id}
                    onOpen={setSwipeOpenId}
                    onInfo={() => handleExerciseTap(cardioEx)}
                    onSwap={() => handleSwapExercise(cardioEx)}
                    onDelete={() => {
                      if (!workout) return;
                      setWorkout({ ...workout, cardio: workout.cardio.filter((_, i) => i !== idx) });
                    }}
                    rowBg={colors.card}
                    enabled={activeDragId === null}
                  >
                    <Pressable
                      style={[styles.exerciseRow, isLast && !isExpanded && { borderBottomColor: 'transparent' }]}
                      onPress={() => handleToggleTrackPanel(cardioEx.id, cardioEx)}
                    >
                      <View style={styles.exerciseInfo}>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => handleExerciseTap(cardioEx)} hitSlop={{ top: 4, bottom: 4, left: 0, right: 16 }} style={{ alignSelf: 'flex-start' }}>
                          <Text style={[styles.exerciseName, { color: isCompleted ? colors.textMuted : colors.text, ...(isCompleted ? FONT.medium : (isExpanded ? FONT.bold : FONT.semibold)) }]}>{c.name}</Text>
                        </TouchableOpacity>
                        {!isCompleted && (
                          <Text style={[styles.exerciseMeta, { color: colors.textSecondary }]}>
                            {c.duration}{c.rpe ? ` · RPE ${c.rpe}` : ''}
                          </Text>
                        )}
                        {c.protocol ? (
                          <Text style={[styles.cardioProtocol, { color: colors.textSecondary }]} numberOfLines={2}>{c.protocol}</Text>
                        ) : null}
                        {c.notes ? (
                          <Text style={[styles.cardioNotes, { color: colors.textMuted }]} numberOfLines={1}>&quot;{c.notes}&quot;</Text>
                        ) : null}
                      </View>
                      {renderTrackButton(cardioEx)}
                    </Pressable>
                  </SwipeableExerciseRow>
                  {!isLast && !isExpanded && <View style={[styles.exerciseRowSeparator, { backgroundColor: `${colors.border}40` }]} />}
                  <ExpandingPanel visible={isExpanded}>
                    {renderTrackingPanel(cardioEx)}
                  </ExpandingPanel>
                </View>
              );
            })}
          </View>
        )}

        {/* ── Cool-Down — standalone card below unified tab card ── */}
        {activePanel === 2 && (!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && ctx.coolDown && workout && workout.cooldown.length > 0 && (
          <View style={[styles.checklistCard, {
            marginHorizontal: 16,
            marginTop: 10,
            backgroundColor: isDark ? 'rgba(6,182,212,0.06)' : 'rgba(6,182,212,0.05)',
            borderColor: isDark ? 'rgba(6,182,212,0.18)' : 'rgba(6,182,212,0.15)',
          }]}>
            <View style={[styles.checklistAccentBar, { backgroundColor: '#06b6d4' }]} />
            <View style={[styles.checklistSectionHeader, cooldownChecked.size === workout.cooldown.length && cooldownChecked.size > 0 && { opacity: 0.5 }]}>
              <View style={[styles.checklistSectionIconBadge, { backgroundColor: 'rgba(6,182,212,0.15)' }]}>
                <PlatformIcon name="snowflake" size={13} color="#06b6d4" />
              </View>
              <Text style={[styles.checklistSectionLabel, { color: colors.text }]}>COOL-DOWN</Text>
              <View style={{ flex: 1 }} />
              {cooldownChecked.size === workout.cooldown.length && cooldownChecked.size > 0 ? (
                <View style={styles.checklistProgressPillDone}>
                  <PlatformIcon name="check" size={11} color="#fff" />
                </View>
              ) : (
                <View style={[styles.checklistProgressPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                  <Text style={[styles.checklistProgressText, { color: colors.textSecondary }]}>
                    {cooldownChecked.size}/{workout.cooldown.length}
                  </Text>
                </View>
              )}
            </View>
            {workout.cooldown.map((item, idx) => {
              const isChecked = cooldownChecked.has(idx);
              const isLast = idx === workout.cooldown.length - 1;
              return (
                <TouchableOpacity
                  key={idx}
                  style={[styles.checklistRow, !isLast && { borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}
                  onPress={() => {
                    const next = new Set(cooldownChecked);
                    if (next.has(idx)) next.delete(idx); else next.add(idx);
                    setCooldownChecked(next);
                    if (next.size === workout.cooldown.length) setCooldownComplete(true);
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.checklistCheckbox,
                    { borderColor: isChecked ? '#06b6d4' : isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)' },
                    isChecked && { backgroundColor: 'rgba(6,182,212,0.15)' },
                  ]}>
                    {isChecked && <PlatformIcon name="check" size={11} color="#06b6d4" strokeWidth={3} />}
                  </View>
                  <View style={styles.checklistRowInfo}>
                    <Text style={[
                      styles.checklistRowName,
                      { color: isChecked ? colors.textMuted : colors.text },
                      isChecked && { textDecorationLine: 'line-through' as const },
                    ]}>{item.name}</Text>
                    <Text style={[styles.checklistRowDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.description}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setItemDetail({ name: item.name, description: item.description, color: '#06b6d4', type: 'cooldown' })}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <View style={styles.checklistInfoPill}>
                      <PlatformIcon name="info" size={13} color={colors.textMuted} />
                    </View>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* ── Recovery — standalone card below unified tab card ── */}
        {activePanel === 2 && (!hasCompletedToday || postWorkoutDismissed) && (!isPlanRestDay || !!workout) && ctx.recovery && workout && workout.recovery.length > 0 && (
          <View style={[styles.checklistCard, {
            marginHorizontal: 16,
            marginTop: 10,
            backgroundColor: isDark ? 'rgba(139,92,246,0.06)' : 'rgba(139,92,246,0.05)',
            borderColor: isDark ? 'rgba(139,92,246,0.18)' : 'rgba(139,92,246,0.15)',
          }]}>
            <View style={[styles.checklistAccentBar, { backgroundColor: SEMANTIC.recovery }]} />
            <View style={[styles.checklistSectionHeader, recoveryChecked.size === workout.recovery.length && recoveryChecked.size > 0 && { opacity: 0.5 }]}>
              <View style={[styles.checklistSectionIconBadge, { backgroundColor: 'rgba(139,92,246,0.15)' }]}>
                <PlatformIcon name="heart" size={13} color={SEMANTIC.recovery} />
              </View>
              <Text style={[styles.checklistSectionLabel, { color: colors.text }]}>Recovery</Text>
              <View style={{ flex: 1 }} />
              {recoveryChecked.size === workout.recovery.length && recoveryChecked.size > 0 ? (
                <View style={styles.checklistProgressPillDone}>
                  <PlatformIcon name="check" size={11} color="#fff" />
                </View>
              ) : (
                <View style={[styles.checklistProgressPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
                  <Text style={[styles.checklistProgressText, { color: colors.textSecondary }]}>
                    {recoveryChecked.size}/{workout.recovery.length}
                  </Text>
                </View>
              )}
            </View>
            {workout.recovery.map((item, idx) => {
              const isChecked = recoveryChecked.has(idx);
              const isLast = idx === workout.recovery.length - 1;
              return (
                <TouchableOpacity
                  key={idx}
                  style={[styles.checklistRow, !isLast && { borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}
                  onPress={() => {
                    const next = new Set(recoveryChecked);
                    if (next.has(idx)) next.delete(idx); else next.add(idx);
                    setRecoveryChecked(next);
                    if (Platform.OS !== 'web') Haptics.selectionAsync();
                  }}
                  activeOpacity={0.7}
                >
                  <View style={[
                    styles.checklistCheckbox,
                    { borderColor: isChecked ? SEMANTIC.recovery : isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)' },
                    isChecked && { backgroundColor: 'rgba(139,92,246,0.15)' },
                  ]}>
                    {isChecked && <PlatformIcon name="check" size={11} color={SEMANTIC.recovery} strokeWidth={3} />}
                  </View>
                  <View style={styles.checklistRowInfo}>
                    <Text style={[
                      styles.checklistRowName,
                      { color: isChecked ? colors.textMuted : colors.text },
                      isChecked && { textDecorationLine: 'line-through' as const },
                    ]}>{item.name}</Text>
                    <Text style={[styles.checklistRowDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.description}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setItemDetail({ name: item.name, description: item.description, color: SEMANTIC.recovery, benefit: item.benefit, type: 'recovery' })}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <View style={styles.checklistInfoPill}>
                      <PlatformIcon name="info" size={13} color={colors.textMuted} />
                    </View>
                  </TouchableOpacity>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Add / Finish button — Cool-Down tab */}
        {!hasCompletedToday && activePanel === 2 && (
          <View style={{ marginHorizontal: 16, marginTop: 8, paddingBottom: 24 }}>
            <View style={styles.tabCompleteWrap}>
              {tracking.isWorkoutActive ? (
                <View style={styles.completeRow}>
                  <View style={styles.addBtnWrap}>
                    <View ref={addBtnRef} collapsable={false}>
                      <TouchableOpacity
                        style={[styles.addBtnSquare, { borderColor: `${currentAccent}50`, backgroundColor: 'transparent', borderWidth: 1.5 }]}
                        onPress={() => setAddMenuVisible(!addMenuVisible)}
                        activeOpacity={0.7}
                      >
                        <PlatformIcon name="plus" size={20} color={currentAccent} />
                      </TouchableOpacity>
                    </View>
                    {addMenuVisible && (
                      <View style={[styles.addMenuUp, { borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)' }]}>
                        {Platform.OS !== 'web' ? (
                          <BlurView intensity={65} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
                        ) : null}
                        <View style={[styles.addMenuSurface, { backgroundColor: isDark ? 'rgba(20,20,20,0.70)' : 'rgba(255,255,255,0.92)' }]} />
                        {([
                          { label: 'Add Exercise', icon: <PlatformIcon name="plus" size={14} color={colors.textMuted} />, mode: 'exercise' as AddMode },
                          { label: 'Create Superset', icon: <PlatformIcon name="link" size={14} color={colors.textMuted} />, mode: 'superset' as AddMode },
                          { label: 'Create Circuit', icon: <PlatformIcon name="refresh" size={14} color={colors.textMuted} />, mode: 'circuit' as AddMode },
                        ]).map((item, idx) => (
                          <TouchableOpacity
                            key={idx}
                            style={[styles.addMenuItem, idx < 2 && { borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}
                            onPress={() => handleOpenAddSheet(item.mode)}
                            activeOpacity={0.7}
                          >
                            {item.icon}
                            <Text style={[styles.addMenuText, { color: colors.text }]}>{item.label}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                  {/* Focus mode now opens from the pill in the Train header. */}
                  <View ref={finishBtnRef} collapsable={false} style={{ flex: 1 }}>
                    <Animated.View style={completeWorkoutAnimStyle}>
                      <TouchableOpacity
                        style={[styles.completeBtn, { backgroundColor: currentAccent }]}
                        onPress={handleCompleteWorkout}
                        onPressIn={() => { completeWorkoutScale.value = withSpring(0.97, SPRING_BTN); }}
                        onPressOut={() => { completeWorkoutScale.value = withSpring(1, SPRING_BTN); }}
                        activeOpacity={1}
                        testID="complete-workout-cooldown"
                      >
                        <PlatformIcon name="check" size={18} color={getContrastTextColor(currentAccent)} />
                        <Text style={[styles.completeBtnText, { color: getContrastTextColor(currentAccent) }]}>Finish Workout</Text>
                      </TouchableOpacity>
                    </Animated.View>
                  </View>
                </View>
              ) : (
                <View style={styles.addBtnWrap}>
                  <View ref={addBtnRef} collapsable={false}>
                    <TouchableOpacity
                      onPress={() => setAddMenuVisible(!addMenuVisible)}
                      activeOpacity={0.7}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        paddingVertical: 14,
                        paddingHorizontal: 18,
                        borderRadius: 999,
                        overflow: 'hidden',
                      }}
                    >
                      <GlassView intensity={isDark ? 50 : 40} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
                      <PlatformIcon name="plus" size={16} color={colors.textSecondary} strokeWidth={2} />
                      <Text style={{ ...FONT.semibold, fontSize: 15, color: colors.textSecondary }}>Add Exercise</Text>
                    </TouchableOpacity>
                  </View>
                  {addMenuVisible && (
                    <View style={[styles.addMenuUp, { borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)' }]}>
                      {Platform.OS !== 'web' ? (
                        <BlurView intensity={65} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
                      ) : null}
                      <View style={[styles.addMenuSurface, { backgroundColor: isDark ? 'rgba(20,20,20,0.70)' : 'rgba(255,255,255,0.92)' }]} />
                      {([
                        { label: 'Add Exercise', icon: <PlatformIcon name="plus" size={14} color={colors.textMuted} />, mode: 'exercise' as AddMode },
                        { label: 'Create Superset', icon: <PlatformIcon name="link" size={14} color={colors.textMuted} />, mode: 'superset' as AddMode },
                        { label: 'Create Circuit', icon: <PlatformIcon name="refresh" size={14} color={colors.textMuted} />, mode: 'circuit' as AddMode },
                      ]).map((item, idx) => (
                        <TouchableOpacity
                          key={idx}
                          style={[styles.addMenuItem, idx < 2 && { borderBottomWidth: 1, borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}
                          onPress={() => handleOpenAddSheet(item.mode)}
                          activeOpacity={0.7}
                        >
                          {item.icon}
                          <Text style={[styles.addMenuText, { color: colors.text }]}>{item.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>
        )}

        {/* Add / Finish button — outside the card, workout tab only */}
        {!hasCompletedToday && activePanel === 1 && (
          <View style={{ marginHorizontal: 16, marginTop: 8, paddingBottom: 24 }}>
            <View style={styles.tabCompleteWrap}>
              {tracking.isWorkoutActive ? (
                <View style={styles.completeRow}>
                  {/* Focus mode now opens from the pill in the Train header. */}
                  <View ref={finishBtnRef} collapsable={false} style={{ flex: 1 }}>
                    <Animated.View style={completeWorkoutAnimStyle}>
                      <TouchableOpacity
                        style={[styles.completeBtn, { backgroundColor: currentAccent }]}
                        onPress={handleCompleteWorkout}
                        onPressIn={() => { completeWorkoutScale.value = withSpring(0.97, SPRING_BTN); }}
                        onPressOut={() => { completeWorkoutScale.value = withSpring(1, SPRING_BTN); }}
                        activeOpacity={1}
                        testID="complete-workout"
                      >
                        <PlatformIcon name="check" size={18} color={getContrastTextColor(currentAccent)} />
                        <Text style={[styles.completeBtnText, { color: getContrastTextColor(currentAccent) }]}>Finish Workout</Text>
                      </TouchableOpacity>
                    </Animated.View>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        )}

      </ScrollView>
      </GestureDetector>

      <RestEditorSheet
        visible={restEditor !== null}
        title={restEditor?.title ?? ''}
        seconds={restEditor?.seconds ?? 90}
        accent={currentAccent}
        onClose={() => setRestEditor(null)}
        onChange={(seconds, applyToAll) => {
          const cur = workoutRef.current;
          if (!cur || !restEditor) return;
          const ids = applyToAll ? cur.workout.map(e => e.id) : restEditor.ids;
          commitWorkoutList(cur.workout.map(e => (ids.includes(e.id) ? { ...e, restSec: seconds } : e)));
        }}
      />

      <ModifyWorkoutDrawer
        visible={modifyVisible}
        onClose={() => setModifyVisible(false)}
        onWorkoutChanged={handleModifyChanged}
      />

      <AddToWorkoutSheet
        visible={addSheetVisible}
        mode={addSheetMode}
        workoutStyle={currentStyle}
        muscleGroupFilter={addSheetMuscleFilter}
        swapSourceExercise={swapTargetExercise}
        onClose={() => { setAddSheetVisible(false); setSwapTargetExercise(null); }}
        onAdd={handleAddExercises}
      />

      <ExerciseDetailDrawer
        visible={detailVisible}
        exercise={detailExercise}
        workoutStyle={currentStyle}
        onClose={() => setDetailVisible(false)}
        primaryAction={detailExercise ? { label: 'Swap exercise', onPress: () => { setDetailVisible(false); handleSwapExercise(detailExercise); } } : undefined}
      />

      <AthleteProfileDrawer
        visible={profileVisible}
        onClose={() => setProfileVisible(false)}
        onOpenAboutMe={() => setAboutMeVisible(true)}
        onOpenInsights={() => setInsightsVisible(true)}
        onOpenSettings={() => setSettingsVisible(true)}
      />

      <AboutMeDrawer
        visible={aboutMeVisible}
        onClose={() => setAboutMeVisible(false)}
      />

      <InsightsDrawer
        visible={insightsVisible}
        onClose={() => setInsightsVisible(false)}
      />

      {/* Superset membership prompt — in-app sheet (Alert buttons are a no-op on web) */}
      <Modal
        visible={supersetPrompt !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSupersetPrompt(null)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.ssPromptOverlay}
          activeOpacity={1}
          onPress={() => setSupersetPrompt(null)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.ssPromptCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {supersetPrompt?.kind === 'replace' && (
              <>
                <Text style={[styles.ssPromptTitle, { color: colors.text }]}>Add to Superset?</Text>
                <Text style={[styles.ssPromptSub, { color: colors.textSecondary }]}>
                  Which movement should {supersetPrompt.moving.name} replace? The replaced movement becomes a standalone below the superset.
                </Text>
                {supersetPrompt.members.map(m => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.ssPromptOption, { backgroundColor: `${currentAccent}14`, borderColor: `${currentAccent}40` }]}
                    onPress={() => applySupersetReplace(supersetPrompt.moving, m.id)}
                    activeOpacity={0.8}
                    testID={`ss-replace-${m.id}`}
                  >
                    <PlatformIcon name="repeat" size={15} color={currentAccent} />
                    <Text style={[styles.ssPromptOptionText, { color: currentAccent }]} numberOfLines={1}>Replace {m.name}</Text>
                  </TouchableOpacity>
                ))}
                {supersetPrompt.allowPlaceAbove && supersetPrompt.members[0]?.groupId && (
                  <TouchableOpacity
                    style={[styles.ssPromptOption, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)', borderColor: colors.border }]}
                    onPress={() => applySupersetPlaceAbove(supersetPrompt.moving, supersetPrompt.members[0].groupId!)}
                    activeOpacity={0.8}
                  >
                    <PlatformIcon name="arrow-up" size={15} color={colors.textSecondary} />
                    <Text style={[styles.ssPromptOptionText, { color: colors.text }]}>Place above superset</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
            {supersetPrompt?.kind === 'delete' && (
              <>
                <Text style={[styles.ssPromptTitle, { color: colors.text }]}>Remove from Superset?</Text>
                <Text style={[styles.ssPromptSub, { color: colors.textSecondary }]}>
                  {supersetPrompt.otherName} will become a standalone movement.
                </Text>
                <TouchableOpacity
                  style={[styles.ssPromptOption, { backgroundColor: `${currentAccent}14`, borderColor: `${currentAccent}40` }]}
                  onPress={() => { const ex = supersetPrompt.ex; setSupersetPrompt(null); handleSwapExercise(ex); }}
                  activeOpacity={0.8}
                >
                  <PlatformIcon name="repeat" size={15} color={currentAccent} />
                  <Text style={[styles.ssPromptOptionText, { color: currentAccent }]}>Replace Movement…</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.ssPromptOption, { backgroundColor: 'rgba(239,68,68,0.10)', borderColor: 'rgba(239,68,68,0.35)' }]}
                  onPress={() => { const exId = supersetPrompt.ex.id; setSupersetPrompt(null); performDeleteExercise(exId); }}
                  activeOpacity={0.8}
                  testID="ss-just-remove"
                >
                  <PlatformIcon name="trash" size={15} color={SEMANTIC.danger} />
                  <Text style={[styles.ssPromptOptionText, { color: SEMANTIC.danger }]}>Just Remove</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={styles.ssPromptCancel} onPress={() => setSupersetPrompt(null)} activeOpacity={0.7}>
              <Text style={[styles.ssPromptCancelText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {workout && (
        <WalkthroughMode
          visible={walkthroughVisible}
          workout={workout}
          accent={currentAccent}
          onClose={() => setWalkthroughVisible(false)}
          onToggleSet={handleToggleSet}
        />
      )}

      <SettingsDrawer
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        onOpenColorTheme={() => setColorThemeVisible(true)}
        onOpenEquipment={() => setEquipmentVisible(true)}
        onOpenExerciseCatalog={() => tracking.setExerciseCatalogVisible(true)}
        onOpenHelpFaq={() => setHelpFaqVisible(true)}
        onReplayTour={() => {
          setSettingsVisible(false);
          setProfileVisible(false);
          setAboutMeVisible(false);
          setInsightsVisible(false);
          setColorThemeVisible(false);
          setEquipmentVisible(false);
          setHelpFaqVisible(false);
          // Phase 4: navigate to the new full-page walkthrough route
          setTimeout(() => {
            router.push('/walkthrough');
          }, 350);
        }}
      />

      <ExerciseCatalogDrawer
        visible={tracking.exerciseCatalogVisible}
        onClose={() => tracking.setExerciseCatalogVisible(false)}
      />

      <HelpFaqDrawer
        visible={helpFaqVisible}
        onClose={() => setHelpFaqVisible(false)}
      />

      <ColorThemeDrawer
        visible={colorThemeVisible}
        onClose={() => setColorThemeVisible(false)}
      />

      <EquipmentDrawer
        visible={equipmentVisible}
        onClose={() => setEquipmentVisible(false)}
      />

      <StartAnotherWorkoutSheet
        visible={startAnotherVisible}
        onClose={() => setStartAnotherVisible(false)}
        onComplete={() => setPostWorkoutDismissed(true)}
      />

      {/* Plan choice modal — "Build for a future day" vs "Start a workout plan" */}
      <Modal
        visible={planChoiceVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPlanChoiceVisible(false)}
      >
        <TouchableOpacity
          style={styles.planChoiceOverlay}
          activeOpacity={1}
          onPress={() => setPlanChoiceVisible(false)}
        >
          <TouchableOpacity
            style={[styles.planChoiceSheet, { backgroundColor: colors.card }]}
            activeOpacity={1}
            onPress={() => {}}
          >
            <View style={[styles.planChoiceHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.planChoiceTitle, { color: colors.text }]}>What do you want to do?</Text>

            <TouchableOpacity
              style={[styles.planChoiceOption, { borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)' }]}
              onPress={() => {
                setPlanChoiceVisible(false);
                tracking.setBuildWorkoutVisible(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.planChoiceOptionIcon, { backgroundColor: `${currentAccent}18` }]}>
                <PlatformIcon name="calendar" size={18} color={currentAccent} />
              </View>
              <View style={styles.planChoiceOptionText}>
                <Text style={[styles.planChoiceOptionTitle, { color: colors.text }]}>Build for a Future Day</Text>
                <Text style={[styles.planChoiceOptionSub, { color: colors.textSecondary }]}>
                  Design a one-off workout and schedule it
                </Text>
              </View>
              <PlatformIcon name="chevron-right" size={15} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.planChoiceOption, { borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)' }]}
              onPress={() => {
                setPlanChoiceVisible(false);
                tracking.setWorkoutPlanVisible(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.planChoiceOptionIcon, { backgroundColor: `${currentAccent}18` }]}>
                <PlatformIcon name="calendar-range" size={18} color={currentAccent} />
              </View>
              <View style={styles.planChoiceOptionText}>
                <Text style={[styles.planChoiceOptionTitle, { color: colors.text }]}>Start a Training Plan</Text>
                <Text style={[styles.planChoiceOptionSub, { color: colors.textSecondary }]}>
                  Set up a multi-week program with a daily schedule
                </Text>
              </View>
              <PlatformIcon name="chevron-right" size={15} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.planChoiceCancel}
              onPress={() => setPlanChoiceVisible(false)}
              activeOpacity={0.7}
            >
              <Text style={[styles.planChoiceCancelText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <PostWorkoutSheet />
      <WorkoutLogDetail />
      <FullCalendarModal />
      <HealthImportSheet />

      <WheelGuideModal
        visible={showWheelGuide}
        onDismiss={async () => {
          setShowWheelGuide(false);
          await AsyncStorage.setItem('@zeal_wheel_guide_seen_v1', 'true');
        }}
        accentColor={currentAccent}
      />


      <Modal
        transparent
        animationType="slide"
        visible={warmupModalVisible}
        onRequestClose={() => setWarmupModalVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.infoBackdrop}
          onPress={() => setWarmupModalVisible(false)}
          activeOpacity={1}
        >
          <View style={[styles.warmupModalSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.infoHandle, { backgroundColor: colors.border }]} />
            <View style={styles.warmupModalHeader}>
              <PlatformIcon name="flame" size={18} color={BRAND_ORANGE} />
              <Text style={[styles.infoTitle, { color: colors.text }]}>Warm-Up</Text>
              <View style={{ flex: 1 }} />
              <TouchableOpacity onPress={() => setInfoLabel('Warm-Up')} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <PlatformIcon name="info" size={16} color={BRAND_ORANGE} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.warmupModalScroll} showsVerticalScrollIndicator={false}>
              {workout?.warmup.map((item, idx) => {
                const isChecked = warmupChecked.has(idx);
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.warmupModalItem, { borderBottomColor: `${colors.border}40` }]}
                    onPress={() => handleToggleWarmupItem(idx)}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      styles.warmupModalCheckbox,
                      { borderColor: isChecked ? SEMANTIC.success : colors.border },
                      isChecked && { backgroundColor: 'rgba(34,197,94,0.15)' },
                    ]}>
                      {isChecked && <PlatformIcon name="check" size={14} color={SEMANTIC.success} />}
                    </View>
                    <View style={styles.warmupModalItemInfo}>
                      <Text style={[
                        styles.warmupModalItemName,
                        { color: isChecked ? colors.textMuted : colors.text },
                        isChecked && { textDecorationLine: 'line-through' as const },
                      ]}>{item.name}</Text>
                      <Text style={[styles.warmupModalItemDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                        {item.description}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setItemDetail({ name: item.name, description: item.description, color: BRAND_ORANGE, type: 'warmup' })}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <PlatformIcon name="info" size={17} color={colors.textMuted} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.warmupModalDoneBtn, { backgroundColor: warmupChecked.size === (workout?.warmup.length ?? 0) ? SEMANTIC.success : BRAND_ORANGE }]}
              onPress={handleWarmupDone}
              activeOpacity={0.85}
            >
              <PlatformIcon name="check" size={16} color="#fff" />
              <Text style={styles.warmupModalDoneBtnText}>Done with Warm-Up</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={cooldownModalVisible}
        onRequestClose={() => setCooldownModalVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.infoBackdrop}
          onPress={() => setCooldownModalVisible(false)}
          activeOpacity={1}
        >
          <View style={[styles.warmupModalSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.infoHandle, { backgroundColor: colors.border }]} />
            <View style={styles.warmupModalHeader}>
              <PlatformIcon name="snowflake" size={18} color="#06b6d4" />
              <Text style={[styles.infoTitle, { color: colors.text }]}>Cool-Down</Text>
              <View style={{ flex: 1 }} />
              <TouchableOpacity onPress={() => { setCooldownModalVisible(false); setInfoLabel('Cool-Down'); }} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <PlatformIcon name="info" size={16} color="#06b6d4" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.warmupModalScroll} showsVerticalScrollIndicator={false}>
              {workout?.cooldown.map((item, idx) => {
                const isChecked = cooldownChecked.has(idx);
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.warmupModalItem, { borderBottomColor: `${colors.border}40` }]}
                    onPress={() => {
                      const next = new Set(cooldownChecked);
                      if (next.has(idx)) next.delete(idx); else next.add(idx);
                      setCooldownChecked(next);
                      if (next.size === (workout?.cooldown.length ?? 0)) setCooldownComplete(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      styles.warmupModalCheckbox,
                      { borderColor: isChecked ? SEMANTIC.success : colors.border },
                      isChecked && { backgroundColor: 'rgba(34,197,94,0.15)' },
                    ]}>
                      {isChecked && <PlatformIcon name="check" size={14} color={SEMANTIC.success} />}
                    </View>
                    <View style={styles.warmupModalItemInfo}>
                      <Text style={[
                        styles.warmupModalItemName,
                        { color: isChecked ? colors.textMuted : colors.text },
                        isChecked && { textDecorationLine: 'line-through' as const },
                      ]}>{item.name}</Text>
                      <Text style={[styles.warmupModalItemDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                        {item.description}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setItemDetail({ name: item.name, description: item.description, color: '#06b6d4', type: 'cooldown' })}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <PlatformIcon name="info" size={17} color={colors.textMuted} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.warmupModalDoneBtn, { backgroundColor: cooldownChecked.size === (workout?.cooldown.length ?? 0) ? SEMANTIC.success : '#06b6d4' }]}
              onPress={() => { setCooldownComplete(cooldownChecked.size === (workout?.cooldown.length ?? 0)); setCooldownModalVisible(false); }}
              activeOpacity={0.85}
            >
              <PlatformIcon name="check" size={16} color="#fff" />
              <Text style={styles.warmupModalDoneBtnText}>Done with Cool-Down</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={recoveryModalVisible}
        onRequestClose={() => setRecoveryModalVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.infoBackdrop}
          onPress={() => setRecoveryModalVisible(false)}
          activeOpacity={1}
        >
          <View style={[styles.warmupModalSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.infoHandle, { backgroundColor: colors.border }]} />
            <View style={styles.warmupModalHeader}>
              <PlatformIcon name="heart" size={18} color={SEMANTIC.danger} />
              <Text style={[styles.infoTitle, { color: colors.text }]}>Recovery</Text>
              <View style={{ flex: 1 }} />
              <TouchableOpacity onPress={() => { setRecoveryModalVisible(false); setInfoLabel('Recovery'); }} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <PlatformIcon name="info" size={16} color={SEMANTIC.danger} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.warmupModalScroll} showsVerticalScrollIndicator={false}>
              {workout?.recovery.map((item, idx) => (
                <View
                  key={idx}
                  style={[styles.warmupModalItem, { borderBottomColor: `${colors.border}40` }]}
                >
                  <View style={styles.warmupModalItemInfo}>
                    <Text style={[styles.warmupModalItemName, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.warmupModalItemDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                      {item.description}
                    </Text>
                    {item.benefit ? (
                      <Text style={styles.recoveryBenefit}>{item.benefit}</Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => setItemDetail({ name: item.name, description: item.description, color: SEMANTIC.danger, benefit: item.benefit, type: 'recovery' })}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <PlatformIcon name="info" size={17} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={[styles.warmupModalDoneBtn, { backgroundColor: SEMANTIC.danger }]}
              onPress={() => setRecoveryModalVisible(false)}
              activeOpacity={0.85}
            >
              <PlatformIcon name="check" size={16} color="#fff" />
              <Text style={styles.warmupModalDoneBtnText}>Done with Recovery</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={!!itemDetail}
        onRequestClose={() => setItemDetail(null)}
        statusBarTranslucent
      >
        <View style={styles.infoBackdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setItemDetail(null)} activeOpacity={1} />
          {itemDetail && (() => {
            const itemType = itemDetail.type ?? 'cooldown';
            const detail = generateItemDetail(itemDetail.name, itemType);
            return (
              <View style={[styles.richDetailSheet, { backgroundColor: colors.card }]}>
                <View style={[styles.infoHandle, { backgroundColor: colors.border }]} />
                <View style={styles.richDetailHeader}>
                  <View style={[styles.richDetailIconWrap, { backgroundColor: `${itemDetail.color}20` }]}>
                    {itemType === 'warmup' ? (
                      <PlatformIcon name="flame" size={18} color={itemDetail.color} />
                    ) : itemType === 'cooldown' ? (
                      <PlatformIcon name="snowflake" size={18} color={itemDetail.color} />
                    ) : (
                      <PlatformIcon name="heart" size={18} color={itemDetail.color} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.richDetailTypeLabel, { color: itemDetail.color }]}>
                      {itemType === 'warmup' ? 'WARM-UP' : itemType === 'cooldown' ? 'COOL-DOWN' : 'RECOVERY'}
                    </Text>
                    <Text style={[styles.richDetailTitleText, { color: colors.text }]}>{itemDetail.name}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setItemDetail(null)}
                    style={[styles.richDetailXBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    activeOpacity={0.7}
                  >
                    <PlatformIcon name="x" size={16} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.richDetailScrollContent}
                  bounces={false}
                >
                  <Text style={[styles.richDetailDesc, { color: colors.textSecondary }]}>
                    {itemDetail.description}
                  </Text>

                  <View style={styles.richDetailSectionRow}>
                    <PlatformIcon name="target" size={13} color={itemDetail.color} />
                    <Text style={[styles.richDetailSectionLabel, { color: colors.text }]}>Setup</Text>
                  </View>
                  <View style={[styles.richDetailBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }]}>
                    <Text style={[styles.richDetailBoxText, { color: colors.textSecondary }]}>{detail.setup}</Text>
                  </View>

                  <View style={styles.richDetailSectionRow}>
                    <PlatformIcon name="info" size={13} color={itemDetail.color} />
                    <Text style={[styles.richDetailSectionLabel, { color: colors.text }]}>
                      {itemType === 'recovery' ? 'HOW TO DO IT' : 'HOW TO PERFORM'}
                    </Text>
                  </View>
                  <View style={[styles.richDetailBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }]}>
                    {detail.steps.map((step, sIdx) => (
                      <View key={sIdx} style={styles.richDetailStepRow}>
                        <View style={[styles.richDetailStepNum, { backgroundColor: itemDetail.color }]}>
                          <Text style={styles.richDetailStepNumText}>{sIdx + 1}</Text>
                        </View>
                        <Text style={[styles.richDetailStepText, { color: colors.text }]}>{step}</Text>
                      </View>
                    ))}
                  </View>

                  {itemDetail.benefit ? (
                    <>
                      <View style={styles.richDetailSectionRow}>
                        <PlatformIcon name="zap" size={13} color={itemDetail.color} />
                        <Text style={[styles.richDetailSectionLabel, { color: colors.text }]}>WHY IT MATTERS</Text>
                      </View>
                      <View style={[styles.richDetailBox, { backgroundColor: `${itemDetail.color}12` }]}>
                        <Text style={[styles.richDetailBoxText, { color: colors.textSecondary }]}>{itemDetail.benefit}</Text>
                      </View>
                    </>
                  ) : null}
                </ScrollView>
              </View>
            );
          })()}
        </View>
      </Modal>

      <Modal
        transparent
        animationType="slide"
        visible={!!infoLabel}
        onRequestClose={() => setInfoLabel(null)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.infoBackdrop}
          onPress={() => setInfoLabel(null)}
          activeOpacity={1}
        >
          <View style={[styles.infoSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.infoHandle, { backgroundColor: colors.border }]} />
            {infoLabel && (() => {
              const info = getInfoContent(infoLabel);
              return (
                <>
                  <View style={styles.infoTitleRow}>
                    <PlatformIcon name="info" size={16} color={colors.textSecondary} />
                    <Text style={[styles.infoTitle, { color: colors.text }]}>{info.title}</Text>
                  </View>
                  <Text style={[styles.infoBody, { color: colors.textSecondary }]}>{info.body}</Text>
                  <TouchableOpacity
                    style={[styles.infoDismiss, { backgroundColor: currentAccent }]}
                    onPress={() => setInfoLabel(null)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.infoDismissText}>Got it</Text>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </TouchableOpacity>
      </Modal>
            {activeDragId !== null && (
        <RNAnimated.View pointerEvents="none" style={[styles.dragGhost, { top: dragGhostAnim, shadowColor: '#000' }]}>
          <GlassView intensity={isDark ? 70 : 60} tint={isDark ? 'dark' : 'light'} style={styles.dragGhostGlass}>
            {dragGhostItems.map((item) => (
              <View key={item.id} style={styles.dragGhostRow}>
                <Text style={[styles.dragGhostName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: currentAccent }} />
              </View>
            ))}
          </GlassView>
        </RNAnimated.View>
      )}

      {showGeneratingOverlay && (
        <RNAnimated.View
          style={[
            generatingStyles.overlay,
            { opacity: overlayFadeAnim, backgroundColor: isDark ? 'rgba(8,8,10,0.93)' : 'rgba(255,255,255,0.94)' },
          ]}
          pointerEvents={isGenerating ? 'auto' : 'none'}
        >
          <SafeAreaView edges={['top', 'bottom']} style={generatingStyles.safeArea}>
            <View style={generatingStyles.content}>
              <RNAnimated.View style={[
                generatingStyles.iconWrap,
                { backgroundColor: `${currentAccent}18`, borderColor: `${currentAccent}30` },
                { transform: [{ scale: dumbbellPulseAnim }] },
              ]}>
                <RNAnimated.View style={{ transform: [{ rotate: dumbbellSpin }] }}>
                  <PlatformIcon name="dumbbell" size={42} color={currentAccent} strokeWidth={1.8} />
                </RNAnimated.View>
              </RNAnimated.View>
              <Text style={[generatingStyles.title, { color: isDark ? '#fff' : '#111' }]}>
                Building your workout...
              </Text>
              <Text style={[generatingStyles.subtitle, { color: isDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.45)' }]}>
                Tailoring to your goals & equipment
              </Text>
              <View style={generatingStyles.etaRow}>
                {generatingIsAI ? (
                  <>
                    <View style={[generatingStyles.aiDot, { backgroundColor: currentAccent }]} />
                    <Text style={[generatingStyles.etaText, { color: isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.5)' }]}>
                      est. 15s{generatingElapsed > 0 ? `  ·  ${generatingElapsed}s` : ''}
                    </Text>
                  </>
                ) : (
                  <Text style={[generatingStyles.etaText, { color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.38)' }]}>
                    Ready in just a moment
                  </Text>
                )}
              </View>
              {workout !== null && (
                <TouchableOpacity
                  onPress={handleCancelGenerate}
                  activeOpacity={0.7}
                  style={generatingStyles.cancelBtn}
                >
                  <Text style={[generatingStyles.cancelText, { color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)' }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </SafeAreaView>
        </RNAnimated.View>
      )}
    </View>
  );
}

const generatingStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  content: {
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 40,
  },
  iconWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    ...FONT.bold,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: -8,
  },
  cancelBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  cancelText: {
    fontSize: 16,
    ...FONT.medium,
    letterSpacing: 0.1,
  },
  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -4,
  },
  aiDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  etaText: {
    fontSize: 12,
    ...FONT.regular,
    letterSpacing: 0.2,
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  hamburgerLine: {
    width: 14,
    height: 1.5,
    borderRadius: 1,
  },
  menuIconContainer: {
    gap: 3,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '500' as const,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 8,
  },
  modifyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  modifyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modifyTitle: {
    fontSize: 15,
    ...FONT.semibold,
  },
  modifyRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modifyDuration: {
    fontSize: 13,
  },
  styleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  styleBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  styleBadgeText: {
    fontSize: 10,
    fontWeight: '800' as const,
    letterSpacing: 0.7,
  },
  startCard: {
    borderRadius: 14,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  playCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
    marginBottom: 4,
  },
  startTitle: {
    fontSize: 18,
    ...FONT.bold,
  },
  startSub: {
    fontSize: 13,
  },
  workoutInfoCard: {
    borderRadius: 26,
    overflow: 'hidden',
  },
  workoutInfoTop: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 8,
  },
  workoutInfoLabelRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  workoutInfoLabelLeft: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  styleChipInline: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  workoutInfoLabel: {
    fontSize: 11,
    ...FONT.regular,
    letterSpacing: 0,
  },
  workoutPlanContext: {
    fontSize: 12,
    ...FONT.medium,
    letterSpacing: 0.1,
    marginTop: -2,
  },
  workoutInfoTitleRow: {
    flexDirection: 'row' as const,
    alignItems: 'flex-end' as const,
    gap: 10,
  },
  workoutInfoTitle: {
    flex: 1,
    fontSize: 30,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.2,
    lineHeight: 38,
    color: '#ffffff',
  },
  workoutInfoSubtitle: {
    flex: 1,
    fontSize: 13,
    ...FONT.regular,
    letterSpacing: 0.1,
    marginTop: -2,
  },
  workoutInfoMetaRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    minWidth: 0,
  },
  workoutInfoChips: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: 6,
  },
  workoutInfoChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  workoutInfoChipText: {
    fontSize: 11,
    ...FONT.medium,
  },
  shufflePill: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  shufflePillText: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0.1,
  },

  workoutInfoDivider: {
    height: 1,
  },
  workoutInfoActions: {
    flexDirection: 'row' as const,
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 4,
  },
  muscleGroupsRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  muscleTag: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  muscleTagText: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0.2,
  },
  workoutStatsRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },
  workoutStatBlock: {
    flex: 1,
    alignItems: 'center' as const,
    gap: 3,
  },
  workoutStatValue: {
    fontSize: 20,
    ...FONT.bold,
    letterSpacing: -0.5,
  },
  workoutStatLabel: {
    fontSize: 11,
    ...FONT.medium,
    letterSpacing: 0.2,
  },
  workoutStatDivider: {
    width: 1,
    height: 28,
  },
  warmupSection: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  sectionGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 15,
    paddingBottom: 9,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  optionalBadge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  optionalText: {
    fontSize: 10,
    fontWeight: '600' as const,
  },
  warmupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 12,
  },
  warmupInfo: {
    flex: 1,
    gap: 2,
  },
  warmupName: {
    fontSize: 18,
    ...FONT.semibold,
  },
  warmupDesc: {
    fontSize: 11,
    opacity: 0.55,
  },
  doneWarmupBtn: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
    marginHorizontal: 14,
    marginVertical: 10,
    alignItems: 'center',
  },
  doneWarmupText: {
    fontSize: 13,
    fontWeight: '500' as const,
  },
  workoutCardioWrap: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  workoutSection: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: 0,
    overflow: 'hidden',
    marginHorizontal: -12,
  },
  workoutSectionNoBottomRadius: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '500' as const,
    letterSpacing: 0.5,
  },
  groupRest: {
    fontSize: 11,
    fontWeight: '500' as const,
  },
  groupLinkRow: {
    alignItems: 'center',
    paddingVertical: 0,
    paddingLeft: 8,
  },
  groupLinkLine: {
    width: 2,
    height: 16,
    borderRadius: 1,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 11,
    gap: 6,
  },
  exerciseRowSeparator: {
    height: 1,
    marginLeft: 16,
  },
  exerciseInfo: {
    flex: 1,
    gap: 3,
    paddingLeft: 8,
  },
  exerciseName: {
    fontSize: 17,
    ...FONT.semibold,
  },
  exerciseMeta: {
    fontSize: 13,
    ...FONT.regular,
  },
  exerciseLast: {
    fontSize: 10,
    flex: 1,
    opacity: 0.55,
  },
  exerciseLastRestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  exerciseRestLabel: {
    fontSize: 10,
    opacity: 0.55,
  },
  rpeText: {
    fontSize: 10,
    fontStyle: 'italic',
    marginTop: 1,
    opacity: 0.55,
  },
  breathCue: {
    fontSize: 10,
    fontStyle: 'italic',
    marginTop: 2,
    opacity: 0.55,
  },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  trackBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  trackDisclosureButton: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginLeft: 6,
    paddingHorizontal: 7,
    paddingVertical: 8,
  },
  gripDots: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  dragGhost: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 1000,
    borderRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 16,
    transform: [{ scale: 1.04 as number }],
  },
  dragGhostGlass: {
    borderRadius: 20,
    borderCurve: 'continuous' as const,
    overflow: 'hidden' as const,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  dragGhostRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingVertical: 3,
  },
  dragGhostName: {
    fontSize: 15,
    ...FONT.semibold,
    flex: 1,
  },
  dropIndicator: {
    height: 2,
    borderRadius: 1,
    marginHorizontal: 10,
    marginVertical: 1,
  },
  trackPanel: {
    paddingHorizontal: 0,
    paddingVertical: 8,
    borderTopWidth: 0,
    gap: 6,
  },
  trackSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
  },
  trackSetLabel: {
    fontSize: 12,
    fontWeight: '500' as const,
    width: 42,
  },
  trackSetValue: {
    fontSize: 12,
  },
  trackDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  trackDoneBtnText: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  doneCheckbox: {
    width: 31,
    height: 31,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cfSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  cfSectionLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
    flexShrink: 1,
  },
  wodChip: {
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  wodChipText: {
    fontSize: 11,
    ...FONT.medium,
  },
  hyroxRunDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 9,
    overflow: 'hidden',
  },
  hyroxRunText: {
    fontSize: 15,
    ...FONT.bold,
    letterSpacing: 0.5,
  },
  hyroxRunTarget: {
    fontSize: 12,
    ...FONT.regular,
  },
  hyroxRunLeg: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0.3,
    opacity: 0.55,
  },
  hiitCircuitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  hiitCircuitLabel: {
    fontSize: 13,
    ...FONT.bold,
    letterSpacing: 0.3,
  },
  hiitTimeEst: {
    fontSize: 12,
  },
  cardioBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 8,
  },
  cardioBlockLabel: {
    fontSize: 13,
    ...FONT.bold,
    letterSpacing: 0.5,
  },
  cardioFormatBadge: {
    fontSize: 12,
  },
  phaseHeader: {
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 4,
  },
  phaseLabel: {
    fontSize: 12,
    ...FONT.bold,
    letterSpacing: 0.8,
  },
  addMenu: {
    position: 'absolute',
    top: 28,
    right: 0,
    width: 170,
    borderRadius: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 100,
  },
  editRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginTop: 6, minHeight: 30 },
  editRowProgress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  editTextBtn: { height: 30, justifyContent: 'center', paddingLeft: 12 },
  addRowWrap: { position: 'relative', marginHorizontal: 16, marginTop: 6, marginBottom: 16 },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 18, borderCurve: 'continuous', borderWidth: 1.5, borderStyle: 'dashed' },
  addMenuUp: {
    position: 'absolute',
    bottom: 54,
    left: 0,
    width: 178,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.30,
    shadowRadius: 14,
    elevation: 12,
    zIndex: 100,
    overflow: 'hidden',
  },
  addMenuSurface: {
    ...StyleSheet.absoluteFillObject,
  },
  addBtnWrap: {
    position: 'relative',
  },
  addBtnSquare: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  addMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  addMenuText: {
    fontSize: 13,
    ...FONT.medium,
    letterSpacing: 0.1,
  },
  cardioSection: {
    overflow: 'hidden',
    position: 'relative',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  cardioStandaloneCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardioStandaloneHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
  },
  cardioStandaloneIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  cardioStandaloneLabel: {
    fontSize: 15,
    ...FONT.semibold,
  },
  cardioFormat: {
    fontSize: 12,
  },
  cardioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 12,
  },
  cardioInfo: {
    flex: 1,
    gap: 3,
  },
  cardioName: {
    fontSize: 18,
    ...FONT.semibold,
  },
  cardioMeta: {
    fontSize: 11,
    opacity: 0.55,
  },
  cardioProtocol: {
    fontSize: 11,
    ...FONT.medium,
    marginTop: 2,
    lineHeight: 15,
  },
  cardioNotes: {
    fontSize: 10,
    fontStyle: 'italic',
    marginTop: 1,
    opacity: 0.55,
  },
  cooldownSection: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  recoverySection: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  recoveryItem: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 2,
  },
  recoveryName: {
    fontSize: 18,
    ...FONT.semibold,
  },
  recoveryDesc: {
    fontSize: 11,
    opacity: 0.55,
  },
  tabPanel: {
    borderRadius: 28,
    overflow: 'hidden',
  },
  tabHeaderCard: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  tabContentOuter: {
    marginTop: 2,
  },
  tabBarOuter: {
    flexDirection: 'row' as const,
    alignItems: 'stretch' as const,
    height: 50,
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginHorizontal: 5,
    marginTop: 5,
    marginBottom: 5,
    position: 'relative' as const,
    overflow: 'hidden' as const,
    backgroundColor: 'rgba(20,20,20,0.98)',
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  tabIndicator: {
    position: 'absolute' as const,
    top: 6,
    bottom: 6,
    left: 0,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.10)',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.10,
    shadowRadius: 3,
  },
  tabBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    zIndex: 1,
  },
  tabLabel: {
    fontSize: 13,
    ...FONT.medium,
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 6,
    marginBottom: -4,
  },
  progressDots: {
    flexDirection: 'row',
    gap: 5,
  },
  progressDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  progressHint: {
    fontSize: 12,
    ...FONT.medium,
    letterSpacing: 0.1,
  },
  tabContent: {
    paddingHorizontal: 12,
    paddingBottom: 0,
    paddingTop: 2,
    gap: 8,
  },
  tabCompleteWrap: {
    marginTop: 4,
  },
  emptyPanelCard: {
    alignItems: 'center' as const,
    paddingVertical: 36,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyPanelIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginBottom: 4,
  },
  emptyPanelTitle: {
    fontSize: 16,
    ...FONT.semibold,
    letterSpacing: -0.2,
  },
  emptyPanelSub: {
    fontSize: 13,
    textAlign: 'center' as const,
    lineHeight: 19,
    opacity: 0.7,
  },
  completeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    paddingVertical: 16,
    flex: 1,
  },
  completeBtnText: {
    color: '#fff',
    fontSize: 16,
    ...FONT.bold,
  },
  regenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 14,
  },
  regenBtnText: {
    fontSize: 14,
    fontWeight: '500' as const,
  },
  checklistCard: {
    borderRadius: 26,
    overflow: 'hidden' as const,
    borderWidth: 1,
    // Tab content uses inner horizontal padding; this cancels it so cards
    // line up with the tab header width.
    marginHorizontal: -12,
  },
  checklistSectionHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128,128,128,0.1)',
  },
  checklistSectionIconBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  checklistSectionLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  checklistProgressPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  checklistProgressText: {
    fontSize: 11,
    ...FONT.semibold,
  },
  checklistProgressPillDone: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: SEMANTIC.success,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  checklistRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 11,
  },
  checklistCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  checklistAccentBar: {
    position: 'absolute' as const,
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  checklistInfoPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.2)',
    backgroundColor: 'rgba(128,128,128,0.06)',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  checklistRowInfo: {
    flex: 1,
    gap: 2,
  },
  checklistRowName: {
    fontSize: 14,
    ...FONT.semibold,
  },
  checklistRowDesc: {
    fontSize: 12,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '400' as const,
  },
  recoverySubCard: {
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  recoverySubCardInner: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 12,
    gap: 6,
  },
  recoverySubCardRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  recoveryBenefit: {
    fontSize: 13,
    color: SEMANTIC.danger,
    fontWeight: '500' as const,
  },
  infoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  infoSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 44,
    gap: 14,
  },
  infoHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 2,
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoTitle: {
    fontSize: 19,
    ...FONT.bold,
    letterSpacing: -0.3,
  },
  infoBody: {
    fontSize: 15,
    lineHeight: 23,
  },
  infoDismiss: {
    borderRadius: 13,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  infoDismissText: {
    color: '#fff',
    fontSize: 15,
    ...FONT.bold,
  },
  trackPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 12,
  },
  trackPanelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trackPanelDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  trackPanelLabel: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.9,
  },
  trackLastLabel: {
    fontSize: 11,
  },
  trackTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingBottom: 4,
    marginBottom: 2,
  },
  trackTableCol: {
    fontSize: 13,
    fontWeight: '700' as const,
    letterSpacing: 0.4,
    textAlign: 'center' as const,
  },
  trackSetNumCol: {
    width: 32,
    textAlign: 'center',
  },
  trackWeightCol: {
    flex: 1,
    marginLeft: 8,
  },
  trackRepsCol: {
    width: 60,
    marginLeft: 8,
  },
  trackDoneCol: {
    width: 70,
  },
  trackInputWrap: {
    flex: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginLeft: 8,
  },
  trackRepsInput: {
    flex: 0,
    width: 60,
  },
  trackInputText: {
    fontSize: 16,
    ...FONT.bold,
  },
  trackDoneLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  trackDoneLinkText: {
    fontSize: 12,
    fontWeight: '500' as const,
  },
  trackActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 8,
    gap: 0,
  },
  logSetsCard: {
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 0,
  },
  logSetsGuideBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    flex: 1,
  },
  logSetsGuideBtnText: {
    fontSize: 11,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
  },
  trackAddSet: {
    fontSize: 13,
    fontWeight: '500' as const,
  },
  trackResultRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  trackResultField: {
    flex: 1,
    gap: 4,
  },
  trackFieldLabel: {
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 0.5,
  },
  trackInputWrapLarge: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  trackInputTextLg: {
    fontSize: 16,
    ...FONT.semibold,
  },
  trackSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 12,
    alignSelf: 'flex-end',
    paddingHorizontal: 20,
  },
  trackRemoveSpacer: {
    width: 32,
  },
  trackRemoveBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239,68,68,0.15)',
  },
  trackWheelLabelW: {
    width: 96,
    textAlign: 'center' as const,
  },
  trackWheelLabelR: {
    width: 60,
    textAlign: 'center' as const,
  },
  trackDoneColSpacer: {
    width: 38,
  },
  trackValueChip: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  trackValueChipText: {
    fontSize: 24,
    ...FONT.bold,
  },
  trackSetDoneBtn: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: 1,
    borderRadius: 16,
    width: 32,
    height: 32,
  },
  exerciseInfoBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start' as const,
    marginBottom: 2,
  },
  exerciseInfoBtnText: {
    fontSize: 11,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
  },
  exInfoIconBtn: {
    paddingTop: 3,
    paddingRight: 2,
  },
  trackPanelDivider: {
    width: 1,
    height: 11,
    marginHorizontal: 2,
  },
  exerciseGuideBtnInline: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
  },
  exerciseGuideBtnInlineText: {
    fontSize: 11,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
  },
  gripReorderCol: {
    alignItems: 'center',
    gap: 2,
    paddingLeft: 2,
  },
  gripArrowBtn: {
    padding: 2,
  },
  sectionInfoBtn: {
    padding: 4,
  },
  warmupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 8,
    overflow: 'hidden',
  },
  warmupPillText: {
    fontSize: 15,
    ...FONT.semibold,
  },
  warmupPillCount: {
    fontSize: 12,
  },
  warmupPillCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(34,197,94,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  warmupModalSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 44,
    maxHeight: '80%',
  },
  warmupModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  warmupModalScroll: {
    maxHeight: 400,
  },
  warmupModalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  warmupModalCheckbox: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warmupModalItemInfo: {
    flex: 1,
    gap: 2,
  },
  warmupModalItemName: {
    fontSize: 16,
    ...FONT.semibold,
  },
  warmupModalItemDesc: {
    fontSize: 12,
  },
  warmupModalDoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 13,
    paddingVertical: 15,
    marginTop: 16,
  },
  warmupModalDoneBtnText: {
    color: '#fff',
    fontSize: 15,
    ...FONT.bold,
  },
  compactMovementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
    gap: 8,
  },
  compactMovementText: {
    flex: 1,
    fontSize: 15,
    ...FONT.semibold,
  },
  richDetailSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '88%' as any,
  },
  richDetailHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(128,128,128,0.1)' as any,
  },
  richDetailIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  richDetailTypeLabel: {
    fontSize: 10,
    fontWeight: '700' as const,
    letterSpacing: 1,
    marginBottom: 1,
  },
  richDetailTitleText: {
    fontSize: 18,
    ...FONT.bold,
    letterSpacing: -0.3,
  },
  richDetailXBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  richDetailScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 48,
    gap: 10,
  },
  richDetailDesc: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 4,
  },
  richDetailSectionRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    marginTop: 6,
  },
  richDetailSectionLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  richDetailBox: {
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  richDetailBoxText: {
    fontSize: 13,
    lineHeight: 20,
  },
  richDetailStepRow: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: 10,
  },
  richDetailStepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginTop: 1,
    flexShrink: 0,
  },
  richDetailStepNumText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700' as const,
  },
  richDetailStepText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
  },
  coreFinisherCard: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    borderWidth: 1,
    overflow: 'hidden' as const,
  },
  coreFinisherHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(34,197,94,0.1)',
  },
  coreFinisherIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  coreFinisherLabel: {
    fontSize: 12,
    fontWeight: '700' as const,
    letterSpacing: 1,
    ...FONT.bold,
    textTransform: 'uppercase' as const,
  },
  coreFinisherAIBadge: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(34,197,94,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.3)',
  },
  coreFinisherAIBadgeText: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.6,
    color: 'rgba(34,197,94,0.9)',
    ...FONT.bold,
  },
  coreStyleBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  coreStyleBannerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  coreStyleBannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  proPlanBanner: {
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  proPlanBannerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  proPlanBannerIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proPlanBannerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  proPlanBannerTitle: {
    fontSize: 13,
    ...FONT.bold,
  },
  proPlanBannerSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    ...FONT.regular,
  },
  proPlanBannerCta: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  proPlanBannerCtaText: {
    color: '#f59e0b',
    fontSize: 12,
    ...FONT.bold,
  },
  proPlanBannerClose: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* ── Post-Workout Completed Screen ── */
  postWorkoutWrap: {
    gap: 16,
    paddingTop: 4,
  },
  // Big square hero card — centered check, title, stats
  postWorkoutHeroCard: {
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 10,
    padding: 24,
  },
  postWorkoutHeroCheck: {
    width: 88,
    height: 88,
    borderRadius: 30,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginBottom: 8,
  },
  postWorkoutHeroTitle: {
    fontSize: 26,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.6,
    textAlign: 'center' as const,
  },
  postWorkoutHeroSub: {
    fontSize: 15,
    ...FONT.regular,
    letterSpacing: 0.1,
    textAlign: 'center' as const,
  },
  postWorkoutHeroExtra: {
    fontSize: 12,
    ...FONT.regular,
  },
  postWorkoutHeroHint: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 3,
    marginTop: 10,
  },
  postWorkoutHeroHintText: {
    fontSize: 12,
    ...FONT.medium,
    letterSpacing: 0.1,
  },
  // Big square start-another card — title + stacked actions
  postWorkoutStartCard: {
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'stretch' as const,
    justifyContent: 'center' as const,
    gap: 22,
    padding: 24,
  },
  postWorkoutStartTitle: {
    fontSize: 22,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
    textAlign: 'center' as const,
  },
  postWorkoutStartActions: {
    gap: 12,
  },
  postWorkoutStartBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    paddingVertical: 17,
    borderRadius: 18,
  },
  postWorkoutStartBtnText: {
    fontSize: 16,
    ...FONT.bold,
    color: '#fff',
    letterSpacing: -0.2,
  },
  postWorkoutStartBtnOutline: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    paddingVertical: 17,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  postWorkoutStartBtnOutlineText: {
    fontSize: 16,
    ...FONT.semibold,
    letterSpacing: -0.2,
  },

  /* ── Superset membership prompt ── */
  ssPromptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  ssPromptCard: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  ssPromptTitle: {
    fontSize: 18,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.4,
  },
  ssPromptSub: {
    fontSize: 13,
    ...FONT.regular,
    lineHeight: 18,
    marginBottom: 4,
  },
  ssPromptOption: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  ssPromptOptionText: {
    fontSize: 14,
    ...FONT.bold,
    letterSpacing: -0.1,
  },
  ssPromptCancel: {
    alignItems: 'center' as const,
    paddingVertical: 10,
  },
  ssPromptCancelText: {
    fontSize: 13,
    ...FONT.semibold,
  },

  /* ── Plan Choice Modal ── */
  planChoiceOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end' as const,
  },
  planChoiceSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
    gap: 12,
  },
  planChoiceHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center' as const,
    marginBottom: 8,
  },
  planChoiceTitle: {
    fontSize: 20,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  planChoiceOption: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  planChoiceOptionIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  planChoiceOptionText: {
    flex: 1,
    gap: 3,
  },
  planChoiceOptionTitle: {
    fontSize: 15,
    ...FONT.semibold,
    letterSpacing: -0.1,
  },
  planChoiceOptionSub: {
    fontSize: 12,
    ...FONT.regular,
    letterSpacing: 0.1,
  },
  planChoiceCancel: {
    alignItems: 'center' as const,
    paddingVertical: 14,
    marginTop: 4,
  },
  planChoiceCancelText: {
    fontSize: 15,
    ...FONT.medium,
    letterSpacing: 0,
  },
});

const hardStyles = StyleSheet.create({
  mentalHeader: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    alignItems: 'center' as const,
  },
  mentalText: {
    fontSize: 10,
    fontWeight: '800' as const,
    letterSpacing: 2.5,
  },
  sessionHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
    borderRadius: 8,
    marginHorizontal: 10,
  },
  sessionLabel: {
    fontSize: 14,
    fontWeight: '800' as const,
    letterSpacing: 1.2,
  },
  sessionMeta: {
    fontSize: 11,
    fontWeight: '500' as const,
  },
});
