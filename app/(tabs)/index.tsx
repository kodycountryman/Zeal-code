import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import ThemeBackground from '@/components/ThemeBackground';
import MountWhenOpened from '@/components/MountWhenOpened';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Platform } from 'react-native';
import { healthService } from '@/services/healthService';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRunDock } from '@/services/runDock';
import { showPage, showSheet, usePreview, useCommunityPreview } from '@/services/communityPreview';
import { FriendsPreview, ScoreRing, DemoSheet } from '@/components/community/HomePreview';
import { useCommunityEnabled } from '@/services/breakers';
import Button from '@/components/Button';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { usePlanLibraryType, usePlanViewTab } from '@/components/plan/PlanSheets';
import { todaysSplit } from '@/utils/training';
import { toSplitChoice } from '@/services/splitCycle';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useSubscription } from '@/context/SubscriptionContext';
import CalendarCard from '@/components/CalendarCard';
import { useAdventRunWrap } from '@/services/adventRunWrap';
import ChallengesSection from '@/components/medals/MonthlyChallengeCards';
import { CardTitle } from '@/components/ui';
import { card } from '@/theme';
import WorkoutOverviewCard from '@/components/WorkoutOverviewCard';
import TrainingScoreCard, { type TrendOption } from '@/components/TrainingScoreCard';
import { computeTrainingScore } from '@/services/trainingScore';
import TrainingScoreSheet from '@/components/drawers/TrainingScoreSheet';
import StreakBottomSheet from '@/components/StreakBottomSheet';
import HomeSnow from '@/components/advent/HomeSnow';
import Animated, { FadeInUp, runOnJS, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Card, EmptyState } from '@/components/ui';
import LoggedTodayRows from '@/components/LoggedTodayRows';
import { openInsights, openProfile as showProfile, useProfileSheets } from '@/services/profileSheets';
import PostWorkoutSheet from '@/components/drawers/PostWorkoutSheet';
import WorkoutLogDetail from '@/components/WorkoutLogDetail';
import RunActivePlanDrawer from '@/components/drawers/RunActivePlanDrawer';
import WorkoutPreviewModal from '@/components/WorkoutPreviewModal';
import PlanWorkoutSheet from '@/components/PlanWorkoutSheet';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import DayLogsSheet, { type DayEvent } from '@/components/DayLogsSheet';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerKm, paceToSecondsPerMile } from '@/services/runTrackingService';
import type { DayPrescription } from '@/services/planEngine';
import * as Haptics from 'expo-haptics';
import { mockBibleVerse } from '@/mocks/homeData';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PopupCard from '@/components/ui/PopupCard';
import { PRO_GOLD } from '@/services/proGate';
import StartAnotherWorkoutSheet from '@/components/StartAnotherWorkoutSheet';
import { WORKOUT_STYLE_COLORS, SEMANTIC, WHITE, BLACK, BRAND_ORANGE, white, black } from '@/theme/color';
import { HOME_FORCE_MODE } from '@/constants/devFlags';
import { PRO_STYLES_SET } from '@/services/proGate';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { useRun } from '@/context/RunContext';
import SeventyFiveHardBanner from '@/components/SeventyFiveHardBanner';
import { FunHomeHero } from '@/components/fun/FunHomeHero';
import { FunRidges } from '@/components/fun/FunSky';
import { useFunOn } from '@/services/funMode';
import { homeWeeks, minutesByDay } from '@/services/funScenes';
import CoachCard from '@/components/home/CoachCard';
import FinishProfileCard from '@/components/home/FinishProfileCard';
import GoalCard from '@/components/home/GoalCard';
import AllActivityDrawer from '@/components/drawers/AllActivityDrawer';
import MapGlassButton from '@/components/run/MapGlassButton';
import HeaderStats from '@/components/home/HeaderStats';
import HomeTodayCard, { type TodayFull, type TodayLine, type TodayMode, type TodayPart } from '@/components/home/HomeTodayCard';
import { isTrainDay, nextPlannedRun, nextPlannedSession, nextTrainSession } from '@/services/workoutSession';
import { runStaysSmall, sideShown } from '@/services/sides';
import { arrangeToday, offTitle, type RunState } from '@/services/todayLayout';
import { distanceText, runLine, runName } from '@/services/runSuggestion';
import { isWalkRun } from '@/services/runWalk';
import { useRunPick } from '@/services/runPick';
import { useSuggestedRun } from '@/hooks/useSuggestedRun';
import SuggestedRunSheet from '@/components/home/SuggestedRunSheet';
import SidesCard from '@/components/home/SidesCard';
import { styleTint } from '@/theme/packs';
import { swatch } from '@/theme/palette';
import { runLabel } from '@/services/runWorkouts';
import { useStreak } from '@/hooks/useStreak';
import OutdoorWorkoutCard from '@/components/OutdoorWorkoutCard';
import RunOverviewCard from '@/components/run/RunOverviewCard';
import TabHeader from '@/components/TabHeader';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import SeventyFiveHardChecklist from '@/components/SeventyFiveHardChecklist';
import { useTourTarget, useAppTour, useFirstTimeTour } from '@/context/AppTourContext';
import { useIsFocused } from '@react-navigation/native';
import WelcomeSheet from '@/components/tour/WelcomeSheet';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { minutesLabel } from '@/utils/duration';
import { useTodayDuration } from '@/hooks/useTodayDuration';
import { homeWorkoutTitle } from '@/services/workoutTitle';
import { radiusStep, radius } from '@/theme/shape';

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
  const { colors, accent, isDark, look } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const { hasPro, openPaywall, paywallOffer } = useSubscription();
  const trialOffered = paywallOffer.status === 'ready' && paywallOffer.trialDays > 0;
  const seventyFiveHard = useSeventyFiveHard();
  const run = useRun();
  const completedRunDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of run.runHistory) set.add(r.date);
    return set;
  }, [run.runHistory]);
  const router = useRouter();
  const community = useCommunityEnabled();
  const preview = useCommunityPreview();
  const liveRun = useRunDock(s => s.live);
  const focusedSession = community && (tracking.isWorkoutActive || liveRun);
  const browsing = preview && !focusedSession;
  const sheet = usePreview(s => s.sheet);
  const { openProfile } = useLocalSearchParams<{ openProfile?: string }>();
  const showScore = tracking.workoutHistory.length > 0 || (community && run.runHistory.length > 0);
  const lastLift = tracking.workoutHistory[0];
  const goToTrain = useCallback(() => router.navigate('/(tabs)/train' as any), [router]);
  const tourProfileRef = useTourTarget('profile-avatar');
  const homeScrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    if (!preview) usePreview.setState(usePreview.getInitialState());
    else if (!browsing) usePreview.setState({ page: 'today', sheet: null, reactions: {} });
  }, [browsing, preview]);
  const tourScoreRef = useTourTarget('training-score-card', { scroll: homeScrollRef });
  const tourCalendarRef = useTourTarget('home-calendar', { scroll: homeScrollRef });
  const tourTodayRef = useTourTarget('home-today', { scroll: homeScrollRef });
  const homeFocused = useIsFocused();
  const { resetTour, startTour, tourActive } = useAppTour();
  const setActivePlanInitialTab = usePlanViewTab((st) => st.setTab);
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
        : (lm?.split ?? toSplitChoice(effectiveStyle, ctx.trainingSplit))
    );
    const effectiveSplit = todaysSplit(rawSplit, effectiveStyle, ctx.muscleReadiness, tracking.workoutHistory);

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
    tracking.workoutHistory,
    todayPrescription?.style,
    todayPrescription?.session_type,
    todayPrescription?.target_duration,
    hasPro,
  ]);

  const todayDuration = useTodayDuration();
  const unfinished = tracking.isWorkoutActive ? tracking.activeWorkout : null;
  const workoutTitle = homeWorkoutTitle({
    unfinished,
    isRest: !!todayPrescription?.is_rest,
    title: ctx.currentWorkoutTitle,
    planned: todayPlannedWorkout?.split || todayPrescription?.session_type || effectiveWorkout.split,
  });
  const workoutDuration = todayPrescription?.is_rest && !unfinished
    ? todayPrescription.rest_suggestion || 'Recovery'
    : `${todayDuration} min`;

  const numericDuration = parseInt(workoutDuration) || effectiveWorkout.duration || 60;
  // The real count once today's workout is built; until then an estimate from the length.
  const exerciseCount = tracking.currentGeneratedWorkout?.workout.length || Math.round(numericDuration / 8);
  const titleSourceSplit = todayPlannedWorkout?.split ?? todayPrescription?.session_type ?? tracking.currentGeneratedWorkout?.split ?? effectiveWorkout.split;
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
  useEffect(() => {
    if (community && homeFocused && openProfile === '1') {
      router.setParams({ openProfile: undefined });
      showProfile();
    }
  }, [community, homeFocused, openProfile, router]);
  const insightsVisible = useProfileSheets((s) => !!s.open.insights);
  const [allActivityVisible, setAllActivityVisible] = useState(false);
  const [scoreSheetVisible, setScoreSheetVisible] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [runActivePlanVisible, setRunActivePlanVisible] = useState(false);

  const handlePreviewPress = useCallback(() => {
    // Open immediately; modal will show either the populated preview or the generating animation.
    void tracking.ensureTodayWorkoutGenerated();
    setPreviewVisible(true);
  }, [tracking]);

  const [anotherWorkoutVisible, setAnotherWorkoutVisible] = useState(false);

  const cardBorder = isDark ? white(0.06) : black(0.06);

  const miniCardShadow = !isDark ? {
    shadowColor: BLACK,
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
  const openScore = useCallback(() => setScoreSheetVisible(true), []);
  const headerStats = !preview;
  // Fun Mode's Home. 75 Hard keeps its own stack of cards.
  const funHome = useFunOn() && !preview && !focusedSession && !(seventyFiveHard.isActive && !!ctx.activePlan?.is75Hard);
  const funScroll = useSharedValue(0);
  const [pageTop, setPageTop] = useState(0);
  const onFunScroll = useAnimatedScrollHandler((e) => { funScroll.value = e.contentOffset.y; });
  const stats = (
    <HeaderStats
      score={showScore ? liveScore : null}
      streak={streak}
      focused={homeFocused}
      onScore={openScore}
      onStreak={() => setStreakSheetVisible(true)}
      hideStreak={funHome}
    />
  );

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
    setAllActivityVisible(true);
  }, []);

  const completedDates = useMemo(() => {
    const set = new Set<string>();
    for (const log of tracking.workoutHistory) {
      set.add(log.date);
    }
    return set;
  }, [tracking.workoutHistory]);

  // The style of what was logged each day, so the strip draws a dot for workouts that were never planned.
  const completedStyles = useMemo(() => {
    const out: Record<string, string> = {};
    for (const log of tracking.workoutHistory) {
      if (log.workoutStyle && !out[log.date]) out[log.date] = log.workoutStyle;
    }
    return out;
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

  const trainedMinutes = useMemo(() => (funHome ? minutesByDay([
    ...tracking.workoutHistory.map((l) => ({ date: l.date, minutes: l.duration ?? 0 })),
    ...run.runHistory.map((r) => ({ date: r.date, minutes: r.durationSeconds / 60 })),
  ]) : {}), [funHome, tracking.workoutHistory, run.runHistory]);
  const funWeeks = useMemo(() => (funHome
    ? homeWeeks(todayDateStr, trainedMinutes, new Set([...allPlannedWorkouts.map((p) => p.date), ...plannedRunDates]))
    : []), [funHome, todayDateStr, trainedMinutes, allPlannedWorkouts, plannedRunDates]);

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
          const durationMin = minutesLabel(log.duration ?? 0);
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
      router.push('/run');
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



  // ── Home's one main card: the workout and the run, in the order and size today calls for ──────────
  const units = run.preferences.units;
  const side = sideShown(ctx.sides);
  const legDay = side === 'both' && /leg|lower|glute/i.test(todayPrescription?.session_type ?? effectiveWorkout.split);
  const suggested = useSuggestedRun(legDay);
  const [suggestionVisible, setSuggestionVisible] = useState(false);
  // A run plan, or a hybrid or race plan that keeps its runs among the workouts.
  const nextPlanRun = useMemo(
    () => (ctx.activeRunPlan ? nextPlannedSession(ctx.runPlanSchedule, todayDateStr) : null) ?? nextPlannedRun(ctx.planSchedule, todayDateStr),
    [ctx.activeRunPlan, ctx.runPlanSchedule, ctx.planSchedule, todayDateStr],
  );
  const hasRunPlan = !!ctx.activeRunPlan || !!nextPlanRun || todayPrescription?.activity_type === 'run';
  const runSmall = runStaysSmall(ctx.sides, run.runHistory.length > 0, hasRunPlan);

  const todayParts = useMemo<TodayPart[]>(() => {
    const forced: TodayMode | null = __DEV__ ? HOME_FORCE_MODE : null;
    const dayName = (date: string, style: 'short' | 'long') => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (date === getLocalDateStr(tomorrow)) return style === 'long' ? 'Tomorrow' : 'tomorrow';
      const dow = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: style });
      return style === 'long' ? dow : `next ${dow}`;
    };

    // ── Lifting ──
    const mode: TodayMode = forced ?? (tracking.isWorkoutActive
      ? 'progress'
      : hasTodayWorkout
        ? 'done'
        : todayPrescription && !isTrainDay(todayPrescription) ? 'rest' : 'ready');
    const planRun = todayPrescription?.activity_type === 'run' ? todayPrescription : null;
    const ownRun = todayRunPrescription && !todayRunPrescription.is_rest && (todayRunPrescription.activity_type === 'run' || todayRunPrescription.activity_type === 'cross_train') ? todayRunPrescription : null;
    const dueRun = ownRun ?? planRun;
    // A workout nobody planned is only on offer, so "Start a workout" can sit under a rest day.
    const liftsToday = mode === 'progress' || mode === 'done' || (mode === 'ready' && !!todayPrescription);
    const eventTitle = !planRun ? todayPrescription?.event_milestone : undefined;
    const styleTintNow = styleTint(look, accent, WORKOUT_STYLE_COLORS[tracking.currentGeneratedWorkout?.style ?? effectiveWorkout.style]);
    const splitOf = (name: string) => name.match(/\(([^)]+)\)/)?.[1] ?? name.trim();
    const nextLift = nextTrainSession(ctx.planSchedule, todayDateStr);
    const lifted = latestTodayLog
      ? { name: latestTodayLog.workoutName, minutes: latestTodayLog.duration, volume: latestTodayLog.totalVolume, prs: latestTodayLog.prsHit }
      : { name: 'Push', minutes: 52, volume: 9400, prs: 1 };
    const goTrain = () => router.push('/train?mode=workout');
    const liftLine: TodayLine = {
      key: 'lift',
      testID: 'home-today-lift-row',
      done: mode === 'done',
      onPress: mode === 'done' ? handleViewTodayLog : goTrain,
      text: mode === 'done' ? `${splitOf(lifted.name)} done, ${minutesLabel(lifted.minutes)}`
        : mode === 'rest' ? ['No lifting today', nextLift ? `${dayName(nextLift.date, 'short')}, ${nextLift.session_type}` : ''].filter(Boolean).join(' · ')
        : todayPrescription ? `${splitOf(workoutTitle)} today, ${workoutDuration}`
        : 'Start a workout',
    };
    const liftFull: TodayFull = {
      key: 'lift',
      testID: 'home-today',
      tint: mode === 'rest' ? swatch.iosGreen : styleTintNow,
      done: mode === 'done',
      clock: mode === 'progress',
      title: mode === 'done' ? `${splitOf(lifted.name)} done`
        : mode === 'rest' ? eventTitle ?? offTitle('lift', !!liveRun || !!todayRunLog || !!dueRun)
        : splitOf(workoutTitle),
      line: mode === 'done'
        ? [minutesLabel(lifted.minutes), lifted.volume > 0 ? `${Math.round(lifted.volume).toLocaleString()} lb` : '', lifted.prs > 0 ? `${lifted.prs} PR${lifted.prs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')
        : mode === 'rest' ? (nextLift ? `${dayName(nextLift.date, 'long')}: ${nextLift.session_type}, ${nextLift.target_duration} min` : undefined)
        : [workoutDuration, exerciseCount ? `${exerciseCount} exercises` : ''].filter(Boolean).join(' · '),
      action: mode === 'ready' ? { label: 'Start Workout', onPress: () => router.push('/train?mode=workout&start=1') }
        : mode === 'progress' ? { label: 'Resume Workout', onPress: goTrain } : undefined,
      onView: mode === 'done' ? handleViewTodayLog : mode === 'rest' ? undefined : handlePreviewPress,
    };

    // ── Running: a plan's run, then a suggested one ──
    const goRun = () => router.push('/run');
    const openSuggestion = () => setSuggestionVisible(true);
    // Suggested only where running is full size: Run and Both.
    const advice = !hasRunPlan && !runSmall && side !== 'lift' ? suggested?.advice ?? null : null;
    const skipped = suggested?.size === 'none';
    let runState: RunState;
    let title = offTitle('run', liftsToday || !!eventTitle);
    let line: string | undefined;
    let text = 'Start a run';
    let onView: (() => void) | undefined;
    let onLine: () => void = goRun;
    let start: () => void = goRun;
    if (liveRun) {
      runState = 'live';
      title = 'Run';
      line = 'In progress';
    } else if (todayRunLog) {
      runState = 'done';
      const walk = isWalkRun(todayRunLog);
      const kind = todayRunLog.runType;
      title = `${walk ? 'Walk' : kind === 'tempo' || kind === 'interval' || kind === 'long_run' ? runLabel(kind) : 'Run'} done`;
      const far = todayRunLog.distanceMeters;
      line = [
        minutesLabel(todayRunLog.durationSeconds / 60),
        far > 0 ? distanceText(far, units) : '',
        far > 0 && !walk ? `${formatPace(units === 'metric' ? paceToSecondsPerKm(todayRunLog.durationSeconds / far) : paceToSecondsPerMile(todayRunLog.durationSeconds / far))} /${units === 'metric' ? 'km' : 'mi'}` : '',
      ].filter(Boolean).join(' · ');
      text = `${title}${far > 0 ? `, ${distanceText(far, units)}` : ''}`;
      onView = onLine = handleRunPlanCardPress;
    } else if (dueRun) {
      runState = 'due';
      // Curated plans name their own sessions ("Tempo run", "Swim", "Long ride").
      const curated = !!dueRun.curated_kind;
      title = dueRun.event_milestone ?? (curated ? dueRun.session_type : runLabel(dueRun.run_type ?? 'easy'));
      line = [
        dueRun.target_duration ? `${dueRun.target_duration} min` : undefined,
        curated ? dueRun.curated_distance_label : dueRun.target_distance_miles ? distanceText(dueRun.target_distance_miles * METERS_PER_MILE, units) : undefined,
      ].filter(Boolean).join(' · ');
      text = `${title} today${dueRun.target_duration ? `, ${dueRun.target_duration} min` : ''}`;
      onView = onLine = () => handlePreviewRunPlanDay(dueRun);
    } else if (hasRunPlan) {
      runState = 'rest';
      line = nextPlanRun ? `${dayName(nextPlanRun.date, 'long')}: ${nextPlanRun.session_type}` : undefined;
      text = ['No run today', nextPlanRun ? `${dayName(nextPlanRun.date, 'short')}, ${nextPlanRun.session_type}` : ''].filter(Boolean).join(' · ');
      onLine = ctx.activeRunPlan ? () => setRunActivePlanVisible(true) : () => tracking.setActivePlanVisible(true);
    } else if (advice && (advice.rest || skipped)) {
      runState = 'rest';
      const next = advice.rest ? advice.next : advice.run;
      if (skipped) title = offTitle('run', true);
      line = `Tomorrow: ${runName(next, units)}`;
      text = `No run today · tomorrow, ${next.title}`;
      // Turned down on the sheet: the same sheet brings it back.
      if (!advice.rest) onView = openSuggestion;
      onLine = advice.rest ? goRun : openSuggestion;
    } else if (advice && !advice.rest) {
      runState = 'due';
      const pick = advice.run;
      title = pick.title;
      line = runLine(pick, units);
      onView = openSuggestion;
      start = () => { useRunPick.getState().arm(pick); goRun(); };
    } else if (side === 'run') {
      // Their health notes rule running out, so nothing is suggested. The way in stays.
      runState = 'due';
      title = 'Free Run';
      line = 'As far as feels right';
    } else {
      runState = 'none';
    }

    const parts = arrangeToday({ side, lift: mode === 'rest' && eventTitle ? 'event' : mode, run: runState });
    return parts.map((b): TodayPart => {
      if (b.what === 'rest') {
        const tomorrow = [
          nextLift && dayName(nextLift.date, 'short') === 'tomorrow' ? nextLift.session_type : '',
          advice ? (advice.rest ? advice.next.title : advice.run.title) : nextPlanRun && dayName(nextPlanRun.date, 'short') === 'tomorrow' ? nextPlanRun.session_type : '',
        ].filter(Boolean).join(' and ');
        return { full: { key: 'rest', testID: 'home-today', tint: swatch.iosGreen, title: 'Rest day', line: tomorrow ? `Tomorrow: ${tomorrow}` : liftFull.line ?? line, onView: skipped ? onView : undefined } };
      }
      if (b.what === 'lift') return b.full ? { full: liftFull } : { small: liftLine };
      if (!b.full) return { small: { key: 'run', testID: 'home-today-run-row', done: runState === 'done', text, onPress: onLine } };
      return {
        full: {
          key: 'run',
          testID: 'home-today-run',
          tint: runState === 'rest' ? swatch.iosGreen : SEMANTIC.info,
          done: runState === 'done',
          title,
          line,
          onView,
          action: runState === 'due' ? { label: 'Go to Run', onPress: start } : runState === 'live' ? { label: 'Back to Run', onPress: goRun } : undefined,
        },
      };
    });
  }, [
    tracking.isWorkoutActive, tracking.currentGeneratedWorkout?.style, hasTodayWorkout, todayPrescription, effectiveWorkout.style, look, accent,
    workoutTitle, workoutDuration, exerciseCount, latestTodayLog, ctx.planSchedule, ctx.activeRunPlan, todayDateStr, todayRunLog, liveRun, side,
    todayRunPrescription, units, hasRunPlan, nextPlanRun, runSmall, suggested, router,
    handleRunPlanCardPress, handlePreviewRunPlanDay, handleViewTodayLog, handlePreviewPress, tracking.setActivePlanVisible,
  ]);


  // Phase 42: the welcome sheet once, then the Home tour the first time Home shows.
  useFirstTimeTour('home', homeFocused && !insightsVisible, 1000);

  const journalShortcut = community ? (
    <Button variant="secondary" label="Private journal" icon="book-open" fullWidth
      testID="open-private-journal" onPress={() => { if (preview) showPage('journal'); router.navigate('/community' as any); }} />
  ) : null;

  const edgeToTrain = Gesture.Pan()
    .enabled(!funHome && (!liveRun || tracking.isWorkoutActive)) // Fun Mode swipes anywhere (useTabSwipe). No slipping off a live run: Train's tab is hidden too.
    .activeOffsetX([-12, 12])
    .failOffsetY([-24, 24])
    .onEnd((e) => { if (e.translationX < -40) runOnJS(goToTrain)(); });

  return (
    <NativeHeaderScreen inline={preview || focusedSession}
      title={firstName || 'Home'}
      leftTitle={firstName || 'Home'}
      onAvatarPress={showProfile}
      right={headerStats ? <View ref={tourScoreRef} collapsable={false}>{stats}</View> : undefined}
      transparentBar={funHome}
      noBackdrop={funHome}
    >
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ThemeBackground />
      {funHome ? <FunRidges scroll={funScroll} playing={homeFocused} weeks={funWeeks} todayDone={todayDateStr in trainedMinutes} /> : null}
      <HomeSnow />

      <SafeAreaView edges={['top']} style={{ backgroundColor: 'transparent' }}>
        {focusedSession ? <Text style={{ color: colors.text, padding: 16, fontSize: TYPE_SIZE.title3, fontFamily: 'Outfit_700Bold' }}>Today</Text> : <TabHeader
          rightSlot={browsing ? <TouchableOpacity accessibilityLabel="Activity" accessibilityRole="button" hitSlop={10} onPress={() => showSheet('activity')}><PlatformIcon name="bell" size={22} color={colors.text} /></TouchableOpacity> : headerStats ? <View ref={tourScoreRef} collapsable={false}>{stats}</View> : undefined}
          ref={tourProfileRef as any}
          title={firstName || 'Home'}
          onAvatarPress={showProfile}
          avatarTestID="profile-avatar"
        />}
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

      <Animated.ScrollView
        onLayout={(e) => setPageTop(e.nativeEvent.layout.y)}
        ref={homeScrollRef as any}
        contentContainerStyle={styles.scrollContent}
        onScroll={onFunScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        testID="home-scroll"
      >
        {/* ─── 75 Hard card stack ─────────────────────────────────────── */}
        {seventyFiveHard.isActive && !!ctx.activePlan?.is75Hard ? (<>
          <Animated.View key="75h-calendar" entering={cardAnims.d90}>
            <CalendarCard
              streak={streak}
              onStreakPress={() => setStreakSheetVisible(true)}
              hideStreak={headerStats && !focusedSession}
              onCalendarPress={handleCalendarPress}
              onDayPress={handleDayPress}
              completedDates={completedDates}
              completedStyles={completedStyles}
              plannedWorkouts={allPlannedWorkouts}
              completedRunDates={completedRunDates}
              plannedRunDates={plannedRunDates}
              variant={isDark ? 'glass' : 'solid'}
            />
          </Animated.View>

          <FinishProfileCard variant={isDark ? 'glass' : 'solid'} />
          <GoalCard />

          <Animated.View key="75h-banner" entering={cardAnims.d150}>
            <SeventyFiveHardBanner
              onPress={() => { setActivePlanInitialTab(2); tracking.setActivePlanVisible(true); }}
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
              />
            </Animated.View>
          )}
          <LoggedTodayRows />

          {/* Workout 2 — Outdoor workout */}
          <Animated.View key="75h-outdoor" entering={cardAnims.d270}>
            <OutdoorWorkoutCard />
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
            <SeventyFiveHardChecklist />
          </Animated.View>

          <Animated.View entering={cardAnims.d390}>
            {showScore ? (
              <TrainingScoreCard
                compact={community}
                score={liveScore}
                tier={tier}
                readiness={readiness}
                targetDone={liveDailyTarget}
                targetTotal={12}
                calories={healthCalories}
                steps={healthSteps}
                heartRate={healthHeartRate}
                weeklyHoursMin={tracking.weeklyHoursMin}
                lastWorkout={lastLift ? { split: lastLift.split, duration: lastLift.duration } : null}
                onPress={openInsights}
                onInfoPress={() => setScoreSheetVisible(true)}
                trendOptions={trendOptions}
                variant={isDark ? 'glass' : 'solid'}
              />
            ) : (
              <Card onPress={openInsights}>
                <EmptyState icon="bar-chart-3" title="No insights yet" message="Log a workout to see your training score, analytics, and more." />
              </Card>
            )}
          </Animated.View>

          {browsing && <FriendsPreview />}
          {!focusedSession && journalShortcut}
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
          {/* Fun Mode's hero holds a glass button, which comes out with no glass inside a fading parent. */}
          <Animated.View key={funHome ? 'fun' : 'cards'} entering={funHome ? undefined : cardAnims.d90}>
            <View ref={tourCalendarRef} collapsable={false}>
            {funHome ? (
              <FunHomeHero page={pageTop} today={todayDateStr} streak={streak} trained={trainedMinutes} onStreak={() => setStreakSheetVisible(true)} onCalendar={handleCalendarPress} onDay={handleDayPress} />
            ) : <CalendarCard
              streak={streak}
              onStreakPress={() => setStreakSheetVisible(true)}
              hideStreak={headerStats && !focusedSession}
              onCalendarPress={handleCalendarPress}
              onDayPress={handleDayPress}
              completedDates={completedDates}
              completedStyles={completedStyles}
              plannedWorkouts={allPlannedWorkouts}
              completedRunDates={completedRunDates}
              plannedRunDates={plannedRunDates}
              variant={isDark ? 'glass' : 'solid'}
            />}
            </View>
          </Animated.View>

          <FinishProfileCard variant={isDark ? 'glass' : 'solid'} />
          <SidesCard />
          <GoalCard />

          <CoachCard gap={styles.scrollContent.gap} />

          {/* No fade-in: a glass button drawn inside a fading parent comes out with no glass. */}
          <View>
            <View ref={tourTodayRef} collapsable={false}>
            <HomeTodayCard
              bare={funHome}
              scoreSlot={browsing ? <View ref={tourScoreRef} collapsable={false}><ScoreRing score={liveScore} open={openScore} /></View> : undefined}
              parts={todayParts}
            />
            </View>
          </View>
          <LoggedTodayRows />


          {browsing && <FriendsPreview />}
          {!focusedSession && journalShortcut}
          <ChallengesSection kinds={side === 'run' ? ['run'] : side === 'lift' ? ['workout'] : ['run', 'workout']} />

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
      </Animated.ScrollView>
      {homeFocused && browsing && sheet && <DemoSheet key={sheet} />}

      <MountWhenOpened open={anotherWorkoutVisible}>
        <StartAnotherWorkoutSheet
          visible={anotherWorkoutVisible}
          onClose={() => setAnotherWorkoutVisible(false)}
          onComplete={() => router.push('/train?mode=workout')}
        />
      </MountWhenOpened>

      <MountWhenOpened open={streakSheetVisible}>
        <StreakBottomSheet
          visible={streakSheetVisible}
          streak={streak}
          onClose={() => setStreakSheetVisible(false)}
        />
      </MountWhenOpened>

      <MountWhenOpened open={allActivityVisible}>
        <AllActivityDrawer visible={allActivityVisible} onClose={() => setAllActivityVisible(false)} initialTab="calendar" />
      </MountWhenOpened>
      <WorkoutLogDetail />
      <PostWorkoutSheet />
      <MountWhenOpened open={scoreSheetVisible}>
        <TrainingScoreSheet visible={scoreSheetVisible} onClose={() => setScoreSheetVisible(false)} result={scoreResult} />
      </MountWhenOpened>

      <WelcomeSheet ready={homeFocused && !insightsVisible} />
      <MountWhenOpened open={runActivePlanVisible}>
        <RunActivePlanDrawer
          visible={runActivePlanVisible}
          onClose={() => setRunActivePlanVisible(false)}
          onSelectDay={handlePreviewRunPlanDay}
        />
      </MountWhenOpened>

      <MountWhenOpened open={suggestionVisible}>
        <SuggestedRunSheet
          visible={suggestionVisible}
          onClose={() => setSuggestionVisible(false)}
          legDay={legDay}
          onGo={(pick) => { setSuggestionVisible(false); useRunPick.getState().arm(pick); router.push('/run'); }}
          onStartPlan={() => { setSuggestionVisible(false); usePlanLibraryType.getState().setType('running'); setTimeout(() => tracking.setPlanChooserVisible(true), 350); }}
        />
      </MountWhenOpened>

      <MountWhenOpened open={previewVisible}>
        <WorkoutPreviewModal
          visible={previewVisible}
          onClose={() => setPreviewVisible(false)}
          onGoToWorkout={() => router.push(tracking.isWorkoutActive ? '/train?mode=workout' : '/train?mode=workout&start=1')}
        />
      </MountWhenOpened>

      <MountWhenOpened open={planSheetVisible}>
        <PlanWorkoutSheet
          visible={planSheetVisible}
          targetDate={planSheetDate}
          onClose={() => {
            setPlanSheetVisible(false);
            setPlanSheetDate(null);
          }}
        />
      </MountWhenOpened>

      <MountWhenOpened open={planDayPreviewVisible}>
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
      </MountWhenOpened>

      <MountWhenOpened open={dayLogsVisible}>
        <DayLogsSheet
          visible={dayLogsVisible}
          onClose={() => setDayLogsVisible(false)}
          dateStr={dayLogsDate ?? ''}
          events={dayLogsEvents}
          onSelectEvent={handleSelectDayEvent}
        />
      </MountWhenOpened>

      <MountWhenOpened open={runLogVisible}>
        <RunLogDrawer
          visible={runLogVisible}
          onClose={() => {
            setRunLogVisible(false);
            setSelectedRunId(null);
          }}
          runId={selectedRunId}
        />
      </MountWhenOpened>

      {/* Pro style intro, once, for a Pro style picked during onboarding */}
      <PopupCard
        visible={proStyleModalVisible}
        onClose={handleProStyleDismiss}
        dismissOnBackdrop={false}
        art={<PlatformIcon name="crown" size={48} color={PRO_GOLD} />}
        title="Pro Training Style"
        message={
          <>
            You selected <Text style={{ color: accent, ...FONT.bold }}>{ctx.workoutStyle}</Text>, a Zeal Pro training style.
            {'\n\n'}{trialOffered ? 'Start a free trial to train in it.' : 'Zeal Pro unlocks it.'} If you close without upgrading, we&apos;ll switch you to{' '}
            <Text style={{ color: colors.text, ...FONT.bold }}>Strength</Text>.
          </>
        }
        actions={[{ label: trialOffered ? 'Start Free Trial' : 'See Zeal Pro', onPress: () => { setProStyleModalVisible(false); openPaywall({ page: 'week', detail: ctx.workoutStyle }); } }]}
        link={{ label: 'Switch me to Strength', onPress: handleProStyleDismiss }}
      />

      {/* Edge swipe: drag in from the right edge to jump to the Workout tab (like Run and Workout). */}
      <GestureDetector gesture={edgeToTrain}>
        <View style={styles.edgeRight} />
      </GestureDetector>
    </View>
    </NativeHeaderScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  edgeRight: { position: 'absolute', top: 120, bottom: 0, right: 0, width: 22, zIndex: 5 },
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
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
  },
  genProgressTrack: {
    height: 3,
    borderRadius: radiusStep.r1_5,
    overflow: 'hidden',
  },
  genProgressFill: {
    height: '100%',
    borderRadius: radiusStep.r1_5,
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
    fontSize: TYPE_SIZE.mini,
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: 18,
  },
  day1Card: {
    borderRadius: radiusStep.r26,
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
    borderRadius: radiusStep.r18,
    borderWidth: 1,
  },
  addPlanIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radiusStep.r18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlanText: {
    flex: 1,
    fontSize: TYPE_SIZE.subhead,
    ...FONT.semibold,
    letterSpacing: -0.1,
  },
  day1Top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  day1Heading: {
    fontSize: TYPE_SIZE.stat,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  day1Sub: {
    fontSize: TYPE_SIZE.footnote,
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
    borderRadius: radiusStep.r16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayLabel: {
    fontSize: TYPE_SIZE.micro,
    ...FONT.regular,
    letterSpacing: 0.2,
  },
  day1Cta: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.semibold,
    letterSpacing: 0.2,
    marginTop: -4,
  },
  bibleRef: {
    fontSize: TYPE_SIZE.mini,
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
    borderRadius: radiusStep.r26,
    paddingHorizontal: 16,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 6,
  },
  miniLabel: {
    fontSize: TYPE_SIZE.micro,
    fontWeight: '600',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  miniValue: {
    fontSize: TYPE_SIZE.title,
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
    borderRadius: radiusStep.r26,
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
    borderRadius: radius.sub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCardText: {
    flex: 1,
    gap: 2,
  },
  todayCardTitle: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.semibold,
    letterSpacing: -0.2,
  },
  todayCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  todayCardSub: {
    fontSize: TYPE_SIZE.caption,
    fontWeight: '500' as const,
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: black(0.65),
    justifyContent: 'flex-end',
  },
  drawerSheet: {
    borderTopLeftRadius: radiusStep.r26,
    borderTopRightRadius: radiusStep.r26,
    padding: 22,
    paddingBottom: 44,
  },
  drawerHandle: {
    width: 36,
    height: 4,
    borderRadius: radiusStep.r2,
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
    fontSize: TYPE_SIZE.title,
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
    borderRadius: radius.sub,
    paddingHorizontal: 18,
    paddingVertical: 14,
    alignItems: 'center',
  },
  durationChipText: {
    fontSize: TYPE_SIZE.subhead,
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
    borderRadius: radius.sub,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  styleChipDot: {
    width: 10,
    height: 10,
    borderRadius: radiusStep.r5,
  },
  styleChipText: {
    fontSize: TYPE_SIZE.small,
    ...FONT.semibold,
  },
  splitChip: {
    borderWidth: 1.5,
    borderRadius: radius.sub,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  splitChipText: {
    fontSize: TYPE_SIZE.small,
    ...FONT.semibold,
  },
  drawerNextBtn: {
    backgroundColor: BRAND_ORANGE,
    borderRadius: radiusStep.r14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  drawerNextBtnText: {
    color: WHITE,
    fontSize: TYPE_SIZE.callout,
    ...FONT.bold,
  },
  letsGoBtn: {
    backgroundColor: BRAND_ORANGE,
    borderRadius: radiusStep.r14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  letsGoBtnText: {
    color: WHITE,
    fontSize: TYPE_SIZE.callout,
    ...FONT.bold,
  },
});
