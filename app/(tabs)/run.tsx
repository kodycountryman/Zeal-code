import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import ThemeBackground from '@/components/ThemeBackground';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, Animated, ActionSheetIOS, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { PlatformIcon } from '@/components/PlatformIcon';
import AmbientGlow from '@/components/AmbientGlow';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { themedSignal } from '@/theme/packs';
import { useRun, isEmptyRun } from '@/context/RunContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate } from '@/services/proGate';
import RunMetrics from '@/components/run/RunMetrics';
import { useRunDock } from '@/services/runDock';
import SleepScreenOverlay from '@/components/run/SleepScreenOverlay';
import RunMap, { CONTROL_SIZE } from '@/components/run/RunMap';
import ExpandedMapModal from '@/components/run/ExpandedMapModal';
import RoutePlannerModal from '@/components/run/RoutePlannerModal';
import SavedRoutesDrawer from '@/components/drawers/SavedRoutesDrawer';
import { registerRoutePlannerOpener } from '@/services/routePlannerOpener';
import RouteGuidanceBanner from '@/components/run/RouteGuidanceBanner';
import { getPlanDayRouteId, loadPlanDayRoutes } from '@/services/planDayRoutes';
import { getSavedRoutes, loadSavedRoutes } from '@/services/savedRoutes';
import { attachGuidance, chooseGuidedRoute, detachGuidance, getChosenRoute, loadGuidedRoute, useGuidedRoute } from '@/services/guidedRoute';
import { formatRouteDistance, usualPaceSecPerMeter, type PlannedRoute } from '@/services/routePlanner';
import LiveRunControls from '@/components/run/LiveRunControls';
import TreadmillPanel from '@/components/run/TreadmillPanel';
import RunPlanBuilderDrawer from '@/components/drawers/RunPlanBuilderDrawer';
import WorkoutPlanDrawer from '@/components/drawers/WorkoutPlanDrawer';
import PlanLibraryDrawer from '@/components/plan/PlanLibraryDrawer';
import RunActivePlanDrawer from '@/components/drawers/RunActivePlanDrawer';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import RunHistoryDrawer from '@/components/drawers/RunHistoryDrawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import PopupCard from '@/components/ui/PopupCard';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import { type RunBadge } from '@/services/runBadges';
import RunSettingsDrawer from '@/components/drawers/RunSettingsDrawer';
import TabHeader from '@/components/TabHeader';
import { create } from 'zustand';
import { useNativeBarOffset } from '@/components/nativeHeaderContext';
import MapGlassButton from '@/components/run/MapGlassButton';
import ChallengesSection from '@/components/medals/MonthlyChallengeCards';
import { useAdvent } from '@/components/AdventChallengeCard';
import { AdventRunWrap, AdventDoorFinish } from '@/components/advent/AdventRunWrap';
import { useAdventRunWrap } from '@/services/adventRunWrap';
import { useAdventDoors } from '@/services/adventDoors';
import { doorFilledBy, todayForAdvent, useAdventStore } from '@/services/adventChallenge';
import { RunWeekTrend, RunPRCards } from '@/components/run/RunDashboardCards';
import RunStartRow from '@/components/run/RunStartRow';
import RunGroupedList, { type RunListRow } from '@/components/run/RunGroupedList';
import { Card, CardTitle } from '@/components/ui';
import RunPlanCard from '@/components/run/RunPlanCard';
import { GUTTER, radius, space, TOUCH_MIN, SEMANTIC, TYPE_SIZE, duration } from '@/theme';
import FrostReveal from '@/components/train/FrostReveal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PlanCategory } from '@/services/planLibrary';
import { runLabel } from '@/services/runWorkouts';
import { nextPlannedSession } from '@/services/workoutSession';
import { GlassView } from '@/modules/zeal-glass-view/src';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import { GlassButton } from '@/modules/zeal-native-sheet/src';
import { FunLiveRoad, FunRunDistance, FunRunNumbers } from '@/components/fun/FunLiveRun';
import { FunRoundButton } from '@/components/fun/FunRoundButton';
import { FunWeekRoad } from '@/components/fun/FunSky';
import DaylightMap from '@/components/run/DaylightMap';
import { useFunOn } from '@/services/funMode';
import { weekRoad, type ComingRun } from '@/services/funScenes';
import { FUN, FUN_SIZE, funText } from '@/theme/fun';
import IntervalRunner, { IntervalWash } from '@/components/run/IntervalRunner';
import RunWalkDrawer from '@/components/drawers/RunWalkDrawer';
import RunSetupDrawer from '@/components/drawers/RunSetupDrawer';
import { RUN_TYPE_OPTIONS } from '@/constants/runTypes';
import { DEFAULT_RUN_GOAL, goalSummary, goalTargets, type RunGoal } from '@/services/runGoal';
import LiveRunSettingsDrawer from '@/components/drawers/LiveRunSettingsDrawer';
import VoiceDrawer from '@/components/drawers/VoiceDrawer';
import { DEFAULT_RUN_WALK, clock, distanceLabel, perUnit, runWalkSummary } from '@/services/runWalk';
import { useRunPick } from '@/services/runPick';
import Snowy from '@/components/run/SnowCap';
import LiveSplits from '@/components/run/LiveSplits';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import Reanimated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useFirstTimeTour, useTourTarget } from '@/context/AppTourContext';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { healthService } from '@/services/healthService';
import type { AppIconName } from '@/constants/iconMap';
import type { DayPrescription } from '@/services/planEngine';
import { RunLog, RunType, RunPR, type RunWalkSettings, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { runAudioService } from '@/services/runAudioService';
import { openProfile } from '@/services/profileSheets';
import { runTrackingService } from '@/services/runTrackingService';
import { prTypeLabel } from '@/services/runPRService';
import { FONT } from '@/theme/type';
import { notice } from '@/services/confirm';
import { toast } from '@/services/toast';
import { BRAND_ORANGE, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep, radius as shapeRadius } from '@/theme/shape';

/** The live map fills this share of the screen from the top, then fades out. */
const LIVE_MAP_SHARE = 0.52;
/** Idle Run tab: the map's share of the screen, and where the plan card starts. */
const IDLE_MAP_SHARE = 0.5;
const IDLE_CARD_TOP = 0.38;
/** Header height when the native bar isn't there (older iOS draws its own). */
const IDLE_FALLBACK_TOP = 110;
/** How far the map dissolves in under the header. */
/** Screens shorter than this tighten the live layout when intervals are showing. */
const SHORT_SCREEN_HEIGHT = 900;
/** Keeps the live cards clear of the dock and its Pause / End buttons. */
const LIVE_BOTTOM_CLEARANCE = 100;


/** Date (YYYY-MM-DD) the rest-day run setup was revealed; it stays revealed for that day. */
const RUN_REST_REVEAL_KEY = '@zeal_run_rest_reveal_v1';

/** Points over which the map's ground color gives way to a picture theme's picture. */
const MAP_INTO_PICTURE = 180;

/** Accent color per run type — used for pill highlights and HR zone labels. */
const RUN_TYPE_COLORS: Record<string, string> = {
  free:     swatch.coolGray500, // gray
  easy:     SEMANTIC.success, // green
  tempo:    swatch.orange500, // orange
  long_run: SEMANTIC.info, // blue
  interval: swatch.purple500, // purple
  recovery: swatch.teal500, // teal
  walk:     swatch.coolGray500,
};

/**
 * HR zone guidance per run type — displayed in the Today's Run card.
 * No field exists on DayPrescription for this; we derive it from run_type.
 */
const HR_ZONE_FOR_RUN_TYPE: Record<string, { label: string; color: string }> = {
  recovery: { label: 'Zone 1 · Under 60% max HR',  color: swatch.teal500 },
  easy:     { label: 'Zone 2 · 60–70% max HR',     color: SEMANTIC.success },
  long_run: { label: 'Zone 2–3 · 65–75% max HR',   color: SEMANTIC.info },
  tempo:    { label: 'Zone 3–4 · 75–85% max HR',   color: swatch.orange500 },
  interval: { label: 'Zone 4–5 · 85–95% max HR',   color: swatch.purple500 },
  free:     { label: 'Aerobic · Comfortable effort', color: swatch.coolGray500 },
  walk:     { label: 'Easy effort', color: swatch.coolGray500 },
};

function formatDistance(meters: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') {
    return `${(meters / METERS_PER_KM).toFixed(2)} km`;
  }
  return `${(meters / METERS_PER_MILE).toFixed(2)} mi`;
}

function formatDuration(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = Math.floor(totalSeconds % 60);
  if (hrs > 0) return `${hrs}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatPaceForUnit(secondsPerMeter: number | null | undefined, units: 'imperial' | 'metric'): string {
  if (secondsPerMeter === null || secondsPerMeter === undefined) return '—:—';
  return formatPace(units === 'metric' ? paceToSecondsPerKm(secondsPerMeter) : paceToSecondsPerMile(secondsPerMeter));
}

function relativeDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Module-scoped handler registry so TrainScreen's static overlay header
 * can open the run-settings drawer without forwarding refs through the
 * default export. See the matching pattern in workout.tsx for why we
 * avoid `forwardRef` on route-level default exports (expo-router + React
 * static-flag assertion compatibility).
 */
/** The GPS state the header pill shows. RunScreen owns the permission check and reports it here. */
const useRunGpsStatus = create<{ label: string; symbol: string; tint: string | undefined; set: (v: { label: string; symbol: string; tint: string | undefined }) => void }>((set) => ({
  label: 'GPS Check', symbol: 'location', tint: undefined,
  set: (v) => set(v),
}));

let _openRunSettingsDrawer: (() => void) | null = null;
export function openRunSettingsDrawer() {
  _openRunSettingsDrawer?.();
}

/** On a picture theme, the ground color the map fades into fades on into the picture below it, so there is no line across the screen. */
function MapIntoPicture() {
  const { colors, look } = useZealTheme();
  if (look.background.id !== 'picture') return null;
  return <LinearGradient pointerEvents="none" colors={[colors.background, withAlpha(colors.background, 0)]} style={styles.mapIntoPicture} />;
}

export default function RunTab() {
  const { status, liveMetrics } = useRun();
  const { colors } = useZealTheme();
  const live = status === 'running' || status === 'paused';
  const total = Math.max(0, Math.floor(liveMetrics.elapsedSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  const elapsed = hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
  const gps = useRunGpsStatus();
  return (
    <NativeHeaderScreen
      title="Run"
      leftTitle="Run"
      onAvatarPress={openProfile}
      transparentBar
      noBackdrop
      right={
        <View style={styles.headerRightCluster}>
          {live ? (
            <Text style={{ color: colors.textSecondary, fontVariant: ['tabular-nums'] }} testID="run-header-clock">{elapsed}</Text>
          ) : (
            // Native glass buttons: React touch handling is unreliable inside a bar item.
            <GlassButton title={gps.label} symbol={gps.symbol} kind="secondary" size="small" iconTint={gps.tint}
              onPress={openRunSettingsDrawer} testID="run-gps-pill" accessibilityLabel={`${gps.label}. Open run settings`} />
          )}
          <GlassButton symbol="gearshape" kind="secondary" diameter={34}
            onPress={openRunSettingsDrawer} testID="run-settings-button" accessibilityLabel="Run settings" />
        </View>
      }
    >
      <RunScreen />
    </NativeHeaderScreen>
  );
}

function RunScreen() {
  const { colors, accent, isDark, look } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();
  // Phase 42: the Run tab tour the first time it shows (idle, not mid-run).
  const runScrollRef = useRef<ScrollView>(null);
  const tourMapRef = useTourTarget('run-map', { scroll: runScrollRef });
  const tourSetupRef = useTourTarget('run-setup', { scroll: runScrollRef });
  const tourWeekRef = useTourTarget('run-week', { scroll: runScrollRef });
  const runPaneFocused = useIsFocused();
  useFirstTimeTour('run', runPaneFocused && run.status === 'idle', 900);
  const { hasPro, openPaywall } = useSubscription();
  const seventyFiveHard = useSeventyFiveHard();
  const advent = useAdvent();
  const wrapActive = useAdventRunWrap((w) => w.active);
  const wrapTarget = useAdventRunWrap((w) => w.targetMiles);
  const wrapArmed = useAdventRunWrap((w) => w.armedAt != null && Date.now() - w.armedAt < 30 * 60 * 1000);
  // Christmas look only for runs started from the Advent banner/drawer.
  const adventLook = wrapActive || wrapArmed;

  // Phase 11: when arrived from OutdoorWorkoutCard's "Track with GPS" button,
  // read the activity from the query string and set a flag so completion of
  // this run auto-marks today's 75 Hard outdoor workout complete.
  const router = useRouter();
  const { '75hardOutdoor': outdoorActivity } = useLocalSearchParams<{ '75hardOutdoor'?: string }>();
  const [pending75HardActivity, setPending75HardActivity] = useState<string | null>(null);
  useEffect(() => {
    if (typeof outdoorActivity !== 'string' || outdoorActivity.length === 0) return;
    setPending75HardActivity(outdoorActivity);
    router.setParams({ '75hardOutdoor': undefined });
  }, [outdoorActivity, router]);

  const [selectedRunType, setSelectedRunType] = useState<RunType>('free');
  // What to go back to after a walk, so the next run isn't a walk by accident.
  const lastRunTypeRef = useRef<RunType>('free');
  useEffect(() => {
    if (selectedRunType !== 'walk') lastRunTypeRef.current = selectedRunType;
  }, [selectedRunType]);

  // Run-plan rest day: the run setup sits behind a frost until revealed; the
  // reveal lasts until local midnight.
  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const isRunRestDay = !!ctx.activeRunPlan && !!ctx.getTodayRunPrescription()?.is_rest;
  const [runRestRevealDate, setRunRestRevealDate] = useState<string | null>(null);
  // Read on focus so a reset elsewhere (Test Panel) brings the frost back, and once before that: Fun Mode has this tab
  // ready, and in view while you swipe to it, before it is first opened.
  const readRunReveal = useCallback(() => {
    AsyncStorage.getItem(RUN_REST_REVEAL_KEY).then(setRunRestRevealDate).catch(() => {});
  }, []);
  useEffect(readRunReveal, [readRunReveal]);
  useFocusEffect(readRunReveal);
  const revealRestDayRun = useCallback(() => {
    setRunRestRevealDate(todayDateStr);
    AsyncStorage.setItem(RUN_REST_REVEAL_KEY, todayDateStr).catch(() => {});
  }, [todayDateStr]);
  /** Treadmill starting speed in m/s — defaults to ~6 mph (jogging) */
  const TREADMILL_DEFAULT_SPEED_MPS = 2.7; // ~6.04 mph / 9.7 km/h
  const [permissionStatus, setPermissionStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [pendingRunLog, setPendingRunLog] = useState<RunLog | null>(null);
  const [postRunRating, setPostRunRating] = useState<number | null>(null);
  const [postRunNotes, setPostRunNotes] = useState('');
  const [prModalVisible, setPRModalVisible] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  // Route planner (Phase 28): the planner, its saved list, and the route it opens with.
  // Guided run: the route picked for this run. It follows the live GPS from the service, so it
  // keeps speaking with the screen locked; here it is only started and stopped with the run.
  const guided = useGuidedRoute();
  useEffect(() => { void loadGuidedRoute(); }, [run.status]);
  const guidanceWasActive = useRef(false);
  useEffect(() => {
    const active = run.status === 'running' || run.status === 'paused';
    if (active) {
      guidanceWasActive.current = true;
      if (hasPro && !run.isTreadmillMode && guided.route) attachGuidance(run.preferences.units);
    } else if (guidanceWasActive.current) {
      guidanceWasActive.current = false;
      detachGuidance(true);
    }
  }, [run.status, run.isTreadmillMode, run.preferences.units, hasPro, guided.route]);
  const [plannerVisible, setPlannerVisible] = useState(false);
  const [plannerRoute, setPlannerRoute] = useState<PlannedRoute | null>(null);
  const [savedRoutesVisible, setSavedRoutesVisible] = useState(false);
  const plannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (plannerTimer.current) clearTimeout(plannerTimer.current); }, []);
  const [planBuilderVisible, setPlanBuilderVisible] = useState(false);
  const [workoutPlanVisible, setWorkoutPlanVisible] = useState(false);
  const [planChooserVisible, setPlanChooserVisible] = useState(false);
  const [libraryType, setLibraryType] = useState<PlanCategory | undefined>(undefined);
  const [runActivePlanVisible, setRunActivePlanVisible] = useState(false);
  const [planDayPreviewVisible, setPlanDayPreviewVisible] = useState(false);
  const [planDayPreviewDay, setPlanDayPreviewDay] = useState<DayPrescription | null>(null);
  const [isSavingRun, setIsSavingRun] = useState(false);
  // Phase 10: sleep-screen overlay during active runs
  const [sleepActive, setSleepActive] = useState(false);
  const [historyDrawerVisible, setHistoryDrawerVisible] = useState(false);
  /** The run open in the quick-view drawer: the last run, or the one holding a record. */
  const [openRunId, setOpenRunId] = useState<string | null>(null);
  /** FIFO queue of newly-earned badges; one is shown in the modal at a time. */
  const [badgeQueue, setBadgeQueue] = useState<RunBadge[]>([]);
  const [runSettingsVisible, setRunSettingsVisible] = useState(false);
  const [runWalkVisible, setRunWalkVisible] = useState(false);
  // Run Setup: the goal for the next run (reset to a free run once it starts) and its drawer.
  const [runSetupVisible, setRunSetupVisible] = useState(false);
  const [startGoal, setStartGoal] = useState<RunGoal>(DEFAULT_RUN_GOAL);
  // Live-run settings hub: each row opens its drawer, and closing that drawer returns here.
  const [liveHubVisible, setLiveHubVisible] = useState(false);
  const [liveVoiceVisible, setLiveVoiceVisible] = useState(false);
  const hubTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hubTimer.current) clearTimeout(hubTimer.current); }, []);
  // iOS drops a sheet that opens while another is still leaving, so each hop waits a beat.
  const hopTo = (open: () => void) => {
    setLiveHubVisible(false);
    hubTimer.current = setTimeout(open, duration.slow + duration.quick);
  };

  /** Opens the route planner after whatever sheet is showing has finished leaving. */
  const openPlanner = (route?: PlannedRoute | null) => {
    setMapExpanded(false);
    setRunWalkVisible(false);
    setRunSetupVisible(false);
    setHistoryDrawerVisible(false);
    setOpenRunId(null);
    setSavedRoutesVisible(false);
    if (plannerTimer.current) clearTimeout(plannerTimer.current);
    plannerTimer.current = setTimeout(() => {
      setPlannerRoute(route ?? null);
      setPlannerVisible(true);
    }, duration.slow + duration.quick);
  };
  const openSavedRoutes = () => {
    setPlannerVisible(false);
    setRunWalkVisible(false);
    setRunSetupVisible(false);
    if (plannerTimer.current) clearTimeout(plannerTimer.current);
    plannerTimer.current = setTimeout(() => setSavedRoutesVisible(true), duration.slow + duration.quick);
  };
  const openPlannerRef = useRef(openPlanner);
  openPlannerRef.current = openPlanner;
  useEffect(() => {
    registerRoutePlannerOpener((route) => openPlannerRef.current(route));
    return () => registerRoutePlannerOpener(null);
  }, []);
  const backToHub = () => {
    hubTimer.current = setTimeout(() => setLiveHubVisible(true), duration.slow + duration.quick);
  };
  /** Run/walk intervals on the next run, for any run type (an Intervals run always has them). */
  const [intervalsOn, setIntervalsOn] = useState(false);
  /** Lengths for the next run only: a suggested run and walk leaves your own intervals as they are. */
  const [oneRunWalk, setOneRunWalk] = useState<RunWalkSettings | null>(null);
  // Go to Run on Home hands over the suggested run: its type, distance and run and walk are set up here, and Modify
  // still changes them. They are for one run, so afterwards the type goes back to what it was.
  const suggestedRun = useRunPick((s) => s.armed);
  const typeBeforeRef = useRef<RunType | null>(null);
  useEffect(() => {
    if (!suggestedRun || run.status !== 'idle') return;
    const pick = useRunPick.getState().take();
    if (!pick) return;
    if (typeBeforeRef.current === null) typeBeforeRef.current = lastRunTypeRef.current;
    useAdventRunWrap.getState().disarm();
    setSelectedRunType(pick.kind === 'run_walk' ? 'easy' : pick.kind);
    setIntervalsOn(!!pick.walk);
    setOneRunWalk(pick.walk);
    const units = run.preferences.units;
    setStartGoal(pick.walk ? DEFAULT_RUN_GOAL : { ...DEFAULT_RUN_GOAL, kind: 'distance', distance: Math.round((pick.meters / perUnit(units)) * 10) / 10 });
  }, [suggestedRun, run.status, run.preferences.units]);
  // Kept while that run goes, so its settings show the lengths it is using.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (run.status !== 'idle') wasRunning.current = true;
    else if (wasRunning.current) { wasRunning.current = false; setOneRunWalk(null); }
  }, [run.status]);
  // Never started, and it's another day: a fresh screen again.
  const setupDayRef = useRef(todayDateStr);
  useEffect(() => {
    if (setupDayRef.current === todayDateStr) return;
    setupDayRef.current = todayDateStr;
    if (typeBeforeRef.current === null) return;
    setSelectedRunType(typeBeforeRef.current);
    typeBeforeRef.current = null;
    setIntervalsOn(false);
    setOneRunWalk(null);
    setStartGoal(DEFAULT_RUN_GOAL);
  }, [todayDateStr]);
  // Register the drawer opener with the module-scoped registry so
  // TrainScreen's overlay header can trigger it. See openRunSettingsDrawer.
  // During a live run the same gear opens this run's own settings instead.
  const runLive = run.status === 'running' || run.status === 'paused';
  useEffect(() => {
    const handler = () => (runLive ? setLiveHubVisible(true) : setRunSettingsVisible(true));
    _openRunSettingsDrawer = handler;
    return () => {
      if (_openRunSettingsDrawer === handler) _openRunSettingsDrawer = null;
    };
  }, [runLive]);

  // ─── Plan progress data ─────────────────────────────────────────────────
  const planProgressData = useMemo(() => {
    if (!ctx.activeRunPlan) return null;
    const rp = ctx.activeRunPlan;
    const startDate = new Date(rp.startDate);
    const today = new Date();
    const daysSinceStart = Math.max(0, Math.floor((today.getTime() - startDate.getTime()) / 86400000));
    const currentWeek = Math.min(rp.planLength, Math.floor(daysSinceStart / 7) + 1);
    const weekStartDate = new Date(startDate);
    weekStartDate.setDate(weekStartDate.getDate() + (currentWeek - 1) * 7);
    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setDate(weekEndDate.getDate() + 7);
    const weekStartStr = weekStartDate.toISOString().split('T')[0];
    const weekEndStr = weekEndDate.toISOString().split('T')[0];
    const completedThisWeek = (rp.completedDays ?? []).filter(d => d >= weekStartStr && d < weekEndStr).length;
    const progressFraction = Math.min(1, completedThisWeek / Math.max(1, rp.daysPerWeek));
    return {
      currentWeek,
      totalWeeks: rp.planLength,
      completedThisWeek,
      runsPerWeek: rp.daysPerWeek,
      progressFraction,
    };
  }, [ctx.activeRunPlan]);

  const planProgressAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(planProgressAnim, {
      toValue: planProgressData?.progressFraction ?? 0,
      useNativeDriver: false,
      tension: 50,
      friction: 8,
    }).start();
  }, [planProgressData?.progressFraction, planProgressAnim]);

  // Check permission status on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let granted = await runTrackingService.hasForegroundPermission();
      // Ask up front so the idle map can center on you and the GPS chip is accurate.
      if (!granted) granted = await runTrackingService.requestForegroundPermission();
      if (!cancelled) setPermissionStatus(granted ? 'granted' : 'denied');
    })();
    return () => { cancelled = true; };
  }, []);

  // Keep screen awake while run is active (per user preference)
  useEffect(() => {
    const isActive = run.status === 'running' || run.status === 'paused';
    if (isActive && run.preferences.keepScreenAwake) {
      void activateKeepAwakeAsync('zeal-run-active');
      return () => {
        deactivateKeepAwake('zeal-run-active');
      };
    }
  }, [run.status, run.preferences.keepScreenAwake]);

  // ─── Handlers ───────────────────────────────────────────────────────────

  const handleStart = useCallback(async () => {
    // Source mode is now a persisted preference, edited from RunSettingsDrawer.
    // Pre-run UI no longer carries a Where toggle — keeps the idle screen clean.
    const isTreadmill = run.preferences.sourceMode === 'treadmill';

    // GPS-only: best-effort upgrade to "Always" location so tracking continues
    // if the runner backgrounds the app or locks their screen. Treadmill mode
    // skips this entirely — no GPS needed indoors.
    if (!isTreadmill) {
      const hasBg = await runTrackingService.hasBackgroundPermission();
      if (!hasBg) {
        await runTrackingService.requestBackgroundPermission();
      }
    }

    // Phase 5b: link to whichever plan owns today's run.
    // Priority: dedicated run plan > hybrid workout plan that prescribes a run today.
    const runPlan = ctx.activeRunPlan;
    const hybridWorkoutPlan = ctx.activePlan?.mode === 'hybrid' ? ctx.activePlan : null;
    const runPrescription = runPlan ? ctx.getTodayRunPrescription() : null;
    const hybridPrescription = hybridWorkoutPlan ? ctx.getTodayPrescription() : null;
    const todayPrescription = (runPrescription && !runPrescription.is_rest)
      ? runPrescription
      : hybridPrescription;
    const linkedPlan = (runPrescription && !runPrescription.is_rest)
      ? runPlan
      : hybridWorkoutPlan;
    const isTodayRunDay = !!(todayPrescription && !todayPrescription.is_rest && todayPrescription.activity_type === 'run');
    // The menu starts on the plan's run type (see the auto-select effect), so honoring it
    // lets you override the plan's type while the run still links to the plan day.
    const planLinkedRunType = selectedRunType;
    const planDayId = (isTodayRunDay && linkedPlan)
      ? `${linkedPlan.id}_${todayPrescription!.date}`
      : undefined;
    const planId = (isTodayRunDay && linkedPlan)
      ? linkedPlan.id
      : undefined;

    // Pull target distance + pace from the prescription so audio cues
    // (halfway, pace alerts) can fire against real targets
    let targetDistanceMeters: number | undefined;
    let targetPaceSecondsPerMeter: number | undefined;
    if (isTodayRunDay && todayPrescription) {
      if (todayPrescription.target_distance_miles && todayPrescription.target_distance_miles > 0) {
        targetDistanceMeters = todayPrescription.target_distance_miles * METERS_PER_MILE;
      }
      const paceMin = todayPrescription.target_pace_min_sec_per_mile;
      const paceMax = todayPrescription.target_pace_max_sec_per_mile;
      if (selectedRunType !== 'walk' && paceMin && paceMax && paceMin > 0 && paceMax > 0) {
        const middlePaceSecPerMile = (paceMin + paceMax) / 2;
        targetPaceSecondsPerMeter = middlePaceSecPerMile / METERS_PER_MILE;
      }
    }

    // Advent Run: with no plan target, aim for today's challenge distance.
    if (targetDistanceMeters === undefined && advent.phase === 'active' && advent.targetDay) {
      targetDistanceMeters = advent.targetDay.miles * METERS_PER_MILE;
    }

    // A route linked to today's plan day guides the run, unless one was picked by hand.
    if (planDayId && hasPro && !run.isTreadmillMode && !getChosenRoute()) {
      await Promise.all([loadSavedRoutes(), loadPlanDayRoutes()]);
      const linkedId = getPlanDayRouteId(planDayId);
      const linked = linkedId ? getSavedRoutes().find((r) => r.id === linkedId) : null;
      if (linked) chooseGuidedRoute(linked);
    }

    // A goal chosen in Run Setup wins over the plan's own target for this run.
    const goalPick = goalTargets(startGoal, run.preferences.units);
    if (goalPick.targetDistanceMeters !== undefined) targetDistanceMeters = goalPick.targetDistanceMeters;
    if (goalPick.targetPaceSecondsPerMeter !== undefined) targetPaceSecondsPerMeter = goalPick.targetPaceSecondsPerMeter;

    const ok = await run.startRun({
      runType: planLinkedRunType,
      runWalk: intervalsOn && oneRunWalk ? oneRunWalk : intervalsOn,
      planDayId,
      planId,
      targetDistanceMeters,
      targetPaceSecondsPerMeter,
      prescription: isTodayRunDay ? todayPrescription ?? undefined : undefined,
      targetDurationSeconds: goalPick.targetDurationSeconds,
      source: isTreadmill ? 'treadmill' : 'gps',
      treadmillInitialSpeedMps: isTreadmill ? TREADMILL_DEFAULT_SPEED_MPS : undefined,
    });
    if (ok) useAdventRunWrap.getState().startIfArmed(advent.phase === 'active' && advent.targetDay ? advent.targetDay.miles : null);
    // Walk and intervals are choices for one run, so the next one isn't a walk by accident.
    if (ok) {
      if (planLinkedRunType === 'walk') setSelectedRunType(lastRunTypeRef.current);
      else if (typeBeforeRef.current !== null) setSelectedRunType(typeBeforeRef.current);
      typeBeforeRef.current = null;
      setIntervalsOn(false);
      setStartGoal(DEFAULT_RUN_GOAL);
    }
    if (!ok) {
      // Treadmill failures are extremely rare (no permissions in play); only
      // show the location alert when we actually needed GPS.
      if (!isTreadmill) {
        setPermissionStatus('denied');
        void notice('Location Required', 'Zeal+ needs location access to track your run. Please enable it in Settings.');
      } else {
        void notice('Couldn\'t Start', 'Could not start treadmill tracking. Please try again.');
      }
    } else if (!isTreadmill) {
      setPermissionStatus('granted');
    }
  }, [run, selectedRunType, intervalsOn, oneRunWalk, startGoal, ctx, advent, hasPro]);

  // Ending is a press-and-hold on the dock's End button (the hold is the confirmation),
  // so there is no alert here.
  const autoSavedRef = useRef<{ id: string; result: { newPRs: RunPR[]; newBadges: RunBadge[]; trainingScore: number }; door: ReturnType<typeof doorFilledBy> } | null>(null);
  const handleEnd = useCallback(async () => {
    const log = await run.stopRun({ bodyweightLbs: ctx.weight ?? undefined });
    if (!log) return;
    if (isEmptyRun(log)) {
      await run.discardRun();
      useAdventRunWrap.getState().clear();
      toast.show({ title: 'Nothing recorded, run not saved', durationMs: 2400 });
      return;
    }
    // Saved the moment it ends, so closing the app on the summary never loses it. Save then
    // keeps the notes and effort and shows the records; Discard deletes it.
    try {
      const door = doorFilledBy(todayForAdvent(), useAdventStore.getState().joinedYear, run.runHistory, log);
      const result = await run.saveRun(log);
      autoSavedRef.current = { id: log.id, result, door };
    } catch {
      autoSavedRef.current = null;
    }
    setPendingRunLog(log);
  }, [run, ctx.weight]);

  // During a run the bottom bar draws Pause / End instead of "+", so hand it the End action.
  useEffect(() => {
    useRunDock.getState().register({ end: () => { void handleEnd(); } });
    return () => useRunDock.getState().clear();
  }, [handleEnd]);

  // The summary of a run brought back after a restart keeps the same bare dock as a fresh one.
  const isRunLive = run.status !== 'idle' || pendingRunLog !== null;
  useEffect(() => {
    useRunDock.getState().setLive(isRunLive);
  }, [isRunLive]);

  const handleSaveRun = useCallback(async () => {
    if (!pendingRunLog || isSavingRun) return;
    setIsSavingRun(true);
    try {
      const finalLog: RunLog = {
        ...pendingRunLog,
        rating: postRunRating,
        notes: postRunNotes,
      };
      const healthConnected = healthService.isConnected();
      // Advent: this run's door has just been seen opening, so the sheet shows it already open.
      const auto = autoSavedRef.current?.id === finalLog.id ? autoSavedRef.current : null;
      const door = auto ? auto.door : doorFilledBy(todayForAdvent(), useAdventStore.getState().joinedYear, run.runHistory, finalLog);
      let result;
      if (auto) {
        // Already saved when the run ended: only the effort, notes and type are left to write.
        await run.updateRun(finalLog.id, { rating: finalLog.rating, notes: finalLog.notes, runType: finalLog.runType });
        result = auto.result;
        autoSavedRef.current = null;
      } else {
        result = await run.saveRun(finalLog);
      }
      if (door) useAdventDoors.getState().markOpened(todayForAdvent().getFullYear(), [door.day]);

      // A run on a hybrid plan's run day completes that day. markDayCompleted writes the
      // workout plan, so a run-plan run must not call it: run plans count their days from
      // the run history.
      if (finalLog.planId && ctx.activePlan?.id === finalLog.planId) {
        ctx.markDayCompleted(finalLog.date);
      }

      // Phase 11: if this run was started from the 75 Hard outdoor card,
      // auto-mark today's outdoor workout complete.
      if (pending75HardActivity) {
        seventyFiveHard.markOutdoorComplete();
        setPending75HardActivity(null);
      }

      setPendingRunLog(null);
      setPostRunRating(null);
      setPostRunNotes('');
      useAdventRunWrap.getState().clear();

      // Health sync toast — only when the service actually attempted a write
      if (healthConnected) {
        toast.show({ title: 'Saved to Apple Health', durationMs: 2400 });
      }

      // Queue newly-earned badges (will fire one-by-one after the PR modal closes,
      // or directly if no PRs were earned)
      if (result.newBadges.length > 0) {
        setBadgeQueue(result.newBadges);
      }

      if (result.newPRs.length > 0) {
        // Stagger the PR modal slightly so the toast has a moment to be seen
        setTimeout(() => setPRModalVisible(true), healthConnected ? 600 : 0);
      } else if (result.newBadges.length > 0) {
        // Skip straight to the first badge if no PRs to celebrate first
        setTimeout(() => {/* badgeQueue effect picks it up */}, healthConnected ? 600 : 100);
      }
    } finally {
      setIsSavingRun(false);
    }
  }, [pendingRunLog, postRunRating, postRunNotes, run, ctx, isSavingRun]);

  // A run left on Run Complete when the app closed: ask Save or Discard again.
  const recoveredRun = run.recoveredRun;
  useEffect(() => {
    if (recoveredRun && !pendingRunLog && !isSavingRun && run.status === 'idle') setPendingRunLog(recoveredRun);
  }, [recoveredRun, pendingRunLog, isSavingRun, run.status]);

  // The summary has already asked "Discard run?" before calling this.
  const handleDiscardSummary = useCallback(async () => {
    autoSavedRef.current = null;
    await run.discardRun();
    setPendingRunLog(null);
    setPostRunRating(null);
    setPostRunNotes('');
    useAdventRunWrap.getState().clear();
  }, [run]);

  const handlePreviewRunPlanDay = useCallback((day: DayPrescription) => {
    setRunActivePlanVisible(false);
    setTimeout(() => {
      setPlanDayPreviewDay(day);
      setPlanDayPreviewVisible(true);
    }, 250);
  }, []);

  // ─── Derived ────────────────────────────────────────────────────────────

  const isActive = run.status === 'running' || run.status === 'paused';
  const isPaused = run.status === 'paused';
  // The same switch as Run settings > audio cues. Muting also cuts off a cue that is mid-sentence.
  const toggleVoice = () => {
    const on = !run.preferences.audioCuesEnabled;
    run.updatePreferences({ audioCuesEnabled: on });
    if (!on) void runAudioService.stopAll();
  };
  const nextRun = isRunRestDay ? nextPlannedSession(ctx.runPlanSchedule, todayDateStr) : null;
  // Only frost when there is something behind it (Android also has the run-type chips there).
  const runFrosted = isRunRestDay && run.status === 'idle' && !adventLook && runRestRevealDate !== todayDateStr
    && (Platform.OS !== 'ios' || !!nextRun);
  const showPostRun = pendingRunLog !== null;
  const lastRun = run.runHistory[0] ?? null;
  const hasRunHistory = run.runHistory.length > 0;

  // GPS acquired when we have at least one route point. Treadmill mode never
  // needs GPS, so treat it as always-acquired so the controls don't disable.
  const gpsAcquired = run.isTreadmillMode || run.liveMetrics.routePointCount > 0;
  const { height: windowHeight } = useWindowDimensions();
  const denseLive = !!run.intervalSnapshot?.hasIntervals && windowHeight < SHORT_SCREEN_HEIGHT;
  const [liveStatusBottom, setLiveStatusBottom] = useState(0);
  const [liveStatusTop, setLiveStatusTop] = useState(0);
  const liveMapHeight = Math.round(windowHeight * LIVE_MAP_SHARE);
  const idleMapHeight = Math.round(windowHeight * IDLE_MAP_SHARE);
  const idleSpacer = Math.max(space[6] * 3, Math.round(windowHeight * IDLE_CARD_TOP) - IDLE_FALLBACK_TOP);
  const funOn = useFunOn();
  const funScroll = useSharedValue(0);
  const onFunScroll = useAnimatedScrollHandler((e) => { funScroll.value = e.contentOffset.y; });
  const [pageHeight, setPageHeight] = useState(0);
  const [funLow, setFunLow] = useState(0);
  const [funSetupHeight, setFunSetupHeight] = useState(0);
  const idleOverlayTop = IDLE_FALLBACK_TOP + space[2];

  const recentStats = useMemo(() => {
    const fastestMile = run.runPRs.find(p => p.type === 'fastest_mile');
    if (!hasRunHistory) {
      return {
        thisWeek: 'Ready',
        totalRuns: 'First run',
        bestPace: 'Set baseline',
      };
    }
    const distFmt = formatDistance(run.stats.weeklyDistanceMeters, run.preferences.units);
    return {
      thisWeek: distFmt,
      totalRuns: String(run.stats.totalRuns),
      bestPace: fastestMile ? formatPace(fastestMile.value) : '—:—',
    };
  }, [hasRunHistory, run.runPRs, run.stats.totalRuns, run.stats.weeklyDistanceMeters, run.preferences.units]);

  const planRunToday = ctx.activeRunPlan ? ctx.getTodayRunPrescription?.() : null;
  const isPlanRunToday = !!planRunToday && !planRunToday.is_rest && planRunToday.activity_type === 'run';
  // Advent Run: show today's challenge distance on the start screen when no plan run sets the target.
  const adventTarget =
    !isPlanRunToday && advent.phase === 'active' && advent.targetDay
      ? (Number.isInteger(advent.targetDay.miles) ? String(advent.targetDay.miles) : advent.targetDay.miles.toFixed(1))
      : null;
  const runTypeLabel = RUN_TYPE_OPTIONS.find((o) => o.value === selectedRunType)?.label ?? 'Free Run';
  const pickRunType = useCallback(() => {
    const labels = RUN_TYPE_OPTIONS.map((o) => o.label);
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Run type', options: [...labels, 'Cancel'], cancelButtonIndex: labels.length },
      (i) => { if (i < labels.length) setSelectedRunType(RUN_TYPE_OPTIONS[i].value); },
    );
  }, []);

  // Advent run armed: Start Run wears the candy cane and names today's distance.
  const adventStart = run.status === 'idle' && !!(adventLook && adventTarget);
  const activity = selectedRunType === 'walk' ? 'walk' : 'run';
  const startLabel = adventStart ? `Start ${adventTarget} mi ${activity}` : activity === 'walk' ? 'Start Walk' : 'Start Run';
  // While it does, the card above is about the challenge, not the run plan.
  const challengeCard = adventStart && advent.targetDay
    ? {
        label: "Today's Challenge",
        context: `Day ${advent.targetDay.day} of ${advent.days.length}`,
        title: `${adventTarget} mi ${activity === 'walk' ? 'Walk' : 'Run'}`,
        meta: `${Math.floor(advent.totalMiles)} of 100 mi · ${advent.daysDone} ${advent.daysDone === 1 ? 'day' : 'days'} done`,
      }
    : null;

  // With a plan started, the buttons live in a plan card (like Today's Workout). It shows today's
  // run, or the next one on the plan.
  const planCard = (() => {
    const hybrid = ctx.activePlan?.mode === 'hybrid' ? ctx.activePlan : null;
    const hybridDay = hybrid ? ctx.getTodayPrescription() : null;
    const hybridRun = hybridDay && !hybridDay.is_rest && hybridDay.activity_type === 'run' ? hybridDay : null;
    const todayRun = isPlanRunToday ? planRunToday : null;
    const plan = todayRun ? ctx.activeRunPlan : hybridRun ? hybrid : ctx.activeRunPlan;
    if (!plan) return null;
    const day = todayRun ?? hybridRun ?? nextPlannedSession(ctx.runPlanSchedule, todayDateStr);
    const isToday = !day || day.date === todayDateStr;
    const plannedType = RUN_TYPE_OPTIONS.find((o) => o.value === day?.run_type);
    const when = day && !isToday
      ? new Date(`${day.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
      : '';
    return {
      day,
      planName: plan.name,
      label: isToday ? "Today's Run" : `Next Run · ${when}`,
      context: plan === ctx.activeRunPlan && planProgressData ? `Week ${planProgressData.currentWeek} of ${planProgressData.totalWeeks}` : undefined,
      title: !day ? 'Rest Day' : day.run_type && !plannedType && !day.curated_kind ? runLabel(day.run_type) : runTypeLabel,
      note: day?.intervals
        ? day.run_description
        : plannedType && plannedType.value !== selectedRunType ? `Your plan calls for ${plannedType.label}` : undefined,
      canViewPlan: plan === ctx.activeRunPlan,
    };
  })();

  // Preselect the run type of the session on the card; Plan > Change Run Type overrides it.
  const cardDayKey = planCard?.day ? `${planCard.day.date}_${planCard.day.run_type}` : '';
  useEffect(() => {
    const option = RUN_TYPE_OPTIONS.find((o) => o.value === planCard?.day?.run_type);
    if (option) setSelectedRunType(option.value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardDayKey]);

  // The challenge card's left button: the run type list, plus the way out of the challenge.
  const exitChallengeLabel = planCard ? 'Back to My Plan' : 'Cancel Challenge';
  const pickChallengeRunType = () => {
    const labels = [...RUN_TYPE_OPTIONS.map((o) => o.label), exitChallengeLabel];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Run type', options: [...labels, 'Cancel'], cancelButtonIndex: labels.length },
      (i) => {
        if (i < RUN_TYPE_OPTIONS.length) setSelectedRunType(RUN_TYPE_OPTIONS[i].value);
        else if (i === RUN_TYPE_OPTIONS.length) useAdventRunWrap.getState().disarm();
      },
    );
  };

  const openPlanMenu = () => {
    if (Platform.OS !== 'ios') { setRunActivePlanVisible(true); return; }
    const options = ['Change Run Type', ...(planCard?.canViewPlan ? ['View Run Plan'] : [])];
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [...options, 'Cancel'], cancelButtonIndex: options.length },
      (i) => {
        // Wait for this sheet to leave before showing the next one.
        if (options[i] === 'Change Run Type') setTimeout(pickRunType, 350);
        if (options[i] === 'View Run Plan') setRunActivePlanVisible(true);
      },
    );
  };

  // Opening the run plan also means "back to my plan".
  useEffect(() => {
    if (runActivePlanVisible) useAdventRunWrap.getState().disarm();
  }, [runActivePlanVisible]);

  // Same choice of plan day as handleStart: a run plan first, else a hybrid plan's run today.
  const todayRunDay = ctx.activeRunPlan ? ctx.getTodayRunPrescription() : null;
  const todayDay = todayRunDay && !todayRunDay.is_rest
    ? todayRunDay
    : ctx.activePlan?.mode === 'hybrid' ? ctx.getTodayPrescription() : null;
  const planHasIntervals = !!(todayDay && !todayDay.is_rest && todayDay.activity_type === 'run' && todayDay.intervals);
  const runWalk = oneRunWalk ?? run.preferences.runWalk;
  const saveRunWalk = (next: RunWalkSettings) => (oneRunWalk ? setOneRunWalk(next) : void run.updatePreferences({ runWalk: next }));
  // Today's plan intervals win; otherwise they're on from Run Setup or the Intervals run type.
  const intervalsActive = planHasIntervals || intervalsOn || selectedRunType === 'interval';
  // The lengths shown in the start card (a plan's own intervals are described by its note).
  const intervalsOnly = intervalsActive && !planHasIntervals
    ? runWalkSummary(runWalk ?? DEFAULT_RUN_WALK, run.preferences.units).replace(' · until you end', '')
    : undefined;
  const goalLine = goalSummary(startGoal, run.preferences.units);
  const intervalsText = [goalLine, intervalsOnly].filter(Boolean).join(' · ') || undefined;

  const startRow = run.status === 'idle' ? (
    <RunStartRow
      secondary={
        challengeCard
          // The way out of the challenge (the type is picked in Modify).
          ? { label: planCard ? 'My Plan' : 'Cancel', icon: planCard ? 'sparkles' : 'x', onPress: () => useAdventRunWrap.getState().disarm(), testID: 'run-challenge-exit' }
          : planCard && planCard.canViewPlan
          ? { label: 'Plan', icon: 'sparkles', onPress: () => setRunActivePlanVisible(true), testID: 'run-plan-button' }
          : undefined
      }
      onStart={() => { void handleStart(); }}
      startLabel={startLabel}
      candy={adventStart}
      setup={{ active: intervalsActive || startGoal.kind !== 'free', onPress: () => setRunSetupVisible(true) }}
    />
  ) : null;

  // Before a run starts, the choice in Run settings; once it is going, what it was started as.
  const indoor = run.status === 'idle' ? run.preferences.sourceMode === 'treadmill' : run.isTreadmillMode;
  const gpsStatus = useMemo<{ icon: AppIconName; label: string }>(() => {
    if (indoor) return { icon: 'activity', label: 'Treadmill Ready' };
    if (permissionStatus === 'denied') return { icon: 'alert-triangle', label: 'Location Required' };
    if (permissionStatus === 'granted') return { icon: 'check-circle', label: 'GPS Ready' };
    return { icon: 'compass', label: 'GPS Check' };
  }, [permissionStatus, indoor]);
  const setGpsHeader = useRunGpsStatus((st) => st.set);
  const barOffset = useNativeBarOffset();
  useEffect(() => {
    const granted = !indoor && permissionStatus === 'granted';
    const denied = !indoor && permissionStatus === 'denied';
    setGpsHeader({
      label: gpsStatus.label,
      symbol: indoor ? 'figure.run.treadmill' : denied ? 'exclamationmark.triangle.fill' : granted ? 'location.fill' : 'location',
      tint: granted ? colors.status.success : denied ? colors.status.warning : undefined,
    });
  }, [gpsStatus.label, permissionStatus, indoor, setGpsHeader, colors]);


  // Grouped-list rows: week and plan sit under This Week, the last run under Recent Activity.
  const { weekRows, recentRows, weekM, goalM } = (() => {
    const rows: RunListRow[] = [];
    const recent: RunListRow[] = [];
    const u = run.preferences.units;
    const perUnit = u === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
    const unitLabel = u === 'metric' ? 'km' : 'mi';
    const goalM = run.preferences.weeklyMileageGoalMeters ?? (u === 'metric' ? 25 * METERS_PER_KM : 15 * METERS_PER_MILE);
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const mondayKey = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    const weekM = run.runHistory.filter((r) => r.date >= mondayKey).reduce((sum, r) => sum + r.distanceMeters, 0);
    rows.push({
      key: 'week',
      icon: 'activity',
      title: 'Weekly mileage',
      value: `${(weekM / perUnit).toFixed(1)} of ${(goalM / perUnit).toFixed(0)} ${unitLabel}`,
      progress: weekM / Math.max(goalM, 1),
      onPress: () => setHistoryDrawerVisible(true),
    });
    if (ctx.activeRunPlan) {
      const rp = ctx.activeRunPlan;
      const tp = ctx.getTodayRunPrescription();
      const pd = planProgressData;
      let today = '';
      if (tp?.is_rest) today = `Rest day. ${tp.rest_suggestion || 'Take it easy today'}`;
      else if (tp && tp.activity_type === 'run') today = `Today: ${tp.run_description ?? tp.session_type}${tp.target_duration > 0 ? ` · ~${tp.target_duration} min` : ''}`;
      rows.push({
        key: 'plan',
        icon: 'calendar',
        title: rp.name,
        value: pd ? `Week ${pd.currentWeek} of ${pd.totalWeeks}` : `${rp.planLength}wk plan`,
        subtitle: [today, pd ? `${pd.completedThisWeek}/${pd.runsPerWeek} runs this week` : ''].filter(Boolean).join('\n'),
        onPress: () => setRunActivePlanVisible(true),
      });
    }
    if (lastRun) {
      recent.push({
        key: 'last',
        icon: 'figure-run',
        title: 'Last run',
        value: `${(lastRun.distanceMeters / perUnit).toFixed(2)} ${unitLabel} · ${relativeDate(lastRun.startTime)}`,
        onPress: () => setOpenRunId(lastRun?.id ?? null),
      });
    }
    if (hasRunHistory) {
      recent.push({
        key: 'all',
        icon: 'list-checks',
        title: 'All runs',
        value: String(run.stats.totalRuns),
        onPress: () => setHistoryDrawerVisible(true),
      });
    }
    return { weekRows: rows, recentRows: recent, weekM, goalM };
  })();

  // Open layout: the week's distance up top, the next run at the bottom, and the picture in between. Fun Mode draws the
  // week as a road; Dark and Light show your map in the light of the hour. Color themes keep the card over the map.
  const quietMap = !funOn && !look.packId;
  const week = (funOn || quietMap) && run.status === 'idle' ? (() => {
    const coming: ComingRun[] = [];
    const schedules = [ctx.activeRunPlan ? ctx.runPlanSchedule : null, ctx.activePlan?.mode === 'hybrid' ? ctx.planSchedule : null];
    const ranToday = run.runHistory.some((r) => r.date === todayDateStr);
    for (const plan of schedules) for (const week of plan?.weeks ?? []) for (const d of week.days) {
      if (!d.is_rest && d.activity_type === 'run' && !(ranToday && d.date === todayDateStr)) coming.push({ date: d.date, miles: d.target_distance_miles ?? 0 });
    }
    const u = run.preferences.units;
    const per = u === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
    return { ...weekRoad(weekM, goalM, coming, todayDateStr, u), miles: (weekM / per).toFixed(1), goal: `of ${(goalM / per).toFixed(0)} ${u === 'metric' ? 'km' : 'mi'} this week` };
  })() : null;

  // ─── Render: post-run summary ──────────────────────────────────────────

  const postRunDrawer = (
    <RunLogDrawer
      visible={showPostRun}
      onClose={() => {}}
      runId={null}
      pending={pendingRunLog ? {
        log: pendingRunLog,
        rating: postRunRating,
        onRatingChange: setPostRunRating,
        notes: postRunNotes,
        onNotesChange: setPostRunNotes,
        onSave: handleSaveRun,
        onDiscard: handleDiscardSummary,
        onRunTypeChange: (runType: RunType) => setPendingRunLog((l) => (l ? { ...l, runType } : l)),
        isSaving: isSavingRun,
        winter: wrapActive,
        top: <AdventDoorFinish log={pendingRunLog} targetMiles={wrapActive ? wrapTarget : null} />,
      } : undefined}
    />
  );

  const runSetupDrawer = (
    <RunSetupDrawer
      visible={runSetupVisible}
      onClose={() => setRunSetupVisible(false)}
      units={run.preferences.units}
      goal={startGoal}
      onGoalChange={setStartGoal}
      runType={{ options: RUN_TYPE_OPTIONS, value: selectedRunType, onChange: (v) => setSelectedRunType(v as RunType) }}
      intervals={{
        on: intervalsOn,
        forced: selectedRunType === 'interval',
        planHas: planHasIntervals,
        onChange: setIntervalsOn,
        settings: runWalk,
        onSave: saveRunWalk,
        voiceOn: run.preferences.audioCuesEnabled,
        onVoiceChange: (on) => run.updatePreferences({ audioCuesEnabled: on }),
      }}
      onPlanRoute={() => openPlanner()}
      onSavedRoutes={() => (hasPro ? openSavedRoutes() : showProGate('routePlanner', openPaywall))}
      chosenRoute={guided.route ? { name: guided.route.name || 'Planned route', distanceLabel: formatRouteDistance(guided.route.distanceMeters, run.preferences.units) } : null}
      onClearRoute={() => chooseGuidedRoute(null)}
    />
  );

  const runWalkDrawer = (
    <RunWalkDrawer
      visible={runWalkVisible}
      onClose={() => {
        setRunWalkVisible(false);
        if (isActive) backToHub();
      }}
      settings={runWalk}
      onSave={saveRunWalk}
      units={run.preferences.units}
      voiceOn={run.preferences.audioCuesEnabled}
      planHasIntervals={planHasIntervals}
      intervalsOn={intervalsOn}
      intervalsForced={selectedRunType === 'interval'}
      onIntervalsOnChange={setIntervalsOn}
      onVoiceChange={(on) => run.updatePreferences({ audioCuesEnabled: on })}
      live={isActive ? {
        active: !!run.intervalSnapshot?.hasIntervals,
        goalMeters: run.liveMetrics.goalMeters ?? null,
        onApplyIntervals: run.startIntervalsNow,
        onStopIntervals: run.stopIntervalsNow,
        onGoal: run.setRunGoal,
      } : undefined}
    />
  );

  const liveHubDrawers = (
    <>
      <LiveRunSettingsDrawer
        visible={liveHubVisible}
        onClose={() => setLiveHubVisible(false)}
        intervalsActive={!!run.intervalSnapshot?.hasIntervals}
        onOpenIntervals={() => hopTo(() => setRunWalkVisible(true))}
        onOpenGoal={() => hopTo(() => setRunWalkVisible(true))}
        onOpenVoice={() => hopTo(() => setLiveVoiceVisible(true))}
      />
      <VoiceDrawer
        mode="run"
        visible={liveVoiceVisible}
        onClose={() => { setLiveVoiceVisible(false); backToHub(); }}
      />
    </>
  );

  // ─── Render: active run ─────────────────────────────────────────────────

  if (isActive) {
    const funGoalMeters = wrapActive && wrapTarget ? wrapTarget * METERS_PER_MILE : run.liveMetrics.goalMeters ?? null;
    const liveControls = {
      voiceOn: run.preferences.audioCuesEnabled,
      onToggleVoice: toggleVoice,
      canSleep: run.status === 'running',
      onSleep: () => setSleepActive(true),
    };
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <AmbientGlow color={accent} />
        {adventLook ? <AdventRunWrap /> : null}
        {/* A picture theme's picture is solid: under the December wrap it would hide it. */}
        {adventLook && look.background.id === 'picture' ? null : <ThemeBackground />}
        {/* Outdoor runs: the map fills the top of the screen and dissolves into the background. */}
        {funOn ? (
          <FunLiveRoad
            getRoute={() => runTrackingService.getRoute()}
            points={run.liveMetrics.routePointCount}
            distanceMeters={run.liveMetrics.distanceMeters}
            elapsedSeconds={run.liveMetrics.elapsedSeconds}
            averagePace={run.liveMetrics.averagePaceSecondsPerMeter}
            goalMeters={funGoalMeters}
            splits={run.liveMetrics.splits}
            units={run.preferences.units}
            treadmill={run.isTreadmillMode}
            paused={isPaused}
            playing={runPaneFocused && !sleepActive && !mapExpanded}
            bottom={funLow || windowHeight * 0.62}
            clearTop={liveStatusBottom + FUN_SIZE.plate}
          />
        ) : !run.isTreadmillMode ? (
          <View style={[styles.liveMapBg, { height: liveMapHeight }]} pointerEvents="box-none">
            <Snowy on={wrapActive} style={styles.fill}>
              <RunMap
                bare
                controlsTop={liveStatusTop}
                onSettings={openRunSettingsDrawer}
                controls={<LiveRunControls {...liveControls} />}
                route={runTrackingService.getRoute()}
                followRunner={!isPaused}
                onExpand={() => setMapExpanded(true)}
                style={styles.fill}
              />
            </Snowy>
            <LinearGradient
              pointerEvents="none"
              colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.85), colors.background]}
              locations={[0, 0.7, 1]}
              style={styles.liveMapFade}
            />
            <MapIntoPicture />
            {!gpsAcquired && (
              <View style={[styles.gpsBanner, styles.liveMapBanner, { backgroundColor: colors.card }]} pointerEvents="none">
                <PlatformIcon name="compass" size={14} color={accent} />
                <Text style={[styles.gpsBannerText, { color: colors.textSecondary }]}>
                  Acquiring GPS signal — start moving to begin tracking
                </Text>
              </View>
            )}
          </View>
        ) : (
          <LinearGradient
            pointerEvents="none"
            colors={[withAlpha(accent, 0.22), withAlpha(accent, 0)]}
            style={styles.liveGlow}
          />
        )}
        <IntervalWash />
        <SafeAreaView edges={['top']} style={{ flex: 1 }} pointerEvents="box-none">
          {/* No header while running: the map runs to the top of the screen. */}
          {/* A guided run: the next turn sits above the map. */}
          {!run.isTreadmillMode && guided.live && (
            <RouteGuidanceBanner units={run.preferences.units} style={styles.guidanceBanner} />
          )}

          <View style={styles.topBar} pointerEvents="box-none" onLayout={(e) => { setLiveStatusTop(e.nativeEvent.layout.y); setLiveStatusBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height); }}>
            <GlassView intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.statusPill}>
              <View style={[styles.liveDot, { backgroundColor: isPaused ? colors.textMuted : colors.status.success }]} />
              <Text style={[styles.activeStatusLabel, { color: isPaused ? colors.textSecondary : colors.text }]}>
                {isPaused ? 'Paused' : 'Tracking'}
              </Text>
            </GlassView>
            {funOn ? (
              <View style={styles.funLiveButtons}>
                {!run.isTreadmillMode ? <FunRoundButton icon="maximize-2" label="Open the map" onPress={() => setMapExpanded(true)} testID="fun-run-map" /> : null}
                <LiveRunControls {...liveControls} onAdjust={openRunSettingsDrawer} inline />
              </View>
            ) : null}
          </View>
          {funOn ? (
            <FunRunDistance
              meters={run.liveMetrics.distanceMeters}
              goalMeters={funGoalMeters}
              goalSeconds={run.liveMetrics.goalSeconds ?? null}
              units={run.preferences.units}
              note={!gpsAcquired ? 'Finding GPS, start moving' : wrapActive && wrapTarget ? "Today's door" : null}
            />
          ) : null}
          {/* Voice and sleep join the map's button column; treadmill runs have no map, so they go in a row. */}
          {run.isTreadmillMode && !funOn ? (
            <View style={styles.treadmillControls}><LiveRunControls {...liveControls} inline /></View>
          ) : null}

          {/* Outdoor: the map shows through here. */}
          {!run.isTreadmillMode || funOn ? <View style={styles.fill} pointerEvents="none" /> : null}

          {/* Fits without scrolling; scrolls only if a small phone can't hold it all. */}
          <ScrollView
            onLayout={funOn ? (e) => setFunLow(e.nativeEvent.layout.y) : undefined}
            style={run.isTreadmillMode && !funOn ? styles.fill : styles.liveContent}
            contentContainerStyle={[styles.scrollContent, styles.liveContentInner]}
            showsVerticalScrollIndicator={false}
            alwaysBounceVertical={false}
          >
            {/* Phase 11: 75 Hard outdoor linkage banner */}
            {pending75HardActivity && (
              <Snowy on={wrapActive}>
              <Card style={styles.sectionCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <PlatformIcon name="sun" size={18} color={accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sectionLabel, { color: accent }]}>75 HARD · OUTDOOR WORKOUT</Text>
                    <Text style={{ color: colors.text, fontSize: TYPE_SIZE.footnote, ...FONT.medium }}>
                      {pending75HardActivity} · auto-marks complete when you finish
                    </Text>
                  </View>
                </View>
              </Card>
              </Snowy>
            )}

            {/* Interval workout runner (only renders when prescription has intervals) */}
            {run.intervalSnapshot?.hasIntervals ? (
              <Snowy on={wrapActive}><IntervalRunner dense={denseLive} /></Snowy>
            ) : null}

            {funOn ? (
              <FunRunNumbers
                currentPace={run.liveMetrics.currentPaceSecondsPerMeter}
                averagePace={run.liveMetrics.averagePaceSecondsPerMeter}
                targetPace={run.liveMetrics.goalPaceSecondsPerMeter ?? null}
                elapsedSeconds={run.liveMetrics.elapsedSeconds}
                units={run.preferences.units}
                paused={isPaused}
              />
            ) : <Snowy on={wrapActive}>
              <RunMetrics
                units={run.preferences.units}
                elapsedSeconds={run.liveMetrics.elapsedSeconds}
                distanceMeters={run.liveMetrics.distanceMeters}
                currentPaceSecondsPerMeter={run.liveMetrics.currentPaceSecondsPerMeter}
                averagePaceSecondsPerMeter={run.liveMetrics.averagePaceSecondsPerMeter}
                isPaused={isPaused}
                winter={wrapActive}
                doorTargetMiles={wrapActive ? wrapTarget : null}
                goalMeters={run.liveMetrics.goalMeters}
                goalSeconds={run.liveMetrics.goalSeconds}
                targetPaceSecondsPerMeter={run.liveMetrics.goalPaceSecondsPerMeter ?? undefined}
                dense={denseLive}
              />
            </Snowy>}

            {/* Treadmill mode: speed/incline controls (there is no map). */}
            {run.isTreadmillMode && <Snowy on={wrapActive}><TreadmillPanel winter={wrapActive} /></Snowy>}

            <LiveSplits splits={run.liveMetrics.splits} units={run.preferences.units} dense={denseLive} />
          </ScrollView>

          {/* Phase 10: full-screen sleep overlay */}
          <SleepScreenOverlay
            intervalText={intervalLine(run)}
            visible={sleepActive && (run.status === 'running' || run.status === 'paused')}
            onDismiss={() => setSleepActive(false)}
            paceText={run.liveMetrics.currentPaceSecondsPerMeter
              ? formatPaceForUnit(run.liveMetrics.currentPaceSecondsPerMeter, run.preferences.units) +
                (run.preferences.units === 'metric' ? '/km' : '/mi')
              : null}
            distanceText={formatDistance(run.liveMetrics.distanceMeters, run.preferences.units)}
            elapsedText={(() => {
              const s = Math.max(0, Math.floor(run.liveMetrics.elapsedSeconds));
              const h = Math.floor(s / 3600);
              const m = Math.floor((s % 3600) / 60);
              const sec = s % 60;
              return h > 0
                ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
                : `${m}:${String(sec).padStart(2, '0')}`;
            })()}
          />
        </SafeAreaView>
        {runWalkDrawer}
      {runSetupDrawer}
        {postRunDrawer}
        {liveHubDrawers}
        <ExpandedMapModal
          visible={mapExpanded}
          onClose={() => setMapExpanded(false)}
          route={runTrackingService.getRoute()}
          live
          stats={[
            { label: 'Time', value: (() => {
              const t = Math.max(0, Math.floor(run.liveMetrics.elapsedSeconds));
              const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); const sec = t % 60;
              return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
            })() },
            { label: 'Distance', value: formatDistance(run.liveMetrics.distanceMeters, run.preferences.units) },
            { label: run.preferences.units === 'metric' ? 'Pace /km' : 'Pace /mi', value: run.liveMetrics.currentPaceSecondsPerMeter ? formatPaceForUnit(run.liveMetrics.currentPaceSecondsPerMeter, run.preferences.units) : '—:—' },
          ]}
        />
      </View>
    );
  }

  // ─── Render: pre-run idle ───────────────────────────────────────────────

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AmbientGlow color={colors.status.info} opacity={0.008} />
      <ThemeBackground />
      {/* Map behind the page: fades into the background from the top, like the live run. */}
      {week && quietMap ? (
        <DaylightMap scroll={funScroll} playing={runPaneFocused} map={!indoor} />
      ) : week ? (
        <FunWeekRoad scroll={funScroll} playing={runPaneFocused} done={week.done} marks={week.marks} clearTop={barOffset + FUN_SIZE.dock} clearBottom={funSetupHeight + FUN_SIZE.dock} />
      ) : indoor ? (
        <LinearGradient pointerEvents="none" colors={[withAlpha(accent, 0.22), withAlpha(accent, 0)]} style={[styles.liveMapBg, { top: -barOffset, height: idleMapHeight + barOffset }]} />
      ) : (
        <View style={[styles.liveMapBg, { top: -barOffset, height: idleMapHeight + barOffset }]} pointerEvents="none">
          <RunMap bare idle route={[]} style={styles.fill} />
          <LinearGradient
            pointerEvents="none"
            colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.85), colors.background]}
            locations={[0, 0.7, 1]}
            style={styles.liveMapFade}
          />
          <MapIntoPicture />
        </View>
      )}
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <TabHeader
          title="Run"
          onAvatarPress={openProfile}
          avatarTestID="run-profile-avatar"
          glass
          rightSlot={
            // Header settings gear. Keeping the
            // gear in the header reclaims vertical space for the stats cards
            // below. The mi/km toggle moved into RunSettingsDrawer —
            // most users pick a unit once and never flip it.
            <View style={styles.headerRightCluster}>
              <GlassView intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.statusPill}>
                <TouchableOpacity onPress={() => setRunSettingsVisible(true)} style={styles.idleChip} accessibilityRole="button" accessibilityLabel={`${gpsStatus.label}. Open run settings`}>
                  <View style={[styles.liveDot, { backgroundColor: indoor ? colors.textMuted : permissionStatus === 'granted' ? colors.status.success : permissionStatus === 'denied' ? colors.status.warning : colors.textMuted }]} />
                  <Text style={[styles.activeStatusLabel, { color: colors.text }]}>{gpsStatus.label}</Text>
                </TouchableOpacity>
              </GlassView>
              <MapGlassButton symbol="gearshape.fill" onPress={() => setRunSettingsVisible(true)} testID="run-settings-button" diameter={CONTROL_SIZE}>
                <TouchableOpacity onPress={() => setRunSettingsVisible(true)} activeOpacity={0.7} style={[styles.idleFallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} testID="run-settings-button" accessibilityRole="button" accessibilityLabel="Run settings">
                  <PlatformIcon name="settings" size={16} color={colors.text} />
                </TouchableOpacity>
              </MapGlassButton>
            </View>
          }
        />

        <Reanimated.ScrollView ref={runScrollRef as any} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}
          onScroll={onFunScroll} scrollEventThrottle={16} onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}>
          {/* In the open layout this first part fills the screen: the week up top, the next run at the bottom. */}
          <View style={[styles.firstPart, week && pageHeight > 0 && { minHeight: pageHeight - FUN_SIZE.dock + space[6] }]} pointerEvents="box-none">
          {/* The map sits behind the page; this spacer leaves its upper part showing above the plan card. */}
          <View ref={tourMapRef} collapsable={false} style={[styles.mapSpacer, week ? styles.funTop : { height: idleSpacer }]} pointerEvents="box-none">
            {week ? (
              <TouchableOpacity onPress={() => setHistoryDrawerVisible(true)} activeOpacity={0.7} style={styles.funWeek} accessibilityRole="button" accessibilityLabel={`${week.miles} ${week.goal}. Run history`} testID="fun-run-week">
                <Text style={[funText.title, { color: colors.text }]}>{week.miles}</Text>
                <Text style={[funText.line, { color: colors.text }]}>{week.goal}</Text>
              </TouchableOpacity>
            ) : null}
            {indoor ? null : (
              // Pinned above the plan card, in its right-hand column.
              <View style={styles.idleColumn} pointerEvents="box-none">
                <MapGlassButton symbol="arrow.up.left.and.arrow.down.right" onPress={() => setMapExpanded(true)} testID="run-map-expand" diameter={CONTROL_SIZE}>
                  <TouchableOpacity style={[styles.idleFallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => setMapExpanded(true)} accessibilityRole="button" accessibilityLabel="Expand map" testID="run-map-expand">
                    <PlatformIcon name="maximize-2" size={16} color={colors.text} />
                  </TouchableOpacity>
                </MapGlassButton>
                <MapGlassButton symbol="point.topleft.down.to.point.bottomright.curvepath" onPress={() => openPlanner()} testID="run-map-plan" diameter={CONTROL_SIZE}>
                  <TouchableOpacity style={[styles.idleFallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => openPlanner()} accessibilityRole="button" accessibilityLabel="Plan a route" testID="run-map-plan">
                    <PlatformIcon name="compass" size={16} color={colors.text} />
                  </TouchableOpacity>
                </MapGlassButton>
              </View>
            )}
          </View>

          {/* Top: run type + Start Run right under the map, inside the plan card when a plan is started.
              On a plan rest day it sits behind the frost. */}
          <View ref={tourSetupRef} collapsable={false} onLayout={(e) => setFunSetupHeight(e.nativeEvent.layout.height)} style={[styles.setup, runFrosted && styles.frostedSetup]}>
          {Platform.OS !== 'ios' && (
          <Card style={styles.runTypeCard}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Run Type</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.runTypeScrollContent}
            >
              {RUN_TYPE_OPTIONS.map((opt) => {
                const selected = selectedRunType === opt.value;
                const chipColor = themedSignal(colors, RUN_TYPE_COLORS[opt.value] ?? colors.textSecondary);
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.runTypeChip,
                      {
                        backgroundColor: selected ? `${chipColor}18` : 'transparent',
                        borderColor: selected ? chipColor : colors.border,
                      },
                    ]}
                    onPress={() => setSelectedRunType(opt.value)}
                    activeOpacity={0.72}
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.runTypeChipText, { color: selected ? chipColor : colors.textSecondary }]} numberOfLines={1}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Card>
          )}
          {challengeCard ? (
            <RunPlanCard
              bare={!!week}
              label={challengeCard.label}
              context={challengeCard.context}
              title={challengeCard.title}
              planName="Advent Run"
              meta={challengeCard.meta}
              day={null}
              units={run.preferences.units}
              intervals={intervalsText}
            >
              {startRow}
            </RunPlanCard>
          ) : planCard ? (
            <RunPlanCard
              bare={!!week}
              label={planCard.label}
              context={planCard.context}
              title={planCard.title}
              planName={planCard.planName}
              day={planCard.day}
              units={run.preferences.units}
              note={planCard.note}
              intervals={intervalsText}
            >
              {startRow}
            </RunPlanCard>
          ) : startRow ? (
            <RunPlanCard bare={!!week} title={runTypeLabel} units={run.preferences.units} intervals={intervalsText} testID="run-open-card">
              {startRow}
            </RunPlanCard>
          ) : null}
          {runFrosted && (
            <FrostReveal
              compact
              eyebrow="Run plan says rest today"
              title="Still feeling like a run?"
              onReveal={revealRestDayRun}
              testID="run-rest-day-frost"
            />
          )}
          </View>
          </View>

          {/* One card for the week: mileage, the trend and the last run. */}
          <View ref={tourWeekRef} collapsable={false} style={styles.section}>
            <CardTitle title="This Week" />
            <RunGroupedList
              rows={weekRows}
              footer={hasRunHistory ? <RunWeekTrend runs={run.runHistory} units={run.preferences.units} onPress={() => setHistoryDrawerVisible(true)} /> : undefined}
              trailer={recentRows}
            />
          </View>

          <View style={styles.section}>
            <ChallengesSection kinds={['run']} />
          </View>

          {hasRunHistory && (
            <View style={styles.section}>
              <CardTitle title="Personal Records" />
              <RunPRCards prs={run.runPRs} units={run.preferences.units} onPress={setOpenRunId} />
            </View>
          )}

          {/* Mileage tracker lives in Insights ▸ Running. */}

          <View style={{ height: 160 }} />
        </Reanimated.ScrollView>

      </SafeAreaView>

      {/* Plan type chooser — tap "Start a Plan" opens this; selection routes
          to Strength / Run / Hybrid builder after a brief delay to avoid
          stacked-sheet animation jank. */}
      <PlanLibraryDrawer
        visible={planChooserVisible}
        initialType={libraryType}
        onClose={() => { setPlanChooserVisible(false); setLibraryType(undefined); }}
        onSelectWorkout={() => {
          setPlanChooserVisible(false);
          setLibraryType(undefined);
          setTimeout(() => setWorkoutPlanVisible(true), 250);
        }}
        onSelectRun={() => {
          setPlanChooserVisible(false);
          setLibraryType(undefined);
          setTimeout(() => setPlanBuilderVisible(true), 250);
        }}
      />

      {/* Workout plan builder (covers all workout styles incl. Hybrid) */}
      <WorkoutPlanDrawer
        visible={workoutPlanVisible}
        onClose={() => setWorkoutPlanVisible(false)}
        onPickTriathlon={() => {
          setWorkoutPlanVisible(false);
          setLibraryType('triathlon');
          setTimeout(() => setPlanChooserVisible(true), 250);
        }}
      />

      <ExpandedMapModal visible={mapExpanded} onClose={() => setMapExpanded(false)} route={[]} onPlanRoute={() => openPlanner()} />

      {/* Route planner and its saved list */}
      <RoutePlannerModal
        visible={plannerVisible}
        onClose={() => setPlannerVisible(false)}
        units={run.preferences.units}
        paceSecPerMeter={usualPaceSecPerMeter([...run.runHistory].sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime)))}
        hasPro={hasPro}
        onProGate={() => showProGate('routePlanner', openPaywall)}
        onOpenSaved={openSavedRoutes}
        onRunRoute={(route) => {
          // Switching route mid-run starts the new guidance; before a run it is picked for the next one.
          if (guided.live) detachGuidance(false);
          chooseGuidedRoute(route);
          setPlannerVisible(false);
          toast.success(run.status === 'idle' ? 'Route ready' : 'Following route', run.status === 'idle' ? 'Press Start to be guided along it.' : undefined);
        }}
        initialRoute={plannerRoute}
      />
      <SavedRoutesDrawer
        visible={savedRoutesVisible}
        onClose={() => setSavedRoutesVisible(false)}
        units={run.preferences.units}
        onOpenRoute={(route) => openPlanner(route)}
      />

      {/* Run plan builder */}
      <RunPlanBuilderDrawer
        visible={planBuilderVisible}
        onClose={() => setPlanBuilderVisible(false)}
      />

      {/* Active run plan */}
      <RunActivePlanDrawer
        visible={runActivePlanVisible}
        onClose={() => setRunActivePlanVisible(false)}
        onSelectDay={handlePreviewRunPlanDay}
      />

      <PlanDayPreviewDrawer
        visible={planDayPreviewVisible}
        onClose={() => {
          setPlanDayPreviewVisible(false);
          setPlanDayPreviewDay(null);
        }}
        onClosePlan={() => {
          setPlanDayPreviewVisible(false);
          setPlanDayPreviewDay(null);
        }}
        day={planDayPreviewDay}
      />

      {/* Run settings — units, auto-pause, audio (nested), HR, mileage goal */}
      {runWalkDrawer}
      {runSetupDrawer}
        {postRunDrawer}

      <RunSettingsDrawer
        visible={runSettingsVisible}
        onClose={() => setRunSettingsVisible(false)}
      />

      {/* Full run history (list + calendar) */}
      <RunHistoryDrawer
        visible={historyDrawerVisible}
        onClose={() => setHistoryDrawerVisible(false)}
      />

      {/* One run: the last one, or a record holder */}
      <RunLogDrawer
        visible={openRunId !== null}
        runId={openRunId}
        onClose={() => setOpenRunId(null)}
      />

      {/* PR celebration */}
      <PopupCard
        visible={prModalVisible}
        onClose={() => setPRModalVisible(false)}
        art={<PlatformIcon name="trophy" size={56} color={accent} />}
        title="New Personal Record!"
        message={run.lastNewPRs.map((pr) => prTypeLabel(pr.type)).join('\n')}
        actions={[{ label: 'Awesome', onPress: () => setPRModalVisible(false) }]}
        testID="run-pr-popup"
      />

      {/* Newly-earned badge celebration — pops the queue one at a time */}
      <AchievementModal
        visible={!prModalVisible && badgeQueue.length > 0}
        achievement={badgeQueue.length > 0 ? runBadgeToAchievement(badgeQueue[0]) : null}
        onClose={() => setBadgeQueue((q) => q.slice(1))}
      />
    </View>
  );
}

/** "Run · 1:24" for the sleep screen, or null when there's no current interval. */
function intervalLine({ intervalSnapshot: snap, preferences }: ReturnType<typeof useRun>): string | null {
  const seg = snap?.currentSegment;
  if (!snap || !seg) return null;
  const left = seg.mode === 'time' ? clock(snap.remainingInCurrentSec) : distanceLabel(snap.remainingInCurrentMeters, preferences.units);
  return `${seg.name ?? (seg.type === 'work' ? 'Work' : seg.type === 'recovery' ? 'Recovery' : seg.type === 'warmup' ? 'Warm-up' : 'Cool-down')} · ${left}`;
}

/** Convert a RunBadge to the Achievement shape expected by AchievementModal. */
function runBadgeToAchievement(b: RunBadge): Achievement {
  return {
    id: b.id,
    iconName: b.iconName,
    label: b.label,
    description: b.description,
    unlocked: true,
    current: b.current,
    target: b.target,
  };
}

const styles = StyleSheet.create({
  floatingBar: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  guidanceBanner: { marginHorizontal: GUTTER, marginTop: space[2] },
  liveMapBg: { position: 'absolute', top: 0, left: 0, right: 0 },
  mapIntoPicture: { position: 'absolute', left: 0, right: 0, top: '100%', height: MAP_INTO_PICTURE },
  liveMapFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  liveGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
  treadmillControls: { paddingHorizontal: GUTTER, paddingBottom: space[2] },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], height: 30, borderRadius: radiusStep.r16, overflow: 'hidden' },
  fill: { flex: 1 },
  idleOverlay: { position: 'absolute', left: GUTTER, right: GUTTER, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-start' },
  idleChip: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], height: 30 },
  firstPart: { gap: 12 },
  funLiveButtons: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  funTop: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  funWeek: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], paddingHorizontal: space[1] },
  mapSpacer: { justifyContent: 'flex-end', alignItems: 'flex-end', paddingBottom: space[2] },
  idleColumn: { gap: space[2], alignItems: 'center' },
  idleFallbackBtn: { width: CONTROL_SIZE, height: CONTROL_SIZE, borderRadius: CONTROL_SIZE / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  liveContent: { flexGrow: 0, flexShrink: 1 },
  liveContentInner: { paddingTop: space[2], paddingBottom: LIVE_BOTTOM_CLEARANCE },
  liveMapBanner: { position: 'absolute', left: GUTTER, right: GUTTER, bottom: space[6] * 2 },
  root: {
    flex: 1,
    position: 'relative',
  },
  summaryTitle: {
    fontSize: TYPE_SIZE.title1,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
  },
  // Layout used by the active-run + post-run sub-headers (NOT the tab header — that's <TabHeader />).
  // Active run shows live status indicators here; post-run shows the "Run Complete" title.
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 10,
  },
  // Run-specific controls strip that lives below the Train TabHeader.
  // Hidden during active runs so metrics get full breathing room.
  // Header-right cluster wrapping the mode toggle pill + settings gear so
  // both sit inline in the TabHeader's rightSlot. Replaces the old separate
  // runControlsStrip row below the header.
  headerRightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerGearBtn: {
    width: 32,
    height: 32,
    borderRadius: radiusStep.r16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  activeTopBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: shapeRadius.bar,
  },
  activeStatusLabel: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.bold,
    letterSpacing: 1.2,
  },
  runTypeLabel: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.semibold,
    letterSpacing: 0.8,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 12,
  },
  // Canonical section label (see STYLE.md § 6). Title Case, no dot prefix.
  sectionCard: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  // Sections under the map: title above its cards, even spacing between.
  section: { gap: space[2], marginBottom: space[4] },
  setup: { gap: space[2], marginBottom: space[4] },
  // Rest day: room for the frost's copy over the run setup card.
  frostedSetup: { minHeight: 170, borderRadius: radiusStep.r26, overflow: 'hidden' },
  runTypeCard: {
    gap: 9,
  },
  runTypeScrollContent: {
    gap: 8,
    paddingRight: 4,
  },
  runTypeChip: {
    borderWidth: 1,
    borderRadius: shapeRadius.group,
    paddingHorizontal: 13,
    paddingVertical: 7,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runTypeChipText: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  gpsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: shapeRadius.sub,
    backgroundColor: withAlpha(BRAND_ORANGE, 0.08),
    borderWidth: 1,
    borderColor: withAlpha(BRAND_ORANGE, 0.2),
  },
  gpsBannerText: {
    flex: 1,
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
  },
  // GPS (secondary) + Start Run (primary) side-by-side row — mirrors the
  // Plan + Start Workout layout on the Workout tab.
  // Post-run summary
  // PR modal
  // Plan progress bar
  // HR zone row inside Today's Run
});
