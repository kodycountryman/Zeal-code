import { applyPlanLoad, normalWeekSet, percentBaseWeight, plannedFor, type PlannedSet } from '@/services/planLoad';
import type { ZealExercise } from '@/mocks/exerciseDatabase';
import { useMidwayUndo } from '@/services/midwayUndo';
import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Platform, AppState, type AppStateStatus } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAppContext } from '@/context/AppContext';
import * as CloudSync from '@/services/cloudSync';
import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import { saveSessionToHealth } from '@/services/healthSync';
import type { HealthPatch } from '@/services/healthMerge';
import { recordsBeaten, withoutRecords } from '@/services/setRecords';
import { generateWorkoutAsync } from '@/services/aiWorkoutGenerator';
import { firstWeight, generateWorkout, generateCoreFinisherFromEngine } from '@/services/workoutEngine';
import { weightCapFor, type EquipmentSelection } from '@/services/equipment';
import type { WorkoutPlan } from '@/context/AppContext';
import { planGear, tripOn } from '@/services/planTrip';
import { buildTrainingLog, buildFeedbackData } from '@/services/feedbackProjection';
import { PRO_STYLES_SET } from '@/services/proGate';
import { useSubscription } from '@/context/SubscriptionContext';
import { scheduleRestCompleteNotification, cancelRestCompleteNotification } from '@/services/notificationService';
import { buildCreativeWorkoutTitle } from '@/services/workoutTitle';
import {
  recalculateReadinessFromHistory,
  normalizeSetCounts,
  broadMuscleNamesFromRawCounts,
} from '@/utils/muscleReadiness';
import { todaysSplit } from '@/utils/training';
import { toSplitChoice } from '@/services/splitCycle';
import { useToday } from '@/hooks/useToday';
import { useAffinityStore } from '@/services/exerciseAffinity';
import { toast } from '@/services/toast';
import { sayWorkout, stopWorkoutVoice } from '@/services/workoutVoice';
import { workoutProgressCues, workoutSummaryLine, type WorkoutProgress } from '@/services/voiceWording';
import { registerWeeklyVolumeProvider } from '@/services/workoutEngine';
import { weeklySetsByMuscle } from '@/utils/weeklyVolume';
import { useFirstSessions } from '@/hooks/useFirstSessions';
import { suggestLoad, setLoadFactor, minLoadFor, roundLoad, roleFromExercise, type LoadRole, type LoggedSet } from '@/services/loadSuggestion';
import { isTrainDay, nextTrainSession, stepMetric } from '@/services/workoutSession';
import { warmupRows, retargetWarmups, isWarmupIndex, warmupSlot, type WarmupFit } from '@/services/warmupSets';
import { usePartnerSession } from '@/services/partners';
import { setPlace, useSessionScreen } from '@/services/sessionScreen';
import {
  CLOCK_KEY, NO_PLACE, SESSION_KEY, SessionKeeper, dayOf, forgetSession, progressMark, readSession, sessionEnd, trainedWhileClosed,
  type ClosedAt, type SavedSession, type SessionPlace,
} from '@/services/workoutRecovery';

const HISTORY_KEY = '@zeal_workout_history_v1';

// "8-12" style prescriptions: prefill sets on a fatigue ramp — top of the
// range while fresh, bottom of the range on the last set.
function parseRepsRange(reps: string): { min: number; max: number } | null {
  const m = (reps ?? '').match(/^\s*(\d+)\s*[-–]\s*(\d+)/);
  if (!m) return null;
  const a = parseInt(m[1], 10);
  const b = parseInt(m[2], 10);
  if (!a || !b || a === b) return null;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

/** Items of `a`, then the items of `b` whose key isn't already present. */
function mergeUnique<T>(a: T[], b: T[], key: (item: T) => string): T[] {
  const seen = new Set(a.map(key));
  return [...a, ...b.filter(item => !seen.has(key(item)))];
}

function rampedReps(range: { min: number; max: number }, setIndex: number, totalSets: number): number {
  if (totalSets <= 1) return range.max;
  return Math.round(range.max - (setIndex * (range.max - range.min)) / (totalSets - 1));
}
const PR_KEY = '@zeal_pr_history_v1';
const WEEKLY_HOURS_KEY = '@zeal_weekly_hours_v1';
const SEEN_HEALTH_IMPORTS_KEY = '@zeal_health_seen_imports_v1';
/** Persists today’s generated workout + title until local calendar day changes (survives app kill). */
const DAILY_GENERATED_SNAPSHOT_KEY = '@zeal_daily_generated_workout_v1';

interface DailyGeneratedSnapshot {
  date: string;
  workout: GeneratedWorkout;
  title?: string;
}

export type DifficultyLevel = 'easy' | 'moderate' | 'hard' | 'brutal';
export type PostWorkoutStep = 'prs' | 'feedback' | 'save' | null;

export const STAR_MULTIPLIERS: Record<number, number> = {
  1: 0.8,
  2: 0.9,
  3: 1.0,
  4: 1.2,
  5: 1.4,
};

export interface SetLog {
  setNumber: number;
  weight: number;
  reps: number;
  done: boolean;
}

export interface WarmupLog extends SetLog {
  /** Share of the working weight; cleared once the weight is set by hand. */
  share?: number;
}

export interface ExerciseLog {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  /** Helper muscles (triceps on a press); they colour the finish map lightly. */
  secondaryMuscles?: string[];
  sets: SetLog[];
  /** Lighter sets before the working ones. Kept apart so they never count toward records, volume or set totals. */
  warmups?: WarmupLog[];
  warmupFit?: WarmupFit;
  timeCap?: string;
  scoreRounds?: string;
  notes?: string;
  duration?: string;
  distance?: string;
  completed: boolean;
  prHit: boolean;
  /** The plan week's load factor when this was logged, so heavier and lighter weeks don't move your normal. */
  planLoadFactor?: number;
  /** Lifts set as a percent of your max: the reps, and any set-by-set weights, they were built with. */
  planReps?: number;
  planRir?: number;
  plannedLoads?: PlannedSet[];
  /** The prescribed set count when this log was built, so a set you removed isn't added back. */
  plannedSets?: number;
}

export interface PersonalRecord {
  exerciseName: string;
  type: 'weight' | 'reps' | 'volume';
  value: number;
  date: string;
  sessionId: string;
}

export interface WorkoutLog {
  id: string;
  date: string;
  workoutName: string;
  workoutStyle: string;
  split: string;
  duration: number;
  exercises: ExerciseLog[];
  totalSets: number;
  totalVolume: number;
  prsHit: number;
  trainingScore: number;
  difficulty: DifficultyLevel;
  starRating: number;
  rpe: number;
  whatWentWell: string[];
  isManualLog?: boolean;
  /** Only on workouts saved when partners had names. */
  partnerName?: string;
  calories?: number;
  muscleGroups?: string[];
  muscleSetCounts?: Record<string, number>; // muscle name → completed sets
  /** Sets that worked a muscle as a helper (broad names). Only the finish map reads it. */
  muscleHelperSets?: Record<string, number>;
  startTime?: string;
  // ── Advanced manual-log fields (populated by LogPreviousWorkoutDrawer) ──
  /** ISO timestamp — paired with startTime when user captures both. */
  endTime?: string;
  /** bpm — optional wearable metric backfilled in Advanced mode. */
  averageHeartRate?: number | null;
  /** bpm — optional wearable metric backfilled in Advanced mode. */
  maxHeartRate?: number | null;
  /** Meters — unit-agnostic storage (RunLog does the same). Form converts
   *  from user's preferred mi/km at save time. */
  distanceMeters?: number | null;
  /** Free-text reflection — Advanced mode only. */
  notes?: string;
  // ── Post-workout overhaul fields (populated by PostWorkoutSheet) ──
  /** 1-tap subjective state captured post-workout. Display-only — does not
   *  affect training score. */
  mood?: 'rough' | 'low' | 'neutral' | 'good' | 'great';
  /** Trained on a plan rest day (revealed from behind the rest-day frost). The
   *  plan's rest day stays a rest day; the session still counts for history. */
  isBonus?: boolean;
  /** Muscles the user flagged as currently sore. Lowercase canonical ids
   *  matching MUSCLE_GROUPS. Feeds Muscle Readiness on save. */
  soreMuscles?: string[];
  /** Whether the user actually engaged with the post-workout sheet. False/
   *  undefined means "saved with defaults — show Add Feedback CTA in
   *  WorkoutLogDetail". True means the user touched at least one input. */
  feedbackComplete?: boolean;
  /** Set when the log was pulled in from Apple Health / Health Connect, e.g. "Apple Watch". */
  importedFrom?: string;
  /** Health workout whose data was merged into this session. */
  healthWorkoutId?: string;
  /** Where merged heart rate or calories came from, e.g. "Apple Watch". */
  healthSource?: string;
}

export interface HealthImportItem {
  id: string;
  startDate: string;
  endDate: string;
  duration: number;
  activityType: string;
  calories?: number;
  sourceName?: string;
  suggestedStyle: string;
  dateStr: string;
}

export interface DuplicateCandidate {
  id: string;
  healthImport: HealthImportItem;
  zealLog: WorkoutLog;
}

export interface TrainingScoreBreakdown {
  basePoints: number;
  volumePoints: number;
  intensityPoints: number;
  prBonus: number;
  difficultyMultiplier: number;
  finalScore: number;
}

export function mapHealthActivityToZealStyle(activityType: string): string {
  const s = activityType.toLowerCase();
  if (s.includes('pilates')) return 'Pilates';
  if (s.includes('hyrox')) return 'Hyrox';
  if (s.includes('yoga') || s.includes('stretch') || s.includes('flexib') || s.includes('mobil')) return 'Mobility';
  if (s.includes('hiit') || s.includes('high intensity')) return 'HIIT';
  if (s.includes('crossfit') || s.includes('cross train') || s.includes('crosstraining') || s.includes('functional')) return 'CrossFit';
  if (s.includes('run') || s.includes('walk') || s.includes('cycl') || s.includes('cardio') || s.includes('rowing') || s.includes('elliptical') || s.includes('stair') || s.includes('swim')) return 'Cardio';
  if (s.includes('strength') || s.includes('weight') || s.includes('traditional') || s.includes('resistance')) return 'Strength';
  return 'Strength';
}

function doTimesOverlap(
  healthStart: Date,
  healthEnd: Date,
  zealStartISO: string,
  zealDurationMin: number,
  toleranceMs: number = 25 * 60 * 1000,
): boolean {
  const zealStart = new Date(zealStartISO);
  const zealEnd = new Date(zealStart.getTime() + zealDurationMin * 60 * 1000);
  return (
    healthStart.getTime() <= zealEnd.getTime() + toleranceMs &&
    healthEnd.getTime() >= zealStart.getTime() - toleranceMs
  );
}

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/** The session score. A later rating re-runs it from the saved log's own numbers. */
function scoreWorkout(elapsedSec: number, totalSets: number, totalVolume: number, prCount: number, starRating: number): TrainingScoreBreakdown {
  const basePoints = Math.floor(elapsedSec / 300);
  const volumePoints = Math.floor(totalSets / 20);
  const intensityPoints = Math.floor(totalVolume / 1000);
  const prBonus = prCount * 3;

  const multiplier = STAR_MULTIPLIERS[starRating] ?? 1.0;
  const raw = basePoints + volumePoints + intensityPoints + prBonus;
  const hasWork = totalSets > 0 || elapsedSec > 120;
  const finalScore = Math.min(50, Math.max(hasWork ? 1 : 0, Math.round(raw * multiplier)));

  __DEV__ && console.log('[Tracking] Score calc: base=', basePoints, 'vol=', volumePoints, 'int=', intensityPoints, 'pr=', prBonus, 'mul=', multiplier, 'raw=', raw, 'final=', finalScore);

  return { basePoints, volumePoints, intensityPoints, prBonus, difficultyMultiplier: multiplier, finalScore };
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getWeekStart(): string {
  const d = new Date();
  const weekStart = new Date(d);
  weekStart.setDate(d.getDate() - d.getDay());
  return `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`;
}

function epley1RM(weight: number, reps: number): number {
  if (reps <= 1) return weight;
  return weight * (1 + reps / 30);
}

function weightAtReps(oneRM: number, reps: number): number {
  if (reps <= 1) return oneRM;
  return oneRM / (1 + reps / 30);
}

function parseEngineSuggestedWeight(raw: string): number {
  if (!raw || raw === 'BW' || raw === 'Bodyweight') return 0;
  const match = raw.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

function getOverloadIncrement(exercise: WorkoutExercise): number {
  if (exercise.movementType === 'heavyCompound') return 10;
  if (exercise.movementType === 'moderateCompound') return 5;
  return 2.5; // isolation
}

function getRoundingStep(exercise: WorkoutExercise): number {
  return exercise.equipment?.toLowerCase().includes('dumbbell') ? 2.5 : 5;
}

const BODY_SUPPORT = new Set<string>(['bodyweight', 'pull_up_bar', 'dip_station']);

/** What's within reach today: the trip's equipment while traveling. */
function gearToday(plan: WorkoutPlan | null, own: EquipmentSelection): { equipment: EquipmentSelection; away: boolean } {
  const trip = tripOn(plan, getTodayStr());
  return { equipment: trip?.equipment ?? own, away: !!trip };
}

/** The suggestion, held to the heaviest dumbbell or kettlebell owned. */
function getSuggestedWeight(
  { equipment, away }: { equipment: EquipmentSelection; away: boolean },
  ...args: Parameters<typeof idealSuggestedWeight>
): ReturnType<typeof idealSuggestedWeight> & { capped?: boolean } {
  const [exercise] = args;
  // No weight column (reps only, holds, cardio) means no weight, whatever an older log says.
  if (!stepMetric(exercise).showWeight) return { suggestedWeight: 0, lastWeight: 0, lastReps: 0, oneRepMax: 0 };
  const suggestion = idealSuggestedWeight(...args);
  const fromName = (exercise.equipment ?? '').toLowerCase().includes('dumbbell') ? ['dumbbell'] : [];
  const cap = weightCapFor({ equipment_required: exercise.exerciseRef?.equipment_required ?? fromName }, equipment);
  // "capped" tells callers not to round the weight up past what is owned.
  // A weight you have already lifted is proof you have it: the owned list never holds you below it.
  // Away from home it proves nothing about the hotel's rack.
  const limit = cap === null ? null : away ? cap : Math.max(cap, suggestion.lastWeight);
  return limit === null || suggestion.suggestedWeight <= limit ? suggestion : { ...suggestion, suggestedWeight: limit, capped: true };
}

function idealSuggestedWeight(
  exercise: WorkoutExercise,
  prHistory: PersonalRecord[],
  workoutHistory: WorkoutLog[],
  fitnessLevel: string,
  sex: string,
  bodyweightLbs: number,
  style: string = 'Strength',
): { suggestedWeight: number; lastWeight: number; lastReps: number; oneRepMax: number } {
  const targetReps = parseInt(exercise.reps, 10) || 8;
  const roundTo = getRoundingStep(exercise);
  const isDumbbellLift = (exercise.equipment ?? '').toLowerCase().includes('dumbbell');
  const increment = getOverloadIncrement(exercise);
  const role: LoadRole = roleFromExercise(exercise.movementType, exercise.equipment);

  // A move that lifts your own body: added weight comes only from your logs.
  const gear = exercise.exerciseRef?.equipment_required;
  const bodySupported = !!gear && gear.every(g => BODY_SUPPORT.has(g));
  if (bodySupported) {
    // If you did it unweighted last time, stay unweighted: an older weighted set doesn't come back.
    let lastDate = '';
    let lastWeighted = true;
    for (const log of workoutHistory) {
      const done = log.exercises.find(e => e.exerciseName === exercise.name)?.sets.filter(st => st.done && st.reps > 0);
      if (done?.length && log.date > lastDate) { lastDate = log.date; lastWeighted = done.some(st => st.weight > 0); }
    }
    if (!lastWeighted) return { suggestedWeight: 0, lastWeight: 0, lastReps: 0, oneRepMax: 0 };
  }

  // Everything you've logged for this exercise (the calculator weighs recent sessions most).
  const history: LoggedSet[] = [];
  // What was really lifted, for "last time": the history itself holds normal-week weights.
  const lifted: { date: string; normal: LoggedSet; weight: number; reps: number }[] = [];
  for (const log of workoutHistory) {
    const exerciseLog = log.exercises.find(e => e.exerciseName === exercise.name);
    if (!exerciseLog) continue;
    exerciseLog.sets.forEach((st, i) => {
      if (!st.done || !(st.weight > 0) || !(st.reps > 0)) return;
      const { factor, planned } = plannedFor(exerciseLog, i);
      const normal = { date: log.date, ...normalWeekSet({ weight: st.weight, reps: st.reps }, factor, roundTo, planned) };
      history.push(normal);
      lifted.push({ date: log.date, normal, weight: st.weight, reps: st.reps });
    });
  }
  // No logged sets? A personal record still tells us what you can do.
  if (history.length === 0) {
    const exercisePRs = prHistory.filter(pr => pr.exerciseName === exercise.name);
    const weightPR = exercisePRs.find(pr => pr.type === 'weight');
    const repsPR = exercisePRs.find(pr => pr.type === 'reps');
    if (weightPR) history.push({ date: weightPR.date, weight: weightPR.value, reps: repsPR?.value ?? targetReps });
  }

  // This week's weight, never lighter than the empty bar.
  const lightest = minLoadFor(exercise.equipment ?? '', roundTo);
  const plannedWeight = (normal: number) =>
    exercise.planLoadFactor ? Math.max(Math.min(normal, lightest), applyPlanLoad(normal, exercise.planLoadFactor, roundTo)) : normal;

  const engineWeight = parseEngineSuggestedWeight(exercise.suggestedWeight);
  if (history.length > 0) {
    const range = parseRepsRange(exercise.reps);
    const r = suggestLoad({
      // In a range, the middle of it is enough to move up.
      stepUpReps: range ? Math.ceil((range.min + range.max) / 2) : targetReps,
      targetReps, style, role, step: roundTo, increment, history, minWeight: minLoadFor(exercise.equipment ?? '', roundTo),
      dumbbell: isDumbbellLift,
      standards: { bodyweightLbs, sex, fallbackLbs: engineWeight || undefined },
    });
    if (r.basis === 'history' || r.basis === 'detrained') {
      __DEV__ && console.log(`[Suggest] ${exercise.name}: e1RM=${r.e1rm}, RIR ${r.rir}, ${r.basis} → ${r.weight}`);
      // History reads as normal-week weights; this week's factor goes on top.
      const last = lifted
        .filter(l => l.normal.weight === r.lastWeight && l.normal.reps === r.lastReps)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        // A percent lift reads straight off your estimated max; the usual rep-to-rep nudges would add to it.
        suggestedWeight: plannedWeight(exercise.planReps ? Math.max(r.stepUp, percentBaseWeight(r.e1rm, exercise.planReps, exercise.planRir ?? 0)) : r.weight),
        lastWeight: last?.weight ?? r.lastWeight,
        lastReps: last?.reps ?? r.lastReps,
        oneRepMax: r.e1rm,
      };
    }
  }

  // No usable history: the generator's weight (same calculator, from bodyweight and standards).
  if (engineWeight > 0) {
    __DEV__ && console.log(`[Suggest] ${exercise.name} (no data, engine): engineLoad=${engineWeight}`);
    return { suggestedWeight: engineWeight, lastWeight: 0, lastReps: 0, oneRepMax: 0 };
  }

  // A move that lifts your own body starts at no added weight.
  if (bodySupported) return { suggestedWeight: 0, lastWeight: 0, lastReps: 0, oneRepMax: 0 };

  // A swap, an added move or a stand-in: the same first weight a newly built workout would give it.
  const ref = exercise.exerciseRef as Partial<ZealExercise> | null;
  if (ref?.default_load_table && ref.equipment_required && ref.primary_muscles) {
    const first = firstWeight(ref as ZealExercise, { targetReps, style, role, sex, fitnessLevel, bodyweightLbs });
    return { suggestedWeight: first > 0 ? plannedWeight(first) : 0, lastWeight: 0, lastReps: 0, oneRepMax: 0 };
  }

  // Tier 4: Bodyweight-scaled defaults, for moves you made yourself
  const bw = bodyweightLbs > 0 ? bodyweightLbs : 160; // fallback if not set
  const isHeavyCompound = exercise.movementType === 'heavyCompound';
  const isModerateCompound = exercise.movementType === 'moderateCompound';
  const isLowerBody = ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Legs'].includes(exercise.muscleGroup);
  const isUpperBack = ['Back', 'Lats', 'Traps'].includes(exercise.muscleGroup);
  const isChestShoulder = ['Chest', 'Shoulders'].includes(exercise.muscleGroup);
  const isArms = ['Biceps', 'Triceps', 'Forearms'].includes(exercise.muscleGroup);

  let multiplier: number;
  if (isHeavyCompound && isLowerBody) multiplier = 0.75;
  else if (isHeavyCompound && isUpperBack) multiplier = 0.55;
  else if (isHeavyCompound && isChestShoulder) multiplier = 0.50;
  else if (isModerateCompound && isLowerBody) multiplier = 0.45;
  else if (isModerateCompound) multiplier = 0.35;
  else if (isArms) multiplier = 0.12;
  else multiplier = 0.15;

  const sexMul = sex === 'female' ? 0.6 : 1.0;
  const levelMul = fitnessLevel === 'beginner' ? 0.6 : fitnessLevel === 'advanced' ? 1.4 : 1.0;
  const suggested = Math.max(5, Math.round(bw * multiplier * sexMul * levelMul / roundTo) * roundTo);
  __DEV__ && console.log(`[Suggest] ${exercise.name} (no data, BW-scaled): BW=${bw}, mul=${multiplier}, suggested=${suggested}`);
  return { suggestedWeight: plannedWeight(suggested), lastWeight: 0, lastReps: 0, oneRepMax: 0 };
}

export const [WorkoutTrackingProvider, useWorkoutTracking] = createContextHook(() => {
  const ctx = useAppContext();
  const currentWorkoutTitleRef = useRef(ctx.currentWorkoutTitle);
  currentWorkoutTitleRef.current = ctx.currentWorkoutTitle;
  const { hasPro, proStatusReady } = useSubscription();

  const [isWorkoutActive, setIsWorkoutActive] = useState<boolean>(false);
  const [_workoutStartTime, setWorkoutStartTime] = useState<number>(0);
  // workoutElapsed and restTimeRemaining are tracked via refs only (workoutElapsedRef, restRemainingRef)
  // to avoid re-rendering the entire context tree every 500ms.
  // Components that need live values use useWorkoutElapsed() or useRestTimeRemaining() hooks.
  const [isPaused, setIsPaused] = useState<boolean>(false);

  const [restTimeTotal, setRestTimeTotal] = useState<number>(0);
  const [isRestActive, setIsRestActive] = useState<boolean>(false);
  const [showRestTimer, setShowRestTimer] = useState<boolean>(false);
  const [isTimerMinimized, setIsTimerMinimized] = useState<boolean>(false);
  const [autoRestTimer, setAutoRestTimer] = useState<boolean>(true);
  const autoRestTimerRef = useRef<boolean>(true);

  const [exerciseLogs, setExerciseLogs] = useState<Record<string, ExerciseLog>>({});
  const [expandedExercise, setExpandedExercise] = useState<string | null>(null);

  const [postWorkoutStep, setPostWorkoutStep] = useState<PostWorkoutStep>(null);
  /** True when the summary drawer shows a saved workout (opened from history), false right after finishing one. */
  const [postWorkoutIsPast, setPostWorkoutIsPast] = useState(false);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>('moderate');
  const [selectedStarRating, setSelectedStarRating] = useState<number>(3);
  const [selectedRpe, setSelectedRpe] = useState<number>(6);
  const [whatWentWell, setWhatWentWell] = useState<string[]>([]);
  const [sessionScoreBreakdown, setSessionScoreBreakdown] = useState<TrainingScoreBreakdown | null>(null);
  const [sessionPRs, setSessionPRs] = useState<PersonalRecord[]>([]);
  const [confirmedPRs, setConfirmedPRs] = useState<PersonalRecord[]>([]);
  // Id of the WorkoutLog that the post-workout sheet is currently bound to.
  // Set by beginPostWorkout (live finish) and openFeedbackForLog (retroactive
  // entry from WorkoutLogDetail). applyFeedbackPatch reads this to know which
  // log to mutate.
  const [lastSavedLogId, setLastSavedLogId] = useState<string | null>(null);

  const [workoutHistory, setWorkoutHistory] = useState<WorkoutLog[]>([]);
  // The engine reads this week's per-muscle sets to steer volume toward weekly targets.
  const workoutHistoryForVolumeRef = useRef<WorkoutLog[]>([]);
  workoutHistoryForVolumeRef.current = workoutHistory;
  useEffect(() => {
    registerWeeklyVolumeProvider(() => weeklySetsByMuscle(workoutHistoryForVolumeRef.current));
    return () => registerWeeklyVolumeProvider(null);
  }, []);
  const [prHistory, setPrHistory] = useState<PersonalRecord[]>([]);
  const [weeklyHoursMin, setWeeklyHoursMin] = useState<number>(0);

  const [activeWorkout, setActiveWorkout] = useState<GeneratedWorkout | null>(null);
  const [currentGeneratedWorkout, setCurrentGeneratedWorkoutState] = useState<GeneratedWorkout | null>(null);
  // The style of the workout on screen, for the suggested-weight calculator (read via ref so callbacks don't re-create).
  const workoutStyleRef = useRef<string>('Strength');
  workoutStyleRef.current = currentGeneratedWorkout?.style ?? ctx.workoutStyle;
  const [isGeneratingWorkout, setIsGeneratingWorkout] = useState(false);
  const generatedForDateRef = useRef<string | null>(null);
  const generationReqIdRef = useRef(0);
  const generationInFlightRef = useRef(false);
  const proWaitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** False until AsyncStorage daily snapshot has been read (avoids duplicate generation on cold start). */
  const snapshotHydratedRef = useRef(false);
  /** Today's workout was read from disk on launch. */
  const savedTodayFoundRef = useRef(false);
  const pendingEnsureAfterHydrateRef = useRef(false);
  const ensureTodayWorkoutGeneratedRef = useRef<() => void>(() => {});

  const ensureTodayWorkoutGenerated = useCallback(async () => {
    // Re-entrancy guard for quick tab presses.
    if (isGeneratingWorkout) return;
    if (generationInFlightRef.current) return;
    // The ref too: a workout just brought back is not in this closure yet.
    if (isWorkoutActive || sessionRef.current) return;

    if (!snapshotHydratedRef.current) {
      pendingEnsureAfterHydrateRef.current = true;
      return;
    }

    // Avoid generating with a wrong entitlement snapshot on fresh open.
    if (!proStatusReady) {
      if (!proWaitTimerRef.current) {
        proWaitTimerRef.current = setTimeout(() => {
          proWaitTimerRef.current = null;
          ensureTodayWorkoutGeneratedRef.current();
        }, 250);
      }
      return;
    }

    const todayStr = getTodayStr();
    const hasPlan = !!ctx.activePlan;
    const ov = ctx.workoutOverride;

    // Drop stale workout if calendar day rolled (e.g. app left open past midnight).
    if (currentGeneratedWorkout) {
      const refDay = generatedForDateRef.current;
      if (refDay === todayStr) {
        // Already have a workout generated for today — keep it.
        return;
      } else if (refDay !== null && refDay !== todayStr) {
        setCurrentGeneratedWorkout(null);
        generatedForDateRef.current = null;
        void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
      } else {
        // refDay is null — workout loaded from snapshot hydration
        generatedForDateRef.current = todayStr;
        return;
      }
    }

    // Rest day, or a day with only a run: never build from the rest prescription. It has no style or split,
    // and the engine takes those from the prescription, so the workout came out
    // empty. Pull the next planned session forward instead (the Train tab shows
    // it behind the rest-day frost); with none left, use the user's settings.
    const scheduledRx = ctx.getTodayPrescription();
    const todayPrescription = hasPlan && scheduledRx && !isTrainDay(scheduledRx)
      ? nextTrainSession(ctx.planSchedule, todayStr)
      : scheduledRx;
    const lm = ctx.lastModifyState;

    // Mimic the effective-params logic from the Workout tab.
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
    const effectiveSplit = todaysSplit(rawSplit, effectiveStyle, ctx.muscleReadiness, workoutHistory);
    const effectiveDuration = ov?.duration ?? (
      hasPlan && todayPrescription?.target_duration
        ? todayPrescription.target_duration
        : (lm?.duration ?? ctx.targetDuration)
    );
    const effectiveRest = ov?.rest ?? (lm?.rest ?? ctx.restBetweenSets);
    const effectiveMuscles = hasPlan ? [] : (lm?.muscles ?? []);

    const prescription = (!ov && hasPlan) ? todayPrescription : null;

    // Use plan's stored equipment for plan workouts; fall back to user's global settings
    // (or the trip's, while traveling).
    const { equipment: effectiveEquipment, travel } = (prescription && hasPlan)
      ? planGear(ctx.activePlan, ctx.selectedEquipment, prescription.date)
      : { equipment: ctx.selectedEquipment, travel: false };

    const params = {
      style: effectiveStyle,
      split: effectiveSplit,
      targetDuration: effectiveDuration,
      restSlider: effectiveRest,
      availableEquipment: effectiveEquipment,
      travel,
      fitnessLevel: ctx.fitnessLevel,
      sex: ctx.sex,
      specialLifeCase: ctx.specialLifeCase,
      specialLifeCaseDetail: ctx.specialLifeCaseDetail,
      warmUp: ctx.warmUp,
      coolDown: ctx.coolDown,
      recovery: ctx.recovery,
      addCardio: ctx.addCardio,
      goal: ctx.workoutGoal,
      goalFinish: ctx.goalFinish,
      focusAreas: ctx.focusAreas,
      specificMuscles: effectiveMuscles,
      seedOffset: 0,
      // Pass plan phase context so generation matches current training phase
      planPhase: prescription?.phase,
      volumeModifier: prescription?.volume_modifier,
      // ── Closed-loop feedback signals ──
      // exercisePreferences was already in this object before the loop wiring
      // landed but the public params type didn't declare it (silently dropped
      // in the engine boundary). Now declared + actively consumed in Stage 4.
      exercisePreferences: ctx.exercisePreferences,
      // trainingLog drives Stage 4 recency penalty + Stage 5 progressive
      // overload (+5/+10 lb when reps beat target by 2). See feedbackProjection.
      bodyweightLbs: ctx.weight,
      trainingLog: buildTrainingLog(workoutHistory),
      // feedbackData feeds Stage 8 — last 5 sessions' RPE drift adjusts
      // volume / intensity ±5–10% via FEEDBACK_ADJUSTMENT thresholds.
      feedbackData: buildFeedbackData(workoutHistory),
      // muscleReadiness drives Stage 3 hard-block (<25%) and Stage 4 soft-bias
      // (<70%). Project the ctx array → Record<name, value>. soreMuscles
      // captured in PostWorkoutSheet flows into this via the readiness
      // recalculation in utils/muscleReadiness.ts.
      muscleReadiness: Object.fromEntries(
        ctx.muscleReadiness.map(m => [m.name, m.value]),
      ),
    };

    // Generate today's workout fresh so updated readiness/RPE/history signals
    // are honored. Future-day previews can still use cached plan workouts.

    const reqId = ++generationReqIdRef.current;
    generationInFlightRef.current = true;
    setIsGeneratingWorkout(true);

    const aiPromise = (async (): Promise<GeneratedWorkout> => {
      try {
        let w = await generateWorkoutAsync(params, prescription, hasPro);
        if (ctx.coreFinisher) {
          try {
            const coreExercises = generateCoreFinisherFromEngine({
                fitnessLevel: ctx.fitnessLevel,
                availableEquipment: effectiveEquipment,
                specialLifeCase: ctx.specialLifeCase,
                specialLifeCaseDetail: ctx.specialLifeCaseDetail,
              });
            w = { ...w, coreFinisher: coreExercises };
          } catch (err) {
            __DEV__ && console.log('[WorkoutTracking] Core finisher failed, skipping:', err);
          }
        }
        return w;
      } catch (err) {
        __DEV__ && console.log('[WorkoutTracking] Generation failed, falling back:', err);
        return generateWorkout(params, prescription);
      }
    })();

    const timeoutPromise = new Promise<GeneratedWorkout>((resolve) => {
      setTimeout(() => {
        resolve(generateWorkout(params, prescription));
      }, 20000);
    });

    Promise.race([aiPromise, timeoutPromise])
      .then((w) => {
        if (generationReqIdRef.current !== reqId) return;
        generatedForDateRef.current = todayStr;
        setCurrentGeneratedWorkout(w);
        ctx.setCurrentWorkoutTitle(
          w.fixedTitle ?? buildCreativeWorkoutTitle({
            style: w.style,
            split: w.split,
            metconFormat: w.metconFormat,
            duration: w.estimatedDuration,
            previousTitle: currentWorkoutTitleRef.current,
          })
        );
      })
      .catch((err) => {
        __DEV__ && console.log('[WorkoutTracking] ensureTodayWorkoutGenerated error:', err);
      })
      .finally(() => {
        if (generationReqIdRef.current !== reqId) return;
        generationInFlightRef.current = false;
        setIsGeneratingWorkout(false);
      });
  }, [
    isGeneratingWorkout,
    isWorkoutActive,
    currentGeneratedWorkout,
    workoutHistory,
    ctx,
    hasPro,
    proStatusReady,
  ]);

  useEffect(() => {
    ensureTodayWorkoutGeneratedRef.current = () => {
      void ensureTodayWorkoutGenerated();
    };
  }, [ensureTodayWorkoutGenerated]);

  // Visibility for the Log Previous Workout drawer (FAB menu entry). Lives
  // in context so the FAB in FloatingDock can trigger a drawer mounted on Home.
  const [logPreviousVisible, setLogPreviousVisible] = useState<boolean>(false);
  // "Logged: ..." toast with Undo, after Log a Workout or a Health import saves. A new one replaces the old.
  // Undo goes through a ref so it removes from the history as it is when tapped, not as it was when saved.
  const removeWorkoutLogRef = useRef<(logId: string) => void>(() => {});
  const loggedToastRef = useRef<number | null>(null);
  const showLoggedToast = useCallback((logId: string, summary: string) => {
    if (loggedToastRef.current !== null) toast.dismiss(loggedToastRef.current);
    loggedToastRef.current = toast.show({
      title: 'Logged',
      message: summary,
      actionLabel: 'Undo',
      onAction: () => removeWorkoutLogRef.current(logId),
    });
  }, []);
  const [calendarModalVisible, setCalendarModalVisible] = useState<boolean>(false);
  const [workoutLogDetailVisible, setWorkoutLogDetailVisible] = useState<boolean>(false);
  const [buildWorkoutVisible, setBuildWorkoutVisible] = useState<boolean>(false);
  const [workoutPlanVisible, setWorkoutPlanVisible] = useState<boolean>(false);
  // Plan type chooser — gates access to all three builder drawers (strength,
  // run, hybrid). Home + FAB + Run tab all open this same chooser so the
  // "Start a Plan" entry point is unified across the app.
  const [planChooserVisible, setPlanChooserVisible] = useState<boolean>(false);
  const [exerciseCatalogVisible, setExerciseCatalogVisible] = useState<boolean>(false);
  const [activePlanVisible, setActivePlanVisible] = useState<boolean>(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  const [pendingHealthImports, setPendingHealthImports] = useState<HealthImportItem[]>([]);
  const [duplicateCandidates, setDuplicateCandidates] = useState<DuplicateCandidate[]>([]);
  const [healthImportReviewVisible, setHealthImportReviewVisible] = useState<boolean>(false);
  const [historyLoaded, setHistoryLoaded] = useState<boolean>(false);
  /** Becomes true after daily workout snapshot is read from disk (triggers persist effect). */
  const [dailySnapshotReady, setDailySnapshotReady] = useState(false);
  const hasScanedHealthRef = useRef<boolean>(false);
  const saveTimeRef = useRef<number>(0);

  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const workoutTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restTotalRef = useRef<number>(0);
  const restRemainingRef = useRef<number>(0);
  // Wall-clock anchors — used to stay accurate across background/foreground cycles
  const workoutStartWallRef = useRef<number>(0);   // Date.now() when workout started (adjusted for elapsed on resume)
  const restEndWallRef = useRef<number>(0);          // Date.now() when rest timer should reach zero
  const workoutElapsedRef = useRef<number>(0);

  // ── The workout in progress survives the app closing (services/workoutRecovery) ──
  const keeperRef = useRef<SessionKeeper | null>(null);
  const keeper = (keeperRef.current ??= new SessionKeeper());
  /** The workout going now. Its id becomes the id of the finished one. */
  const sessionRef = useRef<{ id: string; startedAt: number; owner: string | null } | null>(null);
  /** When the app last closed on it. */
  const closedRef = useRef<ClosedAt | null>(null);
  /** Brought back and not opened yet: its clock waits. */
  const waitingRef = useRef(false);
  /** Brought back from an earlier day: once it ends, today's workout takes its place. */
  const earlierDayRef = useRef(false);
  /** Settles once the finished workout is in the history. */
  const historySavedRef = useRef<Promise<unknown>>(Promise.resolve());
  const titleBackRef = useRef<string | null>(null);
  const [broughtBack, setBroughtBack] = useState<{ id: string; closedAt: number; place: SessionPlace } | null>(null);

  const buildSession = (): SavedSession | null => {
    const session = sessionRef.current;
    if (!session || !activeWorkout) return null;
    const place = useSessionScreen.getState();
    const partner = usePartnerSession.getState().rest;
    const undo = useMidwayUndo.getState();
    const running = !isPaused && workoutStartWallRef.current > 0;
    return {
      v: 1,
      id: session.id,
      owner: session.owner,
      startedAt: session.startedAt,
      lastActive: waitingRef.current && closedRef.current ? closedRef.current.at : Date.now(),
      elapsed: running ? Math.floor((Date.now() - workoutStartWallRef.current) / 1000) : workoutElapsedRef.current,
      paused: isPaused && !waitingRef.current,
      workout: place.workout ?? activeWorkout,
      title: ctx.currentWorkoutTitle || '',
      logs: exerciseLogs,
      prs: sessionPRs,
      expanded: expandedExercise,
      rest: isRestActive ? { endsAt: restEndWallRef.current, total: restTotalRef.current } : null,
      partnerRest: partner,
      autoRest: autoRestTimerRef.current,
      undo: { before: undo.before, original: undo.original },
      closed: closedRef.current,
      place: { ...place, workout: null },
    };
  };
  const buildSessionRef = useRef(buildSession);
  buildSessionRef.current = buildSession;
  const keepSoon = useCallback(() => keeper.soon(() => buildSessionRef.current()), [keeper]);
  const keepNow = useCallback(() => void keeper.now(() => buildSessionRef.current()), [keeper]);

  /** Bring back the workout the app closed on, with everything it had. Its clock waits until it is opened. */
  const bringBack = (saved: SavedSession) => {
    __DEV__ && console.log('[Tracking] Bringing back the workout in progress:', saved.workout.split);
    sessionRef.current = { id: saved.id, startedAt: saved.startedAt, owner: saved.owner };
    closedRef.current = saved.closed;
    waitingRef.current = !saved.paused;
    keeper.begin(saved.id, saved);
    setPlace({ ...saved.place, workout: saved.workout });
    useMidwayUndo.setState(saved.undo);

    setActiveWorkout(saved.workout);
    setIsWorkoutActive(true);
    setWorkoutStartTime(saved.startedAt);
    workoutElapsedRef.current = saved.elapsed;
    setIsPaused(true);
    setExerciseLogs(saved.logs);
    setExpandedExercise(saved.expanded);
    setSessionPRs(saved.prs);
    setShowRestTimer(true);
    autoRestTimerRef.current = saved.autoRest;
    setAutoRestTimer(saved.autoRest);
    // A rest is counted by the clock on the wall, so one still running carries on.
    if (saved.rest) {
      restTotalRef.current = saved.rest.total;
      setRestTimeTotal(saved.rest.total);
      if (saved.rest.endsAt > Date.now()) {
        restEndWallRef.current = saved.rest.endsAt;
        restRemainingRef.current = Math.ceil((saved.rest.endsAt - Date.now()) / 1000);
        setIsRestActive(true);
      }
    }
    if (saved.partnerRest && saved.partnerRest.endsAt > Date.now()) usePartnerSession.setState({ rest: saved.partnerRest });
    if (Platform.OS !== 'web') void cancelRestCompleteNotification();

    // Track Live runs beside today's workout; any other workout is the one Home and Train show.
    if (saved.workout.style !== 'Freestyle') {
      setCurrentGeneratedWorkoutState(saved.workout);
      earlierDayRef.current = dayOf(saved.startedAt) !== getTodayStr();
      if (!earlierDayRef.current) {
        savedTodayFoundRef.current = true;
        generatedForDateRef.current = getTodayStr();
      }
      titleBackRef.current = saved.title || saved.workout.fixedTitle || saved.workout.split;
    }
    setBroughtBack({ id: saved.id, closedAt: saved.lastActive, place: saved.place });
  };
  const bringBackRef = useRef(bringBack);
  bringBackRef.current = bringBack;

  /** It is on screen again: the clock carries on from where it was. */
  const resumeBroughtBack = useCallback(() => {
    setBroughtBack(null);
    if (!waitingRef.current) return;
    waitingRef.current = false;
    setIsPaused(false);
  }, []);

  useEffect(() => {
    void Promise.all([
      AsyncStorage.getItem(HISTORY_KEY),
      AsyncStorage.getItem(PR_KEY),
      AsyncStorage.getItem(WEEKLY_HOURS_KEY),
      AsyncStorage.getItem(DAILY_GENERATED_SNAPSHOT_KEY),
      AsyncStorage.getItem(SESSION_KEY).catch(() => null),
      AsyncStorage.getItem(CLOCK_KEY).catch(() => null),
    ]).then(([historyRaw, prRaw, hoursRaw, dailyRaw, sessionRaw, clockRaw]) => {
      let loadedHistory: WorkoutLog[] = [];
      if (historyRaw) {
        try { loadedHistory = JSON.parse(historyRaw); setWorkoutHistory(loadedHistory); } catch (e) { __DEV__ && console.log('[Tracking] history parse error', e); }
      }
      // Always recompute readiness from history on cold start. Empty history
      // naturally produces a fully-rested baseline; non-empty history yields
      // the time-recovered drop stack so chest doesn't stay at 100% forever.
      const recomputed = recalculateReadinessFromHistory(loadedHistory, new Date());
      ctx.setMuscleReadiness(recomputed);
      ctx.saveState();
      __DEV__ && console.log('[Tracking] Recomputed muscle readiness from history on init', { logs: loadedHistory.length });
      if (prRaw) {
        try { setPrHistory(JSON.parse(prRaw)); } catch (e) { __DEV__ && console.log('[Tracking] PR parse error', e); }
      }
      if (hoursRaw) {
        try {
          const data = JSON.parse(hoursRaw);
          if (data.weekStart === getWeekStart()) {
            setWeeklyHoursMin(data.minutes);
          }
        } catch (e) { __DEV__ && console.log('[Tracking] hours parse error', e); }
      }

      // A workout the app closed on. One already in the history was finished: only its copy was left behind.
      const saved = sessionRef.current ? null : readSession(sessionRaw, clockRaw);
      if (saved && !loadedHistory.some(l => l.id === saved.id)) bringBackRef.current(saved);
      else if (sessionRaw && !sessionRef.current) void forgetSession().catch(() => {});

      const todayStr = getTodayStr();
      if (saved && sessionRef.current?.id === saved.id && saved.workout.style !== 'Freestyle') {
        // It is the one on screen, so today's saved workout stays out of its way.
        if (earlierDayRef.current) void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
      } else if (dailyRaw) {
        try {
          const data = JSON.parse(dailyRaw) as DailyGeneratedSnapshot;
          // An empty cached workout (no exercises) is ignored and regenerated.
          if (data?.date === todayStr && data?.workout && (data.workout.workout?.length ?? 0) > 0) {
            setCurrentGeneratedWorkout(data.workout);
            savedTodayFoundRef.current = true;
            generatedForDateRef.current = todayStr;
            if (typeof data.title === 'string' && data.title.trim()) {
              ctx.setCurrentWorkoutTitle(data.title);
            } else {
              ctx.setCurrentWorkoutTitle(
                data.workout.fixedTitle ?? buildCreativeWorkoutTitle({
                  style: data.workout.style,
                  split: data.workout.split,
                  metconFormat: data.workout.metconFormat,
                  duration: data.workout.estimatedDuration,
                })
              );
            }
          } else if (data?.date && data.date !== todayStr) {
            void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
          }
        } catch (e) {
          __DEV__ && console.log('[Tracking] daily snapshot parse error', e);
          void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
        }
      }

      snapshotHydratedRef.current = true;
      setDailySnapshotReady(true);
      setHistoryLoaded(true);
      __DEV__ && console.log('[Tracking] Loaded history, PRs, hours, daily snapshot');

      if (pendingEnsureAfterHydrateRef.current) {
        pendingEnsureAfterHydrateRef.current = false;
        setTimeout(() => {
          ensureTodayWorkoutGeneratedRef.current();
        }, 0);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time hydrate; ctx.setCurrentWorkoutTitle is stable
  }, []);

  // ── Cloud sync: workout history + PRs (Phase 3) ────────────────────────
  // After local history hydrates and we know the signed-in user, pull the
  // cross-device snapshot. If cloud is empty but local has data, push
  // local up — idempotent thanks to (user_id, client_id) UNIQUE constraint.
  const cloudHydratedForUserRef = useRef<string | null>(null);
  const historyRef = useRef(workoutHistory);
  const prsRef = useRef(prHistory);
  historyRef.current = workoutHistory;
  prsRef.current = prHistory;

  useEffect(() => {
    if (!historyLoaded) return;
    const userId = ctx.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current === userId) return;
    cloudHydratedForUserRef.current = userId;

    void Promise.all([
      CloudSync.pullWorkoutHistory(userId),
      CloudSync.pullPersonalRecords(userId),
    ]).then(([cloudHistory, cloudPRs]) => {
      // Merge, never replace: sessions logged on this device before signing in
      // (e.g. as a guest) are kept alongside the account's cloud history, and
      // the union is pushed back up (upserts are idempotent per client id).
      if (cloudHistory) {
        const local = historyRef.current;
        const merged = mergeUnique(cloudHistory, local, l => l.id)
          .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
          .slice(0, 100);
        setWorkoutHistory(merged);
        AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(merged)).catch(() => {});
        const cloudIds = new Set(cloudHistory.map(l => l.id));
        if (local.some(l => !cloudIds.has(l.id))) void CloudSync.pushWorkoutHistory(userId, merged);
      }
      if (cloudPRs) {
        const local = prsRef.current;
        const prKey = (pr: PersonalRecord) => `${pr.exerciseName}|${pr.type}|${pr.value}|${pr.date}`;
        const merged = mergeUnique(cloudPRs, local, prKey);
        setPrHistory(merged);
        AsyncStorage.setItem(PR_KEY, JSON.stringify(merged)).catch(() => {});
        const cloudKeys = new Set(cloudPRs.map(prKey));
        if (local.some(pr => !cloudKeys.has(prKey(pr)))) void CloudSync.pushPersonalRecords(userId, merged);
      }
    }).catch((e) => __DEV__ && console.warn('[Tracking] cloud hydrate error:', e));
  }, [historyLoaded, ctx.currentUserId]);

  useEffect(() => {
    const userId = ctx.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current !== userId) return;
    if (workoutHistory.length === 0) return;
    const t = setTimeout(() => void CloudSync.pushWorkoutHistory(userId, workoutHistory), 1000);
    return () => clearTimeout(t);
  }, [workoutHistory, ctx.currentUserId]);

  useEffect(() => {
    const userId = ctx.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current !== userId) return;
    const t = setTimeout(() => void CloudSync.pushPersonalRecords(userId, prHistory), 1000);
    return () => clearTimeout(t);
  }, [prHistory, ctx.currentUserId]);

  useEffect(() => {
    // One brought back from an earlier day must not be saved as today's.
    if (!dailySnapshotReady || !currentGeneratedWorkout || earlierDayRef.current) return;
    const day = getTodayStr();
    const payload: DailyGeneratedSnapshot = {
      date: day,
      // Changed midway: what is saved stays the workout as planned, since its logged sets aren't saved with it.
      workout: useMidwayUndo.getState().original ?? currentGeneratedWorkout,
      title: ctx.currentWorkoutTitle || '',
    };
    void AsyncStorage.setItem(DAILY_GENERATED_SNAPSHOT_KEY, JSON.stringify(payload));
  }, [dailySnapshotReady, currentGeneratedWorkout, ctx.currentWorkoutTitle]);

  // A new workout plan (or none), or a Coach change to today, replaces today's built workout,
  // so Home and the Workout tab show the new day right away instead of tomorrow.
  const planIdForToday = ctx.activePlan ? `${ctx.activePlan.id}:${ctx.activePlan.todayChangedAt ?? ''}` : null;
  // The stored plan arriving on launch is not a new plan: undefined until it has loaded.
  const prevPlanIdForTodayRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ctx.loaded || prevPlanIdForTodayRef.current === planIdForToday) return;
    const firstLoad = prevPlanIdForTodayRef.current === undefined;
    prevPlanIdForTodayRef.current = planIdForToday;
    // Keep today's saved workout. One built before the plan had loaded is still replaced.
    if (firstLoad && (!planIdForToday || !currentGeneratedWorkout || savedTodayFoundRef.current)) return;
    if (isWorkoutActive) return;
    setCurrentGeneratedWorkout(null);
    generatedForDateRef.current = null;
    rebuildAfterPlanChangeRef.current = true;
    void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planIdForToday, ctx.loaded]);
  // A new day while the app stayed open: yesterday's workout goes, and today's is built.
  const today = useToday();
  const workoutDayRef = useRef(today);
  useEffect(() => {
    if (workoutDayRef.current === today) return;
    workoutDayRef.current = today;
    if (isWorkoutActive || !currentGeneratedWorkout) return;
    ctx.setCurrentWorkoutTitle('');
    setCurrentGeneratedWorkout(null);
    generatedForDateRef.current = null;
    rebuildAfterPlanChangeRef.current = true;
    void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  // Build the new day once the old workout is gone (this runs after the render
  // that cleared it, so the generator sees the cleared state).
  const rebuildAfterPlanChangeRef = useRef(false);
  useEffect(() => {
    if (!rebuildAfterPlanChangeRef.current || currentGeneratedWorkout) return;
    rebuildAfterPlanChangeRef.current = false;
    ensureTodayWorkoutGeneratedRef.current();
  }, [currentGeneratedWorkout]);

  const { firstSessions, forgetFirstsFrom, clearFirsts } = useFirstSessions(workoutHistory);

  const resetTrackingData = useCallback(async () => {
    __DEV__ && console.log('[Tracking] Resetting all tracking data for new user');
    setWorkoutHistory([]);
    clearFirsts();
    setPrHistory([]);
    setWeeklyHoursMin(0);
    setHistoryLoaded(false);
    resetWorkout();
    setCurrentGeneratedWorkout(null);
    generatedForDateRef.current = null;
    hasScanedHealthRef.current = false;
    try {
      await Promise.all([
        AsyncStorage.removeItem(HISTORY_KEY),
        AsyncStorage.removeItem(PR_KEY),
        AsyncStorage.removeItem(WEEKLY_HOURS_KEY),
        AsyncStorage.removeItem(SEEN_HEALTH_IMPORTS_KEY),
        AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY),
        forgetSession(),
      ]);
    } catch (e) {
      __DEV__ && console.log('[Tracking] error clearing tracking storage', e);
    }
    setHistoryLoaded(true);
  }, []);

  const prevResetTokenRef = useRef<number>(ctx.newUserResetToken);
  useEffect(() => {
    if (ctx.newUserResetToken !== 0 && ctx.newUserResetToken !== prevResetTokenRef.current) {
      prevResetTokenRef.current = ctx.newUserResetToken;
      void resetTrackingData();
    }
  }, [ctx.newUserResetToken, resetTrackingData]);

  // Apple Health reads now run through services/healthSync.ts (see HealthAutoSync), which adds new
  // watch workouts silently and skips anything Zeal already has.

  // (workoutElapsed is now ref-only — no state sync needed)

  useEffect(() => {
    if (isWorkoutActive && !isPaused) {
      // Anchor to wall clock — preserves accumulated elapsed across pause/resume and background
      workoutStartWallRef.current = Date.now() - workoutElapsedRef.current * 1000;
      workoutTimerRef.current = setInterval(() => {
        workoutElapsedRef.current = Math.floor((Date.now() - workoutStartWallRef.current) / 1000);
      }, 500);
    } else {
      if (workoutTimerRef.current) {
        clearInterval(workoutTimerRef.current);
        workoutTimerRef.current = null;
      }
    }
    return () => {
      if (workoutTimerRef.current) clearInterval(workoutTimerRef.current);
    };
  }, [isWorkoutActive, isPaused]);

  useEffect(() => {
    if (isRestActive) {
      restTimerRef.current = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((restEndWallRef.current - Date.now()) / 1000));
        restRemainingRef.current = remaining;
        if (remaining <= 0) {
          setIsRestActive(false);
          // A rest that ran out while the app was suspended is old news by now.
          if (Date.now() - restEndWallRef.current < 3000) sayWorkout('restOver', 'Rest over.');
          if (Platform.OS !== 'web') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            void cancelRestCompleteNotification();
          }
        }
      }, 500);
    } else {
      if (restTimerRef.current) {
        clearInterval(restTimerRef.current);
        restTimerRef.current = null;
      }
    }
    return () => {
      if (restTimerRef.current) clearInterval(restTimerRef.current);
    };
  }, [isRestActive]);

  // Snap both timers to wall-clock truth the moment the app comes back to foreground
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      // Going to background — schedule notification if rest timer is active
      if (prevState === 'active' && nextState !== 'active') {
        // The app may be closed any time from here on.
        keepNow();
        if (isRestActive && Platform.OS !== 'web') {
          const remaining = Math.max(0, Math.ceil((restEndWallRef.current - Date.now()) / 1000));
          if (remaining > 0) {
            void scheduleRestCompleteNotification(remaining);
          }
        }
        return;
      }

      // Coming back to foreground — cancel any pending notification + sync timers
      if (nextState === 'active') {
        if (Platform.OS !== 'web') {
          void cancelRestCompleteNotification();
        }
        if (isWorkoutActive && !isPaused) {
          const corrected = Math.floor((Date.now() - workoutStartWallRef.current) / 1000);
          workoutElapsedRef.current = corrected;
        }
        if (isRestActive) {
          const remaining = Math.max(0, Math.ceil((restEndWallRef.current - Date.now()) / 1000));
          restRemainingRef.current = remaining;
          if (remaining <= 0) {
            setIsRestActive(false);
          }
        }
      }
    };
    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [isWorkoutActive, isPaused, isRestActive]);

  // ── Keep the workout in progress ──
  // At once when something was logged or it just started, a moment later for everything else.
  const mark = isWorkoutActive ? `${progressMark(exerciseLogs, NO_PLACE)}${sessionPRs.length}` : null;
  const keptMarkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isWorkoutActive || !sessionRef.current) { keptMarkRef.current = null; return; }
    // Until it is opened, the only sets that can arrive are ones logged before it was: they are how far it got.
    if (waitingRef.current && closedRef.current) closedRef.current = { ...closedRef.current, mark: progressMark(exerciseLogs, useSessionScreen.getState()) };
    if (keptMarkRef.current === mark) keepSoon();
    else { keptMarkRef.current = mark; keepNow(); }
  }, [isWorkoutActive, activeWorkout, mark, exerciseLogs, sessionPRs, expandedExercise, isPaused, isRestActive, restTimeTotal, autoRestTimer, ctx.currentWorkoutTitle, keepSoon, keepNow]);
  useEffect(() => {
    const stops = [useSessionScreen.subscribe(keepSoon), useMidwayUndo.subscribe(keepSoon), usePartnerSession.subscribe(keepSoon)];
    return () => stops.forEach(stop => stop());
  }, [keepSoon]);
  useEffect(() => {
    if (!isWorkoutActive || isPaused) return;
    const tick = () => keeper.tick({ at: Date.now(), elapsed: Math.floor((Date.now() - workoutStartWallRef.current) / 1000) });
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [isWorkoutActive, isPaused, keeper]);

  // It ended, saved or thrown away: so does its copy.
  useEffect(() => {
    if (isWorkoutActive || !sessionRef.current) return;
    sessionRef.current = null;
    closedRef.current = null;
    waitingRef.current = false;
    titleBackRef.current = null;
    setBroughtBack(null);
    void keeper.end(historySavedRef.current);
    if (!earlierDayRef.current) return;
    // Today's workout takes the place of the one from an earlier day.
    earlierDayRef.current = false;
    ctx.setCurrentWorkoutTitle('');
    setExerciseLogs({});
    setActiveWorkout(null);
    setCurrentGeneratedWorkoutState(null);
    generatedForDateRef.current = null;
    rebuildAfterPlanChangeRef.current = true;
    void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWorkoutActive]);

  // The stored title arrives on its own, so the brought back one goes in after it.
  useEffect(() => {
    if (!ctx.loaded || !broughtBack || !titleBackRef.current) return;
    ctx.setCurrentWorkoutTitle(titleBackRef.current);
    titleBackRef.current = null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.loaded, broughtBack]);

  // It belongs to whoever was signed in. One started before signing in goes to the account; another account never sees it.
  useEffect(() => {
    const user = ctx.currentUserId;
    const session = sessionRef.current;
    if (!isWorkoutActive || !session || !user) return;
    if (session.owner && session.owner !== user) resetWorkout();
    else if (!session.owner) { session.owner = user; keepSoon(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.currentUserId, isWorkoutActive]);

  // Spoken set and next-exercise callouts, whichever screen logged the set.
  const spokenProgressRef = useRef<WorkoutProgress | null>(null);
  useEffect(() => {
    if (!isWorkoutActive || !activeWorkout) {
      spokenProgressRef.current = null;
      return;
    }
    const progress: WorkoutProgress = {};
    for (const [id, log] of Object.entries(exerciseLogs)) {
      progress[id] = { done: log.sets.filter(s => s.done).length, total: log.sets.length, completed: !!log.completed };
    }
    const before = spokenProgressRef.current;
    spokenProgressRef.current = progress;
    if (!before) return;
    const cues = workoutProgressCues(before, progress, activeWorkout.workout);
    if (cues.setDone) sayWorkout('setDone', cues.setDone);
    if (cues.nextExercise) sayWorkout('nextExercise', cues.nextExercise);
  }, [exerciseLogs, isWorkoutActive, activeWorkout]);

  const startWorkout = useCallback((workout: GeneratedWorkout, preserveLogs = false) => {
    __DEV__ && console.log('[Tracking] Starting workout:', workout.split, 'preserveLogs:', preserveLogs);
    // Starting over an unfinished one replaces it, as it always has.
    sessionRef.current = { id: generateId(), startedAt: Date.now(), owner: null };
    closedRef.current = null;
    waitingRef.current = false;
    earlierDayRef.current = false;
    keeper.begin(sessionRef.current.id);
    setPlace(NO_PLACE);
    setBroughtBack(null);
    setActiveWorkout(workout);
    setIsWorkoutActive(true);
    setWorkoutStartTime(Date.now());
    workoutStartWallRef.current = Date.now();
    workoutElapsedRef.current = 0;
    setIsPaused(false);
    if (!preserveLogs) {
      setExerciseLogs({});
    }
    setExpandedExercise(null);
    setSessionPRs([]);
    setConfirmedPRs([]);
    setShowRestTimer(true);
  }, []);

  const pauseWorkout = useCallback(() => {
    setIsPaused(prev => !prev);
  }, []);

  const resetWorkout = useCallback(() => {
    __DEV__ && console.log('[Tracking] Resetting workout');
    stopWorkoutVoice();
    setIsWorkoutActive(false);
    workoutElapsedRef.current = 0;
    setIsPaused(false);
    setExerciseLogs({});
    setExpandedExercise(null);
    setShowRestTimer(false);
    setIsRestActive(false);
    restRemainingRef.current = 0;
    setActiveWorkout(null);
    setSessionPRs([]);
    setConfirmedPRs([]);
    setIsTimerMinimized(false);
  }, []);

  /** Append an exercise to the active workout's list. Used by Live Track. */
  const addExerciseToActiveWorkout = useCallback((exercise: WorkoutExercise) => {
    setActiveWorkout(prev => {
      if (!prev) return prev;
      return { ...prev, workout: [...prev.workout, exercise] };
    });
  }, []);

  /** Rename the active workout (updates the `split` field used by the saved log). */
  const setActiveWorkoutName = useCallback((name: string) => {
    setActiveWorkout(prev => {
      if (!prev) return prev;
      return { ...prev, split: name };
    });
  }, []);

  const startRestTimer = useCallback((seconds: number) => {
    __DEV__ && console.log('[Tracking] Starting rest timer:', seconds, 's');
    restTotalRef.current = seconds;
    restRemainingRef.current = seconds;
    restEndWallRef.current = Date.now() + seconds * 1000;
    setRestTimeTotal(seconds);
    setIsRestActive(true);
    setShowRestTimer(true);
    // Notification is only scheduled when app goes to background (AppState listener)
  }, []);

  const handleSetAutoRestTimer = useCallback((value: boolean) => {
    autoRestTimerRef.current = value;
    setAutoRestTimer(value);
  }, []);

  const adjustRestTimer = useCallback((delta: number) => {
    // Shift the end timestamp by delta — stays accurate even after backgrounding
    restEndWallRef.current = Math.max(Date.now(), restEndWallRef.current + delta * 1000);
    const newRemaining = Math.max(0, Math.ceil((restEndWallRef.current - Date.now()) / 1000));
    restRemainingRef.current = newRemaining;
    // Notification rescheduled automatically if app is backgrounded (AppState listener)
    if (!isRestActive && newRemaining > 0) {
      setIsRestActive(true);
    }
    keepSoon();
  }, [isRestActive, keepSoon]);

  const setRestPreset = useCallback((seconds: number) => {
    restTotalRef.current = seconds;
    restRemainingRef.current = seconds;
    restEndWallRef.current = Date.now() + seconds * 1000;
    setRestTimeTotal(seconds);
    setIsRestActive(true);
    setShowRestTimer(true);
    // Notification is only scheduled when app goes to background (AppState listener)
  }, []);

  const cancelRestTimer = useCallback(() => {
    setIsRestActive(false);
    restRemainingRef.current = 0;
    setIsTimerMinimized(false);
    if (Platform.OS !== 'web') {
      void cancelRestCompleteNotification();
    }
  }, []);

  // Default set rows for an exercise, from set `fromIndex` up to its prescription:
  // suggested weight, and reps following today's prescription (range ramp or
  // target). The last session's rep count must not override the program, or the
  // wheels contradict the card's "sets × reps" metadata.
  const buildDefaultSets = useCallback((exercise: WorkoutExercise, fromIndex = 0): SetLog[] => {
    const weightData = getSuggestedWeight(gearToday(ctx.activePlan, ctx.selectedEquipment), exercise, prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, workoutStyleRef.current);
    const targetReps = parseInt(exercise.reps, 10) || 8;
    const repsRange = parseRepsRange(exercise.reps);
    const step = getRoundingStep(exercise);
    const role: LoadRole = roleFromExercise(exercise.movementType, exercise.equipment);
    return Array.from({ length: Math.max(0, exercise.sets - fromIndex) }, (_, k) => {
      const i = fromIndex + k;
      // Heavy main lifts with 4+ sets open with a lighter step toward the working weight.
      const own = exercise.plannedLoads?.[Math.min(i, exercise.plannedLoads.length - 1)];
      const factor = own?.share ?? setLoadFactor(i, exercise.sets, workoutStyleRef.current, role);
      return {
        setNumber: i + 1,
        weight: roundLoad(weightData.suggestedWeight * factor, step, (exercise.equipment ?? '').toLowerCase().includes('dumbbell')),
        reps: own?.reps ?? (repsRange ? rampedReps(repsRange, i, exercise.sets) : targetReps),
        done: false,
      };
    });
  }, [prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, ctx.selectedEquipment, ctx.activePlan]);

  const warmupFitFor = (exercise: WorkoutExercise): WarmupFit => {
    const step = getRoundingStep(exercise);
    const equipment = (exercise.equipment ?? '').toLowerCase();
    return { step, minWeight: minLoadFor(equipment, step), dumbbell: equipment.includes('dumbbell') };
  };

  const buildWarmups = useCallback((exercise: WorkoutExercise): WarmupLog[] => {
    if (!exercise.warmupSets) return [];
    const top = Math.max(0, ...buildDefaultSets(exercise).map(s => s.weight));
    return warmupRows(exercise.warmupSets, top, warmupFitFor(exercise))
      .map((row, i) => ({ ...row, setNumber: i + 1, done: false }));
  }, [buildDefaultSets]);

  /** While no lighter set is logged, they follow the working weight. */
  const followWorkingWeight = (log: ExerciseLog, sets: SetLog[]): ExerciseLog => {
    const { warmups, warmupFit } = log;
    if (!warmups?.length || !warmupFit) return { ...log, sets };
    const topOf = (rows: SetLog[]) => Math.max(0, ...rows.map(s => s.weight));
    return { ...log, sets, warmups: retargetWarmups(warmups, topOf(log.sets), topOf(sets), warmupFit) };
  };

  /** A log is only reusable if it still describes this exercise (a swap keeps the id). */
  const reusableLog = (log: ExerciseLog | undefined, exercise: WorkoutExercise): log is ExerciseLog =>
    !!log && log.exerciseName === exercise.name;

  /**
   * The set rows an exercise has, or will have once its log is created, without
   * changing any state. Lets the session engine plan sets the user hasn't opened yet.
   */
  const previewSets = useCallback((exercise: WorkoutExercise): SetLog[] => {
    const existing = exerciseLogs[exercise.id];
    if (!reusableLog(existing, exercise)) return buildDefaultSets(exercise);
    // A set you removed stays removed: only a raised prescription pads the log (as in initExerciseLog).
    if (existing.sets.length >= exercise.sets || exercise.sets <= (existing.plannedSets ?? 0)) return existing.sets;
    return [...existing.sets, ...buildDefaultSets(exercise, existing.sets.length)];
  }, [exerciseLogs, buildDefaultSets]);

  /** The lighter sets an exercise has, or will have once its log is created. */
  const previewWarmups = useCallback((exercise: WorkoutExercise): WarmupLog[] => {
    const existing = exerciseLogs[exercise.id];
    return (reusableLog(existing, exercise) ? existing.warmups : undefined) ?? buildWarmups(exercise);
  }, [exerciseLogs, buildWarmups]);

  const initExerciseLog = useCallback((exercise: WorkoutExercise) => {
    const existing = exerciseLogs[exercise.id];
    // After a swap the id is preserved but the movement changes, and a modify can
    // change the prescription — stale logs desync the wheels from the card
    // metadata, so reconcile instead of blindly returning.
    if (reusableLog(existing, exercise)) {
      if (exercise.warmupSets && !existing.warmups) {
        setExerciseLogs(prev => ({ ...prev, [exercise.id]: { ...existing, warmups: buildWarmups(exercise), warmupFit: warmupFitFor(exercise) } }));
        return;
      }
      if (existing.sets.length >= exercise.sets || exercise.sets <= (existing.plannedSets ?? 0)) return;
      // Prescription grew (e.g. modify raised the set count) — pad with
      // fresh default rows, never trim rows the user may have logged.
      const padded: SetLog[] = [...existing.sets, ...buildDefaultSets(exercise, existing.sets.length)];
      setExerciseLogs(prev => ({ ...prev, [exercise.id]: { ...existing, sets: padded, plannedSets: exercise.sets } }));
      __DEV__ && console.log('[Tracking] Padded exercise log to match prescription:', exercise.name, existing.sets.length, '→', exercise.sets);
      return;
    }

    const log: ExerciseLog = {
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroup,
      secondaryMuscles: (exercise.exerciseRef as { secondary_muscles?: string[] } | null)?.secondary_muscles,
      planLoadFactor: exercise.planLoadFactor,
      planReps: exercise.planReps,
      planRir: exercise.planRir,
      plannedLoads: exercise.plannedLoads,
      sets: buildDefaultSets(exercise),
      plannedSets: exercise.sets,
      ...(exercise.warmupSets ? { warmups: buildWarmups(exercise), warmupFit: warmupFitFor(exercise) } : {}),
      completed: false,
      prHit: false,
    };

    setExerciseLogs(prev => ({ ...prev, [exercise.id]: log }));
    __DEV__ && console.log('[Tracking] Initialized exercise log:', exercise.name);
  }, [exerciseLogs, buildDefaultSets, buildWarmups]);

  /**
   * Apply sets that were logged outside the app (the Live Activity / Control
   * Center quick-log button). Creates any missing logs and marks each set done
   * (never toggles one back off), in a single state update, then resumes the rest
   * countdown that started on the Lock Screen if it's still running.
   */
  const applyExternalSetLogs = useCallback((
    entries: { exercise: WorkoutExercise; setIndex: number; weight?: number; reps?: number }[],
    rest: { endsAt: number; totalSeconds: number } | null,
    /** When each was logged (ms). */
    loggedAt: number[] = [],
  ) => {
    // Logged while the app was closed: you were still training, so that time counts.
    const closed = closedRef.current;
    if (waitingRef.current && closed && loggedAt.length > 0) {
      const { seconds, until } = trainedWhileClosed(closed.at, loggedAt);
      workoutElapsedRef.current += seconds;
      closedRef.current = { ...closed, at: until, elapsed: workoutElapsedRef.current };
    }
    if (entries.length > 0) {
      setExerciseLogs(prev => {
        const next = { ...prev };
        for (const { exercise, setIndex, weight, reps } of entries) {
          const current = next[exercise.id];
          const log: ExerciseLog = reusableLog(current, exercise)
            ? current
            : { exerciseId: exercise.id, exerciseName: exercise.name, muscleGroup: exercise.muscleGroup, planLoadFactor: exercise.planLoadFactor, planReps: exercise.planReps, planRir: exercise.planRir, plannedLoads: exercise.plannedLoads, sets: [], completed: false, prHit: false };
          if (isWarmupIndex(setIndex)) {
            const warmups = [...(log.warmups ?? buildWarmups(exercise))];
            const slot = warmupSlot(setIndex);
            const row = warmups[slot];
            if (!row || row.done) continue;
            warmups[slot] = { ...row, done: true, weight: weight ?? row.weight, reps: reps ?? row.reps };
            next[exercise.id] = { ...log, warmups, warmupFit: warmupFitFor(exercise) };
            continue;
          }
          const sets = [...log.sets];
          if (sets.length <= setIndex) sets.push(...buildDefaultSets(exercise, sets.length));
          const set = sets[setIndex];
          if (!set || set.done) continue;
          sets[setIndex] = {
            ...set,
            done: true,
            weight: weight ?? set.weight,
            reps: reps ?? set.reps,
          };
          next[exercise.id] = { ...log, sets };
        }
        return next;
      });
    }
    if (rest && rest.endsAt > Date.now()) {
      restTotalRef.current = rest.totalSeconds;
      restEndWallRef.current = rest.endsAt;
      restRemainingRef.current = Math.ceil((rest.endsAt - Date.now()) / 1000);
      setRestTimeTotal(rest.totalSeconds);
      setIsRestActive(true);
      setShowRestTimer(true);
    }
  }, [buildDefaultSets]);

  // Keep each exercise's header weight string in lockstep with the live
  // suggestion engine — the same source the log wheels prefill from — so the
  // card metadata ("20 lb · 5×6") can never drift from the wheels.
  const syncSuggestedWeights = useCallback((w: GeneratedWorkout | null): GeneratedWorkout | null => {
    if (!w) return w;
    const syncList = (list?: WorkoutExercise[]) => list?.map(ex => {
      const sw = ex.suggestedWeight;
      if (!sw || sw === 'BW' || sw === '0 lb' || sw.includes('NaN') || !sw.includes('lb')) return ex;
      const { suggestedWeight, capped } = getSuggestedWeight(gearToday(ctx.activePlan, ctx.selectedEquipment), ex, prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, workoutStyleRef.current);
      if (!suggestedWeight || suggestedWeight <= 0) return ex;
      const dumbbell = (ex.equipment ?? '').toLowerCase().includes('dumbbell');
      const next = `${capped ? suggestedWeight : roundLoad(suggestedWeight, getRoundingStep(ex), dumbbell)} lb`;
      return next === sw ? ex : { ...ex, suggestedWeight: next };
    });
    return {
      ...w,
      workout: syncList(w.workout) ?? w.workout,
      coreFinisher: w.coreFinisher ? syncList(w.coreFinisher) : w.coreFinisher,
    } as GeneratedWorkout;
  }, [prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, ctx.selectedEquipment, ctx.activePlan]);

  const setCurrentGeneratedWorkout = useCallback((w: GeneratedWorkout | null) => {
    setCurrentGeneratedWorkoutState(syncSuggestedWeights(w));
  }, [syncSuggestedWeights]);

  /** Throws away the workout built for today, so it can't come back after the health settings change. */
  const discardGeneratedWorkout = useCallback(() => {
    if (isWorkoutActive) return;
    setCurrentGeneratedWorkoutState(null);
    generatedForDateRef.current = null;
    void AsyncStorage.removeItem(DAILY_GENERATED_SNAPSHOT_KEY).catch(() => {});
  }, [isWorkoutActive]);

  const updateSetLog = useCallback((exerciseId: string, setIndex: number, field: 'weight' | 'reps', value: number) => {
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      if (isWarmupIndex(setIndex)) {
        const warmups = (log.warmups ?? []).map((w, i) => (i !== warmupSlot(setIndex) || w[field] === value ? w
          : { ...w, [field]: value, ...(field === 'weight' ? { share: undefined } : {}) }));
        return { ...prev, [exerciseId]: { ...log, warmups } };
      }
      const newSets = [...log.sets];
      newSets[setIndex] = { ...newSets[setIndex], [field]: value };
      return { ...prev, [exerciseId]: followWorkingWeight(log, newSets) };
    });
  }, []);

  // Drop a single exercise's log — used when that exercise is swapped out or
  // deleted so stale sets can't leak into the wheels or saved history.
  const clearExerciseLog = useCallback((exerciseId: string) => {
    setExerciseLogs(prev => {
      if (!prev[exerciseId]) return prev;
      const next = { ...prev };
      delete next[exerciseId];
      return next;
    });
  }, []);

  // Bring back a log that clearExerciseLog dropped (Undo after a delete).
  const restoreExerciseLog = useCallback((log: ExerciseLog) => {
    setExerciseLogs(prev => (prev[log.exerciseId] ? prev : { ...prev, [log.exerciseId]: log }));
  }, []);

  /** Swap in a changed version of the workout that is going, logs and all (services/midway). */
  const replaceSession = useCallback((workout: GeneratedWorkout, logs: Record<string, ExerciseLog>) => {
    setExerciseLogs(logs);
    setActiveWorkout(workout);
    setCurrentGeneratedWorkout(workout);
    setExpandedExercise(null);
  }, [setCurrentGeneratedWorkout]);

  // Copy an edited value onto this and all later not-yet-logged sets.
  const applyValueToRemainingSets = useCallback((exerciseId: string, fromSetIdx: number, field: 'weight' | 'reps', value: number) => {
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      const newSets = log.sets.map((s, i) => (i >= fromSetIdx && !s.done ? { ...s, [field]: value } : s));
      return { ...prev, [exerciseId]: followWorkingWeight(log, newSets) };
    });
  }, []);

  const markSetDone = useCallback((exerciseId: string, setIndex: number, restSeconds: number) => {
    const currentLog = exerciseLogs[exerciseId];
    if (!currentLog) return;
    if (isWarmupIndex(setIndex)) {
      // A lighter set: ticked off and rested, never checked for records.
      const slot = warmupSlot(setIndex);
      const row = currentLog.warmups?.[slot];
      if (!row) return;
      setExerciseLogs(prev => {
        const log = prev[exerciseId];
        if (!log?.warmups) return prev;
        return { ...prev, [exerciseId]: { ...log, warmups: log.warmups.map((w, i) => (i === slot ? { ...w, done: !w.done } : w)) } };
      });
      if (row.done) cancelRestTimer();
      else if (restSeconds > 0 && autoRestTimerRef.current) startRestTimer(restSeconds);
      return;
    }
    const willBeMarkedDone = !currentLog.sets[setIndex]?.done;

    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      const newSets = [...log.sets];
      newSets[setIndex] = { ...newSets[setIndex], done: !newSets[setIndex].done };
      // Records this set beats: added when it is logged, taken back when it is unlogged.
      const beaten = recordsBeaten(log.exerciseName, newSets[setIndex], prHistory, getTodayStr());
      if (newSets[setIndex].done) {
        if (beaten.length > 0) {
          setSessionPRs(prev => [...prev, ...beaten]);
          if (Platform.OS !== 'web') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
          __DEV__ && console.log('[Tracking] PR detected (beaten existing record)!', beaten);
        }
        return { ...prev, [exerciseId]: { ...log, sets: newSets, prHit: log.prHit || beaten.length > 0 } };
      }
      if (beaten.length > 0) setSessionPRs(prev => withoutRecords(prev, beaten));
      const prHit = newSets.some(st => st.done && recordsBeaten(log.exerciseName, st, prHistory, getTodayStr()).length > 0);
      return { ...prev, [exerciseId]: { ...log, sets: newSets, prHit } };
    });

    // The last set of the whole workout has nothing to rest for: the finish button takes over.
    const lastOfWorkout = !!activeWorkout && activeWorkout.workout.every(ex => {
      const log = exerciseLogs[ex.id];
      const sets = log?.sets ?? [];
      const left = log
        ? sets.filter((st, i) => !st.done && !(ex.id === exerciseId && i === setIndex)).length
        : ex.sets;
      return left === 0;
    });
    if (willBeMarkedDone && restSeconds > 0 && autoRestTimerRef.current && !lastOfWorkout) {
      __DEV__ && console.log('[Tracking] Auto-starting rest timer after set done:', restSeconds, 's');
      startRestTimer(restSeconds);
    } else if (!willBeMarkedDone || lastOfWorkout || restSeconds <= 0) {
      // Nothing to rest for: the set was unlogged, the workout is done, or it's straight on to
      // the superset partner, so a rest still running ends here.
      cancelRestTimer();
    }
  }, [exerciseLogs, prHistory, startRestTimer, cancelRestTimer, activeWorkout]);

  const addSet = useCallback((exerciseId: string) => {
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      const lastSet = log.sets[log.sets.length - 1];
      const newSet: SetLog = {
        setNumber: log.sets.length + 1,
        weight: lastSet?.weight ?? 0,
        reps: lastSet?.reps ?? 8,
        done: false,
      };
      return { ...prev, [exerciseId]: { ...log, sets: [...log.sets, newSet] } };
    });
  }, []);

  const removeSet = useCallback((exerciseId: string, setIndex: number) => {
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (log && isWarmupIndex(setIndex)) {
        const warmups = (log.warmups ?? [])
          .filter((_, i) => i !== warmupSlot(setIndex))
          .map((w, i) => ({ ...w, setNumber: i + 1 }));
        return { ...prev, [exerciseId]: { ...log, warmups } };
      }
      if (!log || log.sets.length <= 1) return prev;
      const newSets = log.sets
        .filter((_, i) => i !== setIndex)
        .map((s, i) => ({ ...s, setNumber: i + 1 }));
      __DEV__ && console.log('[Tracking] removeSet:', exerciseId, 'setIndex:', setIndex);
      return { ...prev, [exerciseId]: { ...log, sets: newSets } };
    });
  }, []);

  const unmarkExerciseComplete = useCallback((exerciseId: string) => {
    __DEV__ && console.log('[Tracking] unmarkExerciseComplete:', exerciseId);
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      return { ...prev, [exerciseId]: { ...log, completed: false } };
    });
  }, []);

  const markExerciseComplete = useCallback((exerciseId: string, restSeconds?: number) => {
    __DEV__ && console.log('[Tracking] markExerciseComplete:', exerciseId, 'restSeconds:', restSeconds);
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      return { ...prev, [exerciseId]: { ...log, completed: true } };
    });
    setExpandedExercise(null);
    if (restSeconds && restSeconds > 0 && autoRestTimerRef.current) {
      startRestTimer(restSeconds);
    }
  }, [startRestTimer]);

  const updateExerciseResult = useCallback((exerciseId: string, field: string, value: string) => {
    setExerciseLogs(prev => {
      const log = prev[exerciseId];
      if (!log) return prev;
      return { ...prev, [exerciseId]: { ...log, [field]: value } };
    });
  }, []);

  const calculateScore = useCallback((starRating: number, prsForBonus: PersonalRecord[]): TrainingScoreBreakdown => {
    const totalSets = Object.values(exerciseLogs).reduce((acc, log) => acc + log.sets.filter(s => s.done).length, 0);
    const totalVolume = Object.values(exerciseLogs).reduce((acc, log) =>
      acc + log.sets.filter(s => s.done).reduce((sum, s) => sum + s.weight * s.reps, 0), 0
    );
    return scoreWorkout(workoutElapsedRef.current, totalSets, totalVolume, prsForBonus.length, starRating);
  }, [exerciseLogs]);

  const calculateTrainingScore = useCallback((difficulty: DifficultyLevel): TrainingScoreBreakdown => {
    const starMap: Record<DifficultyLevel, number> = { easy: 1, moderate: 3, hard: 4, brutal: 5 };
    return calculateScore(starMap[difficulty], sessionPRs);
  }, [calculateScore, sessionPRs]);

  /**
   * Internal helper — builds and persists a new WorkoutLog with default
   * feedback (3 stars, RPE 6, no chips, mood/sore undefined). Returns the
   * new log id so the caller can bind the post-workout sheet to it.
   *
   * Pure with respect to React state via params: callers pass the realPRs
   * array they just computed so we don't race with state commit.
   *
   * Replaces the old saveWorkout — same side effects (AsyncStorage, PR
   * history, weekly hours, training score, muscle readiness, streak, plan
   * day completion, Health sync) but uses default values instead of reading
   * from feedback state. Feedback values get patched in later via
   * applyFeedbackPatch() if the user touches the post-workout sheet.
   */
  const _persistInitialLog = useCallback((realPRs: PersonalRecord[], endMs: number): string => {
    // The day it ended: an unfinished one from an earlier day is saved on that day.
    const logDay = dayOf(endMs);
    const totalSets = Object.values(exerciseLogs).reduce((acc, log) => acc + log.sets.filter(s => s.done).length, 0);
    const totalVolume = Object.values(exerciseLogs).reduce((acc, log) =>
      acc + log.sets.filter(s => s.done).reduce((sum, s) => sum + s.weight * s.reps, 0), 0
    );

    // Build per-muscle completed set counts (same logic as the prior saveWorkout).
    // Counted from the logs themselves, so a swapped or added exercise still counts for its muscle.
    const rawMuscleSetCounts: Record<string, number> = {};
    for (const log of Object.values(exerciseLogs)) {
      const doneSets = log.sets.filter(s => s.done).length;
      if (doneSets === 0 || !log.muscleGroup) continue;
      rawMuscleSetCounts[log.muscleGroup] = (rawMuscleSetCounts[log.muscleGroup] ?? 0) + doneSets;
    }
    const muscleSetCounts = normalizeSetCounts(rawMuscleSetCounts);
    const rawHelperSets: Record<string, number> = {};
    for (const log of Object.values(exerciseLogs)) {
      const doneSets = log.sets.filter(s => s.done).length;
      if (doneSets === 0) continue;
      for (const m of log.secondaryMuscles ?? []) rawHelperSets[m] = (rawHelperSets[m] ?? 0) + doneSets;
    }
    const muscleHelperSets = normalizeSetCounts(rawHelperSets);
    const muscleGroups = broadMuscleNamesFromRawCounts(rawMuscleSetCounts);

    // Default star=3 → 1.0× multiplier so first-save score reflects only what
    // happened during the workout. If the user later rates the workout, the
    // score is recomputed and ctx.trainingScore is patched by the delta.
    const score = calculateScore(3, realPRs);
    setSessionScoreBreakdown(score);
    setSelectedStarRating(3);
    setSelectedRpe(6);
    setWhatWentWell([]);
    setSelectedDifficulty('moderate');

    const sessionId = sessionRef.current?.id ?? generateId();
    // Closed on the way: from the real start, since the clock leaves the gap out.
    const startMs = closedRef.current && sessionRef.current ? sessionRef.current.startedAt : endMs - workoutElapsedRef.current * 1000;
    const sessionStartISO = new Date(startMs).toISOString();
    saveTimeRef.current = Date.now();
    const planDay = logDay === getTodayStr()
      ? ctx.getTodayPrescription()
      : ctx.planSchedule?.weeks.flatMap(w => w.days).find(d => d.date === logDay) ?? null;
    const logEntry: WorkoutLog = {
      id: sessionId,
      date: logDay,
      isBonus: !!(ctx.activePlan && planDay && !isTrainDay(planDay)) || undefined,
      workoutName: activeWorkout?.split ?? 'Workout',
      workoutStyle: activeWorkout?.style ?? 'Strength',
      split: activeWorkout?.split ?? '',
      duration: Math.round(workoutElapsedRef.current / 60),
      exercises: Object.values(exerciseLogs),
      totalSets,
      totalVolume,
      prsHit: realPRs.length,
      trainingScore: score.finalScore,
      difficulty: 'moderate',
      starRating: 3,
      rpe: 6,
      whatWentWell: [],
      muscleGroups,
      muscleSetCounts,
      muscleHelperSets,
      startTime: sessionStartISO,
      endTime: new Date(endMs).toISOString(),
      feedbackComplete: false,
    };
    // Learn from what you actually did: exercises with at least one completed set.
    useAffinityStore.getState().recordCompleted(
      logEntry.exercises.filter((e) => e.sets.some((st) => st.done)).map((e) => e.exerciseName),
    );

    const newHistory = [logEntry, ...workoutHistory];
    setWorkoutHistory(newHistory);
    const historySaved = AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory.slice(0, 100)));
    historySavedRef.current = historySaved;
    historySaved.catch(console.warn);

    const updatedPRs = [...prHistory];
    const allSessionPRs = [...sessionPRs];
    for (const pr of allSessionPRs) {
      const existing = updatedPRs.findIndex(p => p.exerciseName === pr.exerciseName && p.type === pr.type);
      const prWithSession = { ...pr, sessionId };
      if (existing >= 0) {
        if (pr.value > updatedPRs[existing].value) {
          updatedPRs[existing] = prWithSession;
        }
      } else {
        updatedPRs.push(prWithSession);
      }
    }

    for (const log of Object.values(exerciseLogs)) {
      const doneSets = log.sets.filter(s => s.done && s.weight > 0);
      if (doneSets.length === 0) continue;

      const maxW = Math.max(...doneSets.map(s => s.weight));
      const maxR = Math.max(...doneSets.map(s => s.reps));
      const maxV = Math.max(...doneSets.map(s => s.weight * s.reps));

      const hasW = updatedPRs.some(p => p.exerciseName === log.exerciseName && p.type === 'weight');
      const hasR = updatedPRs.some(p => p.exerciseName === log.exerciseName && p.type === 'reps');
      const hasV = updatedPRs.some(p => p.exerciseName === log.exerciseName && p.type === 'volume');

      if (!hasW && maxW > 0) {
        updatedPRs.push({ exerciseName: log.exerciseName, type: 'weight', value: maxW, date: logDay, sessionId });
        __DEV__ && console.log('[Tracking] Baseline PR:', log.exerciseName, 'weight', maxW);
      }
      if (!hasR && maxR > 0) {
        updatedPRs.push({ exerciseName: log.exerciseName, type: 'reps', value: maxR, date: logDay, sessionId });
        __DEV__ && console.log('[Tracking] Baseline PR:', log.exerciseName, 'reps', maxR);
      }
      if (!hasV && maxV > 0) {
        updatedPRs.push({ exerciseName: log.exerciseName, type: 'volume', value: maxV, date: logDay, sessionId });
        __DEV__ && console.log('[Tracking] Baseline PR:', log.exerciseName, 'volume', maxV);
      }
    }

    setPrHistory(updatedPRs);
    AsyncStorage.setItem(PR_KEY, JSON.stringify(updatedPRs)).catch(console.warn);

    const newMinutes = weeklyHoursMin + (logDay >= getWeekStart() ? Math.round(workoutElapsedRef.current / 60) : 0);
    setWeeklyHoursMin(newMinutes);
    AsyncStorage.setItem(WEEKLY_HOURS_KEY, JSON.stringify({ weekStart: getWeekStart(), minutes: newMinutes })).catch(console.warn);

    ctx.setTargetDone(ctx.targetDone + score.finalScore);

    const hours = Math.round(newMinutes / 60 * 10) / 10;
    ctx.setHoursTrainedToday(hours >= 1 ? `${hours}h` : `${newMinutes}m`);

    // Muscle readiness is derived from workout history — a single recalc
    // replaces the previous inline decrement (which silently no-op'd due to
    // a key-naming mismatch between raw and broad muscle names).
    ctx.setMuscleReadiness(recalculateReadinessFromHistory(newHistory, new Date()));

    // Streak is login-based (rolled in AppContext on app open/foreground);
    // workout completion no longer overwrites it.

    ctx.saveState();

    // Auto-mark plan day completed only when the plan workout (not an override) was finished.
    // Lifting on a run day doesn't tick off the run.
    if (ctx.activePlan && planDay && isTrainDay(planDay) && !ctx.workoutOverride) {
      ctx.markDayCompleted(logDay);
    }

    if (ctx.healthSyncEnabled && ctx.healthConnected && Platform.OS !== 'web') {
      const durationSec = workoutElapsedRef.current;
      const endDate = new Date(endMs);
      const startDate = new Date(endDate.getTime() - durationSec * 1000);
      const estimatedCalories = Math.round(durationSec / 60 * 7);
      void saveSessionToHealth({
        kind: 'workout',
        data: {
          startDate,
          endDate,
          activityType: activeWorkout?.style ?? 'Strength',
          calories: estimatedCalories,
          duration: Math.round(durationSec / 60),
        },
      });
    }

    __DEV__ && console.log('[Tracking] Workout auto-saved with defaults. id:', sessionId, 'Score:', score.finalScore, 'PRs:', realPRs.length);
    return sessionId;
  }, [exerciseLogs, sessionPRs, activeWorkout, workoutHistory, prHistory, weeklyHoursMin, ctx, calculateScore]);

  /**
   * Triggered when the user taps "Finish Workout".
   *
   * NEW lifecycle (post-workout overhaul):
   *   1. Compute confirmed PRs (records that beat existing prHistory).
   *   2. Persist the WorkoutLog IMMEDIATELY with default feedback so closing
   *      the post-workout sheet is never destructive — every Finish = a saved
   *      workout. Streak ticks. Score added. Health synced.
   *   3. Stash the new log id in lastSavedLogId so the post-workout sheet
   *      knows which log to patch when the user adds feedback.
   *   4. Clear the session-scoped state. No sheet opens: the Workout tab shows
   *      the finished screen, and rating is optional from its Rate button.
   */
  const beginPostWorkout = useCallback(() => {
    __DEV__ && console.log('[Tracking] Beginning post-workout flow');

    const realPRs = sessionPRs.filter(pr => {
      const existing = prHistory.find(p => p.exerciseName === pr.exerciseName && p.type === pr.type);
      return existing && pr.value > existing.value;
    });
    __DEV__ && console.log('[Tracking] Confirmed PRs (beaten records):', realPRs.length, 'of', sessionPRs.length, 'total');

    setIsWorkoutActive(false);
    setShowRestTimer(false);
    setIsRestActive(false);
    restRemainingRef.current = 0;

    // One brought back and finished without doing more ended when the app closed, not now.
    const end = sessionEnd(closedRef.current, { at: Date.now(), elapsed: workoutElapsedRef.current, mark: progressMark(exerciseLogs, useSessionScreen.getState()) });
    workoutElapsedRef.current = end.elapsed;

    // Persist immediately with defaults — workout cannot be lost from here on.
    const savedId = _persistInitialLog(realPRs, end.at);
    // Today's workout is up next, so say where this one went.
    if (dayOf(end.at) !== getTodayStr()) showLoggedToast(savedId, `${activeWorkout?.split || 'Workout'} · ${Math.round(end.elapsed / 60)} min`);
    setLastSavedLogId(savedId);
    setPostWorkoutIsPast(false);
    setPostWorkoutStep('feedback');

    // Ending cuts off whatever is waiting, so only the summary is heard.
    stopWorkoutVoice();
    const setsDone = Object.values(exerciseLogs).reduce((n, log) => n + log.sets.filter(s => s.done).length, 0);
    sayWorkout('summary', workoutSummaryLine(workoutElapsedRef.current, setsDone));

    setSessionScoreBreakdown(null);
    setSessionPRs([]);
    setConfirmedPRs([]);
    setIsTimerMinimized(false);
  }, [sessionPRs, prHistory, _persistInitialLog, exerciseLogs, activeWorkout, showLoggedToast]);

  /**
   * Patch the saved WorkoutLog with the user's feedback. Called by
   * PostWorkoutSheet when the user taps "Save Feedback" with at least one
   * field touched.
   *
   * If starRating changes, recompute the session training score on the saved log.
   *
   * Marks `feedbackComplete = true` so the WorkoutLogDetail "Add feedback"
   * CTA disappears for this log on subsequent views.
   */
  const applyFeedbackPatch = useCallback((patch: {
    starRating?: number;
    rpe?: number;
    whatWentWell?: string[];
    mood?: 'rough' | 'low' | 'neutral' | 'good' | 'great';
    soreMuscles?: string[];
  }) => {
    if (!lastSavedLogId) {
      __DEV__ && console.log('[Tracking] applyFeedbackPatch with no lastSavedLogId — no-op');
      return;
    }

    const idx = workoutHistory.findIndex(l => l.id === lastSavedLogId);
    if (idx === -1) {
      __DEV__ && console.log('[Tracking] applyFeedbackPatch — log not found:', lastSavedLogId);
      return;
    }

    const old = workoutHistory[idx];
    const newStars = patch.starRating ?? old.starRating;
    const starToDifficulty: Record<number, DifficultyLevel> = { 1: 'easy', 2: 'easy', 3: 'moderate', 4: 'hard', 5: 'brutal' };

    // Recompute score only when star rating actually changed. The numbers come from the saved log:
    // the rating can happen long after the session (or after a relaunch).
    let newScore = old.trainingScore;
    if (patch.starRating !== undefined && patch.starRating !== old.starRating) {
      const breakdown = scoreWorkout(old.duration * 60, old.totalSets, old.totalVolume, old.prsHit, newStars);
      newScore = breakdown.finalScore;
      const delta = newScore - old.trainingScore;
      ctx.setTargetDone(ctx.targetDone + delta);
      setSessionScoreBreakdown(breakdown);
    }

    const updated: WorkoutLog = {
      ...old,
      starRating: newStars,
      rpe: patch.rpe ?? old.rpe,
      whatWentWell: patch.whatWentWell ?? old.whatWentWell,
      mood: patch.mood ?? old.mood,
      soreMuscles: patch.soreMuscles ?? old.soreMuscles,
      difficulty: starToDifficulty[newStars] ?? 'moderate',
      trainingScore: newScore,
      feedbackComplete: true,
    };

    // Mirror local feedback state so legacy consumers (e.g. WorkoutOverviewCard
    // reading selectedStarRating) see the latest values until the next workout.
    setSelectedStarRating(newStars);
    setSelectedRpe(updated.rpe);
    setWhatWentWell(updated.whatWentWell);
    setSelectedDifficulty(updated.difficulty);

    const newHistory = [...workoutHistory];
    newHistory[idx] = updated;
    setWorkoutHistory(newHistory);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory.slice(0, 100))).catch(console.warn);

    // Recompute readiness so user-flagged soreness (and any difficulty change
    // from the new star rating) takes effect immediately on the home dashboard.
    ctx.setMuscleReadiness(recalculateReadinessFromHistory(newHistory, new Date()));

    __DEV__ && console.log('[Tracking] Feedback patched. id:', lastSavedLogId, 'stars:', newStars, 'newScore:', newScore);
  }, [lastSavedLogId, workoutHistory, ctx]);

  /**
   * Bind the post-workout sheet to an existing log for retroactive feedback
   * entry. Called from WorkoutLogDetail's "Add feedback" CTA.
   */
  const openFeedbackForLog = useCallback((logId: string) => {
    __DEV__ && console.log('[Tracking] Opening feedback for existing log:', logId);
    setLastSavedLogId(logId);
    setPostWorkoutIsPast(true);
    setPostWorkoutStep('feedback');
  }, []);

  // Dismiss the post-workout modal and clean up session-scoped state.
  // Intentionally does NOT clear activeWorkout / exerciseLogs — those stay
  // around so the workout screen still shows what was just done. They get
  // cleared when the user starts the next workout (startWorkout / resetWorkout).
  // This also keeps the retroactive-entry path safe: opening the sheet from
  // WorkoutLogDetail and dismissing won't interfere with any unrelated state.
  const dismissPostWorkout = useCallback(() => {
    __DEV__ && console.log('[Tracking] Dismissing post-workout flow');
    setPostWorkoutStep(null);
    setSessionScoreBreakdown(null);
    setSessionPRs([]);
    setConfirmedPRs([]);
    setIsTimerMinimized(false);
  }, []);

  // completeWorkout is the legacy programmatic-complete API. Maps difficulty
  // to a star rating and applies it via applyFeedbackPatch. Keeps backward
  // compatibility for any code path that wants to programmatically finish a
  // workout with explicit feedback in one call.
  const completeWorkout = useCallback((difficulty: DifficultyLevel, rpe: number, wellChips: string[]) => {
    const starMap: Record<DifficultyLevel, number> = { easy: 1, moderate: 3, hard: 4, brutal: 5 };
    applyFeedbackPatch({ starRating: starMap[difficulty], rpe, whatWentWell: wellChips });
  }, [applyFeedbackPatch]);


  /**
   * Persist a retroactive "Log Previous Workout" entry to workoutHistory.
   *
   * Models acceptHealthImport's shape: build a WorkoutLog with isManualLog
   * = true, push to history, persist to AsyncStorage, then bump streak
   * and weekly-hours side effects. Exercises array stays empty — this
   * is a summary log, not a rebuild of the live tracker.
   *
   * RPE is mapped to a difficulty level so existing difficulty-driven UI
   * (calendar badge colors, Insights filters) renders these logs sensibly:
   *   RPE 1–3 → easy, 4–6 → moderate, 7–8 → hard, 9–10 → brutal.
   */
  const logPreviousWorkout = useCallback((input: {
    date: string;
    style: string;
    duration: number;
    /** How it felt. Optional — maps to RPE/difficulty when given. */
    effort?: 'easy' | 'good' | 'hard';
    /** Legacy numeric effort (health imports etc.). Overrides `effort`'s RPE. */
    rpe?: number;
    muscleGroups?: string[];
    /** Optional exercise detail; makes the log count toward volume and PRs. */
    exercises?: { name: string; muscleGroup: string; sets: { weight: number; reps: number }[] }[];
    calories?: number;
    startTime?: string;
    endTime?: string;
    averageHeartRate?: number;
    maxHeartRate?: number;
    distanceMeters?: number;
    notes?: string;
    /** Cardio sport to write to Health with (bike, swim, row...). Skipped when Health sync is off. */
    healthSport?: import('@/services/healthService').RunWriteData['runType'];
  }): string => {
    const effort = input.effort ?? 'good';
    const rpe = input.rpe ?? (effort === 'easy' ? 3 : effort === 'hard' ? 8 : 6);
    const difficulty: DifficultyLevel =
      rpe <= 3 ? 'easy' : rpe <= 6 ? 'moderate' : rpe <= 8 ? 'hard' : 'brutal';

    const id = generateId();
    const exerciseLogs: ExerciseLog[] = (input.exercises ?? [])
      .filter((e) => e.sets.length > 0)
      .map((e) => ({
        exerciseId: e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        exerciseName: e.name,
        muscleGroup: e.muscleGroup,
        sets: e.sets.map((st, i) => ({ setNumber: i + 1, weight: st.weight, reps: st.reps, done: true })),
        completed: true,
        prHit: false,
      }));
    const totalSets = exerciseLogs.reduce((n, e) => n + e.sets.length, 0);
    const totalVolume = exerciseLogs.reduce(
      (n, e) => n + e.sets.reduce((v, st) => v + st.weight * st.reps, 0), 0,
    );

    // Score: time scaled by how hard it felt, plus volume when exercises are
    // given. Capped like a live session so a long log can't dwarf real work.
    const effortMult = effort === 'easy' ? 0.8 : effort === 'hard' ? 1.25 : 1;
    const score = Math.min(
      50,
      Math.max(1, Math.round((input.duration / 6) * effortMult + Math.floor(totalVolume / 1000))),
    );

    const muscleGroups = input.muscleGroups && input.muscleGroups.length > 0
      ? input.muscleGroups
      : Array.from(new Set(exerciseLogs.map((e) => e.muscleGroup).filter(Boolean)));

    const logEntry: WorkoutLog = {
      id,
      date: input.date,
      workoutName: `${input.style} Session`,
      workoutStyle: input.style,
      split: '',
      duration: input.duration,
      exercises: exerciseLogs,
      totalSets,
      totalVolume,
      prsHit: 0,
      trainingScore: score,
      difficulty,
      starRating: 3,
      rpe,
      whatWentWell: [],
      isManualLog: true,
      muscleGroups,
      calories: input.calories,
      startTime: input.startTime,
      endTime: input.endTime,
      averageHeartRate: input.averageHeartRate ?? null,
      maxHeartRate: input.maxHeartRate ?? null,
      distanceMeters: input.distanceMeters ?? null,
      notes: input.notes,
      // Manual logs are complete as entered; no feedback prompt, no star rating.
      feedbackComplete: true,
    };

    const newHistory = [logEntry, ...workoutHistory];
    setWorkoutHistory(newHistory);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory.slice(0, 100))).catch(console.warn);

    // Baseline PRs for any exercise we haven't seen before.
    if (exerciseLogs.length > 0) {
      const updatedPRs = [...prHistory];
      for (const log of exerciseLogs) {
        const maxW = Math.max(...log.sets.map((st) => st.weight));
        const maxR = Math.max(...log.sets.map((st) => st.reps));
        if (maxW > 0 && !updatedPRs.some((p) => p.exerciseName === log.exerciseName && p.type === 'weight')) {
          updatedPRs.push({ exerciseName: log.exerciseName, type: 'weight', value: maxW, date: input.date, sessionId: id });
        }
        if (maxR > 0 && !updatedPRs.some((p) => p.exerciseName === log.exerciseName && p.type === 'reps')) {
          updatedPRs.push({ exerciseName: log.exerciseName, type: 'reps', value: maxR, date: input.date, sessionId: id });
        }
      }
      setPrHistory(updatedPRs);
      AsyncStorage.setItem(PR_KEY, JSON.stringify(updatedPRs)).catch(console.warn);
    }

    ctx.setTargetDone(ctx.targetDone + score);
    if (muscleGroups.length > 0) {
      ctx.setMuscleReadiness(recalculateReadinessFromHistory(newHistory, new Date()));
    }

    // Only bump weekly-hours when the logged date falls in the current week;
    // older logs are valid history but don't change "this week".
    const weekStart = getWeekStart();
    if (new Date(input.date) >= new Date(weekStart)) {
      const newMinutes = weeklyHoursMin + input.duration;
      setWeeklyHoursMin(newMinutes);
      AsyncStorage.setItem(WEEKLY_HOURS_KEY, JSON.stringify({ weekStart, minutes: newMinutes })).catch(console.warn);
      const hoursVal = Math.round(newMinutes / 60 * 10) / 10;
      ctx.setHoursTrainedToday(hoursVal >= 1 ? `${hoursVal}h` : `${newMinutes}m`);
    }
    ctx.saveState();

    // Cardio logged by hand goes to Health too (Zeal's own writes are skipped when importing back).
    if (input.healthSport && input.startTime && input.endTime && ctx.healthSyncEnabled && ctx.healthConnected && Platform.OS !== 'web') {
      void saveSessionToHealth({
        kind: 'run',
        data: {
          startDate: new Date(input.startTime),
          endDate: new Date(input.endTime),
          distanceMeters: input.distanceMeters ?? 0,
          duration: input.duration,
          calories: input.calories,
          runType: input.healthSport,
        },
      });
    }

    showLoggedToast(id, `${input.style} · ${input.duration} min`);
    return id;
  }, [workoutHistory, prHistory, weeklyHoursMin, ctx]);

  const markImportSeen = useCallback((importId: string) => {
    void AsyncStorage.getItem(SEEN_HEALTH_IMPORTS_KEY).then(raw => {
      const seen: string[] = raw ? JSON.parse(raw) : [];
      if (!seen.includes(importId)) {
        seen.push(importId);
        AsyncStorage.setItem(SEEN_HEALTH_IMPORTS_KEY, JSON.stringify(seen)).catch(console.warn);
      }
    }).catch(console.warn);
  }, []);

  const acceptHealthImport = useCallback((importItem: HealthImportItem, style: string, muscleGroups: string[]) => {
    const logEntry: WorkoutLog = {
      id: generateId(),
      date: importItem.dateStr,
      workoutName: `${style} Session`,
      workoutStyle: style,
      split: '',
      duration: importItem.duration,
      exercises: [],
      totalSets: 0,
      totalVolume: 0,
      prsHit: 0,
      trainingScore: 0,
      difficulty: 'moderate',
      starRating: 3,
      rpe: 5,
      whatWentWell: [],
      isManualLog: true,
      calories: importItem.calories,
      muscleGroups,
      startTime: importItem.startDate,
    };
    const newHistory = [logEntry, ...workoutHistory];
    setWorkoutHistory(newHistory);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory.slice(0, 100))).catch(console.warn);

    // Streak is login-based (rolled in AppContext on app open/foreground);
    // workout completion no longer overwrites it.

    markImportSeen(importItem.id);
    setPendingHealthImports(prev => prev.filter(i => i.id !== importItem.id));
    __DEV__ && console.log('[HealthImport] Accepted:', importItem.id, style, muscleGroups);
  }, [workoutHistory, markImportSeen, ctx]);

  /**
   * Add workouts pulled from Apple Health / Health Connect. All of them land in one history update
   * (several calls to logPreviousWorkout in a row would each overwrite the last).
   */
  const importHealthWorkouts = useCallback((items: {
    id: string;
    style: string;
    startDate: string;
    endDate: string;
    duration: number;
    calories?: number;
    distanceMeters?: number;
    source: string;
  }[]): number => {
    if (items.length === 0) return 0;
    let scoreTotal = 0;
    const logs: WorkoutLog[] = items.map((it) => {
      const sd = new Date(it.startDate);
      const date = `${sd.getFullYear()}-${String(sd.getMonth() + 1).padStart(2, '0')}-${String(sd.getDate()).padStart(2, '0')}`;
      const score = Math.min(50, Math.max(1, Math.round(it.duration / 6)));
      scoreTotal += score;
      return {
        id: generateId(),
        date,
        workoutName: `${it.style} Session`,
        workoutStyle: it.style,
        split: '',
        duration: it.duration,
        exercises: [],
        totalSets: 0,
        totalVolume: 0,
        prsHit: 0,
        trainingScore: score,
        difficulty: 'moderate',
        starRating: 3,
        rpe: 6,
        whatWentWell: [],
        isManualLog: true,
        muscleGroups: [],
        calories: it.calories,
        startTime: it.startDate,
        endTime: it.endDate,
        distanceMeters: it.distanceMeters ?? null,
        feedbackComplete: true,
        importedFrom: it.source,
      };
    });
    setWorkoutHistory((hist) => {
      const updated = [...logs, ...hist].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated.slice(0, 100))).catch(console.warn);
      return updated;
    });
    ctx.setTargetDone(ctx.targetDone + scoreTotal);
    ctx.saveState();
    items.forEach((it) => markImportSeen(it.id));
    showLoggedToast(
      logs[0].id,
      logs.length === 1
        ? `${logs[0].workoutStyle} · ${logs[0].duration} min · from ${items[0].source}`
        : `${logs.length} workouts added from ${items[0].source}`,
    );
    return logs.length;
  }, [ctx, markImportSeen]);

  const dismissHealthImport = useCallback((importId: string) => {
    markImportSeen(importId);
    setPendingHealthImports(prev => prev.filter(i => i.id !== importId));
    __DEV__ && console.log('[HealthImport] Dismissed:', importId);
  }, [markImportSeen]);

  const mergeDuplicate = useCallback((dupId: string) => {
    setDuplicateCandidates(prev => {
      const dup = prev.find(d => d.id === dupId);
      if (dup) markImportSeen(dup.healthImport.id);
      return prev.filter(d => d.id !== dupId);
    });
    __DEV__ && console.log('[HealthImport] Merged (same workout):', dupId);
  }, [markImportSeen]);

  const keepBothDuplicate = useCallback((dupId: string) => {
    setDuplicateCandidates(prev => {
      const dup = prev.find(d => d.id === dupId);
      if (dup) {
        markImportSeen(dup.healthImport.id);
        const { healthImport } = dup;
        const logEntry: WorkoutLog = {
          id: generateId(),
          date: healthImport.dateStr,
          workoutName: `${healthImport.suggestedStyle} Session (Health)`,
          workoutStyle: healthImport.suggestedStyle,
          split: '',
          duration: healthImport.duration,
          exercises: [],
          totalSets: 0,
          totalVolume: 0,
          prsHit: 0,
          trainingScore: 0,
          difficulty: 'moderate',
          starRating: 3,
          rpe: 5,
          whatWentWell: [],
          isManualLog: true,
          calories: healthImport.calories,
          muscleGroups: [],
          startTime: healthImport.startDate,
        };
        setWorkoutHistory(hist => {
          const updated = [logEntry, ...hist];
          AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated.slice(0, 100))).catch(console.warn);
          return updated;
        });
      }
      return prev.filter(d => d.id !== dupId);
    });
    __DEV__ && console.log('[HealthImport] Keep both:', dupId);
  }, [markImportSeen]);

  // Patch an existing history entry (post-hoc details like wearable HR/notes).
  const updateWorkoutLog = useCallback((logId: string, updates: Partial<Pick<WorkoutLog, 'averageHeartRate' | 'maxHeartRate' | 'calories' | 'notes'>>) => {
    setWorkoutHistory(hist => {
      const updated = hist.map(l => (l.id === logId ? { ...l, ...updates } : l));
      AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated.slice(0, 100))).catch(console.warn);
      return updated;
    });
  }, []);

  /** Heart rate, calories and source merged in from Apple Health, keyed by log id. */
  const applyHealthData = useCallback((patches: Record<string, HealthPatch>) => {
    setWorkoutHistory(hist => {
      const updated = hist.map(l => (patches[l.id] ? { ...l, ...patches[l.id] } : l));
      AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated.slice(0, 100))).catch(console.warn);
      return updated;
    });
  }, []);

  const dismissDuplicate = useCallback((dupId: string) => {
    setDuplicateCandidates(prev => {
      const dup = prev.find(d => d.id === dupId);
      if (dup) markImportSeen(dup.healthImport.id);
      return prev.filter(d => d.id !== dupId);
    });
    __DEV__ && console.log('[HealthImport] Dismissed duplicate:', dupId);
  }, [markImportSeen]);

  const removeWorkoutLog = useCallback((logId: string) => {
    const logToRemove = workoutHistory.find(l => l.id === logId);
    forgetFirstsFrom(logId);
    if (logToRemove) {
      const sessionScore = logToRemove.trainingScore ?? 0;
      const newTargetDone = Math.max(0, ctx.targetDone - sessionScore);
      ctx.setTargetDone(newTargetDone);

      const logDuration = logToRemove.duration;
      let newMinutes = weeklyHoursMin;
      if (logDuration > 0) {
        newMinutes = Math.max(0, weeklyHoursMin - logDuration);
        setWeeklyHoursMin(newMinutes);
        AsyncStorage.setItem(WEEKLY_HOURS_KEY, JSON.stringify({ weekStart: getWeekStart(), minutes: newMinutes })).catch(console.warn);
        const hoursVal = Math.round(newMinutes / 60 * 10) / 10;
        ctx.setHoursTrainedToday(hoursVal >= 1 ? `${hoursVal}h` : newMinutes > 0 ? `${newMinutes}m` : '0h');
      }

      requestAnimationFrame(() => {
        AsyncStorage.getItem('@zeal_app_state_v3').then(raw => {
          if (raw) {
            try {
              const d = JSON.parse(raw);
              d.targetDone = newTargetDone;
              if (logDuration > 0) {
                const hv = Math.round(newMinutes / 60 * 10) / 10;
                d.hoursTrainedToday = hv >= 1 ? `${hv}h` : newMinutes > 0 ? `${newMinutes}m` : '0h';
              }
              AsyncStorage.setItem('@zeal_app_state_v3', JSON.stringify(d)).catch(console.warn);
              __DEV__ && console.log('[Tracking] Persisted targetDone after removal:', 'targetDone=', newTargetDone);
            } catch (e) {
              __DEV__ && console.log('[Tracking] Failed to persist score after removal:', e);
            }
          }
        }).catch(console.warn);
      });

      __DEV__ && console.log('[Tracking] Removed log, subtracted score:', sessionScore);
    }

    const newHistory = workoutHistory.filter(l => l.id !== logId);
    setWorkoutHistory(newHistory);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory)).catch(console.warn);

    // Streak is login-based (rolled in AppContext on app open/foreground);
    // workout completion no longer overwrites it.

    // Remove any PRs that were set during the deleted session
    const newPRHistory = prHistory.filter(pr => pr.sessionId !== logId);
    if (newPRHistory.length !== prHistory.length) {
      setPrHistory(newPRHistory);
      AsyncStorage.setItem(PR_KEY, JSON.stringify(newPRHistory)).catch(console.warn);
      __DEV__ && console.log('[Tracking] Removed', prHistory.length - newPRHistory.length, 'PRs for deleted session:', logId);
    }

    // Rebuild muscle readiness from the remaining history.
    ctx.setMuscleReadiness(recalculateReadinessFromHistory(newHistory, new Date()));
    ctx.saveState();
    __DEV__ && console.log('[Tracking] Recalculated muscle readiness after deletion');
  }, [workoutHistory, prHistory, ctx, weeklyHoursMin]);
  removeWorkoutLogRef.current = removeWorkoutLog;

  const getLogForDate = useCallback((date: string): WorkoutLog | undefined => {
    return workoutHistory.find(l => l.date === date);
  }, [workoutHistory]);

  const getLogsForDate = useCallback((date: string): WorkoutLog[] => {
    return workoutHistory.filter(l => l.date === date);
  }, [workoutHistory]);

  const getExerciseSuggestion = useCallback((exercise: WorkoutExercise) => {
    return getSuggestedWeight(gearToday(ctx.activePlan, ctx.selectedEquipment), exercise, prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, workoutStyleRef.current);
  }, [prHistory, workoutHistory, ctx.fitnessLevel, ctx.sex, ctx.weight, ctx.selectedEquipment, ctx.activePlan]);

  // Returns the set array from the most recent session containing this exercise
  const getLastSetsForExercise = useCallback((exerciseName: string): SetLog[] => {
    for (const log of workoutHistory) {
      const exLog = log.exercises.find(e => e.exerciseName === exerciseName);
      if (exLog && exLog.sets.some(s => s.done)) return exLog.sets;
    }
    return [];
  }, [workoutHistory]);

  const completedExerciseCount = useMemo(() => {
    return Object.values(exerciseLogs).filter(l => l.completed).length;
  }, [exerciseLogs]);

  const liveTrainingScore = useMemo(() => {
    const basePoints = Math.floor(workoutElapsedRef.current / 300);
    const totalSets = Object.values(exerciseLogs).reduce((acc, log) => acc + log.sets.filter(s => s.done).length, 0);
    const volumePoints = Math.floor(totalSets / 20);
    const totalVolume = Object.values(exerciseLogs).reduce((acc, log) =>
      acc + log.sets.filter(s => s.done).reduce((sum, s) => sum + s.weight * s.reps, 0), 0
    );
    const intensityPoints = Math.floor(totalVolume / 1000);
    const prBonus = sessionPRs.length * 3;
    return Math.min(50, basePoints + volumePoints + intensityPoints + prBonus);
  }, [exerciseLogs, sessionPRs]);

  const selectedLog = useMemo(() => {
    if (!selectedLogId) return null;
    return workoutHistory.find(l => l.id === selectedLogId) ?? null;
  }, [selectedLogId, workoutHistory]);

  const readinessPercent = useMemo(() => {
    if (!activeWorkout) return 0;
    const workedMuscles = new Set(activeWorkout.workout.map(ex => ex.muscleGroup));
    const relevant = ctx.muscleReadiness.filter(m => workedMuscles.has(m.name));
    if (relevant.length === 0) return 85;
    return Math.round(relevant.reduce((sum, m) => sum + m.value, 0) / relevant.length);
  }, [activeWorkout, ctx.muscleReadiness]);

  // Today's real workouts (live or planned). Manual "Log a Workout" entries are
  // extra sessions and don't mark the planned workout as done.
  const todayLogs = useMemo(() => {
    const today = getTodayStr();
    return workoutHistory.filter(l => l.date === today && !l.isManualLog);
  }, [workoutHistory]);
  const todayManualLogs = useMemo(() => {
    const today = getTodayStr();
    return workoutHistory.filter(l => l.date === today && l.isManualLog);
  }, [workoutHistory]);

  return useMemo(() => ({
    isWorkoutActive,
    workoutElapsedRef,
    isPaused,
    isRestActive,
    restTimeRemainingRef: restRemainingRef,
    /** Date.now() at which the running rest countdown reaches zero. */
    restEndsAtRef: restEndWallRef,
    restTimeTotal,
    showRestTimer,
    isTimerMinimized,
    setIsTimerMinimized,
    autoRestTimer,
    setAutoRestTimer: handleSetAutoRestTimer,
    exerciseLogs,
    expandedExercise,
    setExpandedExercise,
    postWorkoutStep,
    postWorkoutIsPast,
    setPostWorkoutStep,
    selectedDifficulty,
    selectedStarRating,
    setSelectedStarRating,
    selectedRpe,
    setSelectedRpe,
    whatWentWell,
    setWhatWentWell,
    sessionScoreBreakdown,
    sessionPRs,
    confirmedPRs,
    firstSessions,
    workoutHistory,
    updateWorkoutLog,
    prHistory,
    activeWorkout,
    currentGeneratedWorkout,
    setCurrentGeneratedWorkout,
    discardGeneratedWorkout,
    isGeneratingWorkout,
    ensureTodayWorkoutGenerated,
    logPreviousVisible,
    setLogPreviousVisible,
    calendarModalVisible,
    setCalendarModalVisible,
    workoutLogDetailVisible,
    setWorkoutLogDetailVisible,
    buildWorkoutVisible,
    setBuildWorkoutVisible,
    workoutPlanVisible,
    setWorkoutPlanVisible,
    planChooserVisible,
    setPlanChooserVisible,
    exerciseCatalogVisible,
    setExerciseCatalogVisible,
    activePlanVisible,
    setActivePlanVisible,
    selectedLogId,
    setSelectedLogId,
    selectedLog,
    completedExerciseCount,
    liveTrainingScore,
    readinessPercent,
    weeklyHoursMin,
    todayLogs,
    todayManualLogs,

    startWorkout,
    broughtBack,
    resumeBroughtBack,
    pauseWorkout,
    resetWorkout,
    addExerciseToActiveWorkout,
    setActiveWorkoutName,
    startRestTimer,
    adjustRestTimer,
    setRestPreset,
    cancelRestTimer,
    initExerciseLog,
    clearExerciseLog,
    restoreExerciseLog,
    replaceSession,
    updateSetLog,
    applyValueToRemainingSets,
    markSetDone,
    addSet,
    removeSet,
    unmarkExerciseComplete,
    markExerciseComplete,
    updateExerciseResult,
    calculateTrainingScore,
    calculateScore,
    beginPostWorkout,
    applyFeedbackPatch,
    openFeedbackForLog,
    lastSavedLogId,
    dismissPostWorkout,
    completeWorkout,
    logPreviousWorkout,
    removeWorkoutLog,
    getLogForDate,
    getLogsForDate,
    getExerciseSuggestion,
    getLastSetsForExercise,
    previewSets,
    previewWarmups,
    applyExternalSetLogs,
    pendingHealthImports,
    duplicateCandidates,
    healthImportReviewVisible,
    setHealthImportReviewVisible,
    acceptHealthImport,
    dismissHealthImport,
    mergeDuplicate,
    keepBothDuplicate,
    dismissDuplicate,
    importHealthWorkouts,
    applyHealthData,
    historyLoaded,
    resetTrackingData,
  }), [
    isWorkoutActive, isPaused, isRestActive,
    restTimeTotal, showRestTimer, isTimerMinimized, setIsTimerMinimized, autoRestTimer, handleSetAutoRestTimer, exerciseLogs, expandedExercise,
    postWorkoutStep, postWorkoutIsPast, selectedDifficulty, selectedStarRating, selectedRpe, whatWentWell,
    sessionScoreBreakdown, sessionPRs, confirmedPRs, firstSessions, workoutHistory, prHistory, activeWorkout,
    logPreviousVisible, todayManualLogs, calendarModalVisible, workoutLogDetailVisible,
    buildWorkoutVisible, workoutPlanVisible, planChooserVisible, exerciseCatalogVisible, activePlanVisible,
    selectedLogId, selectedLog, completedExerciseCount, liveTrainingScore,
    readinessPercent, weeklyHoursMin, todayLogs,
    currentGeneratedWorkout, setCurrentGeneratedWorkout, discardGeneratedWorkout,
    isGeneratingWorkout, ensureTodayWorkoutGenerated,
    startWorkout, broughtBack, resumeBroughtBack, pauseWorkout, resetWorkout, addExerciseToActiveWorkout, setActiveWorkoutName, startRestTimer, adjustRestTimer,
    setRestPreset, cancelRestTimer, initExerciseLog, clearExerciseLog, restoreExerciseLog, replaceSession, updateSetLog, applyValueToRemainingSets,
    markSetDone, addSet, removeSet, unmarkExerciseComplete, markExerciseComplete,
    updateExerciseResult, calculateTrainingScore, calculateScore, beginPostWorkout,
    applyFeedbackPatch, openFeedbackForLog, lastSavedLogId,
    dismissPostWorkout, completeWorkout,
    logPreviousWorkout, removeWorkoutLog, getLogForDate, getLogsForDate,
    getExerciseSuggestion, getLastSetsForExercise, previewSets, previewWarmups, applyExternalSetLogs,
    pendingHealthImports, duplicateCandidates, healthImportReviewVisible, setHealthImportReviewVisible,
    acceptHealthImport, dismissHealthImport, mergeDuplicate, keepBothDuplicate, dismissDuplicate,
    importHealthWorkouts, applyHealthData, historyLoaded,
    resetTrackingData,
  
    updateWorkoutLog,
  ]);
});

/**
 * Subscribe to workout elapsed time at 500ms resolution.
 * Only components that display the live timer should use this hook —
 * it re-renders the consumer every 500ms during an active workout.
 */
export function useWorkoutElapsed(): number {
  const { workoutElapsedRef, isWorkoutActive, isPaused } = useWorkoutTracking();
  const [elapsed, setElapsed] = useState(workoutElapsedRef.current);

  useEffect(() => {
    // Sync immediately on mount or when workout starts/pauses
    setElapsed(workoutElapsedRef.current);
    if (!isWorkoutActive || isPaused) return;
    const id = setInterval(() => setElapsed(workoutElapsedRef.current), 500);
    return () => clearInterval(id);
  }, [isWorkoutActive, isPaused, workoutElapsedRef]);

  return elapsed;
}

/**
 * Subscribe to rest timer remaining at 500ms resolution.
 * Only components that display the rest countdown should use this hook.
 */
export function useRestTimeRemaining(): number {
  const { restTimeRemainingRef, isRestActive } = useWorkoutTracking();
  const [remaining, setRemaining] = useState(restTimeRemainingRef.current);

  useEffect(() => {
    setRemaining(restTimeRemainingRef.current);
    if (!isRestActive) return;
    const id = setInterval(() => setRemaining(restTimeRemainingRef.current), 500);
    return () => clearInterval(id);
  }, [isRestActive, restTimeRemainingRef]);

  return remaining;
}
