import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  Modal,
  Pressable,
  Animated,
  ActionSheetIOS,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { PlatformIcon } from '@/components/PlatformIcon';
import GlassCard from '@/components/GlassCard';
import ZealBackground from '@/components/ZealBackground';
import AmbientGlow from '@/components/AmbientGlow';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate } from '@/services/proGate';
import RunMetrics from '@/components/run/RunMetrics';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useRunDock } from '@/services/runDock';
import SleepScreenOverlay from '@/components/run/SleepScreenOverlay';
import SplitTable from '@/components/run/SplitTable';
import RunMap from '@/components/run/RunMap';
import TreadmillPanel from '@/components/run/TreadmillPanel';
import RunSummary from '@/components/run/RunSummary';
import RunPlanBuilderDrawer from '@/components/drawers/RunPlanBuilderDrawer';
import WorkoutPlanDrawer from '@/components/drawers/WorkoutPlanDrawer';
import PlanTypeChooserSheet from '@/components/drawers/PlanTypeChooserSheet';
import RunActivePlanDrawer from '@/components/drawers/RunActivePlanDrawer';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import RunHistoryDrawer from '@/components/drawers/RunHistoryDrawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import { type RunBadge } from '@/services/runBadges';
import RunSettingsDrawer from '@/components/drawers/RunSettingsDrawer';
import TabHeader from '@/components/TabHeader';
import RunIdleHero from '@/components/run/RunIdleHero';
import AdventChallengeCard, { useAdvent, useAdventBannerVisible } from '@/components/AdventChallengeCard';
import { AdventRunWrap, AdventDoorFinish } from '@/components/advent/AdventRunWrap';
import { useAdventRunWrap } from '@/services/adventRunWrap';
import { useAdventDoors } from '@/services/adventDoors';
import { doorFilledBy, todayForAdvent, useAdventStore } from '@/services/adventChallenge';
import { RunWeekTrend, RunPRCards } from '@/components/run/RunDashboardCards';
import RunStartRow from '@/components/run/RunStartRow';
import RunGroupedList, { type RunListRow } from '@/components/run/RunGroupedList';
import { CardTitle } from '@/components/ui';
import RunPlanCard from '@/components/run/RunPlanCard';
import { GUTTER, radius, space, text, TOUCH_MIN } from '@/theme';
import Button from '@/components/Button';
import FrostReveal from '@/components/train/FrostReveal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nextPlannedSession } from '@/services/workoutSession';
import ModeToggleIcons from '@/components/train/ModeToggleIcons';
import IntervalRunner from '@/components/run/IntervalRunner';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { healthService } from '@/services/healthService';
import type { AppIconName } from '@/constants/iconMap';
import type { DayPrescription } from '@/services/planEngine';
import { RunLog, RunType, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { runAudioService } from '@/services/runAudioService';
import { openWorkoutProfileDrawer } from './workout';
import { runTrackingService } from '@/services/runTrackingService';
import { prTypeLabel } from '@/services/runPRService';
import { FONT } from '@/constants/typography';

/** Share of the screen height the live map takes. */
const LIVE_MAP_HEIGHT = 0.38;

const RUN_TYPE_OPTIONS: { value: RunType; label: string }[] = [
  { value: 'free', label: 'Free Run' },
  { value: 'easy', label: 'Easy Run' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'recovery', label: 'Recovery' },
];

const RUN_BLUE = '#3b82f6';
/** Date (YYYY-MM-DD) the rest-day run setup was revealed; it stays revealed for that day. */
const RUN_REST_REVEAL_KEY = '@zeal_run_rest_reveal_v1';

/** Accent color per run type — used for pill highlights and HR zone labels. */
const RUN_TYPE_COLORS: Record<string, string> = {
  free:     '#6b7280', // gray
  easy:     '#22c55e', // green
  tempo:    '#f97316', // orange
  long_run: '#3b82f6', // blue
  interval: '#a855f7', // purple
  recovery: '#14b8a6', // teal
};

/**
 * HR zone guidance per run type — displayed in the Today's Run card.
 * No field exists on DayPrescription for this; we derive it from run_type.
 */
const HR_ZONE_FOR_RUN_TYPE: Record<string, { label: string; color: string }> = {
  recovery: { label: 'Zone 1 · Under 60% max HR',  color: '#14b8a6' },
  easy:     { label: 'Zone 2 · 60–70% max HR',     color: '#22c55e' },
  long_run: { label: 'Zone 2–3 · 65–75% max HR',   color: '#3b82f6' },
  tempo:    { label: 'Zone 3–4 · 75–85% max HR',   color: '#f97316' },
  interval: { label: 'Zone 4–5 · 85–95% max HR',   color: '#a855f7' },
  free:     { label: 'Aerobic · Comfortable effort', color: '#6b7280' },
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
let _openRunSettingsDrawer: (() => void) | null = null;
export function openRunSettingsDrawer() {
  _openRunSettingsDrawer?.();
}

export default function RunScreen() {
  const { colors, accent, isDark, isZeal } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();
  const { hasPro, openPaywall } = useSubscription();
  const seventyFiveHard = useSeventyFiveHard();
  const advent = useAdvent();
  const adventVisible = useAdventBannerVisible();
  const wrapActive = useAdventRunWrap((w) => w.active);
  const wrapTarget = useAdventRunWrap((w) => w.targetMiles);
  const wrapArmed = useAdventRunWrap((w) => w.armedAt != null && Date.now() - w.armedAt < 30 * 60 * 1000);
  // Christmas look only for runs started from the Advent banner/drawer.
  const adventLook = wrapActive || wrapArmed;

  // Phase 11: when arrived from OutdoorWorkoutCard's "Track with GPS" button,
  // read the activity from the query string and set a flag so completion of
  // this run auto-marks today's 75 Hard outdoor workout complete.
  const params = useLocalSearchParams<{ '75hardOutdoor'?: string }>();
  const [pending75HardActivity, setPending75HardActivity] = useState<string | null>(null);
  useEffect(() => {
    const activity = params['75hardOutdoor'];
    if (typeof activity === 'string' && activity.length > 0) {
      setPending75HardActivity(activity);
    }
  }, [params]);

  const [selectedRunType, setSelectedRunType] = useState<RunType>('free');

  // Run-plan rest day: the run setup sits behind a frost until revealed; the
  // reveal lasts until local midnight.
  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const isRunRestDay = !!ctx.activeRunPlan && !!ctx.getTodayRunPrescription()?.is_rest;
  const [runRestRevealDate, setRunRestRevealDate] = useState<string | null>(null);
  // Read on focus so a reset elsewhere (Test Panel) brings the frost back.
  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(RUN_REST_REVEAL_KEY).then(setRunRestRevealDate).catch(() => {});
  }, []));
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
  const [planBuilderVisible, setPlanBuilderVisible] = useState(false);
  const [workoutPlanVisible, setWorkoutPlanVisible] = useState(false);
  const [planChooserVisible, setPlanChooserVisible] = useState(false);
  const [runActivePlanVisible, setRunActivePlanVisible] = useState(false);
  const [planDayPreviewVisible, setPlanDayPreviewVisible] = useState(false);
  const [planDayPreviewDay, setPlanDayPreviewDay] = useState<DayPrescription | null>(null);
  const [isSavingRun, setIsSavingRun] = useState(false);
  const [healthSavedToastVisible, setHealthSavedToastVisible] = useState(false);
  // Phase 10: sleep-screen overlay during active runs
  const [sleepActive, setSleepActive] = useState(false);
  const [historyDrawerVisible, setHistoryDrawerVisible] = useState(false);
  const [lastRunLogVisible, setLastRunLogVisible] = useState(false);
  /** FIFO queue of newly-earned badges; one is shown in the modal at a time. */
  const [badgeQueue, setBadgeQueue] = useState<RunBadge[]>([]);
  const [runSettingsVisible, setRunSettingsVisible] = useState(false);
  // Register the drawer opener with the module-scoped registry so
  // TrainScreen's overlay header can trigger it. See openRunSettingsDrawer.
  useEffect(() => {
    const handler = () => setRunSettingsVisible(true);
    _openRunSettingsDrawer = handler;
    return () => {
      if (_openRunSettingsDrawer === handler) _openRunSettingsDrawer = null;
    };
  }, []);
  const router = useRouter();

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
      if (paceMin && paceMax && paceMin > 0 && paceMax > 0) {
        const middlePaceSecPerMile = (paceMin + paceMax) / 2;
        targetPaceSecondsPerMeter = middlePaceSecPerMile / METERS_PER_MILE;
      }
    }

    // Advent Run: with no plan target, aim for today's challenge distance.
    if (targetDistanceMeters === undefined && advent.phase === 'active' && advent.targetDay) {
      targetDistanceMeters = advent.targetDay.miles * METERS_PER_MILE;
    }

    const ok = await run.startRun({
      runType: planLinkedRunType,
      planDayId,
      planId,
      targetDistanceMeters,
      targetPaceSecondsPerMeter,
      prescription: isTodayRunDay ? todayPrescription ?? undefined : undefined,
      source: isTreadmill ? 'treadmill' : 'gps',
      treadmillInitialSpeedMps: isTreadmill ? TREADMILL_DEFAULT_SPEED_MPS : undefined,
    });
    if (ok) useAdventRunWrap.getState().startIfArmed(advent.phase === 'active' && advent.targetDay ? advent.targetDay.miles : null);
    if (!ok) {
      // Treadmill failures are extremely rare (no permissions in play); only
      // show the location alert when we actually needed GPS.
      if (!isTreadmill) {
        setPermissionStatus('denied');
        Alert.alert(
          'Location Required',
          'Zeal+ needs location access to track your run. Please enable it in Settings.',
          [{ text: 'OK' }],
        );
      } else {
        Alert.alert('Couldn\'t Start', 'Could not start treadmill tracking. Please try again.');
      }
    } else if (!isTreadmill) {
      setPermissionStatus('granted');
    }
  }, [run, selectedRunType, ctx, advent]);

  // Ending is a press-and-hold on the dock's End button (the hold is the confirmation),
  // so there is no alert here.
  const handleEnd = useCallback(async () => {
    const log = await run.stopRun({ bodyweightLbs: ctx.weight ?? undefined });
    if (log) setPendingRunLog(log);
  }, [run, ctx.weight]);

  // During a run the bottom bar draws Pause / End instead of "+", so hand it the End action.
  useEffect(() => {
    useRunDock.getState().register({ end: () => { void handleEnd(); } });
    return () => useRunDock.getState().clear();
  }, [handleEnd]);

  const isRunLive = run.status !== 'idle';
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
      const door = doorFilledBy(todayForAdvent(), useAdventStore.getState().joinedYear, run.runHistory, finalLog);
      const result = await run.saveRun(finalLog);
      if (door) useAdventDoors.getState().markOpened(todayForAdvent().getFullYear(), [door.day]);

      // Phase 5b: mark the day complete on whichever plan this run was linked to
      // (run plan or hybrid workout plan). markDayCompleted updates the workout
      // plan's completedDays — for the run-plan slot, the run-plan equivalent
      // (Phase 6) will land later; for now we still flag the workout-plan match.
      if (finalLog.planId && (ctx.activeRunPlan?.id === finalLog.planId || ctx.activePlan?.id === finalLog.planId)) {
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
        setHealthSavedToastVisible(true);
        setTimeout(() => setHealthSavedToastVisible(false), 2400);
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

  // The summary has already asked "Discard run?" before calling this.
  const handleDiscardSummary = useCallback(async () => {
    await run.discardRun();
    setPendingRunLog(null);
    setPostRunRating(null);
    setPostRunNotes('');
    useAdventRunWrap.getState().clear();
  }, [run]);

  const handleResumePending = useCallback(async () => {
    Alert.alert(
      'Previous Run Found',
      'A run was in progress when the app closed. Would you like to resume it or discard?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => run.discardPendingRun(),
        },
        {
          text: 'Resume',
          onPress: async () => {
            const ok = await run.recoverPendingRun();
            if (!ok) {
              Alert.alert(
                'Resume Failed',
                'Could not resume the previous run. Please discard and start a new run.',
              );
            }
          },
        },
      ],
    );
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
  const { height: windowHeight } = useWindowDimensions();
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
  const startLabel = adventStart ? `Start ${adventTarget} mi run` : 'Start Run';
  // While it does, the card above is about the challenge, not the run plan.
  const challengeCard = adventStart && advent.targetDay
    ? {
        label: "Today's Challenge",
        context: `Day ${advent.targetDay.day} of ${advent.days.length}`,
        title: `${adventTarget} mi Run`,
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
      title: day ? runTypeLabel : 'Rest Day',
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

  const startRow = run.status === 'idle' ? (
    <RunStartRow
      secondary={
        challengeCard
          // The way out of the challenge: back to the plan card, or to the plain start row.
          ? { label: planCard ? 'My Plan' : 'Cancel', icon: planCard ? 'sparkles' : 'x', onPress: () => useAdventRunWrap.getState().disarm(), testID: 'run-challenge-exit' }
          : planCard
          ? (Platform.OS === 'ios' || planCard.canViewPlan
            ? { label: 'Plan', icon: 'sparkles', onPress: openPlanMenu, testID: 'run-plan-button' }
            : undefined)
          : (Platform.OS === 'ios'
            ? { label: runTypeLabel, icon: 'figure-run', onPress: pickRunType, testID: 'run-type-pill', accessibilityLabel: `Run type: ${runTypeLabel}` }
            : undefined)
      }
      onStart={() => { void handleStart(); }}
      startLabel={startLabel}
      candy={adventStart}
    />
  ) : null;

  const gpsStatus = useMemo<{ icon: AppIconName; label: string }>(() => {
    if (run.isTreadmillMode) return { icon: 'activity', label: 'Treadmill Ready' };
    if (permissionStatus === 'denied') return { icon: 'alert-triangle', label: 'Location Required' };
    if (permissionStatus === 'granted') return { icon: 'check-circle', label: 'GPS Ready' };
    return { icon: 'compass', label: 'GPS Check' };
  }, [permissionStatus, run.isTreadmillMode]);

  // Grouped-list rows: week and plan sit under This Week, the last run under Recent Activity.
  const { weekRows, recentRows } = (() => {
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
        onPress: () => setLastRunLogVisible(true),
      });
    }
    return { weekRows: rows, recentRows: recent };
  })();

  // ─── Render: post-run summary ──────────────────────────────────────────

  if (showPostRun && pendingRunLog) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <AmbientGlow color={accent} />
        {adventLook ? <AdventRunWrap /> : null}
        {isZeal && <ZealBackground />}
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <View style={styles.topBar}>
            <Text style={[styles.summaryTitle, { color: colors.text }]}>Run Complete</Text>
          </View>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <AdventDoorFinish log={pendingRunLog} targetMiles={wrapActive ? wrapTarget : null} />
            <RunSummary
              winter={wrapActive}
              log={pendingRunLog}
              mode="post_run"
              rating={postRunRating}
              onRatingChange={setPostRunRating}
              notes={postRunNotes}
              onNotesChange={setPostRunNotes}
              onSave={handleSaveRun}
              onDiscard={handleDiscardSummary}
              isSaving={isSavingRun}
            />
            <View style={{ height: 120 }} />
          </ScrollView>

          {/* Saved-to-Health toast */}
          {healthSavedToastVisible && (
            <View style={[styles.healthToast, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
              <PlatformIcon name="check-circle" size={16} color="#22c55e" />
              <Text style={[styles.healthToastText, { color: colors.text }]}>Saved to Apple Health</Text>
            </View>
          )}
        </SafeAreaView>
      </View>
    );
  }

  // ─── Render: active run ─────────────────────────────────────────────────

  if (isActive) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <AmbientGlow color={accent} />
        {adventLook ? <AdventRunWrap /> : null}
        {isZeal && <ZealBackground />}
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          {/* Outdoor runs: the map sits at the very top, as its own card. */}
          {!run.isTreadmillMode && (
            <View style={styles.liveMapSlot}>
              <RunMap
                route={runTrackingService.getRoute()}
                followRunner={!isPaused}
                style={[styles.liveMap, { height: Math.round(windowHeight * LIVE_MAP_HEIGHT) }]}
              />
              {!gpsAcquired && (
                <View style={[styles.gpsBanner, styles.liveMapBanner, { backgroundColor: colors.card }]} pointerEvents="none">
                  <PlatformIcon name="compass" size={14} color={accent} />
                  <Text style={[styles.gpsBannerText, { color: colors.textSecondary }]}>
                    Acquiring GPS signal — start moving to begin tracking
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.topBar}>
            <View style={styles.activeTopBarLeft}>
              <View style={[styles.liveDot, { backgroundColor: isPaused ? colors.textMuted : '#22c55e' }]} />
              <Text style={[styles.activeStatusLabel, { color: isPaused ? colors.textMuted : colors.text }]}>
                {isPaused ? 'PAUSED' : 'TRACKING'}
              </Text>
            </View>
            <Text style={[styles.runTypeLabel, { color: colors.textMuted }]}>
              {RUN_TYPE_OPTIONS.find(o => o.value === run.activeRunType)?.label.toUpperCase()}
            </Text>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Phase 11: 75 Hard outdoor linkage banner */}
            {pending75HardActivity && (
              <GlassCard style={[styles.sectionCard, { borderColor: `${accent}30`, borderWidth: 1 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <PlatformIcon name="sun" size={18} color={accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sectionLabel, { color: accent }]}>75 HARD · OUTDOOR WORKOUT</Text>
                    <Text style={{ color: colors.text, fontSize: 13, ...FONT.medium }}>
                      {pending75HardActivity} · auto-marks complete when you finish
                    </Text>
                  </View>
                </View>
              </GlassCard>
            )}

            {/* Interval workout runner (only renders when prescription has intervals) */}
            <IntervalRunner />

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
            />

            {/* Treadmill mode: speed/incline controls (there is no map). */}
            {run.isTreadmillMode && <TreadmillPanel />}

            <GlassCard style={styles.sectionCard}>
              <View style={styles.splitsHeader}>
                <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Splits</Text>
                <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{run.liveMetrics.splits.length}</Text>
              </View>
              <SplitTable
                splits={run.liveMetrics.splits}
                units={run.preferences.units}
                showElevation={false}
                emptyMessage={`Splits will appear after your first ${run.preferences.units === 'metric' ? 'kilometer' : 'mile'}.`}
              />
            </GlassCard>

            <View style={{ height: 200 }} />
          </ScrollView>

          {/* Voice and sleep-screen toggles float over the content, above the dock's Pause / End */}
          <View style={[styles.floatingPillSlot, styles.floatingPillRow]} pointerEvents="box-none">
            <Pressable
              onPress={toggleVoice}
              testID="run-mute-voice-btn"
              accessibilityRole="button"
              accessibilityLabel={run.preferences.audioCuesEnabled ? 'Mute voice audio' : 'Turn voice audio on'}
            >
              <GlassView interactive intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.floatingPill}>
                <PlatformIcon name={run.preferences.audioCuesEnabled ? 'volume-2' : 'volume-x'} size={15} color={accent} />
                <Text style={[styles.floatingPillText, { color: colors.text }]}>
                  {run.preferences.audioCuesEnabled ? 'Mute voice' : 'Voice muted'}
                </Text>
              </GlassView>
            </Pressable>
            {run.status === 'running' && (
              <Pressable
                onPress={() => setSleepActive(true)}
                testID="run-sleep-screen-btn"
                accessibilityRole="button"
                accessibilityLabel="Sleep screen — large stats, taps blocked"
              >
                <GlassView interactive intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.floatingPill}>
                  <PlatformIcon name="moon" size={15} color={accent} />
                  <Text style={[styles.floatingPillText, { color: colors.text }]}>Sleep screen</Text>
                </GlassView>
              </Pressable>
            )}
          </View>

          {/* Phase 10: full-screen sleep overlay */}
          <SleepScreenOverlay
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
      </View>
    );
  }

  // ─── Render: pre-run idle ───────────────────────────────────────────────

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AmbientGlow color={RUN_BLUE} opacity={0.008} />
      {isZeal && <ZealBackground />}
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <TabHeader
          title="Run"
          // Occluded by TrainScreen's overlay header in normal use, but kept
          // consistent: the avatar opens the shared Athlete Profile drawer.
          onAvatarPress={() => openWorkoutProfileDrawer()}
          avatarTestID="run-profile-avatar"
          rightSlot={
            // Header-right cluster: mode toggle + settings gear. Keeping the
            // gear in the header reclaims vertical space for the stats cards
            // below. The mi/km toggle moved into RunSettingsDrawer —
            // most users pick a unit once and never flip it.
            <View style={styles.headerRightCluster}>
              <ModeToggleIcons />
              <TouchableOpacity
                onPress={() => setRunSettingsVisible(true)}
                activeOpacity={0.7}
                style={[styles.headerGearBtn, { borderColor: colors.border }]}
                testID="run-settings-button"
                accessibilityRole="button"
                accessibilityLabel="Run settings"
              >
                <PlatformIcon name="settings" size={15} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          }
        />

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Recovery hint if there's an orphaned run */}
          {run.status === 'paused' && !run.snapshot && run.activeRunId && (
            <TouchableOpacity onPress={handleResumePending} activeOpacity={0.7}>
              <GlassCard style={styles.recoveryCard}>
                <PlatformIcon name="alert-triangle" size={14} color="#eab308" />
                <Text style={[styles.recoveryText, { color: colors.text }]}>Previous run found — tap to resolve</Text>
              </GlassCard>
            </TouchableOpacity>
          )}

          {/* Map-first hero: your location + GPS status chip */}
          <RunIdleHero
            gpsIcon={gpsStatus.icon}
            gpsLabel={gpsStatus.label}
            gpsTone={run.isTreadmillMode ? 'neutral' : permissionStatus === 'granted' ? 'ready' : permissionStatus === 'denied' ? 'warn' : 'neutral'}
            treadmill={run.isTreadmillMode}
            onGpsPress={() => setRunSettingsVisible(true)}
          />

          {/* Top: run type + Start Run right under the map, inside the plan card when a plan is started.
              On a plan rest day it sits behind the frost. */}
          <View style={[styles.setup, runFrosted && styles.frostedSetup]}>
          {Platform.OS !== 'ios' && (
          <GlassCard style={styles.runTypeCard}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Run Type</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.runTypeScrollContent}
            >
              {RUN_TYPE_OPTIONS.map((opt) => {
                const selected = selectedRunType === opt.value;
                const chipColor = RUN_TYPE_COLORS[opt.value] ?? colors.textSecondary;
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
          </GlassCard>
          )}
          {challengeCard ? (
            <RunPlanCard
              label={challengeCard.label}
              context={challengeCard.context}
              title={challengeCard.title}
              planName="Advent Run"
              meta={challengeCard.meta}
              day={null}
              units={run.preferences.units}
            >
              {startRow}
            </RunPlanCard>
          ) : planCard ? (
            <RunPlanCard
              label={planCard.label}
              context={planCard.context}
              title={planCard.title}
              planName={planCard.planName}
              day={planCard.day}
              units={run.preferences.units}
              note={planCard.note}
            >
              {startRow}
            </RunPlanCard>
          ) : startRow}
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

          {/* Permission hint */}
          {permissionStatus === 'denied' && (
            <GlassCard style={[styles.sectionCard, styles.permissionCard]}>
              <PlatformIcon name="alert-triangle" size={16} color="#eab308" />
              <Text style={[styles.permissionText, { color: colors.text }]}>
                Location access is required for GPS tracking. Please enable it in your device Settings.
              </Text>
            </GlassCard>
          )}

          <View style={styles.section}>
            <CardTitle title="This Week" />
            <RunGroupedList
              rows={weekRows}
              footer={hasRunHistory ? <RunWeekTrend runs={run.runHistory} units={run.preferences.units} onPress={() => setHistoryDrawerVisible(true)} /> : undefined}
            />
          </View>

          {/* The banner stays mounted when hidden: it also awards the medals. */}
          <View style={adventVisible ? styles.section : undefined}>
            {adventVisible && <CardTitle title="Challenges" />}
            <AdventChallengeCard />
          </View>

          {recentRows.length > 0 && (
            <View style={styles.section}>
              <CardTitle
                title="Recent Activity"
                right={
                  <Pressable onPress={() => setHistoryDrawerVisible(true)} hitSlop={space[3]} accessibilityRole="button" accessibilityLabel="See all runs" testID="run-see-all">
                    <Text style={[text.sectionTitle, { color: accent }]}>See All</Text>
                  </Pressable>
                }
              />
              <RunGroupedList rows={recentRows} />
            </View>
          )}

          {hasRunHistory && (
            <View style={styles.section}>
              <CardTitle title="Personal Records" />
              <RunPRCards prs={run.runPRs} units={run.preferences.units} onPress={() => setHistoryDrawerVisible(true)} />
            </View>
          )}

          {/* Mileage tracker lives in Insights ▸ Running. */}

          <View style={{ height: 160 }} />
        </ScrollView>

      </SafeAreaView>

      {/* Plan type chooser — tap "Start a Plan" opens this; selection routes
          to Strength / Run / Hybrid builder after a brief delay to avoid
          stacked-sheet animation jank. */}
      <PlanTypeChooserSheet
        visible={planChooserVisible}
        onClose={() => setPlanChooserVisible(false)}
        onSelectWorkout={() => {
          setPlanChooserVisible(false);
          setTimeout(() => setWorkoutPlanVisible(true), 250);
        }}
        onSelectRun={() => {
          setPlanChooserVisible(false);
          setTimeout(() => setPlanBuilderVisible(true), 250);
        }}
      />

      {/* Workout plan builder (covers all workout styles incl. Hybrid) */}
      <WorkoutPlanDrawer
        visible={workoutPlanVisible}
        onClose={() => setWorkoutPlanVisible(false)}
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
      <RunSettingsDrawer
        visible={runSettingsVisible}
        onClose={() => setRunSettingsVisible(false)}
      />

      {/* Full run history (list + calendar) */}
      <RunHistoryDrawer
        visible={historyDrawerVisible}
        onClose={() => setHistoryDrawerVisible(false)}
      />

      {/* Last run quick-view */}
      <RunLogDrawer
        visible={lastRunLogVisible}
        runId={lastRun?.id ?? null}
        onClose={() => setLastRunLogVisible(false)}
      />

      {/* PR celebration modal */}
      <Modal
        visible={prModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPRModalVisible(false)}
      >
        <Pressable style={styles.prOverlay} onPress={() => setPRModalVisible(false)}>
          <View style={[styles.prCard, { backgroundColor: isDark ? '#1a1a1a' : '#fff', borderColor: accent }]}>
            <PlatformIcon name="trophy" size={36} color={accent} />
            <Text style={[styles.prTitle, { color: colors.text }]}>New Personal Record!</Text>
            <View style={styles.prList}>
              {run.lastNewPRs.map((pr) => (
                <View key={pr.type} style={styles.prRow}>
                  <PlatformIcon name="award" size={14} color={accent} />
                  <Text style={[styles.prRowText, { color: colors.text }]}>{prTypeLabel(pr.type)}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.prCloseButton, { backgroundColor: accent }]}
              onPress={() => setPRModalVisible(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.prCloseText}>Awesome</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Newly-earned badge celebration — pops the queue one at a time */}
      <AchievementModal
        visible={!prModalVisible && badgeQueue.length > 0}
        achievement={badgeQueue.length > 0 ? runBadgeToAchievement(badgeQueue[0]) : null}
        onClose={() => setBadgeQueue((q) => q.slice(1))}
      />
    </View>
  );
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
  runTypeDot: { width: 9, height: 9, borderRadius: 5 },
  // Glass pill that floats over the content just above the bottom bar's round button.
  floatingPillSlot: { position: 'absolute', right: 20, bottom: 98, zIndex: 10 },
  floatingPill: { height: 38, borderRadius: 19, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  floatingPillText: { fontSize: 14, ...FONT.semibold },
  floatingPillRow: { flexDirection: 'row', gap: space[2] },
  liveMapSlot: { paddingHorizontal: GUTTER, paddingVertical: space[2] },
  liveMap: { borderRadius: radius.card, borderCurve: 'continuous' },
  liveMapBanner: { position: 'absolute', left: GUTTER + space[3], right: GUTTER + space[3] + TOUCH_MIN + space[2], bottom: space[5] },
  splitsHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  root: {
    flex: 1,
    position: 'relative',
  },
  summaryTitle: {
    fontSize: 24,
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
  audioBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: 16,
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
    borderRadius: 4,
  },
  activeStatusLabel: {
    fontSize: 11,
    ...FONT.bold,
    letterSpacing: 1.2,
  },
  runTypeLabel: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0.8,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 12,
  },
  recoveryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
  },
  recoveryText: {
    fontSize: 13,
    ...FONT.medium,
    flex: 1,
  },
  statsCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
  // Canonical section label (see STYLE.md § 6). Title Case, no dot prefix.
  statLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  statValue: {
    fontSize: 15,
    ...FONT.bold,
    letterSpacing: -0.3,
    maxWidth: '94%',
  },
  sectionCard: {
    padding: 14,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewAllLink: {
    fontSize: 12,
    ...FONT.bold,
    letterSpacing: 0.2,
  },
  // Sections under the map: title above its cards, even spacing between.
  section: { gap: space[2], marginBottom: space[4] },
  setup: { gap: space[2], marginBottom: space[4] },
  // Rest day: room for the frost's copy over the run setup card.
  frostedSetup: { minHeight: 170, borderRadius: 26, overflow: 'hidden' },
  runTypeCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 9,
  },
  runTypeScrollContent: {
    gap: 8,
    paddingRight: 4,
  },
  runTypeChip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runTypeChipText: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  planCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  planCardTitle: {
    fontSize: 17,
    ...FONT.bold,
    letterSpacing: -0.2,
    marginTop: 3,
  },
  planBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  planBadgeText: {
    fontSize: 11,
    ...FONT.bold,
    letterSpacing: 0.3,
  },
  todayRunRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  todayRunIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayRunLabel: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  todayRunDescription: {
    fontSize: 14,
    ...FONT.semibold,
    marginTop: 2,
  },
  todayRunMeta: {
    fontSize: 11,
    ...FONT.medium,
    marginTop: 2,
  },
  newPlanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  newPlanIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPlanTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  newPlanTitle: {
    fontSize: 15,
    ...FONT.bold,
  },
  newPlanSub: {
    fontSize: 12,
    ...FONT.regular,
    marginTop: 2,
  },
  lastRunRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  lastRunMain: {
    flex: 1,
    gap: 2,
  },
  lastRunDate: {
    fontSize: 11,
    ...FONT.medium,
    letterSpacing: 0.3,
  },
  lastRunDistance: {
    fontSize: 22,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
  },
  lastRunMeta: {
    flexDirection: 'row',
    gap: 14,
  },
  lastRunMetaItem: {
    alignItems: 'center',
    gap: 2,
  },
  lastRunMetaLabel: {
    fontSize: 11,
    ...FONT.medium,
    letterSpacing: 0,
  },
  lastRunMetaValue: {
    fontSize: 13,
    ...FONT.semibold,
  },
  permissionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  permissionText: {
    flex: 1,
    fontSize: 12,
    ...FONT.medium,
    lineHeight: 17,
  },
  gpsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(248,113,22,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,22,0.2)',
  },
  gpsBannerText: {
    flex: 1,
    fontSize: 12,
    ...FONT.medium,
  },
  // GPS (secondary) + Start Run (primary) side-by-side row — mirrors the
  // Plan + Start Workout layout on the Workout tab.
  adventPill: { alignSelf: 'center', marginBottom: 10, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: '#7a1018', borderWidth: 1, borderColor: 'rgba(255,213,74,0.5)' },
  adventPillText: { color: '#ffd54a', fontSize: 13, ...FONT.semibold },
  idleButtonRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 4,
  },
  gpsStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: -2,
  },
  gpsStatusText: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0,
  },
  // Post-run summary
  healthToast: {
    position: 'absolute',
    bottom: 48,
    left: 24,
    right: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  healthToastText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  heroSummary: {
    alignItems: 'center',
    padding: 24,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: 'transparent',
    gap: 6,
  },
  heroSummaryLabel: {
    fontSize: 11,
    ...FONT.bold,
    letterSpacing: 1.2,
  },
  heroSummaryValue: {
    fontSize: 48,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1.5,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  ratingButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingValue: {
    fontSize: 18,
    ...FONT.bold,
  },
  ratingLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  ratingLegendText: {
    fontSize: 10,
    ...FONT.medium,
    letterSpacing: 0.3,
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 80,
    fontSize: 14,
    ...FONT.regular,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionButton: {
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDiscard: {
    flex: 1,
    borderWidth: 1,
  },
  actionSave: {
    flex: 2,
  },
  actionButtonText: {
    fontSize: 15,
    ...FONT.bold,
  },
  // PR modal
  prOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  prCard: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 2,
    padding: 28,
    alignItems: 'center',
    gap: 14,
  },
  prTitle: {
    fontSize: 22,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  prList: {
    width: '100%',
    gap: 8,
    marginVertical: 8,
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(128,128,128,0.08)',
  },
  prRowText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  prCloseButton: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  prCloseText: {
    fontSize: 15,
    ...FONT.bold,
    color: '#fff',
  },
  // Plan progress bar
  planProgressContainer: {
    gap: 5,
    marginTop: 2,
  },
  planProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planProgressLabel: {
    fontSize: 11,
    ...FONT.medium,
    letterSpacing: 0,
  },
  planProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  planProgressFill: {
    height: 4,
    borderRadius: 2,
  },
  // HR zone row inside Today's Run
  hrZoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  hrZoneText: {
    fontSize: 11,
    ...FONT.semibold,
    letterSpacing: 0.2,
  },
});
