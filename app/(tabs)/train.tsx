/**
 * Train tab — unified home for Workout + Run.
 *
 * Layout:
 *   ┌─────────────────────────────────────────────┐
 *   │  STATIC OVERLAY HEADER (never slides)       │ ← zIndex 10
 *   │  [avatar] [Workout/Run]    [pill] [gear?]   │
 *   ├─────────────────────────────────────────────┤
 *   │                                             │
 *   │  SLIDING CONTENT (both screens mounted)     │
 *   │  workout slot ──slides──> run slot          │
 *   │                                             │
 *   └─────────────────────────────────────────────┘
 *
 * Both sub-screens stay mounted side-by-side in a horizontally-translating
 * row. When the user taps the mode toggle, the row springs left/right. The
 * sub-screens still render their own TabHeaders internally, but those are
 * visually occluded by the static overlay — the user only ever sees the
 * overlay header, which stays anchored.
 *
 * Interactive header elements (avatar, settings gear) live on the overlay
 * and dispatch into each sub-screen via imperative refs (see
 * WorkoutScreenHandle / RunScreenHandle). This keeps the sub-screens'
 * local drawer state intact without lifting it up.
 *
 * `?mode=run|workout` query params continue to work for legacy deep links
 * from the old /workout and /run routes.
 */
import React, { useCallback, useEffect, useRef } from 'react';
import { Image, View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTrain } from '@/context/TrainContext';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import ModeToggleIcons from '@/components/train/ModeToggleIcons';
import { useRun } from '@/context/RunContext';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import { GlassButton } from '@/modules/zeal-native-sheet/src';
import { IS_IOS_27 } from '@/constants/platform';
import MiniSessionBar from '@/components/train/MiniSessionBar';
import WorkoutScreen, { openWorkoutProfileDrawer, openWorkoutFocus } from './workout';
import { useTourTarget } from '@/context/AppTourContext';
import RunScreen, { openRunSettingsDrawer } from './run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { radiusStep, radius } from '@/theme/shape';
import { GlassView } from '@/modules/zeal-glass-view/src';

// Shared timing for the content slide, gear entrance, and title crossfade.
// `withTiming` (not `withSpring`) because a spring's tail-end overshoot was
// briefly pushing the sliding row past its target, exposing the root View
// behind the viewport edges and — on the toggle's bubble — making the
// indicator appear to "bounce back" toward the other slot before settling.
// Ease-out cubic lands smoothly without any rebound.
const SLIDE_DURATION_MS = 300;
const SLIDE_EASING = Easing.out(Easing.cubic);

// Small white elapsed clock shown in the header while a workout is active.
// Isolated component so the per-second tick re-renders only this text.
function HeaderElapsedClock() {
  const { colors } = useZealTheme();
  const elapsed = useWorkoutElapsed();
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  const h = Math.floor(m / 60);
  const label = h > 0
    ? `${h}:${(m % 60).toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    : `${m}:${s.toString().padStart(2, '0')}`;
  return (
    <Text style={[styles.headerClockText, { color: colors.textSecondary }]}>{label}</Text>
  );
}

// The same clock for a live run, beside the Workout/Run switch.
function HeaderRunClock() {
  const { colors } = useZealTheme();
  const run = useRun();
  if (run.status !== 'running' && run.status !== 'paused') return null;
  const total = Math.max(0, Math.floor(run.liveMetrics.elapsedSeconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  const label = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
  return (
    <Text style={[styles.headerClockText, { color: colors.textSecondary }]} testID="run-header-clock">{label}</Text>
  );
}

// The mode switch for an active workout: one capsule that opens Focus mode (the
// one-set-at-a-time view). Replaces the Workout/Run toggle while a workout runs.
function FocusPill() {
  const { colors, accent } = useZealTheme();
  const onPress = useCallback(() => openWorkoutFocus(), []);
  const tourRef = useTourTarget('train-focus-pill');
  if (IS_IOS_27) {
    // A native glass button: React touch handling is unreliable inside a bar item.
    return (
      <View ref={tourRef} collapsable={false}>
      <GlassButton
        title="Focus"
        symbol="scope"
        kind="secondary"
        size="small"
        onPress={onPress}
        testID="train-focus-pill"
        accessibilityLabel="Open Focus mode"
      />
      </View>
    );
  }
  return (
    <TouchableOpacity
      ref={tourRef as never}
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.focusPill, { backgroundColor: colors.card }]}
      accessibilityRole="button"
      accessibilityLabel="Open Focus mode"
      testID="train-focus-pill"
    >
      <PlatformIcon name="compass" size={14} color={accent} />
      <Text style={[styles.focusPillText, { color: colors.text }]}>Focus</Text>
    </TouchableOpacity>
  );
}

/** Diameter of the round settings button next to the Workout/Run toggle. */
const GEAR_SIZE = 38;

export default function TrainScreen() {
  const router = useRouter();
  const { mode, setMode, loaded, syncFromQueryParam } = useTrain();
  const { colors, isDark } = useZealTheme();
  const { userPhotoUri, activePlan, activeRunPlan } = useAppContext();
  const tracking = useWorkoutTracking();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { width: screenWidth } = useWindowDimensions();

  // ── Occasional "Start a Plan" nudge ────────────────────────────────────
  // The Home-screen CTA was removed; instead, when the user has no active
  // plan at all, every 4th visit to this tab (starting with the 3rd) opens
  // the plan chooser. Counter persists across sessions. Guard values are
  // read through a ref so the effect fires once per tab focus, not again
  // when the chooser closes.
  const nudgeStateRef = useRef({ skip: false, setPlanChooserVisible: tracking.setPlanChooserVisible });
  nudgeStateRef.current = {
    skip: !!activePlan || !!activeRunPlan || tracking.isWorkoutActive || tracking.planChooserVisible,
    setPlanChooserVisible: tracking.setPlanChooserVisible,
  };
  useFocusEffect(
    useCallback(() => {
      if (nudgeStateRef.current.skip) return;
      let cancelled = false;
      (async () => {
        const raw = await AsyncStorage.getItem('train_plan_nudge_visits');
        const count = (parseInt(raw ?? '0', 10) || 0) + 1;
        AsyncStorage.setItem('train_plan_nudge_visits', String(count)).catch(() => {});
        if (cancelled || count % 4 !== 3) return;
        setTimeout(() => {
          if (!cancelled && !nudgeStateRef.current.skip) nudgeStateRef.current.setPlanChooserVisible(true);
        }, 600);
      })();
      return () => { cancelled = true; };
    }, [])
  );

  // Drawers inside each embedded screen are opened via exported helpers
  // from those route files (see openWorkoutProfileDrawer /
  // openRunSettingsDrawer) — avoids forwardRef on the default route
  // exports, which broke expo-router's static analysis.

  useEffect(() => {
    syncFromQueryParam(params.mode);
  }, [params.mode, syncFromQueryParam]);

  // Phase 4: Old in-app tour auto-trigger removed. Walkthrough now lives at
  // /walkthrough and is offered via WalkthroughPromptHandler in app/_layout.tsx.

  // ── Content slide ───────────────────────────────────────────────────────
  // translateX: 0 when workout visible, -screenWidth when run visible.
  const backFromEdge = useCallback(() => {
    if (mode === 'run') setMode('workout');
    else router.navigate('/(tabs)' as any);
  }, [mode, setMode, router]);
  const edgeToRun = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-24, 24])
    .onEnd((e) => { if (e.translationX < -40) runOnJS(setMode)('run'); });
  const edgeToWorkout = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-24, 24])
    // From Run: back to Workout. Already on Workout: back to Home.
    .onEnd((e) => { if (e.translationX > 40) runOnJS(backFromEdge)(); });
  const translateX = useSharedValue(mode === 'workout' ? 0 : -screenWidth);
  useEffect(() => {
    translateX.value = withTiming(
      mode === 'workout' ? 0 : -screenWidth,
      { duration: SLIDE_DURATION_MS, easing: SLIDE_EASING },
    );
  }, [mode, screenWidth, translateX]);
  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  // ── Gear entrance ───────────────────────────────────────────────────────
  // 0 = workout mode (no gear), 1 = run mode (gear visible). The gear's
  // wrapper collapses from width 40 → 0 in workout mode; the mode-toggle
  // pill sits in a flex row and naturally tightens to fill the space.
  const gearProgress = useSharedValue(mode === 'run' ? 1 : 0);
  useEffect(() => {
    gearProgress.value = withTiming(mode === 'run' ? 1 : 0, { duration: SLIDE_DURATION_MS, easing: SLIDE_EASING });
  }, [mode, gearProgress]);
  const gearStyle = useAnimatedStyle(() => ({
    opacity: gearProgress.value,
    width: interpolate(gearProgress.value, [0, 1], [0, GEAR_SIZE]),
    marginLeft: interpolate(gearProgress.value, [0, 1], [0, 8]),
    transform: [{ translateX: interpolate(gearProgress.value, [0, 1], [16, 0]) }],
  }));

  // ── Title crossfade ────────────────────────────────────────────────────
  // Quick opacity dip during mode change. Uses the same progress source as
  // the content slide so the title swap syncs with the content.
  const titleProgress = useSharedValue(mode === 'workout' ? 0 : 1);
  useEffect(() => {
    titleProgress.value = withTiming(mode === 'workout' ? 0 : 1, { duration: SLIDE_DURATION_MS, easing: SLIDE_EASING });
  }, [mode, titleProgress]);
  const workoutTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(titleProgress.value, [0, 1], [1, 0]),
  }));
  const runTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(titleProgress.value, [0, 1], [0, 1]),
  }));

  // The avatar always opens the Athlete Profile drawer, matching Home. It is
  // hosted by the workout sub-screen, but both sub-screens stay mounted and
  // the drawer renders through the root portal, so it works from run mode
  // too. Run settings remain on the gear button.
  const handleAvatarPress = useCallback(() => {
    openWorkoutProfileDrawer();
  }, []);

  const handleGearPress = useCallback(() => {
    openRunSettingsDrawer();
  }, []);

  // While a workout is running there's no Workout/Run switch (a run isn't started
  // mid-workout); the header shows the clock in the middle and a Focus pill instead.
  const workoutRunning = tracking.isWorkoutActive;
  useEffect(() => {
    if (workoutRunning && mode !== 'workout') setMode('workout');
  }, [workoutRunning, mode, setMode]);
  const inWorkout = workoutRunning && mode === 'workout';

  if (!loaded) return null;

  return (
    <NativeHeaderScreen
      title={mode === 'run' ? 'Run' : 'Workout'}
      leftTitle={mode === 'run' ? 'Run' : 'Workout'}
      onAvatarPress={handleAvatarPress}
      right={
        <View style={styles.rightCluster}>
          {mode === 'run' && <HeaderRunClock />}
          {inWorkout ? <><HeaderElapsedClock /><FocusPill /></> : <ModeToggleIcons />}
          {mode === 'run' && (
            // A native glass button: React touch handling is unreliable inside a bar item.
            <GlassButton
              symbol="gearshape"
              kind="secondary"
              diameter={34}
              onPress={handleGearPress}
              testID="train-overlay-settings"
              accessibilityLabel="Run settings"
            />
          )}
        </View>
      }
    >
    <View style={[styles.root, { backgroundColor: colors.background }]} collapsable={false}>
      {/* Sliding content — both screens mounted side-by-side. Their own
          TabHeaders still render but are fully occluded by the overlay. */}
      <Animated.View
        style={[
          styles.slideRow,
          { width: screenWidth * 2 },
          slideStyle,
        ]}
      >
        <View style={{ width: screenWidth }}>
          <WorkoutScreen />
        </View>
        <View style={{ width: screenWidth }}>
          <RunScreen />
        </View>
      </Animated.View>

      {/* Edge swipes: drag in from the right edge for Run, from the left edge for Workout. */}
      <GestureDetector gesture={edgeToRun}>
        <View style={[styles.edge, styles.edgeRight]} />
      </GestureDetector>
      <GestureDetector gesture={edgeToWorkout}>
        <View style={[styles.edge, styles.edgeLeft]} />
      </GestureDetector>

      {/* Static overlay header — anchored at the top, never slides. Custom
          (not TabHeader) so we can cross-fade the title text in place.
          iOS 27+: replaced by the native navigation bar (NativeHeaderScreen). */}
      {!IS_IOS_27 && (
      <View
        style={[
          styles.overlay,
          { backgroundColor: colors.background },
        ]}
      >
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            {/* Left cluster — avatar + animated title swap */}
            <View style={styles.headerLeft}>
              <TouchableOpacity
                style={[
                  styles.avatarBtn,
                  { borderColor: userPhotoUri ? 'transparent' : colors.border },
                ]}
                onPress={handleAvatarPress}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Open profile"
                testID="train-overlay-avatar"
              >
                {userPhotoUri ? (
                  <Image source={{ uri: userPhotoUri }} style={styles.avatarImage} />
                ) : (
                  <PlatformIcon name="user" size={17} color={colors.textSecondary} />
                )}
              </TouchableOpacity>
              <View style={styles.titleBox}>
                <Animated.Text
                  style={[styles.headerTitle, { color: colors.text }, workoutTitleStyle]}
                  numberOfLines={1}
                >
                  Workout
                </Animated.Text>
                <Animated.Text
                  style={[styles.headerTitle, styles.headerTitleAbs, { color: colors.text }, runTitleStyle]}
                  numberOfLines={1}
                >
                  Run
                </Animated.Text>
              </View>
            </View>

            {/* Right cluster — one glass container: mode toggle + settings gear
                (gear animates in/out with Run mode, no pill of its own). During a
                workout it's the Focus pill instead. */}
            <View style={styles.rightCluster}>
              {mode === 'run' && <HeaderRunClock />}
              {inWorkout ? <><HeaderElapsedClock /><FocusPill /></> : (
                <View style={styles.toggleRow}>
                  <ModeToggleIcons />
                  {/* The settings gear is its own round glass button beside the toggle, like the native bar on iOS 27. */}
                  <Animated.View style={[styles.gearSlot, gearStyle]}>
                    <GlassView kind="control" intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.gearCircle}>
                      <TouchableOpacity
                        onPress={handleGearPress}
                        activeOpacity={0.7}
                        style={styles.gearBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Run settings"
                        testID="train-overlay-settings"
                      >
                        <PlatformIcon name="settings" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    </GlassView>
                  </Animated.View>
                </View>
              )}
            </View>
          </View>
        </SafeAreaView>
      </View>
      )}

      {/* MiniSessionBar stays above the dock, below the overlay — unchanged. */}
      <MiniSessionBar />
    </View>
    </NativeHeaderScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    // Clip the off-screen half of the sliding row.
    overflow: 'hidden',
  },
  edge: { position: 'absolute', top: 120, bottom: 0, width: 22, zIndex: 5 },
  edgeLeft: { left: 0 },
  edgeRight: { right: 0 },
  slideRow: {
    flex: 1,
    flexDirection: 'row',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // Above the sliding content. The sliding screens' own headers continue
    // to render underneath — that's intentional; the overlay occludes them
    // so the user only ever sees this static header.
    zIndex: 10,
    elevation: 10,
  },
  // Matches TabHeader's row spacing so the overlay lines up with each
  // screen's own header underneath (important when backgrounds aren't
  // perfectly opaque across themes).
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  avatarBtn: {
    width: 34,
    height: 34,
    borderRadius: radiusStep.r17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 34,
    height: 34,
    borderRadius: radiusStep.r17,
  },
  // Title cross-fade container: two stacked Animated.Texts. The first drives
  // layout (so the avatar + title width stays correct); the second is
  // absolutely positioned on top, fading in to replace it.
  titleBox: {
    position: 'relative',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: TYPE_SIZE.title3,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
  },
  headerTitleAbs: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  headerClock: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  headerCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 4,
    bottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  focusPillText: {
    fontSize: TYPE_SIZE.small,
    ...FONT.semibold,
  },
  headerClockText: {
    fontSize: TYPE_SIZE.body,
    ...FONT.bold,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // No background/border of its own — it lives inside the toggle's glass container.
  toggleRow: { flexDirection: 'row', alignItems: 'center' },
  gearSlot: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  gearCircle: { width: GEAR_SIZE, height: GEAR_SIZE, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  gearBtn: {
    width: GEAR_SIZE,
    height: GEAR_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
