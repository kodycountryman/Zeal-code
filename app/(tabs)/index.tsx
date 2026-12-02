import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Platform } from 'react-native';
import { healthService } from '@/services/healthService';
import { useRouter } from 'expo-router';
import { useZealTheme, useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { resolvePushPullLegs, isAutoPPL } from '@/utils/training';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useSubscription } from '@/context/SubscriptionContext';
import CalendarCard from '@/components/CalendarCard';
import { useAdventRunWrap } from '@/services/adventRunWrap';
import AdventChallengeCard, { useAdventBannerVisible } from '@/components/AdventChallengeCard';
import { CardTitle } from '@/components/ui';
import { card } from '@/theme';
import WorkoutOverviewCard from '@/components/WorkoutOverviewCard';
import TrainingScoreCard, { type TrendOption } from '@/components/TrainingScoreCard';
import { computeTrainingScore } from '@/services/trainingScore';
import TrainingScoreSheet from '@/components/drawers/TrainingScoreSheet';
import StreakBottomSheet from '@/components/StreakBottomSheet';
import ZealBackground from '@/components/ZealBackground';
import HomeSnow from '@/components/advent/HomeSnow';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Card, EmptyState } from '@/components/ui';
import LoggedTodayRows from '@/components/LoggedTodayRows';
import AthleteProfileDrawer from '@/components/drawers/AthleteProfileDrawer';
import AboutMeDrawer from '@/components/drawers/AboutMeDrawer';
import SettingsDrawer from '@/components/drawers/SettingsDrawer';
import ColorThemeDrawer from '@/components/drawers/ColorThemeDrawer';
import EquipmentDrawer from '@/components/drawers/EquipmentDrawer';
import FullCalendarModal from '@/components/FullCalendarModal';
import PostWorkoutSheet from '@/components/drawers/PostWorkoutSheet';
import WorkoutLogDetail from '@/components/WorkoutLogDetail';
import LogWorkoutDrawer from '@/components/drawers/LogWorkoutDrawer';
import InsightsDrawer from '@/components/drawers/InsightsDrawer';
import BuildWorkoutDrawer from '@/components/drawers/BuildWorkoutDrawer';
import WorkoutPlanDrawer from '@/components/drawers/WorkoutPlanDrawer';
import PlanTypeChooserSheet from '@/components/drawers/PlanTypeChooserSheet';
import RunPlanBuilderDrawer from '@/components/drawers/RunPlanBuilderDrawer';
import ExerciseCatalogDrawer from '@/components/drawers/ExerciseCatalogDrawer';
import ActivePlanDrawer from '@/components/drawers/ActivePlanDrawer';
import RunActivePlanDrawer from '@/components/drawers/RunActivePlanDrawer';
import HelpFaqDrawer from '@/components/drawers/HelpFaqDrawer';
import WorkoutPreviewModal from '@/components/WorkoutPreviewModal';
import PlanWorkoutSheet from '@/components/PlanWorkoutSheet';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import DayLogsSheet, { type DayEvent } from '@/components/DayLogsSheet';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import type { DayPrescription } from '@/services/planEngine';
import * as Haptics from 'expo-haptics';
import { mockBibleVerse } from '@/mocks/homeData';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { PRO_GOLD } from '@/services/proGate';
import StartAnotherWorkoutSheet from '@/components/StartAnotherWorkoutSheet';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import { HOME_FORCE_MODE } from '@/constants/devFlags';
import { PRO_STYLES_SET } from '@/services/proGate';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { useRun } from '@/context/RunContext';
import SeventyFiveHardBanner from '@/components/SeventyFiveHardBanner';
import FinishProfileCard from '@/components/home/FinishProfileCard';
import HomeTodayCard, { type TodayMode, type TodayRunRow } from '@/components/home/HomeTodayCard';
import { nextPlannedSession } from '@/services/workoutSession';
import { useStreak } from '@/hooks/useStreak';
import OutdoorWorkoutCard from '@/components/OutdoorWorkoutCard';
import RunOverviewCard from '@/components/run/RunOverviewCard';
import RunPlanOverviewCard from '@/components/run/RunPlanOverviewCard';
import TabHeader from '@/components/TabHeader';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import SeventyFiveHardChecklist from '@/components/SeventyFiveHardChecklist';
import { useTourTarget, useAppTour } from '@/context/AppTourContext';
import { FONT } from '@/constants/typography';

function getLocalDateStr(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getMuscleGroupsFromSplit(split: string, style: string): string {
  const s = split.toLowerCase();
  if (s.includes('push')) return 'Chest • Shoulders • Triceps';
  if (s.includes('pull')) return 'Back • Biceps • Rear Delts';
  if (s.includes('legs')) return 'Quads • Hamstrings • Glutes';
  if (s.includes('upper')) return 'Chest • Back • Shoulders';
  if (s.includes('lower')) return 'Quads • Hamstrings • Glutes';
  if (s.includes('core') || s.includes('abs')) return 'Abs • Core • Obliques';
  if (s.includes('chest')) return 'Chest • Front Delts • Triceps';
  if (s.includes('back')) return 'Lats • Traps • Biceps';
  if (s.includes('shoulder')) return 'Shoulders • Traps • Delts';
  if (s.includes('arm')) return 'Biceps • Triceps • Forearms';
  const st = style.toLowerCase();
  if (st === 'hiit') return 'Full Body • Conditioning';
  if (st === 'mobility' || st === 'pilates') return 'Flexibility • Mobility';
  if (st === 'hyrox') return 'Functional • Conditioning';
  return 'Full Body';
}



export default function HomeScreen() {
  const { colors, accent, isZeal, isDark } = useZealTheme();
  const adventVisible = useAdventBannerVisible();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const { hasPro, openPaywall } = useSubscription();
  const seventyFiveHard = useSeventyFiveHard();
  const run = useRun();
  const completedRunDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of run.runHistory) set.add(r.date);
    return set;
  }, [run.runHistory]);
  const router = useRouter();
  const tourProfileRef = useTourTarget('profile-avatar');
  const tourScoreRef = useTourTarget('training-score-card');
  const { resetTour, startTour, tourActive } = useAppTour();
  const [activePlanInitialTab, setActivePlanInitialTab] = useState<0 | 1 | 2 | undefined>(undefined);
  const glowColor: string = WORKOUT_STYLE_COLORS[ctx.workoutStyle] ?? accent;

  // Pro style modal — shown once on mount if user selected a Pro style during onboarding
  const [proStyleModalVisible, setProStyleModalVisible] = useState(false);
  const proStyleModalShown = useRef(false);

  useEffect(() => {
    if (proStyleModalShown.current) return;
    if (!hasPro && PRO_STYLES_SET.has(ctx.workoutStyle)) {
      proStyleModalShown.current = true;
      setProStyleModalVisible(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-dismiss if user purchases while modal is open
  useEffect(() => {
    if (hasPro && proStyleModalVisible) {
      setProStyleModalVisible(false);
    }
  }, [hasPro, proStyleModalVisible]);

  const handleProStyleDismiss = useCallback(() => {
    setProStyleModalVisible(false);
    ctx.setWorkoutStyle('Strength');
    // Patch storage directly — ctx.saveState() captures stale workoutStyle closure
    AsyncStorage.getItem('@zeal_app_state_v4').then(raw => {
      if (raw) {
        try {
          const d = JSON.parse(raw);
          d.workoutStyle = 'Strength';
          AsyncStorage.setItem('@zeal_app_state_v4', JSON.stringify(d)).catch(console.warn);
        } catch { /* ignore */ }
      }
    }).catch(console.warn);
  }, [ctx]);
  const cardAnims = useMemo(() => ({
    d90:  FadeInUp.delay(90).springify().damping(18).stiffness(160),
    d120: FadeInUp.delay(120).springify().damping(18).stiffness(160),
    d150: FadeInUp.delay(150).springify().damping(18).stiffness(160),
    d210: FadeInUp.delay(210).springify().damping(18).stiffness(160),
    d240: FadeInUp.delay(240).springify().damping(18).stiffness(160),
    d270: FadeInUp.delay(270).springify().damping(18).stiffness(160),
    d300: FadeInUp.delay(300).springify().damping(18).stiffness(160),
    d330: FadeInUp.delay(330).springify().damping(18).stiffness(160),
    d390: FadeInUp.delay(390).springify().damping(18).stiffness(160),
  }), []);

  const firstName = ctx.userName ? ctx.userName.split(' ')[0] : '';
  const todayPrescription = ctx.getTodayPrescription();
  const todayRunPrescription = ctx.getTodayRunPrescription();
  const todayDateStr = useMemo(() => getLocalDateStr(), []);
  const todayPlannedWorkout = useMemo(() => {
    return ctx.getPlannedWorkoutForDate(todayDateStr);
  }, [ctx.getPlannedWorkoutForDate, ctx.plannedWorkouts, todayDateStr]);

  const effectiveWorkout = useMemo(() => {
    const ov = ctx.workoutOverride;
    const lm = ctx.lastModifyState;
    const hasPlan = !!ctx.activePlan;

    let effectiveStyle = ov?.style ?? (
      hasPlan && todayPrescription?.style
        ? todayPrescription.style
        : (lm?.style ?? ctx.workoutStyle)
    );

    if (!hasPro && PRO_STYLES_SET.has(effectiveStyle)) {
      effectiveStyle = 'Strength';
    }

    const rawSplit = ov?.split ?? (
      hasPlan && todayPrescription?.session_type
        ? todayPrescription.session_type
        : (lm?.split ?? ctx.trainingSplit)
    );
    const effectiveSplit = isAutoPPL(rawSplit, effectiveStyle)
      ? resolvePushPullLegs(ctx.muscleReadiness)
      : rawSplit;

    const effectiveDuration = ov?.duration ?? (
      hasPlan && todayPrescription?.target_duration
        ? todayPrescription.target_duration
        : (lm?.duration ?? ctx.targetDuration)
    );

    return { style: effectiveStyle, split: effectiveSplit, duration: effectiveDuration };
  }, [
    ctx.workoutOverride,
    ctx.lastModifyState,
    ctx.activePlan,
    ctx.workoutStyle,
    ctx.trainingSplit,
    ctx.targetDuration,
    ctx.muscleReadiness,
    todayPrescription?.style,
    todayPrescription?.session_type,
    todayPrescription?.target_duration,
    hasPro,
  ]);

  const workoutTitle = todayPrescription?.is_rest
    ? 'Rest Day'
    : ctx.currentWorkoutTitle
      || (todayPlannedWorkout ? todayPlannedWorkout.split : null)
      || (todayPrescription?.session_type || effectiveWorkout.split);
  const workoutDuration = todayPrescription?.is_rest
    ? todayPrescription.rest_suggestion || 'Recovery'
    : `${todayPlannedWorkout?.duration ?? todayPrescription?.target_duration ?? effectiveWorkout.duration} min`;

  const numericDuration = parseInt(workoutDuration) || effectiveWorkout.duration || 60;
  const exerciseCount = Math.round(numericDuration / 8);
  const titleSourceSplit = todayPlannedWorkout?.split ?? todayPrescription?.session_type ?? effectiveWorkout.split;
  const muscleGroups = !todayPrescription?.is_rest && workoutTitle !== 'Rest Day'
    ? getMuscleGroupsFromSplit(titleSourceSplit, effectiveWorkout.style)
    : undefined;

  const [healthCalories, setHealthCalories] = useState<number | null>(null);
  const [healthSteps, setHealthSteps] = useState<number | null>(null);
  const [healthHeartRate, setHealthHeartRate] = useState<number | null>(null);
  const [healthSleepHours, setHealthSleepHours] = useState<number | null>(null);

  useEffect(() => {
    if (!ctx.healthConnected || !ctx.healthSyncEnabled || Platform.OS === 'web') return;
    let cancelled = false;
    healthService.getAllHealthData().then((data) => {
      if (cancelled) return;
      setHealthCalories(data.activeCalories);
      setHealthSteps(data.steps);
      setHealthHeartRate(data.restingHeartRate);
      setHealthSleepHours(data.sleepHours);
      __DEV__ && console.log('[Home] Health metrics loaded:', data);
    }).catch((e) => {
      if (!cancelled) __DEV__ && console.log('[Home] Health metrics error:', e);
    });
    return () => { cancelled = true; };
  }, [ctx.healthConnected, ctx.healthSyncEnabled]);

  // Auto-open plan drawer when background generation completes
  useEffect(() => {
    if (ctx.planGenProgress?.phase === 'done') {
      ctx.clearPlanGenProgress();
      setTimeout(() => {
        tracking.setActivePlanVisible(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, 400);
    }
  }, [ctx.planGenProgress?.phase]);

  const [streakSheetVisible, setStreakSheetVisible] = useState(false);
  const [planSheetVisible, setPlanSheetVisible] = useState(false);
  const [planSheetDate, setPlanSheetDate] = useState<string | null>(null);
  const [planDayPreviewVisible, setPlanDayPreviewVisible] = useState(false);
  const [planDayPreviewDay, setPlanDayPreviewDay] = useState<DayPrescription | null>(null);
  const [runLogVisible, setRunLogVisible] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [dayLogsVisible, setDayLogsVisible] = useState(false);
  const [dayLogsDate, setDayLogsDate] = useState<string | null>(null);
  const [dayLogsEvents, setDayLogsEvents] = useState<DayEvent[]>([]);
  const [profileVisible, setProfileVisible] = useState(false);
  const [aboutMeVisible, setAboutMeVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [colorThemeVisible, setColorThemeVisible] = useState(false);
  const [equipmentVisible, setEquipmentVisible] = useState(false);
  const [insightsVisible, setInsightsVisible] = useState(false);
  const [scoreSheetVisible, setScoreSheetVisible] = useState(false);
  const [helpFaqVisible, setHelpFaqVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [runActivePlanVisible, setRunActivePlanVisible] = useState(false);

  const handlePreviewPress = useCallback(() => {
    // Open immediately; modal will show either the populated preview or the generating animation.
    void tracking.ensureTodayWorkoutGenerated();
    setPreviewVisible(true);
  }, [tracking]);

  const [anotherWorkoutVisible, setAnotherWorkoutVisible] = useState(false);
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | undefined>(undefined);
  // Local visibility for the Run + Hybrid builders routed through the new
  // PlanTypeChooserSheet. Strength builder keeps its existing global
  // tracking.workoutPlanVisible flag so the FAB and ActivePlanDrawer
  // edit-flow keep working unchanged.
  const [runPlanBuilderVisible, setRunPlanBuilderVisible] = useState(false);

  const cardBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

  const miniCardShadow = !isDark ? {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  } : {};

  // Training Score: rolling 0-1000 fitness score over the last 28 days (see services/trainingScore.ts).
  const streak = useStreak();
  const scoreResult = useMemo(
    () => computeTrainingScore(tracking.workoutHistory, run.runHistory, run.runPRs, streak),
    [tracking.workoutHistory, run.runHistory, run.runPRs, streak],
  );
  const liveScore = scoreResult.score;

  const liveDailyTarget = useMemo(() => {
    if (tracking.isWorkoutActive) {
      return ctx.targetDone + tracking.liveTrainingScore;
    }
    return ctx.targetDone;
  }, [ctx.targetDone, tracking.isWorkoutActive, tracking.liveTrainingScore]);

  const tier = scoreResult.tier;
  // Weekly series for the score card's trend graph: 5 weeks, oldest first (the last bucket is the past 7 days).
  const trendOptions = useMemo<TrendOption[]>(() => {
    const dayKey = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return getLocalDateStr(d); };
    const keys = Array.from({ length: 35 }, (_, back) => dayKey(back)); // index = days ago
    const bucketOf = (date: string) => { const back = keys.indexOf(date); return back < 0 ? -1 : 4 - Math.floor(back / 7); };
    const time = [0, 0, 0, 0, 0], volume = [0, 0, 0, 0, 0], sessions = [0, 0, 0, 0, 0], dist = [0, 0, 0, 0, 0];
    const daysSeen: Set<string>[] = [new Set(), new Set(), new Set(), new Set(), new Set()];
    for (const w of tracking.workoutHistory) {
      const i = bucketOf(w.date);
      if (i < 0) continue;
      time[i] += w.duration || 0;
      volume[i] += w.totalVolume || 0;
      daysSeen[i].add(w.date);
    }
    let anyRun = false;
    for (const r of run.runHistory) {
      const i = bucketOf(r.date);
      if (i < 0) continue;
      anyRun = true;
      time[i] += (r.durationSeconds || 0) / 60;
      dist[i] += r.distanceMeters || 0;
      daysSeen[i].add(r.date);
    }
    daysSeen.forEach((set, i) => { sessions[i] = set.size; });
    const metric = run.preferences.units === 'metric';
    const round = (v: number[]) => v.map((n) => Math.round(n));
    const fmtTime = (n: number) => (n >= 120 ? `${(n / 60).toFixed(1)} h` : `${Math.round(n)} min`);
    const fmtVol = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k lb` : n >= 1000 ? `${(n / 1000).toFixed(1)}k lb` : `${Math.round(n)} lb`);
    const out: TrendOption[] = [
      { key: 'time', label: 'Time trained', values: round(time), format: fmtTime },
      { key: 'volume', label: 'Volume', values: round(volume), format: fmtVol },
      { key: 'sessions', label: 'Sessions', values: sessions, format: (n) => `${n} day${n === 1 ? '' : 's'}` },
    ];
    if (anyRun) {
      const toUnit = (m: number) => Math.round((metric ? m / 1000 : m / 1609.344) * 10) / 10;
      out.push({ key: 'mileage', label: 'Mileage', values: dist.map(toUnit), format: (n) => `${n.toFixed(1)} ${metric ? 'km' : 'mi'}` });
    }
    return out;
  }, [tracking.workoutHistory, run.runHistory, run.preferences.units]);

  const readiness = useMemo(() => {
    if (tracking.isWorkoutActive && tracking.readinessPercent > 0) {
      return tracking.readinessPercent;
    }
    // No workout history = all muscles are fresh, always 100
    // Short sleep last night (Apple Health) takes the edge off: muscles can be fresh
    // while the body isn't. HRV is read too but needs a personal baseline first.
    const sleepPenalty = healthSleepHours == null ? 0
      : healthSleepHours < 5 ? 15
      : healthSleepHours < 6 ? 10
      : healthSleepHours < 7 ? 5
      : 0;
    if (tracking.workoutHistory.length === 0) return 100 - sleepPenalty;
    const avg = ctx.muscleReadiness.reduce((sum, m) => sum + m.value, 0) / (ctx.muscleReadiness.length || 1);
    return Math.max(0, Math.round(avg) - sleepPenalty);
  }, [tracking.isWorkoutActive, tracking.readinessPercent, tracking.workoutHistory.length, ctx.muscleReadiness, healthSleepHours]);

  const weeklyHours = useMemo(() => {
    const min = tracking.weeklyHoursMin;
    if (min === 0) return '0h';
    if (min >= 60) return `${Math.round(min / 60 * 10) / 10}h`;
    return `${min}m`;
  }, [tracking.weeklyHoursMin]);

  const todayLogs = tracking.todayLogs;
  const hasTodayWorkout = todayLogs.length > 0;
  const latestTodayLog = todayLogs[0] ?? null;
  const todayRunLog = useMemo(
    () => run.runHistory.find(log => log.date === todayDateStr) ?? null,
    [run.runHistory, todayDateStr],
  );

  const handleCalendarPress = useCallback(() => {
    tracking.setCalendarModalVisible(true);
  }, [tracking]);

  const completedDates = useMemo(() => {
    const set = new Set<string>();
    for (const log of tracking.workoutHistory) {
      set.add(log.date);
    }
    return set;
  }, [tracking.workoutHistory]);

  // Merge manually planned workouts + strength days from active plan for calendar dots.
  // Run days get their own blue dots so hybrid/run schedules do not look like lifts.
  const allPlannedWorkouts = useMemo(() => {
    const merged = [...(ctx.plannedWorkouts ?? [])];
    const existingDates = new Set(merged.map(p => p.date));
    if (ctx.planSchedule && ctx.activePlan) {
      for (const week of (ctx.planSchedule as any).weeks ?? []) {
        for (const day of week.days ?? []) {
          if (!day.is_rest && day.activity_type !== 'run' && !existingDates.has(day.date)) {
            merged.push({
              id: `plan_${day.date}`,
              date: day.date,
              style: day.style ?? ctx.activePlan.style,
              split: day.session_type ?? '',
              muscles: [],
              duration: day.target_duration ?? 0,
              createdAt: '',
            });
          }
        }
      }
    }
    return merged;
  }, [ctx.plannedWorkouts, ctx.planSchedule, ctx.activePlan]);

  const plannedRunDates = useMemo(() => {
    const set = new Set<string>();
    const addRunDays = (schedule: any) => {
      for (const week of schedule?.weeks ?? []) {
        for (const day of week.days ?? []) {
          if (!day.is_rest && day.activity_type === 'run') set.add(day.date);
        }
      }
    };
    if (ctx.activeRunPlan && ctx.runPlanSchedule) addRunDays(ctx.runPlanSchedule);
    if (ctx.activePlan?.mode === 'hybrid' && ctx.planSchedule) addRunDays(ctx.planSchedule);
    return set;
  }, [ctx.activeRunPlan, ctx.runPlanSchedule, ctx.activePlan, ctx.planSchedule]);

  const handleSelectDayEvent = useCallback((event: DayEvent) => {
    setDayLogsVisible(false);
    if (event.kind === 'planned' && event.planDay) {
      setTimeout(() => {
        setPlanDayPreviewDay(event.planDay ?? null);
        setPlanDayPreviewVisible(true);
      }, 250);
      return;
    }
    if (event.type === 'workout') {
      tracking.setSelectedLogId(event.id);
      tracking.setWorkoutLogDetailVisible(true);
    } else {
      setSelectedRunId(event.id);
      setRunLogVisible(true);
    }
  }, [tracking]);

  const handleDayPress = useCallback((dateStr: string, dayOffset: number) => {
    // Collect all completed events for this date
    const workoutLogs = tracking.getLogsForDate(dateStr);
    const runsOnDay = run.runHistory.filter(r => r.date === dateStr);
    const totalEvents = workoutLogs.length + runsOnDay.length;

    if (totalEvents > 1) {
      // Build DayEvent list: workouts first, then runs
      const userPrefsUnits = run.preferences?.units ?? 'imperial';
      const events: DayEvent[] = [
        ...workoutLogs.map((log): DayEvent => {
          const durationMin = log.duration
            ? `${Math.round(log.duration)} min`
            : `${log.exercises?.length ?? 0} exercises`;
          return {
            type: 'workout',
            id: log.id,
            name: log.workoutName || 'Workout',
            subtitle: durationMin,
          };
        }),
        ...runsOnDay.map((log): DayEvent => {
          const metersPerUnit = userPrefsUnits === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
          const unitLabel = userPrefsUnits === 'metric' ? 'km' : 'mi';
          const dist = (log.distanceMeters / metersPerUnit).toFixed(2);
          return {
            type: 'run',
            id: log.id,
            name: log.runType
              ? log.runType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) + ' Run'
              : 'Run',
            subtitle: `${dist} ${unitLabel}`,
          };
        }),
      ];
      setDayLogsDate(dateStr);
      setDayLogsEvents(events);
      setDayLogsVisible(true);
      return;
    }

    // Single event: open directly
    if (workoutLogs.length > 0) {
      tracking.setSelectedLogId(workoutLogs[0].id);
      tracking.setWorkoutLogDetailVisible(true);
      return;
    }
    if (runsOnDay.length > 0) {
      setSelectedRunId(runsOnDay[0].id);
      setRunLogVisible(true);
      return;
    }

    const plannedEvents: DayEvent[] = [];
    let singlePlannedDay: DayPrescription | null = null;

    // No completed events — collect both dedicated run-plan prescriptions and strength/hybrid prescriptions.
    if (ctx.activeRunPlan && ctx.runPlanSchedule) {
      for (const week of (ctx.runPlanSchedule as any).weeks ?? []) {
        for (const day of week.days ?? []) {
          if (day.date === dateStr && !day.is_rest && day.activity_type === 'run') {
            singlePlannedDay = day;
            plannedEvents.push({
              type: 'run',
              id: `planned-run-${day.date}`,
              name: day.run_description || day.session_type || 'Planned Run',
              subtitle: `${day.target_duration} min`,
              kind: 'planned',
              planDay: day,
            });
          }
        }
      }
    }

    if (ctx.activePlan && ctx.planSchedule) {
      for (const week of (ctx.planSchedule as any).weeks ?? []) {
        for (const day of week.days ?? []) {
          if (day.date === dateStr && !day.is_rest) {
            singlePlannedDay = day;
            plannedEvents.push({
              type: day.activity_type === 'run' ? 'run' : 'workout',
              id: `planned-${day.activity_type === 'run' ? 'run' : 'workout'}-${day.date}`,
              name: day.activity_type === 'run'
                ? day.run_description || day.session_type || 'Planned Run'
                : day.session_type || day.style || 'Planned Workout',
              subtitle: `${day.target_duration} min`,
              kind: 'planned',
              planDay: day,
            });
          }
        }
      }
    }

    if (plannedEvents.length > 1) {
      setDayLogsDate(dateStr);
      setDayLogsEvents(plannedEvents);
      setDayLogsVisible(true);
      return;
    }
    if (singlePlannedDay) {
      setPlanDayPreviewDay(singlePlannedDay);
      setPlanDayPreviewVisible(true);
      return;
    }

    // Future days without active plan → manual plan sheet
    if (dayOffset > 0) {
      setPlanSheetDate(dateStr);
      setPlanSheetVisible(true);
      return;
    }
  }, [tracking, ctx.activeRunPlan, ctx.runPlanSchedule, ctx.activePlan, ctx.planSchedule, run.runHistory, run.preferences]);

  const handleViewTodayLog = useCallback(() => {
    if (latestTodayLog) {
      tracking.setSelectedLogId(latestTodayLog.id);
      tracking.setWorkoutLogDetailVisible(true);
    }
  }, [tracking, latestTodayLog]);

  // Opening the run plan drops a challenge start that was waiting on the Run tab.
  useEffect(() => {
    if (runActivePlanVisible) useAdventRunWrap.getState().disarm();
  }, [runActivePlanVisible]);

  const handleRunPlanCardPress = useCallback(() => {
    if (todayRunLog) {
      setSelectedRunId(todayRunLog.id);
      setRunLogVisible(true);
      return;
    }
    const isRunDay = todayRunPrescription?.activity_type === 'run' && !todayRunPrescription.is_rest;
    if (isRunDay) {
      router.push('/train?mode=run');
      return;
    }
    setRunActivePlanVisible(true);
  }, [router, todayRunLog, todayRunPrescription]);

  const handlePreviewRunPlanDay = useCallback((day: DayPrescription) => {
    setRunActivePlanVisible(false);
    setTimeout(() => {
      setPlanDayPreviewDay(day);
      setPlanDayPreviewVisible(true);
    }, 250);
  }, []);



  // ── Home's one main card: which state it is in and what it shows ──────────
  const homeToday = useMemo(() => {
    const forced: TodayMode | null = __DEV__ ? HOME_FORCE_MODE : null;
    const mode: TodayMode = forced ?? (tracking.isWorkoutActive
      ? 'progress'
      : hasTodayWorkout
        ? 'done'
        : todayPrescription?.is_rest ? 'rest' : 'ready');
    const styleName = tracking.currentGeneratedWorkout?.style ?? effectiveWorkout.style;
    const formatMatch = workoutTitle.match(/\(([^)]+)\)/);

    const nextDay = nextPlannedSession(ctx.planSchedule, todayDateStr);
    let next: { when: string; what: string } | null = null;
    if (nextDay) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const isTomorrow = nextDay.date === getLocalDateStr(tomorrow);
      const dow = new Date(`${nextDay.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
      next = { when: isTomorrow ? 'Tomorrow' : dow, what: `${nextDay.session_type}, ${nextDay.target_duration} min` };
    }

    let runRow: TodayRunRow | null = null;
    if (ctx.activeRunPlan) {
      const toTitle = (v: string) => v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const miles = (m: number) => (run.preferences.units === 'metric' ? `${(m / 1000).toFixed(1)} km` : `${(m / 1609.344).toFixed(1)} mi`);
      if (todayRunLog) {
        runRow = { title: 'Run done', sub: miles(todayRunLog.distanceMeters), done: true, onPress: handleRunPlanCardPress };
      } else if (todayRunPrescription && !todayRunPrescription.is_rest && todayRunPrescription.activity_type === 'run') {
        runRow = {
          title: toTitle(todayRunPrescription.run_type ?? 'run'),
          sub: todayRunPrescription.target_distance_miles ? `${todayRunPrescription.target_distance_miles.toFixed(1)} mi` : undefined,
          done: false,
          onPress: handleRunPlanCardPress,
        };
      } else {
        runRow = { title: 'Run plan: rest day', done: false, onPress: () => setRunActivePlanVisible(true) };
      }
    }

    if (forced && !runRow) runRow = { title: 'Easy Run', sub: '3.0 mi', done: false, onPress: () => {} };
    return {
      mode,
      styleName,
      title: workoutTitle,
      duration: workoutDuration,
      formatLabel: formatMatch ? formatMatch[1] : null,
      done: forced === 'done' && !latestTodayLog
        ? { name: 'Push', minutes: 52, volume: 9400, prs: 1, score: 38 }
        : latestTodayLog
        ? { name: latestTodayLog.workoutName, minutes: latestTodayLog.duration, volume: latestTodayLog.totalVolume, prs: latestTodayLog.prsHit, score: latestTodayLog.trainingScore }
        : null,
      next: forced && !next ? { when: 'Tomorrow', what: 'Pull day, 60 min' } : next,
      restNote: todayPrescription?.is_rest ? (todayPrescription.rest_suggestion || undefined) : undefined,
      runRow,
    };
  }, [
    tracking.isWorkoutActive, tracking.currentGeneratedWorkout?.style, hasTodayWorkout, todayPrescription, effectiveWorkout.style,
    workoutTitle, workoutDuration, latestTodayLog, ctx.planSchedule, ctx.activeRunPlan, todayDateStr, todayRunLog,
    todayRunPrescription, run.preferences.units, handleRunPlanCardPress,
  ]);

  const handleLoadSavedWorkout = useCallback((workout: { id: string; name: string; exercises: { exerciseId: string; name: string }[]; defaultFocus: string; createdAt: string; lastUsed: string }) => {
    __DEV__ && console.log('[Home] Loading saved workout:', workout.name, 'with', workout.exercises.length, 'exercises');
    ctx.setLoadedWorkout(workout);
    ctx.setCurrentWorkoutTitle(workout.name);
    ctx.saveState();
    router.push('/train?mode=workout');
  }, [ctx, router]);


  return (
    <NativeHeaderScreen
      title={firstName || 'Home'}
      leftTitle={firstName || 'Home'}
      onAvatarPress={() => setProfileVisible(true)}
    >
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {isZeal && <ZealBackground />}
      <HomeSnow />

      <SafeAreaView edges={['top']} style={{ backgroundColor: 'transparent' }}>
        <TabHeader
          ref={tourProfileRef as any}
          title={firstName || 'Home'}
          onAvatarPress={() => setProfileVisible(true)}
          avatarTestID="profile-avatar"
        />
      </SafeAreaView>

      {/* Background plan generation progress */}
      {ctx.planGenProgress && ctx.planGenProgress.phase === 'background' && (
        <TouchableOpacity
          style={[styles.genProgressBanner, { borderBottomColor: colors.border }]}
          onPress={() => tracking.setActivePlanVisible(true)}
          activeOpacity={0.7}
        >
          <View style={styles.genProgressRow}>
            <PlatformIcon name="sparkles" size={12} color={accent} />
            <Text style={[styles.genProgressText, { color: colors.textSecondary }]}>
              Building plan... {ctx.planGenProgress.current}/{ctx.planGenProgress.total}
            </Text>
          </View>
          <View style={[styles.genProgressTrack, { backgroundColor: colors.border }]}>
            <View style={[styles.genProgressFill, {
              width: `${Math.round((ctx.planGenProgress.current / ctx.planGenProgress.total) * 100)}%` as any,
              backgroundColor: accent,
            }]} />
          </View>
        </TouchableOpacity>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        testID="home-scroll"
      >
        {/* ─── 75 Hard card stack ─────────────────────────────────────── */}
        {seventyFiveHard.isActive && !!ctx.activePlan?.is75Hard ? (<>
          <Animated.View key="75h-calendar" entering={cardAnims.d90}>
            <CalendarCard
              streak={streak}
              onStreakPress={() => setStreakSheetVisible(true)}
              onCalendarPress={handleCalendarPress}
              onDayPress={handleDayPress}
              completedDates={completedDates}
              plannedWorkouts={allPlannedWorkouts}
              completedRunDates={completedRunDates}
              plannedRunDates={plannedRunDates}
              variant={isDark ? 'glass' : 'solid'}
            />
          </Animated.View>

          <FinishProfileCard variant={isDark ? 'glass' : 'solid'} />

          <Animated.View key="75h-banner" entering={cardAnims.d150}>
            <SeventyFiveHardBanner
              onPress={() => { setActivePlanInitialTab(2); tracking.setActivePlanVisible(true); }}
              variant={isDark ? 'glass' : 'solid'}
            />
          </Animated.View>

          {/* Workout 1 — AI-generated indoor workout */}
          {tracking.workoutHistory.length > 0 && (
            <Animated.View key="75h-workout1" entering={cardAnims.d210}>
              <WorkoutOverviewCard
                title={workoutTitle}
                style={tracking.currentGeneratedWorkout?.style ?? effectiveWorkout.style}
                duration={workoutDuration}
                muscleGroups={muscleGroups}
                exerciseCount={exerciseCount}
                onPress={hasTodayWorkout ? handleViewTodayLog : (ctx.activePlan ? () => tracking.setActivePlanVisible(true) : handlePreviewPress)}
                onOpenActivePlan={ctx.activePlan ? () => tracking.setActivePlanVisible(true) : undefined}
                activePlan={ctx.activePlan}
                variant={isDark ? 'glass' : 'solid'}
                completedLog={hasTodayWorkout ? latestTodayLog : null}
                adaptiveDeloadReason={
                  hasTodayWorkout ? null : (tracking.adaptiveOverride.applied ? tracking.adaptiveOverride.reason : null)
                }
              />
            </Animated.View>
          )}
          <LoggedTodayRows />

          {/* Workout 2 — Outdoor workout */}
          <Animated.View key="75h-outdoor" entering={cardAnims.d270}>
            <OutdoorWorkoutCard variant={isDark ? 'glass' : 'solid'} />
          </Animated.View>

          {/* Run overview (only renders when there's a planned run today or run history) */}
          <Animated.View key="75h-run" entering={cardAnims.d300}>
            <RunOverviewCard
              todayPrescription={todayPrescription}
              variant={isDark ? 'glass' : 'solid'}
            />
          </Animated.View>

          {/* Daily checklist */}
          <Animated.View key="75h-checklist" entering={cardAnims.d330}>
            <SeventyFiveHardChecklist variant={isDark ? 'glass' : 'solid'} />
          </Animated.View>

          <Animated.View entering={cardAnims.d390}>
            {tracking.workoutHistory.length > 0 ? (
              <TrainingScoreCard
                score={liveScore}
                tier={tier}
                readiness={readiness}
                targetDone={liveDailyTarget}
                targetTotal={12}
                calories={healthCalories}
                steps={healthSteps}
                heartRate={healthHeartRate}
                weeklyHoursMin={tracking.weeklyHoursMin}
                lastWorkout={{ split: tracking.workoutHistory[0].split, duration: tracking.workoutHistory[0].duration }}
                onPress={() => setInsightsVisible(true)}
                onInfoPress={() => setScoreSheetVisible(true)}
                trendOptions={trendOptions}
                variant={isDark ? 'glass' : 'solid'}
              />
            ) : (
              <Card onPress={() => setInsightsVisible(true)}>
                <EmptyState icon="bar-chart-3" title="No insights yet" message="Log a workout to see your training score, analytics, and more." />
              </Card>
            )}
          </Animated.View>

          <View style={styles.bibleContainer} testID="bible-verse">
            <Text style={[styles.bibleText, { color: colors.textSecondary }]}>
              {mockBibleVerse.text}
            </Text>
            <Text style={[styles.bibleRef, { color: colors.textSecondary }]}>
              {mockBibleVerse.reference}
            </Text>
          </View>
        </>) : (<>
          {/* ─── Normal card stack ──────────────────────────────────────── */}
          <Animated.View entering={cardAnims.d90}>
            <CalendarCard
              streak={streak}
              onStreakPress={() => setStreakSheetVisible(true)}
              onCalendarPress={handleCalendarPress}
              onDayPress={handleDayPress}
              completedDates={completedDates}
              plannedWorkouts={allPlannedWorkouts}
              completedRunDates={completedRunDates}
              plannedRunDates={plannedRunDates}
              variant={isDark ? 'glass' : 'solid'}
            />
          </Animated.View>

          <FinishProfileCard variant={isDark ? 'glass' : 'solid'} />

          <Animated.View entering={cardAnims.d210}>
            <HomeTodayCard
              mode={homeToday.mode}
              styleName={homeToday.styleName}
              title={homeToday.title}
              duration={homeToday.duration}
              exerciseCount={exerciseCount}
              formatLabel={homeToday.formatLabel}
              done={homeToday.done}
              next={homeToday.next}
              readinessPct={readiness}
              restNote={homeToday.restNote}
              run={homeToday.runRow}
              onPressCard={
                homeToday.mode === 'done'
                  ? handleViewTodayLog
                  : (ctx.activePlan ? () => tracking.setActivePlanVisible(true) : (homeToday.mode === 'rest' ? undefined : handlePreviewPress))
              }
              onStart={() => router.push('/train?mode=workout')}
            />
          </Animated.View>
          <LoggedTodayRows />


          <Animated.View entering={cardAnims.d270}>
            <View ref={tourScoreRef} collapsable={false}>
            {tracking.workoutHistory.length > 0 ? (
              <TrainingScoreCard
                score={liveScore}
                tier={tier}
                readiness={readiness}
                targetDone={liveDailyTarget}
                targetTotal={12}
                calories={healthCalories}
                steps={healthSteps}
                heartRate={healthHeartRate}
                weeklyHoursMin={tracking.weeklyHoursMin}
                lastWorkout={{ split: tracking.workoutHistory[0].split, duration: tracking.workoutHistory[0].duration }}
                onPress={() => setInsightsVisible(true)}
                onInfoPress={() => setScoreSheetVisible(true)}
                trendOptions={trendOptions}
                variant={isDark ? 'glass' : 'solid'}
              />
            ) : null}
            </View>
          </Animated.View>

          {/* The banner stays mounted when hidden: it also awards the medals. */}
          <View style={adventVisible ? styles.challenges : undefined}>
            {adventVisible && <CardTitle title="Challenges" />}
            <AdventChallengeCard />
          </View>

          <View style={styles.bibleContainer} testID="bible-verse">
            <Text style={[styles.bibleText, { color: colors.textSecondary }]}>
              {mockBibleVerse.text}
            </Text>
            <Text style={[styles.bibleRef, { color: colors.textSecondary }]}>
              {mockBibleVerse.reference}
            </Text>
          </View>
        </>)}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <StartAnotherWorkoutSheet
        visible={anotherWorkoutVisible}
        onClose={() => setAnotherWorkoutVisible(false)}
        onComplete={() => router.push('/train?mode=workout')}
      />

      <StreakBottomSheet
        visible={streakSheetVisible}
        streak={streak}
        onClose={() => setStreakSheetVisible(false)}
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

      <SettingsDrawer
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        onOpenColorTheme={() => setColorThemeVisible(true)}
        onOpenEquipment={() => setEquipmentVisible(true)}
        onOpenExerciseCatalog={() => tracking.setExerciseCatalogVisible(true)}
        onOpenHelpFaq={() => setHelpFaqVisible(true)}
        onReplayTour={() => {
          // Close ALL open drawers before starting tour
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

      <ColorThemeDrawer
        visible={colorThemeVisible}
        onClose={() => setColorThemeVisible(false)}
      />

      <EquipmentDrawer
        visible={equipmentVisible}
        onClose={() => setEquipmentVisible(false)}
      />

      <FullCalendarModal />
      <WorkoutLogDetail />
      <PostWorkoutSheet />
      <LogWorkoutDrawer
        visible={tracking.logPreviousVisible}
        onClose={() => tracking.setLogPreviousVisible(false)}
      />

      <TrainingScoreSheet visible={scoreSheetVisible} onClose={() => setScoreSheetVisible(false)} result={scoreResult} />

      <InsightsDrawer
        visible={insightsVisible}
        onClose={() => setInsightsVisible(false)}
      />

      <BuildWorkoutDrawer
        visible={tracking.buildWorkoutVisible}
        onClose={() => tracking.setBuildWorkoutVisible(false)}
        onLoadWorkout={handleLoadSavedWorkout}
      />

      <WorkoutPlanDrawer
        visible={tracking.workoutPlanVisible}
        onClose={() => { tracking.setWorkoutPlanVisible(false); setEditingPlan(undefined); }}
        editPlan={editingPlan}
      />

      <PlanTypeChooserSheet
        visible={tracking.planChooserVisible}
        onClose={() => tracking.setPlanChooserVisible(false)}
        onSelectWorkout={() => {
          tracking.setPlanChooserVisible(false);
          setTimeout(() => tracking.setWorkoutPlanVisible(true), 250);
        }}
        onSelectRun={() => {
          tracking.setPlanChooserVisible(false);
          setTimeout(() => setRunPlanBuilderVisible(true), 250);
        }}
      />

      <RunPlanBuilderDrawer
        visible={runPlanBuilderVisible}
        onClose={() => setRunPlanBuilderVisible(false)}
      />

      <ExerciseCatalogDrawer
        visible={tracking.exerciseCatalogVisible}
        onClose={() => tracking.setExerciseCatalogVisible(false)}
        onBack={() => tracking.setExerciseCatalogVisible(false)}
      />

      <ActivePlanDrawer
        visible={tracking.activePlanVisible}
        initialTab={activePlanInitialTab}
        onClose={() => { tracking.setActivePlanVisible(false); setActivePlanInitialTab(undefined); }}
        onStartNewPlan={() => tracking.setPlanChooserVisible(true)}
        onEditPlan={() => {
          setEditingPlan(ctx.activePlan ?? undefined);
          tracking.setWorkoutPlanVisible(true);
        }}
      />

      <RunActivePlanDrawer
        visible={runActivePlanVisible}
        onClose={() => setRunActivePlanVisible(false)}
        onSelectDay={handlePreviewRunPlanDay}
      />

      <HelpFaqDrawer
        visible={helpFaqVisible}
        onClose={() => setHelpFaqVisible(false)}
        onBack={() => setHelpFaqVisible(false)}
      />

      <WorkoutPreviewModal
        visible={previewVisible}
        onClose={() => setPreviewVisible(false)}
        onGoToWorkout={() => router.push('/train?mode=workout')}
      />

      <PlanWorkoutSheet
        visible={planSheetVisible}
        targetDate={planSheetDate}
        onClose={() => {
          setPlanSheetVisible(false);
          setPlanSheetDate(null);
        }}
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

      <DayLogsSheet
        visible={dayLogsVisible}
        onClose={() => setDayLogsVisible(false)}
        dateStr={dayLogsDate ?? ''}
        events={dayLogsEvents}
        onSelectEvent={handleSelectDayEvent}
      />

      <RunLogDrawer
        visible={runLogVisible}
        onClose={() => {
          setRunLogVisible(false);
          setSelectedRunId(null);
        }}
        runId={selectedRunId}
      />

      {/* Pro style onboarding modal */}
      <Modal
        visible={proStyleModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.proModalOverlay}>
          <View style={[styles.proModalCard, { backgroundColor: isDark ? '#1a1a1a' : '#fff' }]}>
            <View style={styles.proModalIconWrap}>
              <PlatformIcon name="crown" size={28} color={PRO_GOLD} />
            </View>
            <View style={styles.proModalTitleRow}>
              <Text style={[styles.proModalTitle, { color: colors.text }]}>Pro Training Style</Text>
            </View>
            <Text style={[styles.proModalBody, { color: colors.textSecondary }]}>
              You selected{' '}
              <Text style={{ color: accent, fontFamily: 'Outfit_800ExtraBold' }}>{ctx.workoutStyle}</Text>
              {' '}— a Zeal Pro training style.{'\n\n'}
              Start a free trial to train in this style. If you close without upgrading, we'll automatically switch you to{' '}
              <Text style={{ color: colors.text, ...FONT.bold }}>Strength</Text>.
            </Text>
            <TouchableOpacity
              style={styles.proModalTrialBtn}
              onPress={() => { setProStyleModalVisible(false); openPaywall(); }}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#ff8c35', '#f87116', '#d96010']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.proModalTrialGradient}
              >
                <Text style={styles.proModalTrialText}>Start Free Trial</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleProStyleDismiss} activeOpacity={0.7} style={styles.proModalDismiss}>
              <Text style={[styles.proModalDismissText, { color: colors.textMuted }]}>Switch me to Strength</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
    </NativeHeaderScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  challenges: {
    gap: card.titleGap,
  },
  genProgressBanner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 0.5,
  },
  genProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  genProgressText: {
    fontSize: 12,
    ...FONT.medium,
  },
  genProgressTrack: {
    height: 3,
    borderRadius: 1.5,
    overflow: 'hidden',
  },
  genProgressFill: {
    height: '100%',
    borderRadius: 1.5,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    gap: 14,
    flexGrow: 1,
  },
  bibleContainer: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  bibleText: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: 18,
  },
  day1Card: {
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
    gap: 16,
    overflow: 'hidden',
  },
  addPlanTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  addPlanIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlanText: {
    flex: 1,
    fontSize: 15,
    ...FONT.semibold,
    letterSpacing: -0.1,
  },
  day1Top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  day1Heading: {
    fontSize: 28,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  day1Sub: {
    fontSize: 13,
    ...FONT.regular,
    letterSpacing: 0.1,
    marginTop: 2,
  },
  streakRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  streakDayCol: {
    alignItems: 'center',
    gap: 5,
  },
  streakCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayLabel: {
    fontSize: 10,
    ...FONT.regular,
    letterSpacing: 0.2,
  },
  day1Cta: {
    fontSize: 12,
    ...FONT.semibold,
    letterSpacing: 0.2,
    marginTop: -4,
  },
  bibleRef: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  bottomSpacer: {
    height: 130,
  },
  miniCardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniCard: {
    flex: 1,
    borderRadius: 26,
    paddingHorizontal: 16,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 6,
  },
  miniLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  miniValue: {
    fontSize: 22,
    ...FONT.bold,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  todayCardsSection: {
    gap: 8,
  },
  todayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 26,
    padding: 14,
    overflow: 'hidden',
  },
  todayCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  todayCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCardText: {
    flex: 1,
    gap: 2,
  },
  todayCardTitle: {
    fontSize: 15,
    ...FONT.semibold,
    letterSpacing: -0.2,
  },
  todayCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  todayCardSub: {
    fontSize: 12,
    fontWeight: '500' as const,
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  drawerSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: 44,
  },
  drawerHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  drawerClose: {
    position: 'absolute',
    top: 22,
    right: 22,
    zIndex: 10,
  },
  drawerContent: {
    gap: 16,
  },
  drawerTitle: {
    fontSize: 22,
    ...FONT.bold,
    letterSpacing: -0.5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  durationChip: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  durationChipText: {
    fontSize: 15,
    ...FONT.semibold,
  },
  styleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  styleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  styleChipDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  styleChipText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  splitChip: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  splitChipText: {
    fontSize: 14,
    ...FONT.semibold,
  },
  drawerNextBtn: {
    backgroundColor: '#f87116',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  drawerNextBtnText: {
    color: '#fff',
    fontSize: 16,
    ...FONT.bold,
  },
  letsGoBtn: {
    backgroundColor: '#f87116',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  letsGoBtnText: {
    color: '#fff',
    fontSize: 16,
    ...FONT.bold,
  },
  proModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  proModalCard: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 28,
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 12,
  },
  proModalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${PRO_GOLD}18`,
    borderWidth: 1,
    borderColor: `${PRO_GOLD}40`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proModalTitleRow: {
    alignItems: 'center',
  },
  proModalTitle: {
    fontSize: 20,
    ...FONT.bold,
    textAlign: 'center',
  },
  proModalBody: {
    fontSize: 14,
    ...FONT.regular,
    textAlign: 'center',
    lineHeight: 22,
  },
  proModalTrialBtn: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 4,
  },
  proModalTrialGradient: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proModalTrialText: {
    fontSize: 16,
    ...FONT.bold,
    color: '#fff',
  },
  proModalDismiss: {
    paddingVertical: 8,
  },
  proModalDismissText: {
    fontSize: 14,
    ...FONT.medium,
  },
});
