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
import RunControls from '@/components/run/RunControls';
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
import RunAudioSettingsDrawer from '@/components/drawers/RunAudioSettingsDrawer';
import RunSettingsDrawer from '@/components/drawers/RunSettingsDrawer';
import TabHeader from '@/components/TabHeader';
import RunIdleHero from '@/components/run/RunIdleHero';
import AdventChallengeCard, { useAdvent } from '@/components/AdventChallengeCard';
import { WeeklyMileageCard, LastRunCard, RunTrendsCard } from '@/components/run/RunDashboardCards';
import Button from '@/components/Button';
import FrostReveal from '@/components/train/FrostReveal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nextPlannedSession } from '@/services/workoutSession';
import { LinearGradient } from 'expo-linear-gradient';
import ModeToggleIcons from '@/components/train/ModeToggleIcons';
import IntervalRunner from '@/components/run/IntervalRunner';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { healthService } from '@/services/healthService';
import type { AppIconName } from '@/constants/iconMap';
import type { DayPrescription } from '@/services/planEngine';
import { RunLog, RunType, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { openWorkoutProfileDrawer } from './workout';
import { runTrackingService } from '@/services/runTrackingService';
import { prTypeLabel } from '@/services/runPRService';
import { FONT } from '@/constants/typography';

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
  // reveal preselects the next planned run and lasts until local midnight.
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
    const next = nextPlannedSession(ctx.runPlanSchedule, todayDateStr);
    if (next?.run_type && RUN_TYPE_OPTIONS.some(o => o.value === next.run_type)) {
      setSelectedRunType(next.run_type as RunType);
    }
    setRunRestRevealDate(todayDateStr);
    AsyncStorage.setItem(RUN_REST_REVEAL_KEY, todayDateStr).catch(() => {});
  }, [ctx.runPlanSchedule, todayDateStr]);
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
  const [audioSettingsVisible, setAudioSettingsVisible] = useState(false);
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

  // ─── Auto-select the plan's prescribed run type ──────────────────────────
  useEffect(() => {
    const prescription = ctx.getTodayRunPrescription?.();
    const runType = prescription?.run_type;
    if (runType && !prescription?.is_rest && RUN_TYPE_OPTIONS.some(o => o.value === runType)) {
      setSelectedRunType(runType as RunType);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.activeRunPlan?.id]);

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

  const handleStop = useCallback(async () => {
    Alert.alert(
      'End Run?',
      'Are you sure you want to end this run?',
      [
        { text: 'Keep Running', style: 'cancel' },
        {
          text: 'End Run',
          style: 'destructive',
          onPress: async () => {
            const log = await run.stopRun({ bodyweightLbs: ctx.weight ?? undefined });
            if (log) setPendingRunLog(log);
          },
        },
      ],
    );
  }, [run, ctx.weight]);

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
      const result = await run.saveRun(finalLog);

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

  const handleDiscardSummary = useCallback(() => {
    Alert.alert(
      'Discard Run?',
      'This run will not be saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            await run.discardRun();
            setPendingRunLog(null);
            setPostRunRating(null);
            setPostRunNotes('');
          },
        },
      ],
    );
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
  const runFrosted = isRunRestDay && run.status === 'idle' && runRestRevealDate !== todayDateStr;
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
  const startLabel = isPlanRunToday && (!planRunToday?.run_type || planRunToday.run_type === selectedRunType) ? 'Start Plan Run' : 'Start Run';
  const runTypeLabel = RUN_TYPE_OPTIONS.find((o) => o.value === selectedRunType)?.label ?? 'Free Run';
  const pickRunType = useCallback(() => {
    const labels = RUN_TYPE_OPTIONS.map((o) => o.label);
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Run type', options: [...labels, 'Cancel'], cancelButtonIndex: labels.length },
      (i) => { if (i < labels.length) setSelectedRunType(RUN_TYPE_OPTIONS[i].value); },
    );
  }, []);

  const gpsStatus = useMemo<{ icon: AppIconName; label: string }>(() => {
    if (run.isTreadmillMode) return { icon: 'activity', label: 'Treadmill Ready' };
    if (permissionStatus === 'denied') return { icon: 'alert-triangle', label: 'Location Required' };
    if (permissionStatus === 'granted') return { icon: 'check-circle', label: 'GPS Ready' };
    return { icon: 'compass', label: 'GPS Check' };
  }, [permissionStatus, run.isTreadmillMode]);

  // ─── Render: post-run summary ──────────────────────────────────────────

  if (showPostRun && pendingRunLog) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <AmbientGlow color={accent} />
        {isZeal && <ZealBackground />}
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
          <View style={styles.topBar}>
            <Text style={[styles.summaryTitle, { color: colors.text }]}>Run Complete</Text>
          </View>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <RunSummary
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
        {isZeal && <ZealBackground />}
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>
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
              elevationGainMeters={run.liveMetrics.elevationGainMeters}
              splitCount={run.liveMetrics.splits.length}
              isPaused={isPaused}
            />

            {/* Treadmill mode: show speed/incline controls in place of the map. */}
            {run.isTreadmillMode ? (
              <TreadmillPanel />
            ) : (
              <>
                {!gpsAcquired && (
                  <View style={styles.gpsBanner}>
                    <PlatformIcon name="compass" size={14} color={accent} />
                    <Text style={[styles.gpsBannerText, { color: colors.textSecondary }]}>
                      Acquiring GPS signal — start moving to begin tracking
                    </Text>
                  </View>
                )}

                {gpsAcquired && (
                  <RunMap
                    route={runTrackingService.getRoute()}
                    followRunner={!isPaused}
                  />
                )}
              </>
            )}

            {run.liveMetrics.splits.length > 0 && (
              <GlassCard style={styles.sectionCard}>
                <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Splits</Text>
                <SplitTable splits={run.liveMetrics.splits} units={run.preferences.units} />
              </GlassCard>
            )}

            <View style={{ height: 200 }} />
          </ScrollView>

          {/* Fixed bottom controls */}
          <View style={[styles.controlsContainer, { backgroundColor: isDark ? 'rgba(20,20,20,0.92)' : 'rgba(255,255,255,0.92)', borderTopColor: colors.border }]}>
            {/* Phase 10: small sleep-screen toggle, only when actively running */}
            {run.status === 'running' && (
              <TouchableOpacity
                onPress={() => setSleepActive(true)}
                style={[styles.sleepBtn, {
                  backgroundColor: isDark ? 'rgba(20,20,20,0.92)' : 'rgba(255,255,255,0.92)',
                  borderColor: colors.border,
                }]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                testID="run-sleep-screen-btn"
                accessibilityLabel="Sleep screen — large stats, taps blocked"
              >
                <PlatformIcon name="moon" size={16} color={accent} />
                <Text style={[styles.sleepBtnText, { color: colors.text }]}>Sleep screen</Text>
              </TouchableOpacity>
            )}
            <RunControls
              status={run.status}
              onStart={handleStart}
              onPause={run.pauseRun}
              onResume={run.resumeRun}
              onStop={handleStop}
            />
          </View>

          {/* Phase 10: full-screen sleep overlay */}
          <SleepScreenOverlay
            visible={sleepActive && (run.status === 'running' || run.status === 'paused')}
            onDismiss={() => setSleepActive(false)}
            paceText={run.liveMetrics.currentPaceSecondsPerMeter
              ? formatPaceForUnit(run.liveMetrics.currentPaceSecondsPerMeter, run.preferences.units) +
                (run.preferences.units === 'metric' ? '/km' : '/mi')
              : null}
            distanceText={`${formatDistance(run.liveMetrics.distanceMeters, run.preferences.units)} ${run.preferences.units === 'metric' ? 'km' : 'mi'}`}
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

          <AdventChallengeCard />

          <WeeklyMileageCard
            runs={run.runHistory}
            units={run.preferences.units}
            goalMeters={run.preferences.weeklyMileageGoalMeters}
          />

          {/* Active run or hybrid plan — Phase 5b: read from activeRunPlan
              (the dedicated run-plan slot) rather than the workout-plan slot.
              Hybrid plans live under activePlan (workout slot) since they're
              fundamentally workout schedules with run segments mixed in. */}
          {ctx.activeRunPlan ? (() => {
            const runPlan = ctx.activeRunPlan;
            const todayPrescription = ctx.getTodayRunPrescription();
            const isRunToday = todayPrescription && !todayPrescription.is_rest && todayPrescription.activity_type === 'run';
            const isStrengthToday = false;
            const isHybrid = false;
            const planLabel = 'Active Run Plan';
            const pd = planProgressData;
            const barWidth = planProgressAnim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            });
            const runTypeColor = (isRunToday && todayPrescription?.run_type)
              ? (RUN_TYPE_COLORS[todayPrescription.run_type] ?? RUN_BLUE)
              : RUN_BLUE;
            const hrInfo = (isRunToday && todayPrescription?.run_type)
              ? HR_ZONE_FOR_RUN_TYPE[todayPrescription.run_type]
              : undefined;
            return (
              <TouchableOpacity
                onPress={() => setRunActivePlanVisible(true)}
                activeOpacity={0.86}
                accessibilityRole="button"
                accessibilityLabel="View active run plan"
              >
                <GlassCard style={styles.sectionCard}>
                  <View style={styles.planCardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{planLabel}</Text>
                      <Text style={[styles.planCardTitle, { color: colors.text }]}>{runPlan.name}</Text>
                    </View>
                    <View style={[styles.planBadge, { backgroundColor: colors.cardSecondary, borderColor: colors.border }]}>
                      <Text style={[styles.planBadgeText, { color: colors.textSecondary }]}>
                        {runPlan.planLength}wk · {runPlan.daysPerWeek}/wk
                      </Text>
                    </View>
                  </View>

                  {/* Animated plan progress bar */}
                  {pd && (
                    <View style={styles.planProgressContainer}>
                      <View style={styles.planProgressRow}>
                        <Text style={[styles.planProgressLabel, { color: colors.textSecondary }]}>
                          Week {pd.currentWeek} of {pd.totalWeeks}
                        </Text>
                        <Text style={[styles.planProgressLabel, { color: colors.textMuted }]}>
                          {pd.completedThisWeek}/{pd.runsPerWeek} runs this week
                        </Text>
                      </View>
                      <View style={[styles.planProgressTrack, { backgroundColor: colors.cardSecondary }]}>
                        <Animated.View style={[styles.planProgressFill, { width: barWidth, backgroundColor: accent }]} />
                      </View>
                    </View>
                  )}

                  {isRunToday && todayPrescription ? (
                    <View style={[styles.todayRunRow, { borderTopColor: colors.border }]}>
                      <View style={[styles.todayRunIconWrap, { backgroundColor: `${runTypeColor}18` }]}>
                        <PlatformIcon name="figure-run" size={16} color={runTypeColor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.todayRunLabel, { color: colors.textSecondary }]}>Today's Run</Text>
                        <Text style={[styles.todayRunDescription, { color: colors.text }]} numberOfLines={2}>
                          {todayPrescription.run_description ?? todayPrescription.session_type}
                        </Text>
                        {todayPrescription.target_duration > 0 && (
                          <Text style={[styles.todayRunMeta, { color: colors.textMuted }]}>
                            ~{todayPrescription.target_duration} min
                          </Text>
                        )}
                        {hrInfo && (
                          <View style={styles.hrZoneRow}>
                            <PlatformIcon name="heart" size={10} color={hrInfo.color} />
                            <Text style={[styles.hrZoneText, { color: hrInfo.color }]}>{hrInfo.label}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  ) : isStrengthToday && todayPrescription ? (
                    <TouchableOpacity
                      style={[styles.todayRunRow, { borderTopColor: colors.border }]}
                      onPress={() => router.push('/train?mode=workout')}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.todayRunIconWrap, { backgroundColor: colors.cardSecondary }]}>
                        <PlatformIcon name="dumbbell" size={16} color={RUN_BLUE} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.todayRunLabel, { color: colors.textSecondary }]}>Today's Lift</Text>
                        <Text style={[styles.todayRunDescription, { color: colors.text }]} numberOfLines={2}>
                          {todayPrescription.session_type} — {todayPrescription.target_duration} min
                        </Text>
                        <Text style={[styles.todayRunMeta, { color: colors.textMuted }]}>
                          Tap to open Workout tab
                        </Text>
                      </View>
                      <PlatformIcon name="chevron-right" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  ) : todayPrescription?.is_rest ? (
                    <View style={[styles.todayRunRow, { borderTopColor: colors.border }]}>
                      <View style={[styles.todayRunIconWrap, { backgroundColor: colors.cardSecondary }]}>
                        <PlatformIcon name="moon" size={16} color={colors.textSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.todayRunLabel, { color: colors.textSecondary }]}>Rest Day</Text>
                        <Text style={[styles.todayRunDescription, { color: colors.text }]}>
                          {todayPrescription.rest_suggestion || 'Take it easy today'}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </GlassCard>
              </TouchableOpacity>
            );
          })() : null}

          {/* Outdoor / Treadmill mode is now a persisted preference, editable
              from RunSettingsDrawer (tap the ⚙ gear icon). Keeps the pre-run
              UI focused on per-session choices (run type, start button). */}

          {/* Run type selector — the floating Start pill is the single idle CTA. */}
          <View style={runFrosted ? styles.frostedSetup : undefined}>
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

          {/* Last run with a route thumbnail */}
          {lastRun && (
            <LastRunCard
              run={lastRun}
              units={run.preferences.units}
              dateLabel={relativeDate(lastRun.startTime)}
              onPress={() => setLastRunLogVisible(true)}
            />
          )}

          {/* PRs and pace trend */}
          {hasRunHistory && (
            <RunTrendsCard
              runs={run.runHistory}
              prs={run.runPRs}
              units={run.preferences.units}
              onPressPRs={() => setHistoryDrawerVisible(true)}
            />
          )}

          {/* Mileage tracker has moved — it now lives in Insights ▸ Running so
              the pre-run idle screen stays focused on "what am I doing right
              now?" rather than doubling as an analytics dashboard. */}

          {/* Permission hint */}
          {permissionStatus === 'denied' && (
            <GlassCard style={[styles.sectionCard, styles.permissionCard]}>
              <PlatformIcon name="alert-triangle" size={16} color="#eab308" />
              <Text style={[styles.permissionText, { color: colors.text }]}>
                Location access is required for GPS tracking. Please enable it in your device Settings.
              </Text>
            </GlassCard>
          )}

          <View style={{ height: 240 }} />
        </ScrollView>

        {/* Bottom controls — idle: GPS + Start Run side-by-side row (mirrors Plan + Start Workout layout).
            Active/paused: full-width RunControls with pause/resume/stop. */}
        {run.status === 'idle' && runFrosted ? null : run.status === 'idle' ? (
          <View style={styles.idleControlsContainer} pointerEvents="box-none">
            {/* Scrim fades the background out so buttons read cleanly */}
            <LinearGradient
              colors={['transparent', colors.background]}
              locations={[0, 0.55]}
              style={StyleSheet.absoluteFillObject}
              pointerEvents="none"
            />
            {adventTarget ? (
              <View style={styles.adventPill} testID="advent-target-pill">
                <Text style={styles.adventPillText}>🎄 Advent Run target · {adventTarget} mi</Text>
              </View>
            ) : null}
            <View style={styles.idleButtonRow}>
              {Platform.OS === 'ios' && (
                <Pressable
                  onPress={pickRunType}
                  accessibilityRole="button"
                  accessibilityLabel={`Run type: ${runTypeLabel}`}
                  style={[styles.runTypeBtn, { backgroundColor: colors.cardSecondary }]}
                >
                  <View style={[styles.runTypeDot, { backgroundColor: RUN_TYPE_COLORS[selectedRunType] ?? colors.textMuted }]} />
                  <Text style={[styles.runTypeBtnText, { color: colors.text }]} numberOfLines={1}>{runTypeLabel}</Text>
                  <PlatformIcon name="chevron-down" size={13} color={colors.textMuted} />
                </Pressable>
              )}
              <Pressable
                onPress={handleStart}
                testID="run-start-button"
                accessibilityRole="button"
                accessibilityLabel={startLabel}
                style={({ pressed }) => [styles.startRunBtn, pressed && { opacity: 0.88, transform: [{ scale: 0.985 }] }]}
              >
                <PlatformIcon name="play" size={20} color="#fff" />
                <Text style={styles.startRunText}>{startLabel}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.idleControlsContainer} pointerEvents="box-none">
            <RunControls
              status={run.status}
              onStart={handleStart}
              onPause={run.pauseRun}
              onResume={run.resumeRun}
              onStop={handleStop}
            />
          </View>
        )}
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

      {/* Audio coaching settings (legacy entry — also reachable from RunSettingsDrawer) */}
      <RunAudioSettingsDrawer
        visible={audioSettingsVisible}
        onClose={() => setAudioSettingsVisible(false)}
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
  runTypeBtn: { flex: 1, height: 56, borderRadius: 28, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  runTypeDot: { width: 9, height: 9, borderRadius: 5 },
  runTypeBtnText: { flex: 1, fontSize: 15, ...FONT.semibold },
  startRunBtn: { flex: 2, height: 56, borderRadius: 28, backgroundColor: '#f87116', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  startRunText: { color: '#fff', fontSize: 18, ...FONT.bold },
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
  controlsContainer: {
    position: 'absolute',
    bottom: 100,
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // Phase 10: small 'Sleep screen' toggle above the run controls
  sleepBtn: {
    position: 'absolute',
    top: -42,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  sleepBtnText: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0.2,
  },
  // Bottom controls area — sits above gradient layers (zIndex: 10) so buttons
  // are never obscured. Idle: GPS + Start Run row with scrim. Active: RunControls.
  idleControlsContainer: {
    position: 'absolute',
    bottom: 100,
    left: 0,
    right: 0,
    zIndex: 10,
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
