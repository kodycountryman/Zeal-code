import createContextHook from '@nkzw/create-context-hook';
import { UNANSWERED_BODY } from '@/constants/profileDefaults';
import { resolveAvatarUri } from '@/services/avatarPhoto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Appearance, AppState, useColorScheme } from 'react-native';
import { healthService } from '@/services/healthService';
import type { PlanTrip } from '@/services/planTrip';
import type { WorkoutExercise, GenerateWorkoutParams } from '@/services/workoutEngine';
import { Colors, WORKOUT_STYLE_COLORS } from '@/theme/color';
import { findPack, resolveColors, resolveLook } from '@/theme/packs';
import { FUN_PACK } from '@/theme/fun';
import { useFunOn } from '@/services/funMode';
import { useGlassDrawers } from '@/services/glassDrawers';
import type { GeneratedPlanSchedule, DayPrescription, WeekSchedule } from '@/services/planEngine';
import { generateWorkoutAsync } from '@/services/aiWorkoutGenerator';
import { generateCoreFinisherFromEngine } from '@/services/workoutEngine';
import type { PlanGoal } from '@/services/planConstants';
import { ALL_EQUIPMENT_IDS } from '@/mocks/equipmentData';
import { upgradeEquipment } from '@/services/equipment';
import { ownGyms } from '@/services/gyms';
import { NO_SIDES, pickAfterPlan, readSides, type SidesProfile } from '@/services/sides';
import { toast } from '@/services/toast';
import { scheduleDailyReminder } from '@/services/notificationService';
import { registerExercisePrefs, withoutOldDefaultDislikes, type ExercisePreference, type ExercisePrefs } from '@/services/exercisePrefs';
import { type FitnessLevel } from '@/constants/fitnessLevel';
import { DEFAULT_SPLIT, isOneDayPick } from '@/services/splitCycle';
import { localToday, useToday } from '@/hooks/useToday';
import { supabase, updateProfile } from '@/services/supabase';
import * as CloudSync from '@/services/cloudSync';
import { hydrateFromCloud, clearFirstSyncFlag } from '@/services/cloudSyncOrchestrator';

/** System, Dark, Light, or the id of a theme pack (theme/packs.ts). */
export type BaseTheme = 'system' | 'dark' | 'light';
export type AppTheme = BaseTheme | (string & {});
const BASE_THEMES: readonly string[] = ['system', 'dark', 'light'];
const isKnownTheme = (t: string) => BASE_THEMES.includes(t) || !!findPack(t);
export type Sex = 'male' | 'female' | 'prefer_not';
export type { FitnessLevel };
export type SpecialLifeCase =
  | 'none'
  | 'pregnant'
  | 'postpartum'
  | 'injury'
  | 'disability'
  | 'chronic_pain';
export type ActivityLevel = 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active';
export type MuscleStatus = 'recovering' | 'building' | 'ready';

export interface MuscleReadinessItem {
  name: string;
  status: MuscleStatus;
  value: number;
  lastWorked: string;
}

export interface SavedGym {
  id: string;
  name: string;
  equipment: Record<string, number>;
}

export interface PlannedWorkout {
  id: string;
  date: string;
  style: string;
  split: string;
  muscles: string[];
  duration: number;
  createdAt: string;
  exercises?: WorkoutExercise[];
}

export interface WorkoutOverride {
  style: string;
  split: string;
  duration: number;
  rest: number;
  muscles: string[];
  setDate: string;
}

export interface SavedWorkout {
  id: string;
  name: string;
  exercises: { exerciseId: string; name: string; sets?: number; reps?: string }[];
  defaultFocus: string;
  createdAt: string;
  lastUsed: string;
}

export interface WorkoutPlan {
  id: string;
  name: string;
  goal: string;
  goalId: PlanGoal;
  style: string;
  event: string[];
  daysPerWeek: number;
  sessionDuration: number;
  trainingSplit: string;
  experienceLevel: string;
  planLength: number;
  startDate: string;
  endDate: string;
  createdAt: string;
  active: boolean;
  schedule?: GeneratedPlanSchedule;
  missedDays?: string[];
  completedDays?: string[];
  equipment?: Record<string, number>;
  pausedAt?: string;  // ISO date when plan was paused; undefined = active
  is75Hard?: boolean; // true when this plan backs a 75 Hard challenge
  mode?: 'strength' | 'run' | 'hybrid'; // plan type — defaults to 'strength' when absent
  /** For run plans: optional target race finish time (seconds). */
  targetRaceTimeSeconds?: number;
  /** For run plans: target pace used to calibrate prescriptions (sec/mile). */
  targetPaceSecPerMile?: number;
  /** A recent run or race, used for training paces. */
  recentRun?: { miles: number; seconds: number };
  /** The event's date, when the plan was built to end on it. */
  raceDate?: string;
  // ── Hybrid-only fields ──────────────────────────────────────────────
  /** For hybrid plans: which run goal drives the run side. */
  runGoalId?: PlanGoal;
  /** For hybrid plans: strength style label (e.g., 'Strength', 'Bodybuilding'). */
  strengthStyle?: string;
  /** For hybrid plans: strength split name (e.g., 'Push / Pull / Legs'). */
  strengthSplit?: string;
  /** For hybrid plans: how many strength days per week. */
  strengthDays?: number;
  /** For hybrid plans: how many run days per week. */
  runDays?: number;
  /** Set when the plan came from the curated library (services/planLibrary): its days are fixed, so it is never regenerated. */
  curatedPlanId?: string;
  /** The day the last Coach suggestion was answered (services/planCoach). Days missed before it are dealt with. */
  coachAnsweredOn?: string;
  /** "I'm traveling": the days away, their equipment and what moved (services/planTrip). */
  trip?: PlanTrip;
  /** The day the last new-paces card was answered (services/paceCheck). */
  pacesAnsweredOn?: string;
  /** Pace changes accepted so far, multiplied together, so rebuilding the plan keeps them. */
  paceScale?: number;
  /** Changes accepted from the Coach, for the Sunday recap. */
  coachLog?: { date: string; title: string }[];
  /** Set when the Coach (or its undo) changes today's session, so today's workout is built again. */
  todayChangedAt?: number;
}

export interface PlanGenerationProgress {
  planId: string;
  current: number;
  total: number;
  phase: 'week1' | 'background' | 'done' | 'error';
}

export type { ExercisePreference };

export interface LastModifyState {
  style: string;
  /** Missing once its day has passed: a day of the split is only picked for today. */
  split?: string;
  duration: number;
  rest: number;
  muscles: string[];
  gymPreset: 'commercial' | string | null;
  setDate?: string;  // YYYY-MM-DD — stamped automatically by saveLastModifyState, controls day-boundary clearing
}

const STORAGE_KEY = '@zeal_app_state_v4';
/** Set once the Home question about their goal has been answered or closed. */
export const GOAL_ASKED_KEY = '@zeal_goal_asked_v1';
const OVERRIDE_STORAGE_KEY = '@zeal_workout_override';
const SAVED_WORKOUTS_KEY = '@zeal_saved_workouts_v1';
const EXERCISE_PREFS_KEY = '@zeal_exercise_prefs_v3';
/** Set once the old switched-off-by-default moves have gone back to Normal: on this phone, and per cloud account. */
const PREFS_CLEANED_KEY = '@zeal_exercise_prefs_defaults_cleared';
const WORKOUT_PLAN_KEY = '@zeal_workout_plan_v2';
const PLAN_SCHEDULE_KEY = '@zeal_plan_schedule_v1';
// Phase 5b: dedicated slots for the running plan so it can coexist with a workout plan.
const RUN_PLAN_KEY = '@zeal_run_plan_v1';
const RUN_PLAN_SCHEDULE_KEY = '@zeal_run_plan_schedule_v1';
/** One-shot migration flag: split a single legacy activePlan into workout/run slots. */
const PLAN_SPLIT_MIGRATION_KEY = '@zeal_plan_split_migration_v1';
const ONBOARDING_KEY = '@zeal_onboarding_v1';
const NOTIF_PREFS_KEY = '@zeal_notif_prefs_v1';
const LAST_MODIFY_KEY = '@zeal_last_modify_v1';
const PLANNED_WORKOUTS_KEY = '@zeal_planned_workouts_v1';
const IS_LOGGED_IN_KEY = '@zeal_is_logged_in_v1';
// Guest mode: the user skipped sign-in. Everything stays on this device until they link an account.
const IS_GUEST_KEY = '@zeal_is_guest_v1';
/** Same key as WorkoutTrackingContext — today’s generated workout + creative title. */
const DAILY_GENERATED_SNAPSHOT_KEY = '@zeal_daily_generated_workout_v1';

export interface NotifPrefs {
  dailyEnabled: boolean;
  dailyHour: number;
  dailyMinute: number;
  streakEnabled: boolean;
  streakHour: number;
  streakMinute: number;
  weeklySummaryEnabled: boolean;
  zealTipsEnabled: boolean;
}

const DEFAULT_LIKED_EXERCISE_IDS: string[] = [
  // Chest
  'barbell_bench_press', 'incline_barbell_bench', 'decline_barbell_bench',
  'dumbbell_bench_press', 'incline_dumbbell_bench', 'cable_chest_fly',
  'pec_deck_fly', 'dumbbell_chest_fly', 'cable_crossover', 'machine_chest_press', 'dip',
  // Back
  'pull_up', 'lat_pulldown', 'barbell_bent_over_row', 'dumbbell_row',
  'cable_seated_row', 'seated_row_machine', 't_bar_row', 'straight_arm_pulldown',
  'face_pull', 'rear_delt_fly', 'assisted_pull_up', 'back_extension',
  // Shoulders
  'standing_overhead_press', 'seated_dumbbell_shoulder_press', 'arnold_press',
  'machine_shoulder_press', 'dumbbell_lateral_raise', 'cable_lateral_raise',
  'dumbbell_front_raise',
  // Arms
  'barbell_curl', 'dumbbell_curl', 'hammer_curl', 'ez_bar_curl', 'preacher_curl', 'cable_curl',
  'cable_tricep_pushdown', 'skull_crusher', 'overhead_tricep_extension', 'close_grip_bench_press',
  // Legs & Glutes
  'barbell_back_squat', 'goblet_squat', 'front_squat', 'hack_squat', 'leg_press',
  'bulgarian_split_squat', 'conventional_deadlift', 'romanian_deadlift', 'single_leg_rdl',
  'trap_bar_deadlift', 'sumo_deadlift', 'dumbbell_rdl',
  'hip_thrust', 'glute_bridge', 'leg_extension', 'leg_curl',
  'standing_calf_raise', 'seated_calf_raise',
  'reverse_lunge', 'walking_lunge', 'step_up',
  // Core
  'plank', 'hanging_leg_raise', 'ab_wheel_rollout', 'russian_twist',
  // Cardio & Conditioning
  'box_jump', 'kettlebell_swing', 'farmers_carry',
  'treadmill_run', 'rowing_machine_intervals', 'assault_bike_intervals', 'jump_rope_intervals',
  // Bodyweight
  'push_up', 'bodyweight_squat',
];

function buildDefaultExercisePreferences(): ExercisePrefs {
  const prefs: ExercisePrefs = {};
  for (const id of DEFAULT_LIKED_EXERCISE_IDS) prefs[id] = 'liked';
  return prefs;
}

function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Login streak with a grace period: opening the app on a new day adds one.
// Missing a day or two doesn't break it — the streak only resets after
// three consecutive missed days.
function daysBetweenDateStrs(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  if (!ay || !by) return Number.POSITIVE_INFINITY;
  const da = new Date(ay, am - 1, ad).getTime();
  const db = new Date(by, bm - 1, bd).getTime();
  return Math.round((db - da) / 86400000);
}

function rollLoginStreak(savedStreak: number, savedDate: string): { streak: number; date: string } {
  const today = getTodayDateStr();
  if (savedDate === today) return { streak: Math.max(savedStreak, 1), date: today };
  const gap = daysBetweenDateStrs(savedDate, today);
  // gap 1 = opened yesterday; gap 2-3 = missed one or two full days (grace).
  if (gap >= 1 && gap <= 3) return { streak: Math.max(savedStreak, 1) + 1, date: today };
  return { streak: 1, date: today };
}

export function getAgeFromDateOfBirth(dateOfBirth: string): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDelta = today.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

const DEFAULT_MUSCLE_READINESS: MuscleReadinessItem[] = [
  { name: 'Chest', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Back', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Shoulders', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Biceps', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Triceps', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Quads', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Hamstrings', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Glutes', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Core', status: 'ready', value: 100, lastWorked: 'Never' },
  { name: 'Calves', status: 'ready', value: 100, lastWorked: 'Never' },
];

export const [AppProvider, useAppContext] = createContextHook(() => {
  const systemScheme = useColorScheme();

  const [userName, setUserName] = useState<string>('');
  const [userPhotoUri, setUserPhotoUri] = useState<string | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState<string>('');

  const [heightFt, setHeightFt] = useState<number>(5);
  const [heightIn, setHeightIn] = useState<number>(10);
  const [weight, setWeight] = useState<number>(UNANSWERED_BODY.weight);
  const [sex, setSex] = useState<Sex>(UNANSWERED_BODY.sex);
  const [bodyFat, setBodyFat] = useState<number>(0);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>('beginner');
  const [trainingGoals, setTrainingGoals] = useState<string[]>(['Build Muscle']);
  /** The goal that shapes lifting workouts. Null until the person has confirmed one: profiles from before goals did anything. */
  const [workoutGoal, setWorkoutGoal] = useState<string | null>(null);
  /** The short cardio finish some goals add. */
  const [goalFinish, setGoalFinish] = useState<boolean>(true);
  /** Up to two areas that get a little more work on lifting days (services/focusAreas). */
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  /** Lift, run or both, and the running answers from sign-up (services/sides). */
  const [sides, setSides] = useState<SidesProfile>(NO_SIDES);
  const [specialLifeCase, setSpecialLifeCase] = useState<SpecialLifeCase>('none');
  const [specialLifeCaseDetail, setSpecialLifeCaseDetail] = useState<string>('');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderately_active');
  const [muscleReadiness, setMuscleReadiness] =
    useState<MuscleReadinessItem[]>(DEFAULT_MUSCLE_READINESS);

  const [workoutStyle, setWorkoutStyle] = useState<string>('Strength');
  const [trainingSplit, setTrainingSplit] = useState<string>(DEFAULT_SPLIT);
  const [targetDuration, setTargetDuration] = useState<number>(60);
  const [restBetweenSets, setRestBetweenSets] = useState<number>(0.5);
  const [warmUp, setWarmUp] = useState<boolean>(true);
  const [coolDown, setCoolDown] = useState<boolean>(false);
  const [recovery, setRecovery] = useState<boolean>(false);
  const [addCardio, setAddCardio] = useState<boolean>(false);
  const [coreFinisher, setCoreFinisher] = useState<boolean>(false);

  const [appTheme, setAppTheme] = useState<AppTheme>('dark');
  const [reflectWorkoutColor, setReflectWorkoutColor] = useState<boolean>(false);

  const [selectedEquipment, setSelectedEquipment] = useState<Record<string, number>>({});
  const [savedGyms, setSavedGyms] = useState<SavedGym[]>([]);

  const [workoutOverride, setWorkoutOverride] = useState<WorkoutOverride | null>(null);
  const [settingsSaveVersion, setSettingsSaveVersion] = useState<number>(0);
  const [lastModifyState, setLastModifyState] = useState<LastModifyState | null>(null);

  const [streak, setStreak] = useState<number>(1);
  const [lastStreakDate, setLastStreakDate] = useState<string>(getTodayDateStr());

  const streakRef = useRef({ streak, lastStreakDate });
  useEffect(() => { streakRef.current = { streak, lastStreakDate }; }, [streak, lastStreakDate]);

  // Roll the login streak when the app returns to the foreground, so a day
  // change is caught even when the app was left backgrounded overnight.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const { streak: s, lastStreakDate: date } = streakRef.current;
      const rolled = rollLoginStreak(s, date);
      if (rolled.date !== date || rolled.streak !== s) {
        setStreak(rolled.streak);
        setLastStreakDate(rolled.date);
      }
    });
    return () => sub.remove();
  }, []);
  const [hoursTrainedToday, setHoursTrainedToday] = useState<string>('0h');
  const [targetDone, setTargetDone] = useState<number>(0);
  const [currentWorkoutTitle, setCurrentWorkoutTitle] = useState<string>('');

  const [savedWorkouts, setSavedWorkouts] = useState<SavedWorkout[]>([]);
  const [exercisePreferences, setExercisePreferences] = useState<Record<string, ExercisePreference>>({});
  const [activePlan, setActivePlan] = useState<WorkoutPlan | null>(null);
  const [planSchedule, setPlanSchedule] = useState<GeneratedPlanSchedule | null>(null);
  // Phase 5b: parallel slots for the running plan. A user can have one of each
  // simultaneously. `activePlan` retains its semantic meaning of 'workout plan'
  // for backward compatibility with the ~70 existing call sites.
  const [activeRunPlan, setActiveRunPlan] = useState<WorkoutPlan | null>(null);
  const [runPlanSchedule, setRunPlanSchedule] = useState<GeneratedPlanSchedule | null>(null);
  const [loadedWorkout, setLoadedWorkout] = useState<SavedWorkout | null>(null);
  const [plannedWorkouts, setPlannedWorkouts] = useState<PlannedWorkout[]>([]);

  const [healthSyncEnabled, setHealthSyncEnabled] = useState<boolean>(false);
  const [healthConnected, setHealthConnected] = useState<boolean>(false);

  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs>({
    dailyEnabled: false,
    dailyHour: 8,
    dailyMinute: 0,
    streakEnabled: false,
    streakHour: 20,
    streakMinute: 0,
    weeklySummaryEnabled: false,
    zealTipsEnabled: true,
  });

  const [loaded, setLoaded] = useState<boolean>(false);
  const [onboardingComplete, setOnboardingCompleteState] = useState<boolean>(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [isGuest, setIsGuest] = useState<boolean>(false);
  useEffect(() => {
    AsyncStorage.getItem(IS_GUEST_KEY)
      .then((raw) => { if (raw === 'true') setIsGuest(true); })
      .catch(() => {});
  }, []);
  const [googlePrefill, setGooglePrefill] = useState<{ name: string; photoUri: string | null } | null>(null);
  const [newUserResetToken, setNewUserResetToken] = useState<number>(0);

  // Background plan generation
  const [planGenProgress, setPlanGenProgress] = useState<PlanGenerationProgress | null>(null);
  const planGenRef = useRef<{ abortController: AbortController; promise: Promise<void> } | null>(null);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(OVERRIDE_STORAGE_KEY),
      AsyncStorage.getItem(SAVED_WORKOUTS_KEY),
      AsyncStorage.getItem(EXERCISE_PREFS_KEY),
      AsyncStorage.getItem(WORKOUT_PLAN_KEY),
      AsyncStorage.getItem(PLAN_SCHEDULE_KEY),
      AsyncStorage.getItem(RUN_PLAN_KEY),
      AsyncStorage.getItem(RUN_PLAN_SCHEDULE_KEY),
      AsyncStorage.getItem(PLAN_SPLIT_MIGRATION_KEY),
      AsyncStorage.getItem(ONBOARDING_KEY),
      AsyncStorage.getItem(NOTIF_PREFS_KEY),
      AsyncStorage.getItem(LAST_MODIFY_KEY),
      AsyncStorage.getItem(PLANNED_WORKOUTS_KEY),
      AsyncStorage.getItem(IS_LOGGED_IN_KEY),
      AsyncStorage.getItem(DAILY_GENERATED_SNAPSHOT_KEY),
    ])
      .then(([raw, overrideRaw, savedWRaw, prefRaw, planRaw, scheduleRaw, runPlanRaw, runScheduleRaw, planSplitMigrationRaw, onboardingRaw, notifPrefsRaw, lastModifyRaw, plannedWorkoutsRaw, isLoggedInRaw, dailySnapshotRaw]) => {
        if (onboardingRaw === 'true') setOnboardingCompleteState(true);
        if (isLoggedInRaw === 'true') {
          __DEV__ && console.log('[AppContext] Restored logged in session');
          setIsLoggedIn(true);
        }
        if (raw) {
          try {
            const d = JSON.parse(raw);
            if (d.userName) setUserName(d.userName);
            if (d.userPhotoUri !== undefined) setUserPhotoUri(resolveAvatarUri(d.userPhotoUri));
            if (d.dateOfBirth !== undefined) setDateOfBirth(d.dateOfBirth);
            if (d.heightFt !== undefined) setHeightFt(d.heightFt);
            if (d.heightIn !== undefined) setHeightIn(d.heightIn);
            if (d.weight !== undefined) setWeight(d.weight);
            if (d.sex) setSex(d.sex);
            if (d.bodyFat !== undefined) setBodyFat(d.bodyFat);
            if (d.fitnessLevel) setFitnessLevel(d.fitnessLevel);
            if (d.trainingGoals) setTrainingGoals(d.trainingGoals);
            if (d.workoutGoal !== undefined) setWorkoutGoal(d.workoutGoal);
            if (d.goalFinish !== undefined) setGoalFinish(d.goalFinish);
            if (d.focusAreas) setFocusAreas(d.focusAreas);
            if (d.sides) setSides(readSides(d.sides));
            if (d.specialLifeCase) setSpecialLifeCase(d.specialLifeCase);
            if (d.specialLifeCaseDetail !== undefined)
              setSpecialLifeCaseDetail(d.specialLifeCaseDetail);
            if (d.activityLevel) setActivityLevel(d.activityLevel);
            if (d.muscleReadiness) setMuscleReadiness(d.muscleReadiness);
            if (d.workoutStyle) setWorkoutStyle(d.workoutStyle);
            if (d.trainingSplit) {
              const SPLIT_MIGRATION: Record<string, string> = {
                'Push Day': 'Push', 'Pull Day': 'Pull', 'Leg Day': 'Legs',
                'Core + Cardio': 'Full Body',
              };
              setTrainingSplit(SPLIT_MIGRATION[d.trainingSplit] ?? d.trainingSplit);
            }
            if (d.targetDuration !== undefined) setTargetDuration(d.targetDuration);
            if (d.restBetweenSets !== undefined) setRestBetweenSets(d.restBetweenSets);
            if (d.warmUp !== undefined) setWarmUp(d.warmUp);
            if (d.coolDown !== undefined) setCoolDown(d.coolDown);
            if (d.recovery !== undefined) setRecovery(d.recovery);
            if (d.addCardio !== undefined) setAddCardio(d.addCardio);
            if (d.coreFinisher !== undefined) setCoreFinisher(d.coreFinisher);
            // Older builds had more themes (paper, zeal, neon, earth, mythril): anything retired falls back to Dark.
            if (d.appTheme) setAppTheme((d.appTheme as string) === 'paper' ? 'light' : isKnownTheme(d.appTheme as string) ? d.appTheme as AppTheme : 'dark');
            if (d.reflectWorkoutColor !== undefined)
              setReflectWorkoutColor(d.reflectWorkoutColor);
            if (d.selectedEquipment) {
              const equipCount = Object.values(d.selectedEquipment as Record<string, number>).filter(v => v > 0).length;
              if (equipCount > 0 || Object.keys(d.selectedEquipment).length > 0) {
                setSelectedEquipment(upgradeEquipment(d.selectedEquipment));
              } else {
                const all: Record<string, number> = {};
                ALL_EQUIPMENT_IDS.forEach((id: string) => { all[id] = 1; });
                setSelectedEquipment(all);
                __DEV__ && console.log('[AppContext] No equipment found in storage, defaulting to commercial');
              }
            }
            // Only gyms this person set up: untouched starter gyms from older builds are dropped.
            if (d.savedGyms) {
              setSavedGyms(ownGyms((d.savedGyms as SavedGym[]).map((g) => ({ ...g, equipment: upgradeEquipment(g.equipment) }))));
            }
            {
              const rolled = rollLoginStreak(d.streak ?? 1, d.lastStreakDate ?? '');
              setStreak(rolled.streak);
              setLastStreakDate(rolled.date);
            }
            if (d.hoursTrainedToday) setHoursTrainedToday(d.hoursTrainedToday);
            if (d.targetDone !== undefined) setTargetDone(d.targetDone);
            if (d.currentWorkoutTitle) setCurrentWorkoutTitle(d.currentWorkoutTitle);
            // Prefer today’s creative title from the daily workout snapshot (same source as Workout tab).
            // Avoids stale main-storage title and fixes load-order vs WorkoutTrackingContext hydrate.
            if (dailySnapshotRaw) {
              try {
                const snap = JSON.parse(dailySnapshotRaw) as { date?: string; title?: string };
                const today = getTodayDateStr();
                if (snap.date === today && typeof snap.title === 'string' && snap.title.trim()) {
                  setCurrentWorkoutTitle(snap.title);
                } else if (snap.date && snap.date !== today) {
                  setCurrentWorkoutTitle('');
                }
              } catch (e) {
                __DEV__ && console.log('[AppContext] daily snapshot title parse error:', e);
              }
            }
            if (d.healthSyncEnabled !== undefined) setHealthSyncEnabled(d.healthSyncEnabled);
            if (d.healthConnected !== undefined) {
              setHealthConnected(d.healthConnected);
              if (d.healthConnected) {
                healthService.setConnectedFromStorage(true);
              }
            }
          } catch (e) {
            __DEV__ && console.log('[AppContext] parse error:', e);
          }
        }
        if (overrideRaw) {
          try {
            const ov = JSON.parse(overrideRaw) as WorkoutOverride;
            const today = getTodayDateStr();
            if (ov.setDate === today) {
              __DEV__ && console.log('[AppContext] Restoring workout override from today:', ov);
              setWorkoutOverride(ov);
            } else {
              __DEV__ && console.log('[AppContext] Workout override expired (set on', ov.setDate, ', today is', today, '). Clearing.');
              AsyncStorage.removeItem(OVERRIDE_STORAGE_KEY).catch(() => {});
            }
          } catch (e) {
            __DEV__ && console.log('[AppContext] override parse error:', e);
          }
        }
        if (savedWRaw) {
          try { setSavedWorkouts(JSON.parse(savedWRaw)); } catch (e) { __DEV__ && console.log('[AppContext] saved workouts parse error:', e); }
        }
        if (prefRaw) {
          try {
            const saved: ExercisePrefs = JSON.parse(prefRaw);
            setExercisePreferences(saved);
            void AsyncStorage.getItem(PREFS_CLEANED_KEY).then((cleaned) => {
              if (cleaned) return;
              const next = withoutOldDefaultDislikes(saved);
              setExercisePreferences(next);
              return AsyncStorage.multiSet([[EXERCISE_PREFS_KEY, JSON.stringify(next)], [PREFS_CLEANED_KEY, '1']]);
            }).catch(() => {});
          } catch (e) { __DEV__ && console.log('[AppContext] exercise prefs parse error:', e); }
        } else {
          AsyncStorage.setItem(PREFS_CLEANED_KEY, '1').catch(() => {});
          const defaults = buildDefaultExercisePreferences();
          setExercisePreferences(defaults);
          AsyncStorage.setItem(EXERCISE_PREFS_KEY, JSON.stringify(defaults)).catch((e) => __DEV__ && console.warn('[AppContext] Failed to save default exercise prefs:', e));
          __DEV__ && console.log('[AppContext] Applied smart default exercise preferences');
        }
        // ── Phase 5b: parse plan + schedule from storage ──────────────────
        // Strategy: parse both legacy `activePlan` and new `activeRunPlan`
        // slots. If the migration hasn't run yet AND the legacy plan is a
        // run-mode plan AND no run-plan slot exists, move it to the new
        // slot. After migration, both slots can hold independent plans.
        let parsedLegacyPlan: WorkoutPlan | null = null;
        let parsedLegacySchedule: GeneratedPlanSchedule | null = null;
        let parsedRunPlan: WorkoutPlan | null = null;
        let parsedRunSchedule: GeneratedPlanSchedule | null = null;

        if (planRaw) {
          try {
            const plan = JSON.parse(planRaw) as WorkoutPlan;
            if (plan.active) parsedLegacyPlan = plan;
          } catch (e) { __DEV__ && console.log('[AppContext] plan parse error:', e); }
        }
        if (scheduleRaw) {
          try { parsedLegacySchedule = JSON.parse(scheduleRaw) as GeneratedPlanSchedule; }
          catch (e) { __DEV__ && console.log('[AppContext] schedule parse error:', e); }
        }
        if (runPlanRaw) {
          try {
            const plan = JSON.parse(runPlanRaw) as WorkoutPlan;
            if (plan.active) parsedRunPlan = plan;
          } catch (e) { __DEV__ && console.log('[AppContext] run plan parse error:', e); }
        }
        if (runScheduleRaw) {
          try { parsedRunSchedule = JSON.parse(runScheduleRaw) as GeneratedPlanSchedule; }
          catch (e) { __DEV__ && console.log('[AppContext] run schedule parse error:', e); }
        }

        // One-shot migration: if no migration flag yet AND legacy plan is a
        // run-mode plan AND no run-plan slot exists, route it.
        const migrationDone = planSplitMigrationRaw === 'done';
        if (!migrationDone) {
          if (parsedLegacyPlan?.mode === 'run' && !parsedRunPlan) {
            __DEV__ && console.log('[AppContext] Migrating legacy run plan to dedicated run-plan slot');
            parsedRunPlan = parsedLegacyPlan;
            parsedRunSchedule = parsedLegacySchedule;
            parsedLegacyPlan = null;
            parsedLegacySchedule = null;
            // Persist the migrated state and clear the legacy keys
            AsyncStorage.multiSet([
              [RUN_PLAN_KEY, JSON.stringify(parsedRunPlan)],
              ...(parsedRunSchedule ? [[RUN_PLAN_SCHEDULE_KEY, JSON.stringify(parsedRunSchedule)] as [string, string]] : []),
            ]).catch(() => {});
            AsyncStorage.multiRemove([WORKOUT_PLAN_KEY, PLAN_SCHEDULE_KEY]).catch(() => {});
          }
          AsyncStorage.setItem(PLAN_SPLIT_MIGRATION_KEY, 'done').catch(() => {});
        }

        if (parsedLegacyPlan) {
          setActivePlan(parsedLegacyPlan);
        }
        if (parsedLegacySchedule) {
          setPlanSchedule(parsedLegacySchedule);
          __DEV__ && console.log('[AppContext] Restored workout plan schedule:', parsedLegacySchedule.weeks.length, 'weeks');
        }
        if (parsedRunPlan) {
          setActiveRunPlan(parsedRunPlan);
          __DEV__ && console.log('[AppContext] Restored active run plan:', parsedRunPlan.name);
        }
        if (parsedRunSchedule) {
          setRunPlanSchedule(parsedRunSchedule);
          __DEV__ && console.log('[AppContext] Restored run plan schedule:', parsedRunSchedule.weeks.length, 'weeks');
        }
        if (notifPrefsRaw) {
          try {
            const np = JSON.parse(notifPrefsRaw) as Partial<NotifPrefs>;
            setNotifPrefs(prev => ({ ...prev, ...np }));
            __DEV__ && console.log('[AppContext] Loaded notif prefs:', np);
          } catch (e) { __DEV__ && console.log('[AppContext] notif prefs parse error:', e); }
        }
        if (plannedWorkoutsRaw) {
          try {
            const pw = JSON.parse(plannedWorkoutsRaw) as PlannedWorkout[];
            const today = getTodayDateStr();
            const valid = pw.filter(p => p.date >= today);
            setPlannedWorkouts(valid);
            __DEV__ && console.log('[AppContext] Loaded planned workouts:', valid.length);
          } catch (e) { __DEV__ && console.log('[AppContext] planned workouts parse error:', e); }
        }
        if (lastModifyRaw) {
          try {
            const lm = JSON.parse(lastModifyRaw) as LastModifyState;
            const today = getTodayDateStr();
            // Kept across days, all but the day and muscles picked (see effectiveLastModify).
            __DEV__ && console.log('[AppContext] Restoring lastModifyState (set', lm.setDate, ', today', today, '):', lm);
            setLastModifyState(lm);
          } catch (e) {
            __DEV__ && console.log('[AppContext] lastModifyState parse error:', e);
            AsyncStorage.removeItem(LAST_MODIFY_KEY).catch(() => {});
          }
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  // ── Cloud sync (Supabase) ──────────────────────────────────────────────
  // Tracks the currently signed-in Supabase user. Wired via
  // onAuthStateChange so it reflects login/logout in real time. When
  // present alongside `loaded === true`, we hydrate cloud state into
  // context + push any local-only data on first sync.
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const hydratedForUserRef = useRef<string | null>(null);
  const gymsPulledForRef = useRef<string | null>(null);
  // Refs into current state so the orchestrator can read fresh values
  // at the moment of first-sync without becoming a useEffect dep.
  const stateRefs = useRef({
    savedGyms,
    savedWorkouts,
    exercisePreferences,
    activePlan,
    planSchedule,
    activeRunPlan,
    runPlanSchedule,
    plannedWorkouts,
    sides,
  });
  stateRefs.current = {
    savedGyms,
    savedWorkouts,
    exercisePreferences,
    activePlan,
    planSchedule,
    activeRunPlan,
    runPlanSchedule,
    plannedWorkouts,
    sides,
  };
  // saveActivePlan is made before saveSides.
  const saveSidesRef = useRef<(change: Partial<SidesProfile>) => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setCurrentUserId(data.session?.user?.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      setCurrentUserId(session?.user?.id ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Anything that picks an exercise can ask what is switched off, even without the context.
  useEffect(() => {
    registerExercisePrefs(() => stateRefs.current.exercisePreferences);
    return () => registerExercisePrefs(null);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (!currentUserId) return;
    if (hydratedForUserRef.current === currentUserId) return;
    hydratedForUserRef.current = currentUserId;

    void hydrateFromCloud(currentUserId, {
      getSavedGyms: () => stateRefs.current.savedGyms,
      getSavedWorkouts: () => stateRefs.current.savedWorkouts,
      getExercisePreferences: () => stateRefs.current.exercisePreferences,
      getPlans: () => {
        const out: { plan: WorkoutPlan; schedule: GeneratedPlanSchedule | null }[] = [];
        const sp = stateRefs.current.activePlan;
        if (sp) out.push({ plan: sp, schedule: stateRefs.current.planSchedule });
        const rp = stateRefs.current.activeRunPlan;
        if (rp) out.push({ plan: rp, schedule: stateRefs.current.runPlanSchedule });
        return out;
      },
      getPlannedWorkouts: () => stateRefs.current.plannedWorkouts,
    })
      .then((snapshot) => {
        if (snapshot.savedGyms) gymsPulledForRef.current = currentUserId;
        // Merge, never replace: gyms and saved workouts created on this device
        // before signing in (e.g. as a guest) are kept and pushed up.
        if (snapshot.savedGyms && snapshot.savedGyms.length > 0) {
          const localGyms = stateRefs.current.savedGyms;
          const cloudIds = new Set(snapshot.savedGyms.map(g => g.id));
          const localOnly = localGyms.filter(g => !cloudIds.has(g.id));
          const mergedGyms = ownGyms([...snapshot.savedGyms, ...localOnly].map(g => ({ ...g, equipment: upgradeEquipment(g.equipment) })));
          setSavedGyms(mergedGyms);
          if (localOnly.length > 0) void CloudSync.pushSavedGyms(currentUserId, mergedGyms);
          // Mirror to the local cache so a cold start offline still sees them.
          // Read-modify-write: this key holds the whole profile, so writing only
          // some fields would wipe the rest (name, equipment, settings).
          AsyncStorage.getItem(STORAGE_KEY).then(raw => {
            const stored = raw ? JSON.parse(raw) : {};
            return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored, savedGyms: mergedGyms }));
          }).catch(() => {});
        }
        if (snapshot.savedWorkouts && snapshot.savedWorkouts.length > 0) {
          const localWorkouts = stateRefs.current.savedWorkouts;
          const cloudIds = new Set(snapshot.savedWorkouts.map(w => w.id));
          const localOnly = localWorkouts.filter(w => !cloudIds.has(w.id));
          const mergedWorkouts = [...snapshot.savedWorkouts, ...localOnly];
          setSavedWorkouts(mergedWorkouts);
          AsyncStorage.setItem(SAVED_WORKOUTS_KEY, JSON.stringify(mergedWorkouts)).catch(() => {});
          if (localOnly.length > 0) void CloudSync.pushSavedWorkouts(currentUserId, mergedWorkouts);
        }
        if (snapshot.exercisePreferences && Object.keys(snapshot.exercisePreferences).length > 0) {
          // Cloud wins per exercise; likes/dislikes only set on this device are kept.
          const localPrefs = stateRefs.current.exercisePreferences;
          const cloudPrefs = snapshot.exercisePreferences;
          const cleanedKey = `${PREFS_CLEANED_KEY}_${currentUserId}`;
          void AsyncStorage.getItem(cleanedKey).catch(() => null).then((cleaned) => {
            const merged = { ...localPrefs, ...(cleaned ? cloudPrefs : withoutOldDefaultDislikes(cloudPrefs)) };
            setExercisePreferences(merged);
            AsyncStorage.multiSet([[EXERCISE_PREFS_KEY, JSON.stringify(merged)], [cleanedKey, '1']]).catch(() => {});
            if (!cleaned || Object.keys(localPrefs).some(k => !(k in cloudPrefs))) {
              void CloudSync.pushExercisePreferences(currentUserId, merged);
            }
          });
        }
        if (snapshot.plans && snapshot.plans.length > 0) {
          const sp = snapshot.plans.find((p) => (p.plan.mode ?? 'strength') !== 'run');
          const rp = snapshot.plans.find((p) => p.plan.mode === 'run');
          if (sp) {
            setActivePlan(sp.plan);
            AsyncStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(sp.plan)).catch(() => {});
            if (sp.schedule) {
              setPlanSchedule(sp.schedule);
              AsyncStorage.setItem(PLAN_SCHEDULE_KEY, JSON.stringify(sp.schedule)).catch(() => {});
            }
          }
          if (rp) {
            setActiveRunPlan(rp.plan);
            AsyncStorage.setItem(RUN_PLAN_KEY, JSON.stringify(rp.plan)).catch(() => {});
            if (rp.schedule) {
              setRunPlanSchedule(rp.schedule);
              AsyncStorage.setItem(RUN_PLAN_SCHEDULE_KEY, JSON.stringify(rp.schedule)).catch(() => {});
            }
          }
        }
        if (snapshot.plannedWorkouts && snapshot.plannedWorkouts.length > 0) {
          setPlannedWorkouts(snapshot.plannedWorkouts);
          AsyncStorage.setItem(PLANNED_WORKOUTS_KEY, JSON.stringify(snapshot.plannedWorkouts)).catch(() => {});
        }
        if (snapshot.profileSettings) {
          const s = snapshot.profileSettings;
          if (s.dateOfBirth !== undefined) setDateOfBirth(s.dateOfBirth);
          if (s.heightFt !== undefined) setHeightFt(s.heightFt);
          if (s.heightIn !== undefined) setHeightIn(s.heightIn);
          if (s.weight !== undefined) setWeight(s.weight);
          if (s.sex !== undefined) setSex(s.sex as Sex);
          if (s.bodyFat !== undefined) setBodyFat(s.bodyFat);
          if (s.trainingGoals) setTrainingGoals(s.trainingGoals);
          if (s.workoutGoal !== undefined) setWorkoutGoal(s.workoutGoal);
          if (s.goalFinish !== undefined) setGoalFinish(s.goalFinish);
          if (s.focusAreas) setFocusAreas(s.focusAreas);
          if (s.sides) setSides(readSides(s.sides));
          if (s.specialLifeCase) setSpecialLifeCase(s.specialLifeCase as SpecialLifeCase);
          if (s.specialLifeCaseDetail !== undefined) setSpecialLifeCaseDetail(s.specialLifeCaseDetail);
          if (s.activityLevel) setActivityLevel(s.activityLevel as ActivityLevel);
          if (s.workoutStyle) setWorkoutStyle(s.workoutStyle);
          if (s.trainingSplit) setTrainingSplit(s.trainingSplit);
          if (s.targetDuration !== undefined) setTargetDuration(s.targetDuration);
          if (s.restBetweenSets !== undefined) setRestBetweenSets(s.restBetweenSets);
          if (s.warmUp !== undefined) setWarmUp(s.warmUp);
          if (s.coolDown !== undefined) setCoolDown(s.coolDown);
          if (s.recovery !== undefined) setRecovery(s.recovery);
          if (s.addCardio !== undefined) setAddCardio(s.addCardio);
          if (s.coreFinisher !== undefined) setCoreFinisher(s.coreFinisher);
          if (s.selectedEquipment) setSelectedEquipment(upgradeEquipment(s.selectedEquipment));
          if (s.notifPrefs) setNotifPrefs(s.notifPrefs as NotifPrefs);
        }
      })
      .catch((e) => __DEV__ && console.warn('[AppContext] cloud hydrate error:', e));
  }, [loaded, currentUserId]);

  // ── Push-on-change effects (Phase 1 + 2) ──────────────────────────────
  // Each effect debounces local edits and mirrors them up to Supabase.
  // Skipped until cloud hydrate has run for the current user, so we don't
  // race the pull and clobber freshly-fetched cross-device data.
  const pushReady = (): boolean =>
    !!currentUserId && loaded && hydratedForUserRef.current === currentUserId;

  useEffect(() => {
    if (!pushReady()) return;
    // An empty list removes every gym in the cloud, so it only counts once those have been read.
    if (savedGyms.length === 0 && gymsPulledForRef.current !== currentUserId) return;
    const t = setTimeout(() => void CloudSync.pushSavedGyms(currentUserId!, savedGyms), 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedGyms, currentUserId, loaded]);

  useEffect(() => {
    if (!pushReady()) return;
    const t = setTimeout(() => void CloudSync.pushSavedWorkouts(currentUserId!, savedWorkouts), 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedWorkouts, currentUserId, loaded]);

  useEffect(() => {
    if (!pushReady()) return;
    const t = setTimeout(() => void CloudSync.pushExercisePreferences(currentUserId!, exercisePreferences), 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercisePreferences, currentUserId, loaded]);

  useEffect(() => {
    if (!pushReady()) return;
    const t = setTimeout(() => void CloudSync.pushPlannedWorkouts(currentUserId!, plannedWorkouts), 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plannedWorkouts, currentUserId, loaded]);

  useEffect(() => {
    if (!pushReady()) return;
    const t = setTimeout(() => {
      const rows: { plan: WorkoutPlan; schedule: GeneratedPlanSchedule | null }[] = [];
      if (activePlan) rows.push({ plan: activePlan, schedule: planSchedule });
      if (activeRunPlan) rows.push({ plan: activeRunPlan, schedule: runPlanSchedule });
      void CloudSync.pushWorkoutPlans(currentUserId!, rows);
    }, 1200);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan, planSchedule, activeRunPlan, runPlanSchedule, currentUserId, loaded]);

  // Profile settings (extended fields) — coarse-grained push when any
  // profile/preference field changes. Debounced longer than entity pushes
  // since these can chain when the user edits Settings.
  useEffect(() => {
    if (!pushReady()) return;
    const t = setTimeout(() => {
      void CloudSync.pushProfileSettings(currentUserId!, {
        dateOfBirth, heightFt, heightIn, weight, sex, bodyFat,
        trainingGoals, workoutGoal, goalFinish, focusAreas, sides, specialLifeCase, specialLifeCaseDetail, activityLevel,
        workoutStyle, trainingSplit, targetDuration, restBetweenSets,
        warmUp, coolDown, recovery, addCardio, coreFinisher,
        selectedEquipment, notifPrefs,
      });
    }, 1500);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dateOfBirth, heightFt, heightIn, weight, sex, bodyFat,
    trainingGoals, workoutGoal, goalFinish, focusAreas, sides, specialLifeCase, specialLifeCaseDetail, activityLevel,
    workoutStyle, trainingSplit, targetDuration, restBetweenSets,
    warmUp, coolDown, recovery, addCardio, coreFinisher,
    selectedEquipment, notifPrefs, currentUserId, loaded,
  ]);

  const applyWorkoutOverride = useCallback((override: WorkoutOverride) => {
    const withDate = { ...override, setDate: getTodayDateStr() };
    __DEV__ && console.log('[AppContext] Setting workout override:', withDate);
    setWorkoutOverride(withDate);
    AsyncStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(withDate)).catch((e) =>
      __DEV__ && console.log('[AppContext] override save error:', e)
    );
  }, []);

  const clearWorkoutOverride = useCallback(() => {
    __DEV__ && console.log('[AppContext] Clearing workout override');
    setWorkoutOverride(null);
    AsyncStorage.removeItem(OVERRIDE_STORAGE_KEY).catch(() => {});
  }, []);

  const bumpSettingsSaveVersion = useCallback(() => {
    setSettingsSaveVersion((v) => v + 1);
  }, []);

  const saveLastModifyState = useCallback((state: LastModifyState) => {
    const withDate = { ...state, setDate: getTodayDateStr() };
    __DEV__ && console.log('[AppContext] Saving lastModifyState:', withDate);
    setLastModifyState(withDate);
    AsyncStorage.setItem(LAST_MODIFY_KEY, JSON.stringify(withDate)).catch((e) =>
      __DEV__ && console.log('[AppContext] lastModifyState save error:', e)
    );
  }, []);

  const clearLastModifyState = useCallback(() => {
    setLastModifyState(null);
    AsyncStorage.removeItem(LAST_MODIFY_KEY).catch(() => {});
  }, []);

  const saveSettingsToStorage = useCallback((settings: {
    workoutStyle: string;
    trainingSplit: string;
    targetDuration: number;
    restBetweenSets: number;
    warmUp: boolean;
    coolDown: boolean;
    recovery: boolean;
    addCardio: boolean;
    goalFinish?: boolean;
    coreFinisher?: boolean;
  }) => {
    // Never write before the stored profile has loaded: a save fired that early
    // (e.g. WorkoutTrackingContext's cold-start readiness recompute) would
    // overwrite the user's saved profile with the in-memory defaults.
    if (!loaded) {
      __DEV__ && console.log('[AppContext] save skipped: profile not loaded yet');
      return;
    }
    const data = {
      userName,
      userPhotoUri,
      dateOfBirth,
      heightFt,
      heightIn,
      weight,
      sex,
      bodyFat,
      fitnessLevel,
      trainingGoals,
      workoutGoal,
      specialLifeCase,
      specialLifeCaseDetail,
      muscleReadiness,
      workoutStyle: settings.workoutStyle,
      trainingSplit: settings.trainingSplit,
      targetDuration: settings.targetDuration,
      restBetweenSets: settings.restBetweenSets,
      warmUp: settings.warmUp,
      coolDown: settings.coolDown,
      recovery: settings.recovery,
      addCardio: settings.addCardio,
      goalFinish: settings.goalFinish ?? goalFinish,
      focusAreas,
      sides,
      coreFinisher: settings.coreFinisher ?? coreFinisher,
      appTheme,
      reflectWorkoutColor,
      selectedEquipment,
      savedGyms,
      streak,
      lastStreakDate,
      hoursTrainedToday,
      targetDone,
      currentWorkoutTitle,
      healthSyncEnabled,
      healthConnected,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch((e) =>
      __DEV__ && console.log('[AppContext] saveSettingsToStorage error:', e)
    );
  }, [
    userName, userPhotoUri, dateOfBirth, heightFt, heightIn, weight, sex, bodyFat,
    fitnessLevel, trainingGoals, workoutGoal, goalFinish, focusAreas, sides, specialLifeCase, specialLifeCaseDetail, muscleReadiness,
    appTheme, reflectWorkoutColor, selectedEquipment, savedGyms,
    streak, lastStreakDate, hoursTrainedToday, targetDone, currentWorkoutTitle,
    healthSyncEnabled, healthConnected, loaded,
  ]);

  const saveSavedWorkouts = useCallback((workouts: SavedWorkout[]) => {
    setSavedWorkouts(workouts);
    AsyncStorage.setItem(SAVED_WORKOUTS_KEY, JSON.stringify(workouts)).catch((e) =>
      __DEV__ && console.log('[AppContext] saved workouts save error:', e)
    );
  }, []);

  const saveExercisePreferences = useCallback((prefs: Record<string, ExercisePreference>) => {
    setExercisePreferences(prefs);
    AsyncStorage.setItem(EXERCISE_PREFS_KEY, JSON.stringify(prefs)).catch((e) =>
      __DEV__ && console.log('[AppContext] exercise prefs save error:', e)
    );
  }, []);

  // Phase 5b: dedicated saver for the running plan. Used internally by
  // saveActivePlan when plan.mode === 'run' so existing call sites
  // (RunPlanBuilderDrawer.saveActivePlan(plan, schedule)) Just Work.
  const saveActiveRunPlan = useCallback((plan: WorkoutPlan | null, schedule?: GeneratedPlanSchedule | null) => {
    setActiveRunPlan(plan);
    if (plan) {
      AsyncStorage.setItem(RUN_PLAN_KEY, JSON.stringify(plan)).catch((e) =>
        __DEV__ && console.log('[AppContext] run plan save error:', e)
      );
    } else {
      AsyncStorage.removeItem(RUN_PLAN_KEY).catch(() => {});
    }
    if (schedule !== undefined) {
      setRunPlanSchedule(schedule ?? null);
      if (schedule) {
        AsyncStorage.setItem(RUN_PLAN_SCHEDULE_KEY, JSON.stringify(schedule)).catch((e) =>
          __DEV__ && console.log('[AppContext] run schedule save error:', e)
        );
      } else {
        AsyncStorage.removeItem(RUN_PLAN_SCHEDULE_KEY).catch(() => {});
      }
    }
  }, []);

  const saveActivePlan = useCallback((plan: WorkoutPlan | null, schedule?: GeneratedPlanSchedule | null) => {
    // A new plan for the side that isn't picked moves Lift, Run or Both to Both, and says so. Changes to a plan
    // that is already going (an edit, a pause, the Coach, a trip) keep its createdAt and leave it alone.
    const before = plan?.mode === 'run' ? stateRefs.current.activeRunPlan : stateRefs.current.activePlan;
    const nextPick = plan && plan.createdAt !== before?.createdAt ? pickAfterPlan(stateRefs.current.sides.pick, plan.mode) : null;
    if (nextPick) {
      saveSidesRef.current({ pick: nextPick });
      toast.show({ kind: 'info', title: 'Home shows both now', message: `${plan!.name} is on. You can switch back in your profile.` });
    }
    // Phase 5b: route run-mode plans to their own slot so they can coexist
    // with a workout plan. Workout/strength/hybrid plans continue to occupy
    // the original `activePlan` slot.
    if (plan && plan.mode === 'run') {
      saveActiveRunPlan(plan, schedule);
      return;
    }

    setActivePlan(plan);
    if (plan) {
      AsyncStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(plan)).catch((e) =>
        __DEV__ && console.log('[AppContext] plan save error:', e)
      );
    } else {
      // Cancel any in-flight background generation
      if (planGenTimerRef.current) {
        clearInterval(planGenTimerRef.current);
        planGenTimerRef.current = null;
      }
      if (planGenRef.current) {
        planGenRef.current.abortController.abort();
        planGenRef.current = null;
      }
      setPlanGenProgress(null);
      AsyncStorage.removeItem(WORKOUT_PLAN_KEY).catch(() => {});
      // Clear per-day workout cache when plan is cancelled
      AsyncStorage.getAllKeys()
        .then(keys => keys.filter(k => k.startsWith('@zeal_plan_day_workout_')))
        .then(planKeys => planKeys.length > 0 ? AsyncStorage.multiRemove(planKeys) : Promise.resolve())
        .catch(() => {});
    }
    if (schedule !== undefined) {
      setPlanSchedule(schedule ?? null);
      if (schedule) {
        AsyncStorage.setItem(PLAN_SCHEDULE_KEY, JSON.stringify(schedule)).catch((e) =>
          __DEV__ && console.log('[AppContext] schedule save error:', e)
        );
      } else {
        AsyncStorage.removeItem(PLAN_SCHEDULE_KEY).catch(() => {});
      }
    }
  }, [saveActiveRunPlan]);

  // ── Background plan generation ─────────────────────────────────────────────
  const planGenCounterRef = useRef(0);
  const planGenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startPlanGeneration = useCallback(async (
    plan: WorkoutPlan,
    schedule: GeneratedPlanSchedule,
    genParamsFactory: (day: DayPrescription) => GenerateWorkoutParams,
  ): Promise<void> => {
    const todayStr = getTodayDateStr();
    const allWeeks = schedule.weeks as WeekSchedule[];

    const allTrainingDays = allWeeks
      .flatMap(w => w.days)
      // Runs have nothing to build ahead of time.
      .filter((d: DayPrescription) => !d.is_rest && d.activity_type !== 'run' && d.date >= todayStr)
      .slice(0, 60);

    if (allTrainingDays.length === 0) return;

    // Split into week 1 and remaining
    const week1Number = allWeeks[0]?.week_number;
    const week1Days = allTrainingDays.filter((d: DayPrescription) => d.week_number === week1Number);
    const remainingDays = allTrainingDays.filter((d: DayPrescription) => d.week_number !== week1Number);

    // Abort any previous generation
    if (planGenRef.current) {
      planGenRef.current.abortController.abort();
    }
    if (planGenTimerRef.current) {
      clearInterval(planGenTimerRef.current);
    }

    const abortController = new AbortController();
    planGenRef.current = { abortController, promise: Promise.resolve() };
    planGenCounterRef.current = 0;

    const totalCount = allTrainingDays.length;

    setPlanGenProgress({
      planId: plan.id,
      current: 0,
      total: totalCount,
      phase: 'week1',
    });

    // Helper: generate and save a single day (updates ref, not state)
    const generateDay = async (d: DayPrescription) => {
      if (abortController.signal.aborted) return;
      try {
        const params = genParamsFactory(d);
        const result = await generateWorkoutAsync(params, d);

        // Attach core finisher if enabled and not a deload week
        const suppressCore = (d.volume_modifier ?? 1.0) < 0.75;
        if (coreFinisher && !suppressCore) {
          result.coreFinisher = generateCoreFinisherFromEngine({
            fitnessLevel: params.fitnessLevel,
            availableEquipment: params.availableEquipment,
            specialLifeCase: params.specialLifeCase,
            specialLifeCaseDetail: params.specialLifeCaseDetail,
          });
        }

        await AsyncStorage.setItem(
          `@zeal_plan_day_workout_${plan.id}_${d.date}`,
          JSON.stringify(result)
        );
        if (d.date === todayStr) {
          const snap = { date: todayStr, workout: result, title: d.session_type };
          await AsyncStorage.setItem('@zeal_daily_generated_workout_v1', JSON.stringify(snap));
        }
      } catch (e) {
        __DEV__ && console.warn('[PlanGen] Failed to generate day', d.date, e);
      }
      planGenCounterRef.current++;
    };

    // Phase 1: Week 1 in parallel
    await Promise.all(week1Days.map(generateDay));

    if (abortController.signal.aborted) return;

    // Sync counter to state once after week 1
    setPlanGenProgress({
      planId: plan.id,
      current: planGenCounterRef.current,
      total: totalCount,
      phase: 'background',
    });

    // Start a throttled interval to sync counter to state (every 2s)
    planGenTimerRef.current = setInterval(() => {
      if (abortController.signal.aborted) {
        if (planGenTimerRef.current) clearInterval(planGenTimerRef.current);
        return;
      }
      setPlanGenProgress(prev => prev ? { ...prev, current: planGenCounterRef.current } : null);
    }, 2000);

    // Phase 2: Remaining weeks in batches of 3
    const BATCH_SIZE = 3;
    const bgPromise = (async () => {
      for (let i = 0; i < remainingDays.length; i += BATCH_SIZE) {
        if (abortController.signal.aborted) return;
        const batch = remainingDays.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(generateDay));
      }
      // Clean up timer
      if (planGenTimerRef.current) {
        clearInterval(planGenTimerRef.current);
        planGenTimerRef.current = null;
      }
      if (!abortController.signal.aborted) {
        setPlanGenProgress({ planId: plan.id, current: totalCount, total: totalCount, phase: 'done' });
      }
    })();

    planGenRef.current.promise = bgPromise;
    // Do NOT await bgPromise — let it run in background
  }, []);

  const clearPlanGenProgress = useCallback(() => {
    setPlanGenProgress(null);
  }, []);

  const cancelPlanGeneration = useCallback(() => {
    if (planGenTimerRef.current) {
      clearInterval(planGenTimerRef.current);
      planGenTimerRef.current = null;
    }
    if (planGenRef.current) {
      planGenRef.current.abortController.abort();
      planGenRef.current = null;
    }
    setPlanGenProgress(null);
  }, []);
  // ───────────────────────────────────────────────────────────────────────────

  const saveNotifPrefs = useCallback((prefs: Partial<NotifPrefs>) => {
    setNotifPrefs(prev => {
      const updated = { ...prev, ...prefs };
      AsyncStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(updated)).catch((e) =>
        __DEV__ && console.log('[AppContext] notif prefs save error:', e)
      );
      __DEV__ && console.log('[AppContext] Saved notif prefs:', updated);
      return updated;
    });
  }, []);

  const savePlannedWorkout = useCallback((workout: PlannedWorkout) => {
    __DEV__ && console.log('[AppContext] Saving planned workout:', workout);
    setPlannedWorkouts(prev => {
      const filtered = prev.filter(p => p.date !== workout.date);
      const updated = [...filtered, workout];
      AsyncStorage.setItem(PLANNED_WORKOUTS_KEY, JSON.stringify(updated)).catch(e =>
        __DEV__ && console.log('[AppContext] planned workouts save error:', e)
      );
      return updated;
    });
  }, []);

  const deletePlannedWorkout = useCallback((id: string) => {
    __DEV__ && console.log('[AppContext] Deleting planned workout:', id);
    setPlannedWorkouts(prev => {
      const updated = prev.filter(p => p.id !== id);
      AsyncStorage.setItem(PLANNED_WORKOUTS_KEY, JSON.stringify(updated)).catch(e =>
        __DEV__ && console.log('[AppContext] planned workouts delete error:', e)
      );
      return updated;
    });
  }, []);

  const getPlannedWorkoutForDate = useCallback((date: string): PlannedWorkout | null => {
    return plannedWorkouts.find(p => p.date === date) ?? null;
  }, [plannedWorkouts]);

  const login = useCallback(() => {
    __DEV__ && console.log('[AppContext] Logging in — setting isLoggedIn = true');
    setIsLoggedIn(true);
    AsyncStorage.setItem(IS_LOGGED_IN_KEY, 'true').catch((e) =>
      __DEV__ && console.log('[AppContext] isLoggedIn save error:', e)
    );
  }, []);

  const logout = useCallback(() => {
    __DEV__ && console.log('[AppContext] Logging out — clearing isLoggedIn');
    setIsLoggedIn(false);
    // Clear the cloud-sync first-sync marker for this user so the next
    // sign-in re-runs the migration (e.g. switching accounts on the same
    // device shouldn't reuse the previous user's marker).
    if (currentUserId) void clearFirstSyncFlag(currentUserId);
    hydratedForUserRef.current = null;
    gymsPulledForRef.current = null;
    // The next account on this phone must not train to this one's goal. Theirs comes back from the cloud.
    setWorkoutGoal(null);
    setFocusAreas([]);
    setSides(NO_SIDES);
    AsyncStorage.removeItem(GOAL_ASKED_KEY).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (raw) return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...JSON.parse(raw), workoutGoal: null, focusAreas: [], sides: NO_SIDES }));
    }).catch(() => {});
    void supabase.auth.signOut().catch((e) =>
      __DEV__ && console.log('[AppContext] Supabase signOut error:', e)
    );
    AsyncStorage.removeItem(IS_LOGGED_IN_KEY).catch((e) =>
      __DEV__ && console.log('[AppContext] isLoggedIn remove error:', e)
    );
  }, [currentUserId]);

  const performFullReset = useCallback(async (options?: { preserveAuthSession?: boolean }) => {
    const sessionToRestore = options?.preserveAuthSession
      ? (await supabase.auth.getSession()).data.session
      : null;

    try {
      await AsyncStorage.clear();
      if (sessionToRestore?.access_token && sessionToRestore.refresh_token) {
        const { error } = await supabase.auth.setSession({
          access_token: sessionToRestore.access_token,
          refresh_token: sessionToRestore.refresh_token,
        });
        if (error) throw error;
      }
      __DEV__ && console.log('[AppContext] AsyncStorage fully cleared');
    } catch (e) {
      console.error('[AppContext] Error clearing AsyncStorage:', e);
    }
    setUserName('Kody');
    setUserPhotoUri(null);
    setDateOfBirth('');
    setHeightFt(6);
    setHeightIn(0);
    setWeight(164);
    setSex('male');
    setBodyFat(15);
    setFitnessLevel('intermediate');
    setTrainingGoals(['Build Muscle']);
    setWorkoutGoal(null);
    setGoalFinish(true);
    setFocusAreas([]);
    setSides(NO_SIDES);
    setSpecialLifeCase('none');
    setSpecialLifeCaseDetail('');
    setMuscleReadiness(DEFAULT_MUSCLE_READINESS);
    setWorkoutStyle('Strength');
    setTrainingSplit(DEFAULT_SPLIT);
    setTargetDuration(60);
    setRestBetweenSets(0.5);
    setWarmUp(true);
    setCoolDown(true);
    setRecovery(false);
    setAddCardio(false);
    setCoreFinisher(false);
    setAppTheme('dark');
    setReflectWorkoutColor(false);
    setSelectedEquipment({});
    setSavedGyms([]);
    setWorkoutOverride(null);
    setSettingsSaveVersion(0);
    setLastModifyState(null);
    setStreak(1);
    setLastStreakDate(getTodayDateStr());
    setHoursTrainedToday('0h');
    setTargetDone(0);
    setCurrentWorkoutTitle('');
    setSavedWorkouts([]);
    setExercisePreferences({});
    setActivePlan(null);
    setPlanSchedule(null);
    setLoadedWorkout(null);
    setPlannedWorkouts([]);
    setHealthSyncEnabled(false);
    setHealthConnected(false);
    setNotifPrefs({
      dailyEnabled: false,
      dailyHour: 8,
      dailyMinute: 0,
      streakEnabled: false,
      streakHour: 20,
      streakMinute: 0,
      weeklySummaryEnabled: false,
      zealTipsEnabled: true,
    });
    setIsLoggedIn(false);
    setIsGuest(false);
    setOnboardingCompleteState(false);
    setGooglePrefill(null);
    setNewUserResetToken(t => t + 1);
    __DEV__ && console.log('[AppContext] All in-memory state reset to defaults');
  }, []);

  const deleteAccount = useCallback(async () => {
    __DEV__ && console.log('[AppContext] Deleting account — clearing all storage and resetting state');
    if (currentUserId) await clearFirstSyncFlag(currentUserId);
    hydratedForUserRef.current = null;
    gymsPulledForRef.current = null;
    await supabase.auth.signOut().catch((e) =>
      __DEV__ && console.log('[AppContext] Supabase signOut error during delete:', e)
    );
    await performFullReset();
  }, [performFullReset, currentUserId]);

  const resetForNewUser = useCallback(async () => {
    __DEV__ && console.log('[AppContext] Resetting for new user — clearing all storage and state');
    await performFullReset({ preserveAuthSession: true });
  }, [performFullReset]);

  const saveOnboardingProfile = useCallback((profile: {
    userName: string;
    userPhotoUri: string | null;
    dateOfBirth: string;
    heightFt: number;
    heightIn: number;
    weight: number;
    sex: Sex;
    fitnessLevel: FitnessLevel;
    trainingGoals: string[];
    sides: SidesProfile;
    workoutStyle: string;
    selectedEquipment: Record<string, number>;
    /** The gym sign-up set up, saved under this name. Null for No Equipment. */
    gymName: string | null;
    warmUp: boolean;
    coolDown: boolean;
    recovery: boolean;
    addCardio: boolean;
    coreFinisher: boolean;
    healthSyncEnabled?: boolean;
    healthConnected?: boolean;
  }) => {
    setUserName(profile.userName);
    setUserPhotoUri(profile.userPhotoUri);
    setDateOfBirth(profile.dateOfBirth);
    setHeightFt(profile.heightFt);
    setHeightIn(profile.heightIn);
    setWeight(profile.weight);
    setSex(profile.sex);
    setFitnessLevel(profile.fitnessLevel);
    setTrainingGoals(profile.trainingGoals);
    setWorkoutGoal(profile.trainingGoals[0] ?? null);
    setGoalFinish(true);
    setFocusAreas([]);
    setSides(profile.sides);
    setWorkoutStyle(profile.workoutStyle);
    setSelectedEquipment(profile.selectedEquipment);
    setWarmUp(profile.warmUp);
    setCoolDown(profile.coolDown);
    setRecovery(profile.recovery);
    setAddCardio(profile.addCardio);
    setCoreFinisher(profile.coreFinisher);
    setHealthSyncEnabled(profile.healthSyncEnabled ?? false);
    setHealthConnected(profile.healthConnected ?? false);
    const savedGymsForStorage: SavedGym[] = profile.gymName
      ? [{ id: Date.now().toString(), name: profile.gymName, equipment: { ...profile.selectedEquipment } }]
      : [];
    setSavedGyms(savedGymsForStorage);
    const data = {
      userName: profile.userName,
      userPhotoUri: profile.userPhotoUri,
      dateOfBirth: profile.dateOfBirth,
      heightFt: profile.heightFt,
      heightIn: profile.heightIn,
      weight: profile.weight,
      sex: profile.sex,
      bodyFat: 0,
      fitnessLevel: profile.fitnessLevel,
      trainingGoals: profile.trainingGoals,
      workoutGoal: profile.trainingGoals[0] ?? null,
      goalFinish: true,
      focusAreas: [],
      sides: profile.sides,
      specialLifeCase: 'none',
      specialLifeCaseDetail: '',
      muscleReadiness: DEFAULT_MUSCLE_READINESS,
      workoutStyle: profile.workoutStyle,
      trainingSplit: DEFAULT_SPLIT,
      targetDuration: 60,
      restBetweenSets: 0.5,
      warmUp: profile.warmUp,
      coolDown: profile.coolDown,
      recovery: profile.recovery,
      addCardio: profile.addCardio,
      coreFinisher: profile.coreFinisher,
      appTheme: 'dark',
      reflectWorkoutColor: false,
      selectedEquipment: profile.selectedEquipment,
      savedGyms: savedGymsForStorage,
      streak: 1,
      lastStreakDate: getTodayDateStr(),
      hoursTrainedToday: '0h',
      targetDone: 0,
      currentWorkoutTitle: '',
      healthSyncEnabled: profile.healthSyncEnabled ?? false,
      healthConnected: profile.healthConnected ?? false,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(e =>
      __DEV__ && console.log('[AppContext] saveOnboardingProfile error:', e)
    );
    void supabase.auth.getUser().then(({ data: authData, error }) => {
      if (error || !authData.user) return;
      return updateProfile(authData.user.id, {
        name: profile.userName,
        photo_uri: profile.userPhotoUri,
        training_style: profile.workoutStyle,
        fitness_level: profile.fitnessLevel,
        age: getAgeFromDateOfBirth(profile.dateOfBirth),
        goals: profile.trainingGoals,
        onboarding_complete: true,
      });
    }).catch(e =>
      __DEV__ && console.log('[AppContext] remote profile save error:', e)
    );
    __DEV__ && console.log('[AppContext] Saved onboarding profile for', profile.userName);
  }, []);

  const completeOnboarding = useCallback(() => {
    __DEV__ && console.log('[AppContext] Marking onboarding complete');
    setOnboardingCompleteState(true);
    setIsLoggedIn(true);
    void supabase.auth.getUser().then(({ data: authData, error }) => {
      if (error || !authData.user) return;
      return updateProfile(authData.user.id, { onboarding_complete: true });
    }).catch(e =>
      __DEV__ && console.log('[AppContext] remote onboarding save error:', e)
    );
    AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch((e) =>
      __DEV__ && console.log('[AppContext] onboarding save error:', e)
    );
    AsyncStorage.setItem(IS_LOGGED_IN_KEY, 'true').catch((e) =>
      __DEV__ && console.log('[AppContext] isLoggedIn save error on onboarding:', e)
    );
  }, []);

  // Skip sign-in: straight to Home with a local-only profile. Onboarding is
  // marked complete so the app doesn't gate on it; the profile is filled in later.
  const continueAsGuest = useCallback(() => {
    __DEV__ && console.log('[AppContext] Continuing as guest');
    setIsGuest(true);
    setOnboardingCompleteState(true);
    setIsLoggedIn(true);
    AsyncStorage.multiSet([
      [IS_GUEST_KEY, 'true'],
      [ONBOARDING_KEY, 'true'],
      [IS_LOGGED_IN_KEY, 'true'],
      // Ask the profile questions later from a Home card (same key as
      // components/home/FinishProfileCard PROFILE_SETUP_KEY).
      ['@zeal_profile_setup_v1', JSON.stringify({ done: [] })],
    ]).catch((e) => __DEV__ && console.log('[AppContext] guest save error:', e));
  }, []);

  // Called after a guest signs in with Apple/Google. Nothing local is cleared: the
  // existing first-sync (see hydrateFromCloud) pushes the on-device data to the
  // account and merges it with anything already there.
  const finishGuestLink = useCallback(() => {
    __DEV__ && console.log('[AppContext] Guest linked an account');
    setIsGuest(false);
    AsyncStorage.removeItem(IS_GUEST_KEY).catch(() => {});
    completeOnboarding();
  }, [completeOnboarding]);

  const markDayMissed = useCallback((dateStr: string) => {
    setActivePlan(prev => {
      if (!prev) return prev;
      // Avoid duplicates — same guard as markDayCompleted
      if ((prev.missedDays ?? []).includes(dateStr)) return prev;
      const missed = [...(prev.missedDays ?? []), dateStr];
      const updated = { ...prev, missedDays: missed };
      AsyncStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(updated)).catch((e) => __DEV__ && console.warn('[AppContext] Failed to save missed day to plan:', e));
      return updated;
    });
  }, []);

  const markDayCompleted = useCallback((dateStr: string) => {
    setActivePlan(prev => {
      if (!prev) return prev;
      // Avoid duplicates
      if (prev.completedDays?.includes(dateStr)) return prev;
      const completed = [...(prev.completedDays ?? []), dateStr];
      const updated = { ...prev, completedDays: completed };
      AsyncStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(updated)).catch((e) => __DEV__ && console.warn('[AppContext] Failed to save completed day to plan:', e));
      return updated;
    });
  }, []);

  // Auto-detect missed training days: scan past plan days not in completedDays → add to missedDays.
  // Deps on plan id + completedDays.length so it re-runs after each completion but stabilises quickly.
  useEffect(() => {
    if (!activePlan || !planSchedule) return;
    const today = getTodayDateStr();
    const newMissed: string[] = [];
    for (const week of planSchedule.weeks) {
      for (const day of week.days) {
        if (
          !day.is_rest &&
          day.date < today &&
          !(activePlan.completedDays ?? []).includes(day.date) &&
          !(activePlan.missedDays ?? []).includes(day.date)
        ) {
          newMissed.push(day.date);
        }
      }
    }
    if (newMissed.length === 0) return;
    setActivePlan(prev => {
      if (!prev) return prev;
      const combined = [...new Set([...(prev.missedDays ?? []), ...newMissed])];
      const updated = { ...prev, missedDays: combined };
      AsyncStorage.setItem(WORKOUT_PLAN_KEY, JSON.stringify(updated)).catch((e) =>
        __DEV__ && console.warn('[AppContext] Failed to persist auto-detected missed days:', e)
      );
      __DEV__ && console.log(`[AppContext] Auto-marked ${newMissed.length} missed training day(s):`, newMissed);
      return updated;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlan?.id, activePlan?.completedDays?.length, planSchedule]);

  const getTodayPrescription = useCallback((): DayPrescription | null => {
    if (!planSchedule) return null;
    const today = getTodayDateStr();
    for (const week of planSchedule.weeks) {
      for (const day of week.days) {
        if (day.date === today) return day;
      }
    }
    return null;
  }, [planSchedule]);

  // Phase 5b: today's prescription from the dedicated run plan, if any.
  // Returned alongside (not instead of) getTodayPrescription, so a user with
  // both an active workout plan and an active run plan sees both cards.
  const getTodayRunPrescription = useCallback((): DayPrescription | null => {
    if (!runPlanSchedule) return null;
    const today = getTodayDateStr();
    for (const week of runPlanSchedule.weeks) {
      for (const day of week.days) {
        if (day.date === today) return day;
      }
    }
    return null;
  }, [runPlanSchedule]);

  // saveState() only asks for a save. The write happens after the render, so a
  // caller that sets values and saves in the same tap stores the new ones.
  const [saveRequest, setSaveRequest] = useState(0);
  const saveState = useCallback(() => {
    // Never write before the stored profile has loaded: a save fired that early
    // (e.g. WorkoutTrackingContext's cold-start readiness recompute) would
    // overwrite the user's saved profile with the in-memory defaults.
    if (!loaded) {
      __DEV__ && console.log('[AppContext] save skipped: profile not loaded yet');
      return;
    }
    setSaveRequest((n) => n + 1);
  }, [loaded]);

  /** Sets the one goal that shapes lifting workouts, and saves it once it has rendered. */
  const saveFocusAreas = useCallback((areas: string[]) => {
    setFocusAreas(areas);
    setSaveRequest((n) => n + 1);
  }, []);

  /** Changes the Lift, Run or Both answers and saves them once they have rendered. Nothing about plans or history moves. */
  const saveSides = useCallback((change: Partial<SidesProfile>) => {
    setSides((prev) => ({ ...prev, ...change, ...(change.asked && !prev.asked ? { askedOn: localToday() } : {}) }));
    setSaveRequest((n) => n + 1);
    // The daily reminder names the run for a runner, and its words were fixed when it was set.
    const { dailyEnabled, dailyHour, dailyMinute } = notifPrefs;
    if (change.pick && dailyEnabled && (change.pick === 'run') !== (sides.pick === 'run')) void scheduleDailyReminder(dailyHour, dailyMinute, change.pick === 'run');
  }, [notifPrefs, sides.pick]);

  saveSidesRef.current = saveSides;

  const confirmGoal = useCallback((goal: string) => {
    setWorkoutGoal(goal);
    setTrainingGoals([goal]);
    setSaveRequest((n) => n + 1);
  }, []);

  useEffect(() => {
    if (saveRequest === 0) return;
    const data = {
      userName,
      userPhotoUri,
      dateOfBirth,
      heightFt,
      heightIn,
      weight,
      sex,
      bodyFat,
      fitnessLevel,
      trainingGoals,
      workoutGoal,
      goalFinish,
      focusAreas,
      sides,
      specialLifeCase,
      specialLifeCaseDetail,
      activityLevel,
      muscleReadiness,
      workoutStyle,
      trainingSplit,
      targetDuration,
      restBetweenSets,
      warmUp,
      coolDown,
      recovery,
      addCardio,
      coreFinisher,
      appTheme,
      reflectWorkoutColor,
      selectedEquipment,
      savedGyms,
      streak,
      lastStreakDate,
      hoursTrainedToday,
      targetDone,
      currentWorkoutTitle,
      healthSyncEnabled,
      healthConnected,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch((e) =>
      __DEV__ && console.log('[AppContext] save error:', e)
    );
  // Runs once per request, with the values of the render that request caused.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveRequest]);

  // Native controls (switches, sheet buttons, pickers) follow the system
  // appearance, so point it at the chosen theme. "System" hands it back.
  // Fun Mode has one look of its own, always dark, over whatever theme is saved.
  const funOn = useFunOn();
  const glassDrawers = useGlassDrawers((s) => s.on);
  const activePack = useMemo(() => (funOn ? FUN_PACK : findPack(appTheme)), [appTheme, funOn]);

  useEffect(() => {
    const scheme = activePack ? activePack.mode
      : appTheme === 'system' ? 'unspecified'
      : appTheme === 'light' ? 'light'
      : 'dark';
    Appearance.setColorScheme?.(scheme);
  }, [appTheme, activePack]);

  const effectiveTheme = useMemo(() => {
    const isDark = activePack ? activePack.mode === 'dark'
      : appTheme === 'system' ? systemScheme === 'dark'
      : appTheme !== 'light'; // Dark, or a theme that no longer exists
    const styleAccent = reflectWorkoutColor && !activePack?.signature ? WORKOUT_STYLE_COLORS[workoutStyle] : undefined;
    const accent = styleAccent ?? activePack?.accent ?? Colors.accent;
    return { colors: resolveColors(isDark, activePack), accent, isDark, look: resolveLook(isDark, activePack, glassDrawers) };
  }, [appTheme, activePack, systemScheme, workoutStyle, reflectWorkoutColor, glassDrawers]);

  // The saved Change Workout choices win on the day they were set. Later, with a plan, the plan takes over.
  // Without one, style, time and rest are kept, but the day ("Pull") and muscles were for that day only:
  // the split carries on by itself.
  const today = useToday();
  const effectiveLastModify = useMemo<LastModifyState | null>(() => {
    if (!lastModifyState || (lastModifyState.setDate ?? '') >= today) return lastModifyState;
    if (activePlan) return null;
    const { style, split } = lastModifyState;
    return { ...lastModifyState, split: split && !isOneDayPick(style, split) ? split : undefined, muscles: [] };
  }, [lastModifyState, activePlan, today]);

  return useMemo(
    () => ({
      userName,
      setUserName,
      userPhotoUri,
      setUserPhotoUri,
      dateOfBirth,
      setDateOfBirth,
      heightFt,
      setHeightFt,
      heightIn,
      setHeightIn,
      weight,
      setWeight,
      sex,
      setSex,
      bodyFat,
      setBodyFat,
      fitnessLevel,
      setFitnessLevel,
      trainingGoals,
      setTrainingGoals,
      workoutGoal,
      confirmGoal,
      goalFinish,
      focusAreas,
      saveFocusAreas,
      sides,
      saveSides,
      setGoalFinish,
      specialLifeCase,
      setSpecialLifeCase,
      specialLifeCaseDetail,
      setSpecialLifeCaseDetail,
      activityLevel,
      setActivityLevel,
      muscleReadiness,
      setMuscleReadiness,
      workoutStyle,
      setWorkoutStyle,
      trainingSplit,
      setTrainingSplit,
      targetDuration,
      setTargetDuration,
      restBetweenSets,
      setRestBetweenSets,
      warmUp,
      setWarmUp,
      coolDown,
      setCoolDown,
      recovery,
      setRecovery,
      addCardio,
      setAddCardio,
      coreFinisher,
      setCoreFinisher,
      appTheme,
      setAppTheme,
      reflectWorkoutColor,
      setReflectWorkoutColor,
      selectedEquipment,
      setSelectedEquipment,
      savedGyms,
      setSavedGyms,
      effectiveTheme,
      saveState,
      loaded,
      workoutOverride,
      applyWorkoutOverride,
      clearWorkoutOverride,
      settingsSaveVersion,
      bumpSettingsSaveVersion,
      saveSettingsToStorage,
      streak,
      setStreak,
      lastStreakDate,
      setLastStreakDate,
      hoursTrainedToday,
      setHoursTrainedToday,
      targetDone,
      setTargetDone,
      currentWorkoutTitle,
      setCurrentWorkoutTitle,
      savedWorkouts,
      saveSavedWorkouts,
      exercisePreferences,
      saveExercisePreferences,
      activePlan,
      planSchedule,
      saveActivePlan,
      // Phase 5b: parallel run-plan slots
      activeRunPlan,
      runPlanSchedule,
      saveActiveRunPlan,
      getTodayRunPrescription,
      onboardingComplete,
      completeOnboarding,
      isLoggedIn,
      login,
      logout,
      isGuest,
      continueAsGuest,
      finishGuestLink,
      markDayMissed,
      markDayCompleted,
      getTodayPrescription,
      healthSyncEnabled,
      setHealthSyncEnabled,
      healthConnected,
      setHealthConnected,
      notifPrefs,
      saveNotifPrefs,
      loadedWorkout,
      setLoadedWorkout,
      lastModifyState: effectiveLastModify,
      saveLastModifyState,
      clearLastModifyState,
      plannedWorkouts,
      savePlannedWorkout,
      deletePlannedWorkout,
      getPlannedWorkoutForDate,
      googlePrefill,
      setGooglePrefill,
      deleteAccount,
      resetForNewUser,
      saveOnboardingProfile,
      newUserResetToken,
      planGenProgress,
      startPlanGeneration,
      clearPlanGenProgress,
      cancelPlanGeneration,
      // Cloud sync
      currentUserId,
    }),
    [
      userName, userPhotoUri, dateOfBirth, heightFt, heightIn, weight, sex, bodyFat,
      fitnessLevel, trainingGoals, workoutGoal, confirmGoal, goalFinish, focusAreas, saveFocusAreas, sides, saveSides, specialLifeCase, specialLifeCaseDetail,
      muscleReadiness, workoutStyle, trainingSplit, targetDuration, restBetweenSets,
      warmUp, coolDown, recovery, addCardio, coreFinisher, setCoreFinisher, appTheme, reflectWorkoutColor,
      selectedEquipment, savedGyms, effectiveTheme, saveState, loaded,
      workoutOverride, applyWorkoutOverride, clearWorkoutOverride,
      settingsSaveVersion, bumpSettingsSaveVersion, saveSettingsToStorage,
      streak, setStreak, lastStreakDate, setLastStreakDate,
      hoursTrainedToday, setHoursTrainedToday,
      targetDone, setTargetDone,
      currentWorkoutTitle, setCurrentWorkoutTitle,
      savedWorkouts, saveSavedWorkouts,
      exercisePreferences, saveExercisePreferences,
      onboardingComplete, completeOnboarding,
      isLoggedIn, login, logout, isGuest, continueAsGuest, finishGuestLink,
      activePlan, planSchedule, saveActivePlan,
      activeRunPlan, runPlanSchedule, saveActiveRunPlan, getTodayRunPrescription,
      markDayMissed, markDayCompleted, getTodayPrescription,
      healthSyncEnabled, setHealthSyncEnabled, healthConnected, setHealthConnected,
      notifPrefs, saveNotifPrefs,
      loadedWorkout, setLoadedWorkout,
      effectiveLastModify, saveLastModifyState, clearLastModifyState,
      plannedWorkouts, savePlannedWorkout, deletePlannedWorkout, getPlannedWorkoutForDate,
      googlePrefill, setGooglePrefill, deleteAccount, resetForNewUser, saveOnboardingProfile, newUserResetToken,
      planGenProgress, startPlanGeneration, clearPlanGenProgress, cancelPlanGeneration,
      currentUserId,
    ]
  );
});

export function useZealTheme() {
  const { effectiveTheme } = useAppContext();
  return effectiveTheme;
}
