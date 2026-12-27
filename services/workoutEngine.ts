// ═══════════════════════════════════════════════════════
// LEGACY INTERFACES — other files depend on these shapes
// ═══════════════════════════════════════════════════════

export interface WorkoutExercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  rest: string;
  muscleGroup: string;
  equipment: string;
  notes: string;
  type: string;
  movementType: string;
  groupType: 'superset' | 'circuit' | 'rounds' | null;
  groupId: string | null;
  suggestedWeight: string;
  lastSessionWeight: string;
  lastSessionReps: string;
  exerciseRef: { movement_pattern?: string; equipment_required?: string[] } | null;
  trackingMetric?: string;    // "reps" | "distance_meters" | "calories" | "time_seconds"
  executionLogic?: string;    // "bilateral" | "alternating" | "per_side"
  mediaUrl?: string;
  /** Rest after each set, in seconds, when the user has set it in edit mode. Overrides the automatic rest. */
  restSec?: number;
  /** A plan's heavier or lighter week, applied to the weight suggested from your history. */
  planLoadFactor?: number;
  /** Lifts set as a percent of your max: the reps the suggested weight is worked out for. */
  planReps?: number;
  /** The reps in reserve that weight leaves. */
  planRir?: number;
  /** Sets that each have their own weight and reps (a 5, 3, 1+ day). */
  plannedLoads?: PlannedSet[];
  /** One line shown when a Be careful health area made this move lighter and slower. */
  safetyTip?: string;
  /** Main lifts: ramp up with lighter sets before the working sets. */
  /** How many lighter sets lead into this lift. They are not part of `sets`. */
  warmupSets?: number;
}

export interface CardioItem {
  name: string;
  duration: string;
  format: string;
  rpe: string;
  notes: string;
  protocol?: string;
  /** The short finish a goal adds, not the 20 minute cardio add-on. */
  goalFinish?: boolean;
}

export interface WarmupItem {
  name: string;
  description: string;
  swappable: boolean;
}

export interface CooldownItem {
  name: string;
  description: string;
}

export interface RecoveryItem {
  name: string;
  description: string;
  benefit: string;
}

export interface SeventyFiveHardSession {
  label: string;
  isOutdoor: boolean;
  modality: string;
  exercises: WorkoutExercise[];
  estimatedDuration: number;
}

export interface GeneratedWorkout {
  warmup: WarmupItem[];
  workout: WorkoutExercise[];
  coreFinisher?: WorkoutExercise[];
  cardio: CardioItem[];
  cooldown: CooldownItem[];
  recovery: RecoveryItem[];
  estimatedDuration: number;
  style: string;
  split: string;
  metconFormat: string | null;
  metconTimeCap: number | null;
  metconRounds: number | null;
  /** Present when style is 75 Hard — per-session exercise blocks */
  sessions75Hard?: SeventyFiveHardSession[];
  /** Plan days only: the plan rules and add-ons it was built with. */
  planStamp?: string;
  /** Curated plan days: the session's own name ("Upper A"), used as the workout title. */
  fixedTitle?: string;
  /** The training goal that shaped it, when one did. */
  goal?: string;
  /** The focus areas that got more work in it. */
  focus?: string[];
  /** Areas that hurt during this session (services/midway). It is not saved to the profile. */
  soreToday?: string[];
}

export interface GenerateWorkoutParams {
  style: string;
  split: string;
  targetDuration: number;
  restSlider: number;
  availableEquipment: Record<string, number>;
  fitnessLevel: string;
  sex: string;
  specialLifeCase: string;
  specialLifeCaseDetail: string;
  warmUp: boolean;
  coolDown: boolean;
  recovery: boolean;
  addCardio: boolean;
  specificMuscles: string[];
  seedOffset?: number;
  planPhase?: string;
  volumeModifier?: number;
  bodyweightLbs?: number;
  /** The goal the person confirmed. Leave out and nothing about the workout changes. Plan days follow their plan instead. */
  goal?: string | null;
  /** False turns off the short cardio finish some goals add. */
  goalFinish?: boolean;
  /** Up to two areas (services/focusAreas) that get a little more work on lifting days. Plan days ignore them. */
  focusAreas?: string[];
  cacheVariantKey?: string;
  /** Away from the usual gym (services/planTrip): a library plan's fixed exercises are swapped to fit the equipment. */
  travel?: boolean;
  // ── Closed-loop feedback signals (forwarded into EngineParams) ──
  /** Per-exercise like/dislike. Stage 4 scoring uses this to bias selection. */
  exercisePreferences?: ExercisePrefs;
  /** Per-exercise last-completed-set summary. Stage 4 (recency penalty) and
   *  Stage 5 (progressive overload) read this. Built from workoutHistory by
   *  services/feedbackProjection.ts buildTrainingLog(). */
  trainingLog?: TrainingLogEntry[];
  /** Trailing RPE window. Stage 8 averages and adjusts volume/intensity
   *  ±5–10% when avg drifts outside [4, 8]. Built by buildFeedbackData(). */
  feedbackData?: FeedbackData;
  /** Map of broad muscle name → readiness 0–100. Engine applies hybrid gate:
   *  hard-blocks exercises whose primary muscles are <25% ready (Stage 3),
   *  soft-biases scoring for muscles <70% (Stage 4). */
  muscleReadiness?: Record<string, number>;
}

// ═══════════════════════════════════════════════════════
// V2 ENGINE CODE STARTS BELOW
// ═══════════════════════════════════════════════════════

import { liftingRest } from '@/services/restRules';
import { finishMinutesFor, goalReps, goalRuleFor, goalShapesStyle, isHardBodyweight, type GoalRule } from '@/services/goalRules';
import { areaMatch, areasOnDay, cleanFocus, pickFocusLifts } from '@/services/focusAreas';
import {
  FITTED_STYLES, WARMUP_ITEM_SECONDS, COOLDOWN_ITEM_SECONDS, RECOVERY_ITEM_SECONDS,
  calculateSetDuration, expectedOutsideSeconds, fitSession, focusSession, markRampLifts, rampCounts, sessionSeconds, type SessionClock,
  SHORT_SESSION_MINUTES, SHORT_WARMUP_ITEMS, SHORT_COOLDOWN_ITEMS,
} from '@/services/sessionTime';
import { pickCooldown, pickWarmup, type SessionMove } from '@/services/warmupCooldown';
import { EASY_WEEK_DURATION, EASY_WEEK_LOAD, EASY_WEEK_SETS, LIBRARY_DELOAD_LOAD, isEasyWeek, percentLoadFactor, planLoadFactor, planStamp, sessionMinutes, type PlannedSet } from '@/services/planLoad';
import { MUSCLE_CHIPS } from '@/services/workoutConfig';
import { getZealExerciseDatabase, getExerciseDatabase, WARMUP_EXERCISES, COOLDOWN_EXERCISES, RECOVERY_ITEMS, type Exercise, type MovementType, type ZealExercise, type DefaultLoadTable, type LoadEntry } from '@/mocks/exerciseDatabase';
import { areasToWatch, healthMode, lighterTip, isExerciseSafe, isMoveNameSafe, hasSafetyRules, parseHealthDetail, type SafetyProfile } from './safety';
import { arrangeForSplit, usesSplitStructure } from './splitStructure';
import { bringForward, favoriteSlots, favoritesInTurn, isNever, isNeverCardio, isNeverName, type ExercisePrefs } from './exercisePrefs';
import { normalizeEquipment, canDoWith, weightCapFor, capLoad, type EquipmentSelection } from './equipment';

import type { DayPrescription } from '@/services/planEngine';
import { normalizeMuscleGroup } from '@/utils/muscleGroups';

import {
  REST_TIERS,
  TRANSITION_BUFFER_SECONDS,
  DISTRACTION_BUFFER_FACTOR,
  SCORING_WEIGHTS,
  LIGHTER_LOAD_FACTOR,
  LIGHTER_TEMPO_FACTOR,
  MIN_EXERCISES_PER_STYLE,
  MAX_EXERCISES_PER_STYLE,
  STYLE_ENGINE_CONFIGS,
  STYLE_DURATION_OVERRIDES,
  PROGRESSIVE_OVERLOAD,
  FEEDBACK_ADJUSTMENT,
  COOLDOWN_EXERCISE_COUNT,
  SPLIT_TO_MUSCLES,
  UPPER_BODY_MUSCLES,
  MAX_EXERCISES_PER_VARIATION_FAMILY,
  getMuscleSizeTier,
  getExerciseCountForDuration,
  mapLegacyStyleToEngine,
  mapEngineStyleToDisplay,
  getDifficultyKey,
  type RestTier,
  type ExerciseRole,
  type StyleEngineConfig,
} from '@/services/engineConstants';

import { recommendSplit } from '@/services/splitRecommender';
import { suggestLoad, minLoadFor, roleFromExercise, targetRir, type LoadRole } from '@/services/loadSuggestion';

import { getStyleRules, selectFormatForStyle, selectMetconFormat, getAMRAPParams, getEMOMParams, getRFTParams, getChipperParams, getLadderParams, getTabataParams, getPilatesPositionOrder, getExerciseCountForPhase, type FitnessLevel } from '@/services/styleRules';

import { getArchitectureForStyle, type WorkoutFormatId } from '@/services/styleFormats';

import {
  lookupRestForStyleAndTier,
  isStyleCircuitBased,
  isStylePositionOrdered,
  TRANSITION_BUFFER_BY_STYLE,
  DISTRACTION_FACTOR_BY_STYLE,
} from '@/services/styleTables';

__DEV__ && console.log('[WorkoutEngineV2] Master Rules Engine v1.3 + Style System loaded');

export interface ScoredExercise {
  exercise: ZealExercise;
  score: number;
  role: ExerciseRole;
  restTier: RestTier;
}

export interface SelectedExercise {
  exercise: ZealExercise;
  role: ExerciseRole;
  restTier: RestTier;
  sets: number;
  reps: number;
  loadLbs: number;
  /** Heaviest weight last lifted on this move: the owned-equipment cap never holds a load below it. */
  lastLoadLbs?: number;
  restSeconds: number;
  setDurationSeconds: number;
  exerciseTotalSeconds: number;
  /** Set when a Be careful area made this move lighter and slower. */
  safetyTip?: string;
  /** Set by Stage 6 when this exercise was paired into a time-saving superset. */
  supersetPartnerId?: string;
}

export interface PlanPrescription {
  style: string;
  split: string;
  targetDurationMinutes: number;
  volumeModifier: number;
  intensityModifier: number;
  /** Deload or taper: fewer sets, and the session may end early. */
  easyWeek?: boolean;
  /** This week's reps for each kind of lift. */
  repTargets?: DayPrescription['rep_targets'];
}

export interface TrainingLogEntry {
  exerciseId: string;
  date: string;
  rpe: number;
  weightUsed: number;
  repsCompleted: number;
  setsCompleted: number;
}

export interface FeedbackData {
  recentSessions: { rpe: number; date: string }[];
}

export interface EngineParams {
  /** Time the cardio block will take, so the lifting leaves room for it. */
  cardioSeconds?: number;
  style: string;
  split: string;
  targetDuration: number;
  restSlider: number;
  availableEquipment: Record<string, number>;
  fitnessLevel: string;
  sex: string;
  specialLifeCase: string;
  specialLifeCaseDetail: string;
  warmUp: boolean;
  coolDown: boolean;
  recovery: boolean;
  addCardio: boolean;
  specificMuscles: string[];
  seedOffset?: number;
  exercisePreferences?: ExercisePrefs;
  trainingLog?: TrainingLogEntry[];
  feedbackData?: FeedbackData;
  planPrescription?: PlanPrescription | null;
  /** Map of broad muscle name (e.g. "Chest") to readiness 0–100. The engine
   *  applies the hybrid gate: hard-blocks exercises whose primary muscles
   *  are <25% ready (Stage 3); soft-biases scoring for muscles <70%
   *  (Stage 4). Caller projects from AppContext.muscleReadiness. */
  muscleReadiness?: Record<string, number>;
  /** The user's bodyweight, for starting weights when there's no history. */
  bodyweightLbs?: number;
  goalRule?: GoalRule | null;
  focusAreas?: string[];
}

export interface EngineWarmupItem {
  name: string;
  description: string;
  swappable: boolean;
  targetMuscles: string[];
}

export interface EngineCooldownItem {
  name: string;
  description: string;
  targetMuscles: string[];
}

export interface EngineWorkoutExercise {
  exerciseRef: ZealExercise;
  role: ExerciseRole;
  sets: number;
  reps: number;
  loadLbs: number;
  restSeconds: number;
  setDurationSeconds: number;
  exerciseTotalSeconds: number;
  groupType: 'superset' | 'circuit' | 'rounds' | null;
  groupId: string | null;
  warmups?: number;
  safetyTip?: string;
}

export interface EngineResult {
  exercises: EngineWorkoutExercise[];
  warmup: EngineWarmupItem[];
  cooldown: EngineCooldownItem[];
  recovery: { name: string; description: string; benefit: string }[];
  estimatedWorkingSeconds: number;
  estimatedTotalSeconds: number;
  targetMuscles: string[];
  engineStyle: string;
  metconFormat: string | null;
  metconTimeCap: number | null;
  metconRounds: number | null;
  feedbackApplied: boolean;
  planApplied: boolean;
  /** Focus areas that got more work. */
  focus: string[];
  /** The split actually used (Auto resolves to Push, Pull or Legs). */
  resolvedSplit?: string;
  selectedFormat: string | null;
  sessionArchitectureUsed: string | null;
}

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getDaySeed(): number {
  const d = new Date();
  const dayBase = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const secondOffset = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  return dayBase + secondOffset * 37;
}

function shuffleArray<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function determineRestTier(exercise: ZealExercise, role: ExerciseRole): RestTier {
  if (exercise.movement_pattern === 'cardio' || exercise.movement_pattern === 'plyometric') {
    return 'quick_bodyweight';
  }
  if (exercise.movement_pattern === 'rotation' || exercise.movement_pattern === 'pilates' || exercise.movement_pattern === 'mobility') {
    return 'core';
  }
  if (exercise.is_compound && exercise.spinal_load === 'heavy') {
    return 'heavy_compound';
  }
  if (exercise.is_compound) {
    return role === 'accessory' ? 'isolation' : 'moderate_compound';
  }
  if (exercise.equipment_required.length === 0 || (exercise.equipment_required.length === 1 && exercise.equipment_required[0] === 'bodyweight')) {
    if (!exercise.is_compound && exercise.primary_muscles.some(m => m === 'core' || m === 'obliques' || m === 'transverse_abdominis')) {
      return 'core';
    }
    return 'quick_bodyweight';
  }
  return 'isolation';
}

function calculateTieredRest(restTier: RestTier, sliderMultiplier: number): number {
  const config = REST_TIERS[restTier];
  const rawRest = config.base_rest_seconds * sliderMultiplier;
  const clamped = clamp(rawRest, config.floor_seconds, config.ceiling_seconds);
  return Math.round(clamped / 5) * 5;
}

function calculateStyleAwareRest(style: string, restTier: RestTier, sliderMultiplier: number, exerciseRestSec?: number): number {
  const override = lookupRestForStyleAndTier(style, restTier);
  // Use exercise-specific default_rest_sec as base when available, otherwise style matrix base
  const baseRest = exerciseRestSec ?? override.base;
  const rawRest = baseRest * sliderMultiplier;
  const clamped = clamp(rawRest, override.floor, override.ceiling);
  return Math.round(clamped / 5) * 5;
}

function calculateExerciseTime(setDuration: number, restSeconds: number, sets: number, setupTime: number, styleTransitionBuffer?: number): number {
  const transitionBuffer = styleTransitionBuffer ?? TRANSITION_BUFFER_SECONDS;
  return (setDuration * sets) + (restSeconds * (sets - 1)) + setupTime + transitionBuffer;
}

function resolveSliderMultiplier(rawSlider: number): number {
  return clamp(rawSlider * 2.0, 0.5, 2.0);
}

function resolveAutoStyle(params: EngineParams): string {
  const rawStyle = (params.style ?? '').toLowerCase().trim();
  if (rawStyle !== 'auto') return params.style;

  const split = (params.split ?? '').toLowerCase().trim();
  if (['amrap', 'emom', 'rft', 'chipper', 'ladder'].includes(split)) return 'CrossFit';
  if (split.includes('hyrox') || split.includes('simulation')) return 'Hyrox';
  if (split.includes('zone') || split.includes('fartlek') || split.includes('tempo') || split.includes('interval')) return 'HIIT';
  if (split.includes('flow') || split.includes('recovery')) return 'Mobility';
  if (split.includes('pilates') || split.includes('reformer')) return 'Pilates';
  return 'Strength';
}

function resolveAutoSplitForStyle(style: string, split: string, duration: number, level: FitnessLevel, muscleReadiness?: Record<string, number>): string {
  const rawSplit = (split ?? '').trim();
  if (rawSplit.toLowerCase() !== 'auto') return rawSplit;

  // Deterministic, context-driven Auto resolver (never random).
  switch (style) {
    case 'crossfit':
      if (duration >= 65) return 'Chipper';
      if (duration >= 50) return 'RFT';
      if (duration <= 35) return 'EMOM';
      return level === 'beginner' ? 'AMRAP' : 'Ladder';
    case 'hyrox':
      if (duration >= 75) return 'Half Simulation';
      if (duration >= 55) return 'Compromised Run';
      return 'Station Practice';
    case 'mobility':
      return duration <= 20 ? 'Recovery Day' : 'Full-Body Flow';
    case 'pilates':
      return duration >= 45 ? 'Classical Mat Flow' : 'Pilates Circuit';
    case 'strength':
    case 'bodybuilding':
      // Smart Auto: the most recovered of Push / Pull / Legs.
      return recommendSplit(muscleReadiness).split;
    default:
      return rawSplit;
  }
}

function stage1PlanCheck(params: EngineParams): {
  effectiveStyle: string;
  effectiveSplit: string;
  effectiveDuration: number;
  volumeModifier: number;
  intensityModifier: number;
  planApplied: boolean;
} {
  __DEV__ && console.log('[EngineV2] Stage 1: Plan Check');

  const plan = params.planPrescription;
  if (plan) {
    __DEV__ && console.log('[EngineV2] Active plan found:', plan.style, plan.split, plan.targetDurationMinutes, 'min');
    const engineStyle = mapLegacyStyleToEngine(plan.style);

    const durationOverride = STYLE_DURATION_OVERRIDES[engineStyle];
    let effectiveDuration = plan.targetDurationMinutes;
    if (durationOverride?.fixed_minutes) {
      effectiveDuration = durationOverride.fixed_minutes;
      __DEV__ && console.log('[EngineV2] Plan duration overridden by style fixed:', effectiveDuration);
    } else if (durationOverride?.max_working_minutes && effectiveDuration > durationOverride.max_working_minutes) {
      effectiveDuration = durationOverride.max_working_minutes;
      __DEV__ && console.log('[EngineV2] Plan duration capped by style max:', effectiveDuration);
    }

    return {
      effectiveStyle: engineStyle,
      effectiveSplit: plan.split,
      effectiveDuration,
      volumeModifier: plan.volumeModifier,
      intensityModifier: plan.intensityModifier,
      planApplied: true,
    };
  }

  const resolvedStyle = resolveAutoStyle(params);
  const engineStyle = mapLegacyStyleToEngine(resolvedStyle);
  let effectiveDuration = params.targetDuration;

  const durationOverride = STYLE_DURATION_OVERRIDES[engineStyle];
  if (durationOverride?.fixed_minutes) {
    effectiveDuration = durationOverride.fixed_minutes;
  } else if (durationOverride?.max_working_minutes && effectiveDuration > durationOverride.max_working_minutes) {
    effectiveDuration = durationOverride.max_working_minutes;
  }

  __DEV__ && console.log('[EngineV2] No plan active. style=', engineStyle, 'duration=', effectiveDuration);
  const level = (params.fitnessLevel as FitnessLevel) || 'intermediate';
  const resolvedSplit = resolveAutoSplitForStyle(engineStyle, params.split, effectiveDuration, level, params.muscleReadiness);
  if (resolvedSplit !== params.split) {
    __DEV__ && console.log('[EngineV2] Auto split resolved:', params.split, '→', resolvedSplit, 'for style', engineStyle);
  }
  return {
    effectiveStyle: engineStyle,
    effectiveSplit: resolvedSplit,
    effectiveDuration,
    volumeModifier: 1.0,
    intensityModifier: 1.0,
    planApplied: false,
  };
}

function stage2SplitResolution(split: string, specificMuscles: string[]): string[] {
  __DEV__ && console.log('[EngineV2] Stage 2: Split Resolution, split=', split, 'specificMuscles=', specificMuscles.length);

  if (specificMuscles.length > 0) {
    // The Modify drawer sends chip DISPLAY names ("Rear Delts", "Back",
    // "Shoulders"). Map each through MUSCLE_CHIPS to its DB enums — a bare
    // lowercase produced enums like "rear_delts"/"back" that match nothing,
    // silently breaking targeting for those chips. Names that don't match a
    // chip (already-enum callers) keep the legacy lowercase pass-through.
    const resolved = specificMuscles.flatMap(m => {
      const chip = MUSCLE_CHIPS.find(c => c.display === m);
      if (chip) return chip.enums;
      return [m.toLowerCase().replace(/\s+/g, '_')];
    });
    const deduped = [...new Set(resolved)];
    __DEV__ && console.log('[EngineV2] Using specific muscles:', deduped);
    return deduped;
  }

  const muscles = SPLIT_TO_MUSCLES[split];
  if (muscles && muscles.length > 0) {
    __DEV__ && console.log('[EngineV2] Split resolved to:', muscles);
    return muscles;
  }

  __DEV__ && console.log('[EngineV2] No split mapping found, defaulting to full body');
  return SPLIT_TO_MUSCLES['Full Body'] ?? ['chest', 'lats', 'quads', 'core'];
}

function safetyOf(p: { specialLifeCase: string; specialLifeCaseDetail: string; fitnessLevel: string }): SafetyProfile {
  return { specialLifeCase: p.specialLifeCase, specialLifeCaseDetail: p.specialLifeCaseDetail, fitnessLevel: p.fitnessLevel };
}

function safeNames(names: string[], safety: SafetyProfile): string[] {
  const db = getZealExerciseDatabase();
  return names.filter(name => isMoveNameSafe(name, db, safety));
}

/** For items known only by name: drop the ones whose database gear isn't owned. */
function ownedByName<T extends { name: string }>(items: T[], gear: Record<string, number>): T[] {
  const db = getZealExerciseDatabase();
  return items.filter(item => canDoWith(db.find(ex => ex.name === item.name) ?? {}, gear));
}

function safeByName<T extends { name: string }>(items: T[], safety: SafetyProfile): T[] {
  const db = getZealExerciseDatabase();
  return items.filter(item => isMoveNameSafe(item.name, db, safety));
}

const HYROX_RACE_MOVES = ['Outdoor Run', 'Ski Erg Intervals', 'Sled Push', 'Sled Pull', 'Burpee', 'Broad Jump', 'Rowing Machine Intervals', "Farmer's Carry", 'Sandbag Lunges', 'Wall Ball'];

function canRaceSimulate(safety: SafetyProfile): boolean {
  // Level alone doesn't rule out a race; health settings do.
  const health = { ...safety, fitnessLevel: 'intermediate' };
  return !hasSafetyRules(health) || safeNames(HYROX_RACE_MOVES, health).length === HYROX_RACE_MOVES.length;
}

function stage3PoolFiltering(
  style: string,
  targetMuscles: string[],
  availableEquipment: Record<string, number>,
  safety: SafetyProfile,
  muscleReadiness?: Record<string, number>,
): ZealExercise[] {
  __DEV__ && console.log('[EngineV2] Stage 3: Exercise Pool Filtering');
  let pool = [...getZealExerciseDatabase()];
  const startCount = pool.length;

  if (style === 'low_impact') {
    pool = pool.filter(ex =>
      ex.eligible_styles.includes('strength' as never) ||
      ex.eligible_styles.includes('bodybuilding' as never)
    );
    pool = pool.filter(ex => ex.spinal_load === 'none' || ex.spinal_load === 'light');
    pool = pool.filter(ex => ex.difficulty_tier === 'beginner' || ex.difficulty_tier === 'intermediate');
    pool = pool.filter(ex => !(ex.movement_pattern as string === 'cardio'));
    pool = pool.filter(ex => !(ex.movement_pattern as string === 'plyometric'));
    __DEV__ && console.log('[EngineV2] After low_impact style gate:', pool.length, '/', startCount);
  } else if (style === 'hybrid') {
    // Hybrid pulls from strength exercises (for the strength block) plus
    // cardio/plyometric/conditioning exercises (for the conditioning finisher).
    pool = pool.filter(ex =>
      ex.eligible_styles.includes('strength' as never) ||
      ex.eligible_styles.includes('crossfit' as never) ||
      ex.eligible_styles.includes('hiit' as never) ||
      ex.eligible_styles.includes('hyrox' as never) ||
      ex.eligible_styles.includes('cardio' as never)
    );
    __DEV__ && console.log('[EngineV2] After hybrid style gate:', pool.length, '/', startCount);
  } else {
    pool = pool.filter(ex => ex.eligible_styles.includes(style as never));
    __DEV__ && console.log('[EngineV2] After style gate:', pool.length, '/', startCount);
  }

  const gear = normalizeEquipment(availableEquipment);
  pool = pool.filter(ex => canDoWith(ex, gear));
  __DEV__ && console.log('[EngineV2] After equipment gate:', pool.length);

  pool = pool.filter(ex => isExerciseSafe(ex, safety));
  __DEV__ && console.log('[EngineV2] After safety gate:', pool.length);

  if (style === 'low_impact') {
    const LOW_IMPACT_EXCLUDED_IDS = new Set([
      'barbell_back_squat', 'conventional_deadlift', 'sumo_deadlift', 'trap_bar_deadlift',
      'barbell_bench_press', 'standing_overhead_press', 'barbell_bent_over_row',
      'front_squat', 'good_morning', 'zercher_squat', 'power_clean', 'hang_clean',
      'clean_and_jerk', 'snatch', 'dumbbell_snatch',
    ]);
    pool = pool.filter(ex => !LOW_IMPACT_EXCLUDED_IDS.has(ex.id));
    __DEV__ && console.log('[EngineV2] After low_impact heavy exercise exclusion gate:', pool.length);
  }

  if (style === 'strength' || style === 'bodybuilding') {
    const beforeConditioningFilter = pool.length;
    pool = pool.filter(ex => {
      if ((ex.movement_pattern as string) === 'cardio') return false;
      if (ex.equipment_required.includes('sled' as never)) return false;
      if (ex.equipment_required.includes('battle_ropes' as never)) return false;
      if ((ex.movement_pattern as string) === 'plyometric') return false;
      return true;
    });
    __DEV__ && console.log('[EngineV2] After conditioning/sled gate for', style, ':', pool.length, '/', beforeConditioningFilter);
  }

  if (targetMuscles.length > 0) {
    // Filter by PRIMARY muscles only to prevent wrong-split exercises leaking in
    // via secondary muscles (e.g., squat has secondary: lower_back → would pass Pull filter).
    const muscleFiltered = pool.filter(ex =>
      ex.primary_muscles.some(m => targetMuscles.includes(m))
    );
    if (muscleFiltered.length > 0) {
      pool = muscleFiltered;
    } else {
      __DEV__ && console.log('[EngineV2] Muscle filter returned 0 results, keeping full pool');
    }
    __DEV__ && console.log('[EngineV2] After muscle group gate:', pool.length);
  }

  // ── Muscle readiness hard-block (Phase 2 closed-loop) ──
  // Drop exercises whose primary muscles are below the hard-block threshold
  // (e.g. user flagged that muscle as sore in PostWorkoutSheet → readiness
  // capped to 35% by utils/muscleReadiness.ts SORENESS_CAP_VALUE).
  // Safety net: if the post-filter pool drops below MIN_POOL_SIZE, revert.
  // Better to give a sore user a doable workout than no workout. Stage 4
  // soft-bias still penalizes the borderline cases that survive.
  if (muscleReadiness && Object.keys(muscleReadiness).length > 0) {
    const beforeReadinessFilter = pool.length;
    const readinessFiltered = pool.filter(ex => {
      const minReadiness = ex.primary_muscles.reduce((min, raw) => {
        const broad = normalizeMuscleGroup(raw);
        const value = muscleReadiness[broad];
        if (value === undefined) return min; // unmapped muscle → no opinion
        return Math.min(min, value);
      }, 100);
      return minReadiness >= SCORING_WEIGHTS.readiness_hard_block_threshold;
    });

    if (readinessFiltered.length >= SCORING_WEIGHTS.readiness_pool_min_size) {
      pool = readinessFiltered;
      __DEV__ && console.log('[EngineV2] After readiness hard-block (<' + SCORING_WEIGHTS.readiness_hard_block_threshold + '):', pool.length, '/', beforeReadinessFilter);
    } else {
      __DEV__ && console.log('[EngineV2] Readiness filter would leave', readinessFiltered.length, '< MIN_POOL_SIZE, keeping unfiltered pool of', beforeReadinessFilter);
    }
  }

  // Health settings can rule out a whole style (a race style when seated only). Offer safe strength work, not an empty screen.
  if (pool.length === 0 && style !== 'strength' && hasSafetyRules(safety)) {
    return stage3PoolFiltering('strength', [], availableEquipment, safety, muscleReadiness);
  }

  __DEV__ && console.log('[EngineV2] Pool filtering complete:', pool.length, 'exercises remain');
  return pool;
}

function applyPositionOrdering(
  scored: ScoredExercise[],
  style: string,
): ScoredExercise[] {
  if (!isStylePositionOrdered(style)) return scored;

  const positionOrder = style === 'pilates'
    ? getPilatesPositionOrder()
    : ['standing', 'kneeling', 'seated', 'quadruped', 'supine', 'prone', 'side_lying'];

  const posMap = new Map<string, number>();
  positionOrder.forEach((p, i) => posMap.set(p, i));

  const sorted = [...scored].sort((a, b) => {
    const posA = a.exercise.position;
    const posB = b.exercise.position;
    const idxA = posMap.get(posA) ?? 99;
    const idxB = posMap.get(posB) ?? 99;
    if (idxA !== idxB) return idxA - idxB;
    return b.score - a.score;
  });

  __DEV__ && console.log('[EngineV2] Applied position ordering for', style, ':', sorted.slice(0, 5).map(s => `${s.exercise.name}(${s.exercise.position})`).join(', '));
  return sorted;
}

function applyArchitecturePhaseSelection(
  scored: ScoredExercise[],
  style: string,
  split: string,
  fitnessLevel: string,
  targetMuscles: string[],
  rng: () => number,
): ScoredExercise[] {
  const architecture = getArchitectureForStyle(style, split);
  if (!architecture || architecture.phases.length === 0) return scored;

  __DEV__ && console.log('[EngineV2] Applying session architecture for', style, ':', architecture.phases.length, 'phases');

  const selected: ScoredExercise[] = [];
  const usedIds = new Set<string>();
  const level = (fitnessLevel as FitnessLevel) || 'intermediate';

  for (const phase of architecture.phases) {
    const count = getExerciseCountForPhase(phase.exercise_count.min, phase.exercise_count.max, level, rng);

    let candidates = scored.filter(s => {
      if (usedIds.has(s.exercise.id)) return false;
      if (phase.role_filter.length > 0 && !phase.role_filter.includes(s.role)) return false;
      if (phase.is_compound_only && !s.exercise.is_compound) return false;
      if (phase.is_isolation_only && s.exercise.is_compound) return false;
      if (phase.muscle_filter && phase.muscle_filter.length > 0) {
        const hasMatch = s.exercise.primary_muscles.some(m => phase.muscle_filter!.includes(m));
        if (!hasMatch) return false;
      }
      if (phase.movement_filter && phase.movement_filter.length > 0) {
        if (!phase.movement_filter.includes(s.exercise.movement_pattern)) return false;
      }
      if (phase.position_filter && phase.position_filter.length > 0) {
        if (!phase.position_filter.includes(s.exercise.position)) return false;
      }
      return true;
    });

    candidates.sort((a, b) => b.score - a.score);

    const picked = candidates.slice(0, count);

    // Within each phase, re-sort by muscle group size tier (descending):
    // large muscles (chest/lats/quads) first, medium (delts/traps) middle,
    // small muscles (biceps/triceps) last. Tiebreak by score within same tier.
    picked.sort((a, b) => {
      const tierA = getMuscleSizeTier(a.exercise.primary_muscles);
      const tierB = getMuscleSizeTier(b.exercise.primary_muscles);
      if (tierA !== tierB) return tierB - tierA;  // larger muscles first
      return b.score - a.score;  // tiebreak by score
    });

    for (const p of picked) {
      selected.push(p);
      usedIds.add(p.exercise.id);
    }

    __DEV__ && console.log('[EngineV2] Phase', phase.name, ':', picked.length, '/', count, 'exercises');
  }

  // Append remaining exercises not claimed by any phase.
  // For compound-first styles, maintain compound-before-isolation in overflow.
  const remaining = scored.filter(s => !usedIds.has(s.exercise.id));
  const config = STYLE_ENGINE_CONFIGS[style];
  if (config?.compounds_first) {
    const overflowCompounds = remaining.filter(s => s.exercise.is_compound);
    const overflowIsolations = remaining.filter(s => !s.exercise.is_compound);
    for (const s of [...overflowCompounds, ...overflowIsolations]) {
      selected.push(s);
    }
  } else {
    for (const s of remaining) {
      selected.push(s);
    }
  }

  return selected;
}

/**
 * Weekly volume awareness: hard sets already done per broad muscle in the last 7 days. Registered by the
 * app (WorkoutTrackingContext). Evidence-based range is roughly 10 to 20 hard sets per muscle per week,
 * so today's sets are nudged up for under-trained muscles and down for ones already well covered.
 */
let weeklyVolumeProvider: (() => Record<string, number>) | null = null;
export function registerWeeklyVolumeProvider(fn: (() => Record<string, number>) | null): void {
  weeklyVolumeProvider = fn;
}

/** Optional learned-preference nudge per exercise id (registered by services/exerciseAffinity). */
let affinityScorer: ((exerciseId: string) => number) | null = null;
export function registerAffinityScorer(fn: ((exerciseId: string) => number) | null): void {
  affinityScorer = fn;
}

function stage4Scoring(
  pool: ZealExercise[],
  targetMuscles: string[],
  style: string,
  split: string,
  fitnessLevel: string,
  availableEquipment: Record<string, number>,
  exercisePreferences: ExercisePrefs,
  trainingLog: TrainingLogEntry[],
  rng: () => number,
  muscleReadiness?: Record<string, number>,
  safety?: SafetyProfile,
): ScoredExercise[] {
  __DEV__ && console.log('[EngineV2] Stage 4: Exercise Selection & Scoring (Style-Aware)');

  const config = STYLE_ENGINE_CONFIGS[style];
  const styleRules = getStyleRules(style);
  const gear = normalizeEquipment(availableEquipment);
  const usedFamilies = new Set<string>();
  const now = Date.now();

  let scored: ScoredExercise[] = pool.map(ex => {
    let score = 0;

    const primaryMatch = ex.primary_muscles.some(m => targetMuscles.includes(m));
    const secondaryMatch = ex.secondary_muscles.some(m => targetMuscles.includes(m));
    if (primaryMatch) score += SCORING_WEIGHTS.muscle_match;
    else if (secondaryMatch) score += SCORING_WEIGHTS.muscle_match * 0.5;

    if (canDoWith(ex, gear)) score += SCORING_WEIGHTS.equipment_match;

    // Learned preference (completed / swapped out over time): small, capped, fades with age.
    if (affinityScorer) score += affinityScorer(ex.id);

    const pref = exercisePreferences[ex.id];
    if (pref === 'liked') score += SCORING_WEIGHTS.preference_liked;
    else if (pref === 'disliked') score += SCORING_WEIGHTS.preference_disliked;
    else if (pref === 'favorite') score += SCORING_WEIGHTS.preference_favorite;

    const recentLogs = trainingLog.filter(l => l.exerciseId === ex.id);
    if (recentLogs.length > 0) {
      const lastLog = recentLogs[recentLogs.length - 1];
      const daysSinceLast = Math.floor((now - new Date(lastLog.date).getTime()) / 86400000);
      if (daysSinceLast <= SCORING_WEIGHTS.recency_window_days) {
        score += SCORING_WEIGHTS.recency_penalty_per_day * (SCORING_WEIGHTS.recency_window_days - daysSinceLast);
      }
    }

    if (ex.difficulty_tier === fitnessLevel) {
      score += SCORING_WEIGHTS.difficulty_match;
    } else if (
      (fitnessLevel === 'intermediate' && ex.difficulty_tier === 'beginner') ||
      (fitnessLevel === 'intermediate' && ex.difficulty_tier === 'advanced')
    ) {
      score += SCORING_WEIGHTS.difficulty_match * 0.5;
    }

    // ── Muscle readiness soft-bias (Phase 2 closed-loop) ──
    // Stage 3 already hard-blocks anything below the hard threshold (default
    // 25%). This adds a proportional score penalty for borderline cases —
    // exercises whose minimum primary-muscle readiness is below the soft
    // threshold (default 70) get penalized linearly. Effect: the engine
    // prefers fully-recovered muscle groups while still allowing partially-
    // recovered ones when the pool is thin.
    if (muscleReadiness && Object.keys(muscleReadiness).length > 0 && ex.primary_muscles.length > 0) {
      const minReadiness = ex.primary_muscles.reduce((min, raw) => {
        const broad = normalizeMuscleGroup(raw);
        const value = muscleReadiness[broad];
        if (value === undefined) return min;
        return Math.min(min, value);
      }, 100);
      if (minReadiness < SCORING_WEIGHTS.readiness_soft_bias_threshold) {
        const deficit = SCORING_WEIGHTS.readiness_soft_bias_threshold - minReadiness;
        score -= deficit * SCORING_WEIGHTS.readiness_penalty_per_point;
      }
    }

    // A Be careful area ranks moves that load it below ones that don't; they still fill a thin pool.
    if (safety && healthMode(safety) === 'safer') score += SCORING_WEIGHTS.careful_area_penalty * areasToWatch(ex, safety).length;

    if (usedFamilies.has(ex.variation_family) && ex.variation_family) {
      score += SCORING_WEIGHTS.variation_family_penalty;
    }

    if (styleRules.special_rules.includes('BODYWEIGHT_PREFERRED')) {
      const isBodyweight = ex.equipment_required.length === 0 ||
        (ex.equipment_required.length === 1 && ex.equipment_required[0] === 'bodyweight');
      if (isBodyweight) score += 8;
    }

    // Per-style popularity: read from exercise's style_popularity field (v1.5)
    const stylePopularity = (ex as any).style_popularity?.[style] ?? 0;
    score += stylePopularity * SCORING_WEIGHTS.style_popularity_scale;

    // Compounds get less noise so their relative ordering is more stable;
    // isolations keep full noise for variety in accessory selection.
    const noiseScale = ex.is_compound ? 10 : 20;
    score += rng() * noiseScale;

    let role: ExerciseRole = 'accessory';
    if (primaryMatch && ex.is_compound) role = 'primary';
    else if (ex.is_compound && (primaryMatch || secondaryMatch)) role = 'secondary';

    const restTier = determineRestTier(ex, role);

    return { exercise: ex, score, role, restTier };
  });

  scored.sort((a, b) => b.score - a.score);

  // Apply pattern diversity as a post-sort penalty: duplicate movement patterns
  // within the top candidates get penalized so the engine spreads across patterns.
  const seenPatterns = new Set<string>();
  for (const s of scored) {
    if (seenPatterns.has(s.exercise.movement_pattern)) {
      s.score -= SCORING_WEIGHTS.pattern_diversity;
    }
    seenPatterns.add(s.exercise.movement_pattern);
  }
  scored.sort((a, b) => b.score - a.score);

  // Hard cap: max N exercises per variation family (e.g., max 2 bench press variants).
  // Prevents over-representation like 6 chest presses in one workout.
  const familyCountMap = new Map<string, number>();
  scored = scored.filter(s => {
    const family = s.exercise.variation_family ?? s.exercise.id;
    if (!family) return true;
    const count = familyCountMap.get(family) ?? 0;
    if (count >= MAX_EXERCISES_PER_VARIATION_FAMILY) return false;
    familyCountMap.set(family, count + 1);
    return true;
  });

  if (isStylePositionOrdered(style)) {
    const posOrdered = applyPositionOrdering(scored, style);
    const archOrdered = applyArchitecturePhaseSelection(posOrdered, style, split, fitnessLevel, targetMuscles, rng);
    __DEV__ && console.log('[EngineV2] Position-ordered & architecture-selected:', archOrdered.length, 'exercises');
    return archOrdered;
  }

  if (config?.compounds_first) {
    const compounds = scored.filter(s => s.exercise.is_compound);
    const nonCompounds = scored.filter(s => !s.exercise.is_compound);
    const reordered = [...compounds, ...nonCompounds];

    const patternOrdered: ScoredExercise[] = [];
    const used = new Set<string>();
    if (config.pattern_priority) {
      for (const pattern of config.pattern_priority) {
        const match = reordered.find(s => s.exercise.movement_pattern === pattern && !used.has(s.exercise.id));
        if (match) {
          patternOrdered.push(match);
          used.add(match.exercise.id);
          if (match.exercise.variation_family) usedFamilies.add(match.exercise.variation_family);
        }
      }
    }
    for (const s of reordered) {
      if (!used.has(s.exercise.id)) {
        patternOrdered.push(s);
        used.add(s.exercise.id);
      }
    }
    const archOrdered = applyArchitecturePhaseSelection(patternOrdered, style, split, fitnessLevel, targetMuscles, rng);
    __DEV__ && console.log('[EngineV2] Scored & architecture-ordered:', archOrdered.length, 'exercises, top 5:', archOrdered.slice(0, 5).map(s => `${s.exercise.name}(${s.score.toFixed(1)})`).join(', '));
    return archOrdered;
  }

  const archOrdered = applyArchitecturePhaseSelection(scored, style, split, fitnessLevel, targetMuscles, rng);
  __DEV__ && console.log('[EngineV2] Scored:', archOrdered.length, 'exercises');
  return archOrdered;
}

function stage5LoadAndReps(
  scoredExercises: ScoredExercise[],
  style: string,
  sex: string,
  fitnessLevel: string,
  sliderMultiplier: number,
  trainingLog: TrainingLogEntry[],
  volumeModifier: number,
  intensityModifier: number,
  rng: () => number,
  bodyweightLbs?: number,
  availableEquipment: EquipmentSelection = {},
  safety?: SafetyProfile,
  repTargets?: PlanPrescription['repTargets'],
  goalRule?: GoalRule | null,
): SelectedExercise[] {
  __DEV__ && console.log('[EngineV2] Stage 5: Load & Rep Assignment');

  const config = STYLE_ENGINE_CONFIGS[style];

  return scoredExercises.map(scored => {
    const ex = scored.exercise;

    let minReps = ex.rep_range_floor ?? 8;
    let maxReps = ex.rep_range_ceiling ?? 12;
    if (config?.rep_range_override) {
      minReps = Math.max(minReps, config.rep_range_override.min);
      maxReps = Math.min(maxReps, config.rep_range_override.max);
      if (minReps > maxReps) maxReps = minReps;
    }
    if (style === 'strength' && ex.is_compound) {
      // Main lifts are heavy; every other compound is a second lift. A main lift with nothing to
      // load (a push-up) trains like a second lift. Beginners stay a little higher on both.
      const lvl = (fitnessLevel || 'intermediate').toLowerCase();
      const loadable = ex.equipment_required.some(e => e !== 'bodyweight');
      const [floor, ceil] = scored.role === 'primary' && loadable
        ? (lvl === 'beginner' ? [5, 8] : [lvl === 'advanced' ? 2 : 3, 6])
        : [lvl === 'beginner' ? 8 : 6, 10];
      minReps = Math.min(Math.max(ex.rep_range_floor ?? floor, floor), ceil);
      maxReps = Math.max(Math.min(ex.rep_range_ceiling ?? ceil, ceil), minReps);
    }
    const conditioning = style === 'hybrid' && ['cardio', 'plyometric', 'carry'].includes(ex.movement_pattern as string);
    const lift = {
      isMain: scored.role === 'primary' && (ex.equipment_required as string[]).some((q) => q !== 'bodyweight'),
      isCompound: ex.is_compound,
      hardBodyweight: isHardBodyweight(ex),
    };
    const wanted = goalRule && !conditioning
      ? goalReps(goalRule, { ...lift, floor: ex.rep_range_floor ?? 6, ceiling: ex.rep_range_ceiling ?? 15 }, fitnessLevel || 'intermediate')
      : null;
    if (wanted) [minReps, maxReps] = wanted;
    let reps: number;
    const trackingMetric = (ex as any).tracking_metric?.primary ?? 'reps';

    if (trackingMetric === 'time_seconds') {
      // Time-based exercises (planks, holds, mobility): use tempo as time target
      reps = ex.default_tempo_seconds_per_rep;
    } else if (trackingMetric === 'calories') {
      // Calorie-based (erg machines): generate calorie target within range
      const calFloor = 8;
      const calCeil = 25;
      reps = calFloor + Math.floor(rng() * (Math.max(calCeil - calFloor + 1, 1)));
    } else if (trackingMetric === 'distance_meters') {
      // Distance-based (running, carries): generate meter target, snap to 50m
      // Carries are short and heavy; runs/sleds/rows are longer. (rep_range_* is in reps, not meters.)
      const isSled = ex.equipment_required.includes('sled' as never);
      const isCarry = ex.movement_pattern === 'carry';
      // HIIT runs are short, hard repeats, not 1 km efforts.
      const [distFloor, distCeil, snap] = isSled ? [20, 60, 10] : isCarry ? [40, 200, 10] : style === 'hiit' ? [100, 300, 50] : [200, 1000, 50];
      reps = distFloor + Math.floor(rng() * (distCeil - distFloor + 1));
      reps = Math.round(reps / snap) * snap;
    } else {
      // Standard reps
      reps = minReps + Math.floor(rng() * (maxReps - minReps + 1));
      // A plan week sets the reps, within what suits the lift. Moves with nothing to load keep their own.
      if (repTargets && ex.equipment_required.some(e => e !== 'bodyweight')) {
        const target = scored.role === 'primary' ? repTargets.main : ex.is_compound ? repTargets.second : repTargets.accessory;
        reps = style === 'strength' && ex.is_compound
          ? clamp(target, minReps, maxReps)
          : clamp(target, ex.rep_range_floor ?? 6, Math.max(ex.rep_range_ceiling ?? 15, ex.rep_range_floor ?? 6));
      }
    }

    let minSets = 2;
    let maxSets = 4;
    if (config?.set_range_override) {
      minSets = config.set_range_override.min;
      maxSets = config.set_range_override.max;
    }
    let sets = minSets + Math.floor(rng() * (maxSets - minSets + 1));
    sets = Math.round(sets * volumeModifier);
    sets = clamp(sets, 1, 6);

    const diffKey = getDifficultyKey(sex, fitnessLevel);
    const loadTable = ex.default_load_table as DefaultLoadTable;
    const loadEntry: LoadEntry = (loadTable as unknown as Record<string, LoadEntry>)[diffKey] ?? loadTable.male_intermediate;

    // One shared calculator (services/loadSuggestion.ts): estimates what you can lift from recent sets,
    // then picks the weight that finishes the target reps with a few reps in reserve for this style and role.
    const exerciseLogs = trainingLog.filter(l => l.exerciseId === ex.id && l.weightUsed > 0 && l.repsCompleted > 0).slice(0, 2);
    const lastLog = exerciseLogs[0];
    const isUpper = ex.primary_muscles.some(m => UPPER_BODY_MUSCLES.has(m as never));
    const increment = isUpper ? PROGRESSIVE_OVERLOAD.upper_body_increment_lbs : PROGRESSIVE_OVERLOAD.lower_body_increment_lbs;
    const isRepBased = ((ex as any).tracking_metric?.primary ?? 'reps') === 'reps';
    let loadLbs = suggestLoad({
      targetReps: isRepBased ? reps : 8, // carries and holds use the table's typical working weight
      style,
      role: scored.role,
      step: ex.weight_increment > 0 ? ex.weight_increment : 5,
      minWeight: minLoadFor(ex.equipment_required as string[], ex.weight_increment > 0 ? ex.weight_increment : 5),
      increment,
      history: exerciseLogs.map(l => ({ date: l.date, weight: l.weightUsed, reps: l.repsCompleted })),
      dumbbell: ex.equipment_required.includes('dumbbell' as never),
      standards: { bodyweightLbs, sex, multiplier: loadEntry.multiplier, fallbackLbs: loadEntry.absolute_fallback_lbs },
    }).weight;

    loadLbs = Math.round(loadLbs * intensityModifier);
    if (ex.weight_increment > 0) loadLbs = Math.round(loadLbs / ex.weight_increment) * ex.weight_increment;
    if (loadLbs < 0) loadLbs = 0;

    // Never ask for a heavier dumbbell or kettlebell than is owned; make up for it with reps.
    // What you have already lifted proves you have it, so the owned list never holds you below your last weight.
    const ownedCap = weightCapFor(ex, availableEquipment);
    const capped = capLoad(loadLbs, reps, ownedCap === null ? null : Math.max(ownedCap, lastLog?.weightUsed ?? 0));
    loadLbs = capped.load;
    if (isRepBased) reps = capped.reps;

    const exerciseRestSec = (ex as any).default_rest_sec as number | undefined;
    const styleRest = conditioning ? null : liftingRest(style, lift, sliderMultiplier);
    const goalRest = conditioning ? null : liftingRest(style, lift, sliderMultiplier, goalRule?.rest);
    // Heavy sets of 5 or fewer always get the longer of the two.
    const restSeconds = (isRepBased && reps <= 5 && styleRest && goalRest ? Math.max(styleRest, goalRest) : goalRest)
      ?? calculateStyleAwareRest(style, scored.restTier, sliderMultiplier, exerciseRestSec);
    const styleTransition = TRANSITION_BUFFER_BY_STYLE[style] ?? TRANSITION_BUFFER_SECONDS;
    // A move that still loads a Be careful area is done light and slow: about 60% of the weight,
    // 12 to 15 reps, a slower tempo, and never taken to failure.
    const watched = safety ? areasToWatch(ex, safety) : [];
    let tempoFactor = 1;
    if (watched.length > 0) {
      loadLbs = Math.round(loadLbs * LIGHTER_LOAD_FACTOR);
      if (ex.weight_increment > 0) loadLbs = Math.round(loadLbs / ex.weight_increment) * ex.weight_increment;
      if (isRepBased) reps = clamp(reps < 12 ? 12 + (reps % 4) : reps, 12, 15);
      tempoFactor = LIGHTER_TEMPO_FACTOR;
    }
    const setDuration = Math.round(calculateSetDuration(ex, reps) * tempoFactor);
    const totalTime = calculateExerciseTime(setDuration, restSeconds, sets, ex.setup_time_seconds, styleTransition);

    return {
      exercise: ex,
      role: scored.role,
      restTier: scored.restTier,
      sets,
      reps,
      loadLbs,
      lastLoadLbs: lastLog?.weightUsed ?? 0,
      restSeconds,
      setDurationSeconds: setDuration,
      exerciseTotalSeconds: totalTime,
      ...(watched.length > 0 ? { safetyTip: lighterTip(watched) } : {}),
    };
  });
}

/**
 * Weekly volume targets (lifting styles). After the time budget is settled, move sets toward muscles that are
 * under-trained this week and away from ones already well covered, without growing the session past its budget.
 * Targets are hard sets per muscle per week: about 10 for Strength and 14 for Bodybuilding (evidence range 10 to 20).
 */
function applyWeeklyVolumeBias(selected: SelectedExercise[], style: string, budgetSeconds: number): SelectedExercise[] {
  if (!weeklyVolumeProvider || (style !== 'strength' && style !== 'bodybuilding')) return selected;
  const weekly = weeklyVolumeProvider();
  if (!weekly || Object.keys(weekly).length === 0) return selected;
  const target = style === 'bodybuilding' ? 14 : 10;

  const retime = (e: SelectedExercise, sets: number): SelectedExercise => ({
    ...e,
    sets,
    exerciseTotalSeconds: calculateExerciseTime(e.setDurationSeconds, e.restSeconds, sets, e.exercise.setup_time_seconds, TRANSITION_BUFFER_BY_STYLE[style]),
  });
  const doneFor = (e: SelectedExercise) => weekly[normalizeMuscleGroup(e.exercise.primary_muscles[0] ?? '')] ?? 0;

  const out = selected.map((e) => (doneFor(e) >= target + 6 && e.sets > 2 ? retime(e, e.sets - 1) : e));
  let total = out.reduce((sum, e) => sum + e.exerciseTotalSeconds, 0);
  for (let i = 0; i < out.length; i++) {
    const e = out[i];
    if (doneFor(e) < target / 2 && e.role !== 'accessory' && e.sets < 5) {
      const bumped = retime(e, e.sets + 1);
      const delta = bumped.exerciseTotalSeconds - e.exerciseTotalSeconds;
      if (total + delta <= budgetSeconds * 1.02) {
        out[i] = bumped;
        total += delta;
      }
    }
  }
  return out;
}

/** Strength and Bodybuilding never superset a main lift, or two compound lifts. */
function breaksLiftingPair(aRole: ExerciseRole, a: ZealExercise, bRole: ExerciseRole, b: ZealExercise): boolean {
  return aRole === 'primary' || bRole === 'primary' || (a.is_compound && b.is_compound);
}

const MOST_PAIRS = 3;

/** Puts lifts that work different muscles back to back, up to three pairs. Main lifts, heavy lifts and core work stay on their own. */
function pairSmallLifts(exercises: EngineWorkoutExercise[]): void {
  const isCore = (e: EngineWorkoutExercise) => e.exerciseRef.primary_muscles.some((m) => m === 'core' || m === 'obliques' || m === 'transverse_abdominis');
  // A deadlift can be the second lift of the day. It is still far too heavy to superset.
  const heavy = (e: EngineWorkoutExercise) => e.exerciseRef.is_compound && e.exerciseRef.spinal_load === 'heavy';
  const free = (e: EngineWorkoutExercise) => !e.groupType && e.role !== 'primary' && !isCore(e) && !heavy(e);
  const share = (a: EngineWorkoutExercise, b: EngineWorkoutExercise) =>
    a.exerciseRef.primary_muscles.some((m) => (b.exerciseRef.primary_muscles as string[]).includes(m));
  let pairs = new Set(exercises.filter((e) => e.groupType === 'superset').map((e) => e.groupId)).size;
  for (let i = 0; i < exercises.length && pairs < MOST_PAIRS; i++) {
    const first = exercises[i];
    if (!free(first)) continue;
    const at = exercises.findIndex((e, j) => j > i && free(e) && !share(first, e) && !breaksLiftingPair(first.role, first.exerciseRef, e.role, e.exerciseRef));
    if (at < 0) continue;
    const [second] = exercises.splice(at, 1);
    exercises.splice(i + 1, 0, second);
    pairs += 1;
    const sets = Math.min(first.sets, second.sets);
    for (const e of [first, second]) {
      e.groupType = 'superset';
      e.groupId = `superset_g${pairs}`;
      e.sets = sets;
    }
  }
}

function stage6TimeValidation(
  selected: SelectedExercise[],
  targetMinutes: number,
  style: string,
  /** The first this many are the split's required movements and are never trimmed. */
  requiredCount = 0,
  usableTarget = targetMinutes * 60 * (DISTRACTION_FACTOR_BY_STYLE[style] ?? DISTRACTION_BUFFER_FACTOR),
): SelectedExercise[] {
  __DEV__ && console.log('[EngineV2] Stage 6: Time Validation');

  const isStrengthStyle = style === 'strength' || style === 'bodybuilding';

  // Duration-scaled exercise counts: use guide-specified ranges per duration,
  // fall back to flat MIN/MAX if no duration bucket matches.
  const durationRange = getExerciseCountForDuration(style, targetMinutes);
  const minExercises = Math.max(durationRange?.min ?? (MIN_EXERCISES_PER_STYLE[style] ?? 4), requiredCount);
  const maxExercises = Math.max(durationRange?.max ?? (MAX_EXERCISES_PER_STYLE[style] ?? 10), requiredCount);
  __DEV__ && console.log('[EngineV2] Exercise count range for', style, '@', targetMinutes, 'min:', minExercises, '-', maxExercises);

  let current = selected.slice(0, maxExercises);

  const getTotalTime = (exs: SelectedExercise[]): number =>
    exs.reduce((sum, e) => sum + e.exerciseTotalSeconds, 0);

  let iterations = 0;
  const maxIterations = 80;

  // PHASE 1: Ensure we always start with at least minExercises
  while (current.length < minExercises && current.length < selected.length) {
    current.push(selected[current.length]);
  }

  let totalTime = getTotalTime(current);

  // PHASE 2: For strength — apply superset time savings FIRST before reducing sets or removing
  if (isStrengthStyle && totalTime > usableTarget) {
    const pairedFirstIndices = new Set<number>();
    const usedSupersetIndices = new Set<number>();
    for (let i = 0; i < current.length - 1; i++) {
      if (usedSupersetIndices.has(i)) continue;
      const a = current[i];
      const b = current[i + 1];
      if (usedSupersetIndices.has(i + 1)) continue;
      if (breaksLiftingPair(a.role, a.exercise, b.role, b.exercise)) continue;
      // Strength: supersets are a time tool, and only for accessory work.
      if (style === 'strength' && (a.role !== 'accessory' || b.role !== 'accessory')) continue;
      const aHeavy = a.exercise.is_compound && (a.exercise.spinal_load as string) === 'heavy';
      const bHeavy = b.exercise.is_compound && (b.exercise.spinal_load as string) === 'heavy';
      if (aHeavy && bHeavy) continue;
      const aMuscles = new Set(a.exercise.primary_muscles as string[]);
      const bMuscles = new Set(b.exercise.primary_muscles as string[]);
      const differentMuscle = ![...aMuscles].some(m => bMuscles.has(m));
      const oneIsIso = !a.exercise.is_compound || !b.exercise.is_compound;
      if (differentMuscle || oneIsIso) {
        pairedFirstIndices.add(i);
        usedSupersetIndices.add(i);
        usedSupersetIndices.add(i + 1);
      }
    }
    if (pairedFirstIndices.size > 0) {
      const withSupersets = current.map((ex, i) => {
        if (pairedFirstIndices.has(i - 1)) {
          return { ...ex, supersetPartnerId: current[i - 1].exercise.id };
        }
        if (pairedFirstIndices.has(i)) {
          const newTime = ex.setDurationSeconds * ex.sets + ex.exercise.setup_time_seconds + 30;
          __DEV__ && console.log('[EngineV2] Superset time-save:', ex.exercise.name, Math.round(ex.exerciseTotalSeconds), 's ->', Math.round(newTime), 's');
          // Keeps its rest in case the partner is dropped; a superset never rests between its moves.
          return { ...ex, exerciseTotalSeconds: newTime, supersetPartnerId: current[i + 1].exercise.id };
        }
        return ex;
      });
      const timeWithSupersets = getTotalTime(withSupersets);
      __DEV__ && console.log('[EngineV2] Time with supersets:', Math.round(timeWithSupersets), 's / target:', Math.round(usableTarget), 's');
      // Pairing comes first; whatever is still over is taken off sets, then exercises.
      current = withSupersets;
      totalTime = timeWithSupersets;
    }
  }

  // PHASE 3: Reduce sets before removing exercises
  while (totalTime > usableTarget * 1.05 && iterations < maxIterations) {
    let reduced = false;
    for (let i = current.length - 1; i >= 0; i--) {
      if (current[i].sets > 2) {
        current[i] = { ...current[i], sets: current[i].sets - 1 };
        current[i] = {
          ...current[i],
          exerciseTotalSeconds: calculateExerciseTime(
            current[i].setDurationSeconds, current[i].restSeconds, current[i].sets, current[i].exercise.setup_time_seconds, TRANSITION_BUFFER_BY_STYLE[style]
          ),
        };
        reduced = true;
        break;
      }
    }
    if (!reduced) break;
    totalTime = getTotalTime(current);
    iterations++;
  }

  // PHASE 4: Only remove exercises above minimum
  while (totalTime > usableTarget && current.length > minExercises && iterations < maxIterations) {
    const removed = current[current.length - 1];
    __DEV__ && console.log('[EngineV2] Over budget (', Math.round(totalTime), 's >', Math.round(usableTarget), 's). Removing:', removed.exercise.name);
    current = current.slice(0, -1);
    totalTime = getTotalTime(current);
    iterations++;
  }

  // PHASE 5: Add more exercises if under budget
  if (totalTime < usableTarget * 0.85 && current.length < selected.length && current.length < maxExercises) {
    let addIdx = current.length;
    while (totalTime < usableTarget * 0.9 && addIdx < selected.length && addIdx < maxExercises && iterations < maxIterations) {
      const toAdd = selected[addIdx];
      __DEV__ && console.log('[EngineV2] Under budget. Adding:', toAdd.exercise.name);
      current.push(toAdd);
      totalTime = getTotalTime(current);
      addIdx++;
      iterations++;
    }
  }

  // PHASE 6: Boost sets if still under budget (variation padding when the pool ran dry, e.g. bodyweight only).
  // Up to three passes, one extra set per exercise per pass, capped at 5 sets.
  for (let pass = 0; pass < 3 && totalTime < usableTarget * 0.8; pass++) {
    for (let i = 0; i < current.length && totalTime < usableTarget * 0.9; i++) {
      if (current[i].sets < 5) {
        current[i] = { ...current[i], sets: current[i].sets + 1 };
        current[i] = {
          ...current[i],
          exerciseTotalSeconds: calculateExerciseTime(
            current[i].setDurationSeconds, current[i].restSeconds, current[i].sets, current[i].exercise.setup_time_seconds, TRANSITION_BUFFER_BY_STYLE[style]
          ),
        };
        totalTime = getTotalTime(current);
      }
    }
  }

  __DEV__ && console.log('[EngineV2] Time validation result:', current.length, 'exercises,', Math.round(totalTime), 's /', Math.round(usableTarget), 's target (', Math.round(totalTime / usableTarget * 100), '%)');
  return current;
}

/**
 * Deload and taper weeks: about 40% fewer sets. Sets come off the longest exercises first, down
 * to two each; if that is not enough, exercises past the split's required movements are dropped.
 */
function cutForEasyWeek(selected: SelectedExercise[], requiredCount: number): SelectedExercise[] {
  const total = (list: SelectedExercise[]) => list.reduce((n, e) => n + e.sets, 0);
  const goal = Math.round(total(selected) * EASY_WEEK_SETS);
  const list = selected.map((e) => ({ ...e }));
  const oneLess = (e: SelectedExercise) => {
    e.exerciseTotalSeconds = Math.round(e.exerciseTotalSeconds * (e.sets - 1) / e.sets);
    e.sets -= 1;
  };
  const trim = (floor: number) => {
    while (total(list) > goal) {
      let pick: SelectedExercise | null = null;
      for (const e of list) if (e.sets > floor && (!pick || e.sets >= pick.sets)) pick = e;
      if (!pick) break;
      oneLess(pick);
    }
  };
  trim(2);
  const keep = Math.max(requiredCount, 3);
  while (list.length > keep && total(list) > goal + 1) list.pop();
  trim(1);
  return list;
}

const BODY_PART_DAYS = new Set(['Chest', 'Back', 'Shoulders', 'Arms']);

const WARMUP_ITEMS = 4;
const COOLDOWN_ITEMS = 3;

/** The muscles and sets of a session, from the database entry where there is one. */
function sessionMovesOf(exercises: { name: string; sets: number; muscleGroup?: string; exerciseRef?: unknown }[]): SessionMove[] {
  const db = getZealExerciseDatabase();
  return exercises.map((e) => {
    const ref = (e.exerciseRef as ZealExercise | null | undefined) ?? db.find((x) => x.name === e.name);
    const primary = ref?.primary_muscles?.length ? ref.primary_muscles : normalizeMuscleGroupToEnums(e.muscleGroup ?? '');
    return { name: e.name, primary, secondary: ref?.secondary_muscles ?? [], sets: e.sets };
  });
}

/** Warm-up and cool-down for a session. `short` sessions keep both to their shortest. */
function buildPrep(
  session: SessionMove[],
  include: { warmUp: boolean; coolDown: boolean },
  short: boolean,
  rng: () => number,
  safety: SafetyProfile,
  gear: Record<string, number>,
  extraStretches = 0,
): { warmup: EngineWarmupItem[]; cooldown: EngineCooldownItem[] } {
  const pool = getZealExerciseDatabase().filter((ex) => !isNever(ex.id) && isExerciseSafe(ex, safety) && canDoWith(ex, gear));

  const warmup: EngineWarmupItem[] = [];
  if (include.warmUp) {
    const count = short ? SHORT_WARMUP_ITEMS : WARMUP_ITEMS;
    warmup.push(...pickWarmup(pool, session, count, rng).map((w) => ({ ...w, swappable: true })));
    // Health settings or a session with nothing to read can leave too little: general moves fill in.
    for (const w of shuffleArray(ownedByName(safeByName(WARMUP_EXERCISES, safety), gear), rng).filter((x) => !isNeverName(x.name))) {
      if (warmup.length >= SHORT_WARMUP_ITEMS) break;
      if (!warmup.some((x) => x.name === w.name)) {
        warmup.push({ name: w.name, description: w.description, swappable: w.swappable, targetMuscles: [] });
      }
    }
  }

  const cooldown: EngineCooldownItem[] = [];
  if (include.coolDown) {
    const count = (short ? SHORT_COOLDOWN_ITEMS : COOLDOWN_ITEMS) + extraStretches;
    cooldown.push(...pickCooldown(pool, session, count, short ? count : Math.max(count, COOLDOWN_EXERCISE_COUNT.max), rng));
    for (const c of shuffleArray(ownedByName(safeByName(COOLDOWN_EXERCISES, safety), gear), rng).filter((x) => !isNeverName(x.name))) {
      if (cooldown.length >= COOLDOWN_EXERCISE_COUNT.min) break;
      if (!cooldown.some((x) => x.name === c.name)) {
        cooldown.push({ name: c.name, description: c.description, targetMuscles: [] });
      }
    }
  }

  __DEV__ && console.log('[EngineV2] Warmup:', warmup.map((w) => w.name).join(', '), '| Cooldown:', cooldown.map((c) => c.name).join(', '));
  return { warmup, cooldown };
}

function stage7WarmupCooldown(
  warmUp: boolean,
  coolDown: boolean,
  recoveryEnabled: boolean,
  short: boolean,
  rng: () => number,
  exercises: EngineWorkoutExercise[],
  safety: SafetyProfile,
  gear: Record<string, number>,
): {
  warmup: EngineWarmupItem[];
  cooldown: EngineCooldownItem[];
  recovery: { name: string; description: string; benefit: string }[];
} {
  __DEV__ && console.log('[EngineV2] Stage 7: Warmup/Cooldown Generation');

  const { warmup, cooldown } = buildPrep(
    sessionMovesOf(exercises.map((e) => ({ name: e.exerciseRef.name, sets: e.sets, exerciseRef: e.exerciseRef }))),
    { warmUp, coolDown }, short, rng, safety, gear,
  );

  const recovery: { name: string; description: string; benefit: string }[] = [];
  if (recoveryEnabled) {
    const count = 2 + Math.floor(rng() * 2);
    const shuffled = shuffleArray(RECOVERY_ITEMS, rng).slice(0, count);
    recovery.push(...shuffled);
  }

  return { warmup, cooldown, recovery };
}

function stage8FeedbackAdjustment(
  exercises: SelectedExercise[],
  feedbackData: FeedbackData | undefined,
  planApplied: boolean,
): { adjusted: SelectedExercise[]; applied: boolean; volumeFactor?: number } {
  __DEV__ && console.log('[EngineV2] Stage 8: Feedback Adjustment Layer');

  if (!feedbackData || feedbackData.recentSessions.length === 0) {
    __DEV__ && console.log('[EngineV2] No feedback data available, skipping adjustment');
    return { adjusted: exercises, applied: false };
  }

  const recent = feedbackData.recentSessions.slice(-FEEDBACK_ADJUSTMENT.trailing_window_sessions);
  const avgRpe = recent.reduce((sum, s) => sum + s.rpe, 0) / recent.length;

  __DEV__ && console.log('[EngineV2] Trailing RPE average:', avgRpe.toFixed(1), 'from', recent.length, 'sessions');

  let volumeFactor = 1.0;
  let intensityFactor = 1.0;

  if (avgRpe <= FEEDBACK_ADJUSTMENT.rpe_too_easy_threshold) {
    volumeFactor = FEEDBACK_ADJUSTMENT.volume_increase_factor;
    intensityFactor = FEEDBACK_ADJUSTMENT.intensity_increase_factor;
    __DEV__ && console.log('[EngineV2] RPE too easy, increasing volume by', (volumeFactor - 1) * 100, '% and intensity by', (intensityFactor - 1) * 100, '%');
  } else if (avgRpe >= FEEDBACK_ADJUSTMENT.rpe_too_hard_threshold) {
    volumeFactor = FEEDBACK_ADJUSTMENT.volume_reduction_factor;
    intensityFactor = FEEDBACK_ADJUSTMENT.intensity_reduction_factor;
    __DEV__ && console.log('[EngineV2] RPE too hard, reducing volume by', (1 - volumeFactor) * 100, '% and intensity by', (1 - intensityFactor) * 100, '%');
  } else {
    __DEV__ && console.log('[EngineV2] RPE in target range, no adjustment needed');
    return { adjusted: exercises, applied: false };
  }

  if (planApplied) {
    volumeFactor = clamp(volumeFactor, 0.85, 1.15);
    intensityFactor = clamp(intensityFactor, 0.90, 1.10);
    __DEV__ && console.log('[EngineV2] Plan active — clamping feedback adjustments');
  }

  const adjusted = exercises.map(ex => {
    const newSets = clamp(Math.round(ex.sets * volumeFactor), 1, 6);
    const newLoad = Math.round(ex.loadLbs * intensityFactor / ex.exercise.weight_increment) * ex.exercise.weight_increment;
    const newTime = calculateExerciseTime(ex.setDurationSeconds, ex.restSeconds, newSets, ex.exercise.setup_time_seconds);

    return {
      ...ex,
      sets: newSets,
      loadLbs: Math.max(0, newLoad),
      exerciseTotalSeconds: newTime,
    };
  });

  return { adjusted, applied: true, volumeFactor };
}

/**
 * Harmonize `sets` across every exercise sharing a groupId. Grouped
 * movements (supersets / circuits / rounds / hybrid conditioning blocks)
 * must execute the same number of rounds — otherwise the UI prescribes
 * "3 rounds" for one member and "2 rounds" for its partner, which is
 * impossible to actually perform.
 *
 * This is needed because stage 5 rolls `sets` independently per exercise
 * and stage 6's time-budget trim also reduces sets on individual rows, so
 * by the time grouping runs (stage 7) members of a group can diverge.
 *
 * Strategy: set every group member to `min(sets)` within the group — the
 * floor choice keeps the workout inside the time budget that stage 6 just
 * finished enforcing; raising everyone to max would blow it. Also recompute
 * `exerciseTotalSeconds` so downstream time estimates stay accurate.
 */
function normalizeGroupSets(exercises: EngineWorkoutExercise[]): void {
  const byGroup = new Map<string, EngineWorkoutExercise[]>();
  for (const ex of exercises) {
    if (!ex.groupId) continue;
    const arr = byGroup.get(ex.groupId);
    if (arr) arr.push(ex);
    else byGroup.set(ex.groupId, [ex]);
  }
  for (const [gid, members] of byGroup) {
    if (members.length < 2) continue;
    const minSets = members.reduce((m, ex) => Math.min(m, ex.sets), Infinity);
    for (const ex of members) {
      if (ex.sets === minSets) continue;
      const oldSets = ex.sets;
      ex.sets = minSets;
      ex.exerciseTotalSeconds = calculateExerciseTime(
        ex.setDurationSeconds,
        ex.restSeconds,
        ex.sets,
        ex.exerciseRef.setup_time_seconds,
      );
      __DEV__ && console.log('[EngineV2] Group-normalize', gid, ex.exerciseRef.name, ':', oldSets, '->', minSets, 'sets');
    }
  }
}

/**
 * Circuits run every member for the same number of rounds, so normalizeGroupSets floors them to the
 * smallest set count, which can leave long sessions half empty. After normalizing, add rounds to whole
 * circuit groups while the session is still under its time budget.
 */
function fillCircuitRounds(exercises: EngineWorkoutExercise[], style: string, targetMinutes: number | undefined): void {
  if (!targetMinutes || !['hyrox', 'hiit', 'hybrid'].includes(style)) return;
  // Respect the style's own working-time cap (HIIT tops out at 30 minutes however long the slider says).
  const cap = STYLE_DURATION_OVERRIDES[style]?.max_working_minutes;
  const minutes = cap ? Math.min(targetMinutes, cap) : targetMinutes;
  const usable = minutes * 60 * (DISTRACTION_FACTOR_BY_STYLE[style] ?? DISTRACTION_BUFFER_FACTOR);
  const groups = new Map<string, EngineWorkoutExercise[]>();
  for (const ex of exercises) {
    if (ex.groupType !== 'circuit' || !ex.groupId) continue;
    const arr = groups.get(ex.groupId);
    if (arr) arr.push(ex);
    else groups.set(ex.groupId, [ex]);
  }
  if (groups.size === 0) return;
  const total = () => exercises.reduce((sum, e) => sum + e.exerciseTotalSeconds, 0);
  const retime = (e: EngineWorkoutExercise, sets: number) =>
    calculateExerciseTime(e.setDurationSeconds, e.restSeconds, sets, e.exerciseRef.setup_time_seconds, TRANSITION_BUFFER_BY_STYLE[style]);

  for (let pass = 0; pass < 4 && total() < usable * 0.9; pass++) {
    let grew = false;
    for (const members of groups.values()) {
      if (members.length < 2 || members.some((m) => m.sets >= 5)) continue;
      const delta = members.reduce((d, m) => d + (retime(m, m.sets + 1) - m.exerciseTotalSeconds), 0);
      if (total() + delta > usable * 1.05) continue;
      for (const m of members) {
        m.sets += 1;
        m.exerciseTotalSeconds = retime(m, m.sets);
      }
      grew = true;
    }
    if (!grew) break;
  }
}

function applyStyleAwareSupersets(
  exercises: EngineWorkoutExercise[],
  style: string,
  config: StyleEngineConfig,
  rng: () => number,
): void {
  const styleRules = getStyleRules(style);
  const supersetRules = styleRules.superset_rules;

  if (!supersetRules.enabled) {
    __DEV__ && console.log('[EngineV2] Supersets disabled for style:', style);
    return;
  }

  const targetCount = supersetRules.min_supersets + Math.floor(rng() * (supersetRules.max_supersets - supersetRules.min_supersets + 1));
  if (targetCount <= 0 || exercises.length < 2) return;

  let created = 0;
  let groupCounter = 0;
  const lifting = usesSplitStructure(style);
  const blockedLiftingPair = (a: EngineWorkoutExercise, b: EngineWorkoutExercise): boolean =>
    lifting && breaksLiftingPair(a.role, a.exerciseRef, b.role, b.exerciseRef);

  const isCoreExercise = (ex: EngineWorkoutExercise): boolean =>
    ex.exerciseRef.primary_muscles.some(m => m === 'core' || m === 'obliques' || m === 'transverse_abdominis');

  const tryPair = (startIdx: number, endIdx: number): void => {
    for (let i = startIdx; i <= endIdx - 1 && created < targetCount; i++) {
      const a = exercises[i];
      const b = exercises[i + 1];
      if (a.groupType || b.groupType) continue;
      if (blockedLiftingPair(a, b)) continue;

      if (supersetRules.never_superset_heavy_compounds) {
        if (a.exerciseRef.is_compound && a.exerciseRef.spinal_load === 'heavy' &&
            b.exerciseRef.is_compound && b.exerciseRef.spinal_load === 'heavy') continue;
      }

      if (supersetRules.never_superset_primaries) {
        if (a.role === 'primary' && b.role === 'primary') continue;
      }

      if (isCoreExercise(a) !== isCoreExercise(b)) continue;

      const aMuscles = new Set(a.exerciseRef.primary_muscles);
      const bMuscles = new Set(b.exerciseRef.primary_muscles);
      const differentMuscle = ![...aMuscles].some(m => bMuscles.has(m));
      const oneIsIso = !a.exerciseRef.is_compound || !b.exerciseRef.is_compound;
      const bothIso = !a.exerciseRef.is_compound && !b.exerciseRef.is_compound;

      let canSuperset = false;

      if (supersetRules.default_for_isolation && bothIso) {
        canSuperset = true;
      } else if (differentMuscle && supersetRules.allowed_pairing_types.includes('antagonist')) {
        canSuperset = true;
      } else if (!differentMuscle && oneIsIso && supersetRules.allowed_pairing_types.includes('compound_set')) {
        canSuperset = true;
      } else if (!differentMuscle && oneIsIso && supersetRules.allowed_pairing_types.includes('pre_exhaust')) {
        canSuperset = true;
      } else if (!differentMuscle && oneIsIso && supersetRules.allowed_pairing_types.includes('post_exhaust')) {
        canSuperset = true;
      }

      if (canSuperset) {
        groupCounter++;
        const gid = `superset_${groupCounter}`;
        a.groupType = 'superset';
        a.groupId = gid;
        b.groupType = 'superset';
        b.groupId = gid;
        created++;
        i++;
      }
    }
  };

  tryPair(2, exercises.length - 1);

  if (created < supersetRules.min_supersets && exercises.length >= 3) {
    __DEV__ && console.log('[EngineV2] Min supersets not met (' + created + '/' + supersetRules.min_supersets + '), trying fallback from index 1');
    tryPair(1, exercises.length - 1);
  }

  if (created < supersetRules.min_supersets && exercises.length >= 2) {
    __DEV__ && console.log('[EngineV2] Still not met, forcing last eligible pair');
    for (let i = exercises.length - 2; i >= 0; i--) {
      const a = exercises[i];
      const b = exercises[i + 1];
      if (a.groupType || b.groupType) continue;
      const isPrimaryPair = supersetRules.never_superset_primaries && a.role === 'primary' && b.role === 'primary';
      const isHeavyPair = supersetRules.never_superset_heavy_compounds &&
        a.exerciseRef.is_compound && a.exerciseRef.spinal_load === 'heavy' &&
        b.exerciseRef.is_compound && b.exerciseRef.spinal_load === 'heavy';
      const isMixedCore = isCoreExercise(a) !== isCoreExercise(b);
      if (!isPrimaryPair && !isHeavyPair && !isMixedCore && !blockedLiftingPair(a, b)) {
        groupCounter++;
        const gid = `superset_${groupCounter}`;
        a.groupType = 'superset';
        a.groupId = gid;
        b.groupType = 'superset';
        b.groupId = gid;
        created++;
        break;
      }
    }
  }

  __DEV__ && console.log('[EngineV2] Applied', created, 'style-aware supersets for', style, '(target:', targetCount, ', min:', supersetRules.min_supersets + ')');
}

function applyCircuitGrouping(exercises: EngineWorkoutExercise[]): void {
  if (exercises.length < 2) return;
  const gid = 'circuit_1';
  for (const ex of exercises) {
    ex.groupType = 'circuit';
    ex.groupId = gid;
  }
  __DEV__ && console.log('[EngineV2] Grouped', exercises.length, 'exercises as circuit');
}

// Map the user-facing CrossFit split label to the internal WorkoutFormatId.
function cfSplitToFormatId(split: string): WorkoutFormatId | null {
  switch (split.toLowerCase().trim()) {
    case 'amrap':   return 'amrap';
    case 'emom':    return 'emom';
    case 'rft':     return 'rft';
    case 'chipper': return 'chipper';
    case 'ladder':  return 'ladder';
    default:        return null; // 'auto' or unrecognised → random selection
  }
}

function applyStyleAwareGrouping(
  exercises: EngineWorkoutExercise[],
  style: string,
  config: StyleEngineConfig,
  fitnessLevel: string,
  rng: () => number,
  availableEquipment: Record<string, number>,
  targetDuration?: number,
  requestedSplit?: string,
  /** Warm-up, cool-down and cardio: time the metcon cannot use. */
  outsideMinutes = 0,
): { format: string | null; timeCap: number | null; rounds: number | null } {
  const styleRules = getStyleRules(style);
  const level = (fitnessLevel as FitnessLevel) || 'intermediate';

  if (style === 'crossfit') {
    const normalizedEquip = normalizeEquipment(availableEquipment);
    const hasGymEquipment = Object.entries(normalizedEquip).some(([k, v]) => k !== 'bodyweight' && v > 0);

    const isBodyweightOnly = (e: EngineWorkoutExercise): boolean => {
      const req = e.exerciseRef.equipment_required ?? [];
      return req.length === 0 || (req.length === 1 && req[0] === 'bodyweight');
    };

    const isGoodCrossfitStrengthLift = (e: EngineWorkoutExercise): boolean => {
      if (!e.exerciseRef.is_compound) return false;
      if (e.exerciseRef.movement_pattern === 'cardio' || e.exerciseRef.movement_pattern === 'plyometric') return false;
      // Prefer loaded barbell/dumbbell/kettlebell lifts when equipment exists.
      if (hasGymEquipment && isBodyweightOnly(e)) return false;
      // Nudge toward "heavy" patterns over things like bodyweight lunges.
      if (hasGymEquipment && (e.exerciseRef.spinal_load === 'none' || e.exerciseRef.spinal_load === 'light')) return false;
      return ['squat', 'hinge', 'push', 'pull'].includes(e.exerciseRef.movement_pattern as unknown as string);
    };

    // Strength block: ALWAYS start CrossFit with 2-4 movements.
    // Prefer heavy compounds, but hard-fallback so a strength opener is never missing.
    const cfSessionDuration = targetDuration ?? 45;
    // The metcon has a longest useful length, so a long session lifts more.
    const targetStrengthCount = cfSessionDuration >= 70 ? 4 : hasGymEquipment && cfSessionDuration > 20 ? 3 : 2;
    const minStrengthCount = Math.min(2, exercises.length);

    const strengthCandidates = exercises.filter(isGoodCrossfitStrengthLift);
    const fallbackCompoundCandidates = exercises.filter(e =>
      e.exerciseRef.is_compound &&
      e.exerciseRef.movement_pattern !== 'cardio' &&
      e.exerciseRef.movement_pattern !== 'plyometric'
    );
    const fallbackAnyStrengthish = exercises.filter(e =>
      e.exerciseRef.movement_pattern !== 'cardio'
    );

    const strengthBlock: EngineWorkoutExercise[] = [];
    const usedStrengthIds = new Set<string>();
    const tryAddStrength = (pool: EngineWorkoutExercise[], maxToTake: number) => {
      for (const ex of pool) {
        if (strengthBlock.length >= maxToTake) break;
        if (usedStrengthIds.has(ex.exerciseRef.id)) continue;
        strengthBlock.push(ex);
        usedStrengthIds.add(ex.exerciseRef.id);
      }
    };

    tryAddStrength(strengthCandidates, targetStrengthCount);
    if (strengthBlock.length < minStrengthCount) {
      tryAddStrength(fallbackCompoundCandidates, targetStrengthCount);
    }
    if (strengthBlock.length < minStrengthCount) {
      tryAddStrength(fallbackAnyStrengthish, targetStrengthCount);
    }

    const strengthIds = new Set(strengthBlock.map(s => s.exerciseRef.id));

    // Reorder so the session always opens with the strength block.
    if (strengthBlock.length > 0) {
      const ordered = [
        ...strengthBlock,
        ...exercises.filter(e => !strengthIds.has(e.exerciseRef.id)),
      ];
      exercises.splice(0, exercises.length, ...ordered);
    }

    // Metcon pool is everything not in strength block.
    const metconCandidates = exercises.filter(e => !strengthIds.has(e.exerciseRef.id));
    // If we're short (tiny sessions), just take what we have.
    let metconPool = metconCandidates;

    // Honour the user's explicit format choice; fall back to random when 'Auto'.
    const pinnedFormat = requestedSplit ? cfSplitToFormatId(requestedSplit) : null;
    const formatId: WorkoutFormatId = pinnedFormat ?? selectMetconFormat(level, rng);
    const formatName = formatId === 'amrap' ? 'AMRAP'
      : formatId === 'emom' ? 'EMOM'
      : formatId === 'rft' ? 'For Time'
      : formatId === 'chipper' ? 'Chipper'
      : formatId === 'ladder' ? 'Ladder'
      : 'AMRAP';

    // Derive the metcon time budget from the session duration using CrossFit's 55% fraction
    const METCON_FRACTION = 0.55;
    const TRANSITION_BUFFER_MIN = 2;
    const sessionDuration = targetDuration ?? 45;
    const metconBudgetMin = Math.max(8, Math.round((sessionDuration - outsideMinutes) * METCON_FRACTION) - TRANSITION_BUFFER_MIN);

    let timeCap: number | null = null;
    let rounds: number | null = null;

    if (formatId === 'amrap') {
      // Keep AMRAP concise: too many 1-set stations reads noisy and kills pacing.
      const maxAmrapExercises = sessionDuration >= 55 ? 6 : 5;
      metconPool = metconCandidates.slice(0, Math.max(4, Math.min(maxAmrapExercises, metconCandidates.length)));
      const params = getAMRAPParams(metconBudgetMin, level);
      timeCap = params.time_cap_minutes;
      // AMRAP: single timed block — sets = 1, reps are moderate (cycle through repeatedly)
      for (const ex of metconPool) {
        const amrapMin = level === 'beginner' ? 8 : level === 'intermediate' ? 10 : 12;
        const amrapMax = level === 'beginner' ? 13 : level === 'intermediate' ? 15 : 18;
        ex.reps = amrapMin + Math.floor(rng() * (amrapMax - amrapMin + 1));
        ex.sets = 1;
        ex.restSeconds = 0;
      }
    } else if (formatId === 'emom') {
      const emomParams = getEMOMParams(metconBudgetMin, level);
      const emomExerciseCount = Math.min(emomParams.exercises_per_rotation, metconCandidates.length);
      // EMOM duration must be a multiple of exercise count (each round = 1 min per exercise)
      const emomMinutes = emomParams.total_minutes;
      // Verify divisibility — getEMOMParams already ensures this, but clamp if exercise pool was smaller
      const adjustedMinutes = emomExerciseCount > 0
        ? Math.floor(emomMinutes / emomExerciseCount) * emomExerciseCount
        : emomMinutes;
      timeCap = adjustedMinutes;
      rounds = adjustedMinutes; // EMOM total minutes = number of 1-minute slots
      metconPool = metconCandidates.slice(0, emomExerciseCount);

      // EMOM: small rep counts completable within ~40 s to earn rest within the minute
      for (const ex of metconPool) {
        const req = ex.exerciseRef.equipment_required ?? [];
        const name = (ex.exerciseRef.name ?? '').toLowerCase();
        const id = (ex.exerciseRef.id ?? '').toLowerCase();
        const pattern = (ex.exerciseRef.movement_pattern as unknown as string) ?? '';
        const isRowingMachine =
          req.includes('rowing_machine' as never) ||
          (pattern === 'cardio' && (name.includes('rowing') || name.includes('rower') || name.includes('erg') || id.includes('rowing')));

        if (isRowingMachine) {
          // 200–500m is realistic per-minute work for most users.
          // We store as a small integer so CrossFit metadata normalization renders `${n*100}m`.
          ex.reps = 2 + Math.floor(rng() * 4); // 2..5 → 200..500m
        } else {
          const emomMin = level === 'beginner' ? 5 : level === 'intermediate' ? 8 : 10;
          const emomMax = level === 'beginner' ? 9 : level === 'intermediate' ? 12 : 15;
          ex.reps = emomMin + Math.floor(rng() * (emomMax - emomMin + 1));
        }
        ex.sets = 1;
        ex.restSeconds = 0;
      }
      __DEV__ && console.log('[EngineV2] EMOM structure:', adjustedMinutes, 'min with', emomExerciseCount, 'exercise(s),', adjustedMinutes / emomExerciseCount, 'rounds');
    } else if (formatId === 'rft') {
      const maxRftExercises = sessionDuration >= 55 ? 5 : 4;
      metconPool = metconCandidates.slice(0, Math.max(4, Math.min(maxRftExercises, metconCandidates.length)));
      const params = getRFTParams(level, rng, metconBudgetMin);
      timeCap = params.time_cap_minutes;
      rounds = params.rounds;
      // RFT: moderate reps per round — total volume = reps × rounds
      for (const ex of metconPool) {
        const rftMin = level === 'beginner' ? 8 : level === 'intermediate' ? 10 : 12;
        const rftMax = level === 'beginner' ? 12 : level === 'intermediate' ? 15 : 21;
        ex.reps = rftMin + Math.floor(rng() * (rftMax - rftMin + 1));
        ex.sets = params.rounds;
        ex.restSeconds = 0;
      }
    } else if (formatId === 'chipper') {
      const maxChipperExercises = sessionDuration >= 60 ? 8 : 6;
      metconPool = metconCandidates.slice(0, Math.max(4, Math.min(maxChipperExercises, metconCandidates.length)));
      const chipParams = getChipperParams(level);
      // A short session cannot hold the usual shortest chipper.
      timeCap = Math.max(Math.min(chipParams.min_time_cap, metconBudgetMin), Math.min(chipParams.max_time_cap, metconBudgetMin));
      // Chipper: bigger descending rep schemes feel more "real" than random 15–30.
      // Keep it simple and consistent so it reads like classic chipper programming.
      const count = metconPool.length;
      const baseScheme =
        level === 'beginner'
          ? [40, 30, 20, 10]
          : level === 'intermediate'
            ? [60, 50, 40, 30, 20, 10]
            : [80, 70, 60, 50, 40, 30, 20, 10];
      const scheme = baseScheme.slice(0, Math.max(1, Math.min(count, baseScheme.length)));

      // If more exercises than the base scheme, extend with 20s then finish with 10.
      while (scheme.length < count) scheme.splice(Math.max(0, scheme.length - 1), 0, 20);
      if (scheme.length > count) scheme.length = count;

      for (let i = 0; i < metconPool.length; i++) {
        const ex = metconPool[i];
        const target = scheme[i] ?? chipParams.max_reps;

        const req = ex.exerciseRef.equipment_required ?? [];
        const name = (ex.exerciseRef.name ?? '').toLowerCase();
        const id = (ex.exerciseRef.id ?? '').toLowerCase();
        const pattern = (ex.exerciseRef.movement_pattern as unknown as string) ?? '';

        const isRowingMachine =
          req.includes('rowing_machine' as never) ||
          (pattern === 'cardio' && (name.includes('rowing') || name.includes('rower') || name.includes('erg') || id.includes('rowing')));
        const isAssaultBike =
          req.includes('assault_bike' as never) ||
          (pattern === 'cardio' && (name.includes('assault bike') || id.includes('assault_bike')));
        const isSkiErg =
          req.includes('ski_erg' as never) ||
          (pattern === 'cardio' && (name.includes('ski') || id.includes('ski_erg')));
        const isRunLike =
          req.includes('treadmill' as never) ||
          (pattern === 'cardio' && (name.includes('run') || id.includes('treadmill') || id.includes('run')));

        // For machines, store a small integer so the CrossFit metadata normalizer renders sensible units.
        // - Row/Ski/Run: `${reps*100}m`
        // - Assault bike: `${reps*2} cal`
        if (isRowingMachine || isSkiErg || isRunLike) {
          // 300–1200m typical chipper chunk; clamp by level.
          const meters = clampInt(target * 20, 300, level === 'beginner' ? 800 : 1200);
          ex.reps = Math.round(meters / 100); // normalizer will display `${reps*100}m`
        } else if (isAssaultBike) {
          // 15–60 cal typical chipper chunk depending on level.
          const cals = clampInt(target, 15, level === 'beginner' ? 35 : level === 'intermediate' ? 50 : 70);
          ex.reps = Math.round(cals / 2); // normalizer will display `${reps*2} cal`
        } else {
          ex.reps = target;
        }

        ex.sets = 1;
        ex.restSeconds = 0;
      }
    } else if (formatId === 'ladder') {
      const maxLadderExercises = sessionDuration >= 55 ? 5 : 4;
      metconPool = metconCandidates.slice(0, Math.max(4, Math.min(maxLadderExercises, metconCandidates.length)));
      const ladderParams = getLadderParams(level, rng);
      // Ladders scale with session duration
      timeCap = Math.max(8, Math.min(20, metconBudgetMin));
      // Use metconRounds to encode the ladder increment so the UI can display "start X · +Y/rd".
      // (We don't track "target round" yet — this is strictly metadata clarity.)
      const ladderInc = level === 'beginner' ? 2 : level === 'intermediate' ? 2 : 3;
      rounds = ladderInc;
      // Set reps to the starting point; direction is encoded in the metconFormat display.
      for (const ex of metconPool) {
        const req = ex.exerciseRef.equipment_required ?? [];
        const name = (ex.exerciseRef.name ?? '').toLowerCase();
        const id = (ex.exerciseRef.id ?? '').toLowerCase();
        const pattern = (ex.exerciseRef.movement_pattern as unknown as string) ?? '';
        const isRowingMachine =
          req.includes('rowing_machine' as never) ||
          (pattern === 'cardio' && (name.includes('rowing') || name.includes('rower') || name.includes('erg') || id.includes('rowing')));

        if (isRowingMachine) {
          // For ladders, rowing reads best as calories: start 8–12 cal, +2/rd.
          const startCals = level === 'beginner' ? 8 : level === 'intermediate' ? 10 : 12;
          ex.reps = Math.round(startCals / 2); // normalizer will show `${reps*2} cal`
        } else {
          ex.reps = ladderParams.direction === 'ascending' ? ladderParams.start_reps : ladderParams.end_reps;
        }
        ex.sets = 1;
        ex.restSeconds = 0;
      }
    }

    for (const ex of metconPool) {
      if (!ex.groupType) {
        ex.groupType = 'circuit';
        ex.groupId = 'metcon_1';
      }
    }

    // Tag any orphaned exercises (not in strength block, not in metcon pool) as metcon
    // so they don't accidentally render in the Strength section in the UI.
    for (const ex of exercises) {
      if (!strengthIds.has(ex.exerciseRef.id) && !ex.groupType) {
        ex.groupType = 'circuit';
        ex.groupId = 'metcon_1';
      }
    }

    __DEV__ && console.log('[EngineV2] CrossFit format selected:', formatName, 'metconBudget:', metconBudgetMin, 'min → timeCap:', timeCap, 'rounds:', rounds);
    return { format: formatName, timeCap, rounds };
  }

  if (isStyleCircuitBased(style)) {
    const selectedFormat = selectFormatForStyle(style, level, rng);
    __DEV__ && console.log('[EngineV2] Circuit-based style', style, 'using format:', selectedFormat);

    if (selectedFormat === 'tabata') {
      const params = getTabataParams();
      applyCircuitGrouping(exercises);
      return { format: 'Tabata', timeCap: Math.ceil(exercises.length * params.total_time_seconds / 60), rounds: params.rounds };
    }

    applyCircuitGrouping(exercises);
    normalizeGroupSets(exercises);
    fillCircuitRounds(exercises, style, targetDuration);
    return { format: selectedFormat, timeCap: null, rounds: null };
  }

  if (styleRules.superset_rules.enabled && style !== 'strength') {
    applyStyleAwareSupersets(exercises, style, config, rng);
    normalizeGroupSets(exercises);
  }

  return { format: null, timeCap: null, rounds: null };
}

function buildHyroxSimulation(fullRace: boolean, params: EngineParams): EngineResult {
  __DEV__ && console.log('[EngineV2] Hyrox', fullRace ? 'Full' : 'Half', 'Simulation — generating official race structure');
  const stationCount = fullRace ? 8 : 4;

  // Official Hyrox race order: 8 × (1 km run → station). Race ends on the final station — no trailing run.
  // Station seconds are per-modality realistic estimates for an intermediate competitor.
  const HYROX_RACE_STATIONS: Array<{
    name: string; work: string; sets: number; reps: number; notes: string; stationSeconds: number;
  }> = [
    { name: 'SkiErg',           work: '1000m',    sets: 1, reps: 1,   notes: '1000m — steady pace, engage core, pull through full range',        stationSeconds: 240 },
    { name: 'Sled Push',        work: '50m',       sets: 1, reps: 1,   notes: '50m @ race weight — low position, drive through legs',             stationSeconds: 120 },
    { name: 'Sled Pull',        work: '50m',       sets: 1, reps: 1,   notes: '50m — lean back, pull hand over hand, keep tension',               stationSeconds: 150 },
    { name: 'Burpee Broad Jumps', work: '80m',     sets: 1, reps: 1,   notes: '80m — consistent rhythm, jump as far forward as possible each rep', stationSeconds: 240 },
    { name: 'Rowing (Erg)',     work: '1000m',     sets: 1, reps: 1,   notes: '1000m — damper 4-5, drive with legs first, hold 2:00/500m pace',   stationSeconds: 270 },
    { name: "Farmer's Carry",   work: '200m',      sets: 1, reps: 1,   notes: '200m @ race weight — tall posture, controlled breathing',           stationSeconds: 150 },
    { name: 'Sandbag Lunges',   work: '100m',      sets: 1, reps: 1,   notes: '100m — sandbag on shoulder, full step, knee to floor',             stationSeconds: 270 },
    { name: 'Wall Balls',       work: '100 reps',  sets: 1, reps: 100, notes: '100 reps (14/20 lb) — full squat depth, hit target on every rep',  stationSeconds: 330 },
  ];

  const daySeedRng = seededRandom(getDaySeed() + params.targetDuration * 13 + (params.seedOffset ?? 0) * 97);
  const isBackHalf = !fullRace && daySeedRng() >= 0.5;
  const startStationIndex = fullRace ? 0 : (isBackHalf ? 4 : 0);
  const stations = HYROX_RACE_STATIONS.slice(startStationIndex, startStationIndex + stationCount);
  __DEV__ && console.log('[EngineV2] Hyrox Half Simulation selection:', fullRace ? 'full' : (isBackHalf ? 'back half' : 'front half'));
  const workoutExercises: EngineWorkoutExercise[] = [];

  const makeExerciseRef = (id: string, name: string, variationFamily: string): ZealExercise => ({
    id, name,
    aliases: [],
    movement_pattern: 'cardio' as never,
    difficulty_tier: 'intermediate' as never,
    eligible_styles: ['hyrox' as never],
    primary_muscles: ['quads' as never, 'hamstrings' as never],
    secondary_muscles: ['glutes' as never, 'core' as never],
    joints_loaded: ['knee' as never, 'hip' as never],
    equipment_required: ['bodyweight' as never],
    equipment_optional: [],
    is_unilateral: false,
    is_compound: true,
    default_tempo_seconds_per_rep: 360,
    setup_time_seconds: 15,
    contraindication_tags: [],
    rom_requirement: 'full' as never,
    spinal_load: 'none' as never,
    position: 'standing' as never,
    weight_increment: 0,
    rep_range_floor: 1,
    rep_range_ceiling: 1,
    default_load_table: {} as never,
    is_warmup_eligible: false,
    is_cooldown_eligible: false,
    warmup_for_muscles: [],
    cooldown_for_muscles: [],
    substitutes: [],
    variation_family: variationFamily,
  } as unknown as ZealExercise);

  // Race format: Run → Station for each of the stationCount pairs. No trailing run after the last station.
  for (let i = 0; i < stations.length; i++) {
    const raceLegNumber = startStationIndex + i + 1;
    // 1 km run leg (360s ≈ 6 min/km, realistic for recreational competitor)
    workoutExercises.push({
      exerciseRef: makeExerciseRef(`hyrox_run_${raceLegNumber}`, `Run — Leg ${raceLegNumber}`, 'hyrox_run'),
      role: 'primary', sets: 1, reps: 1, loadLbs: 0, restSeconds: 0,
      setDurationSeconds: 360, exerciseTotalSeconds: 360, groupType: null, groupId: null,
    });
    // Functional fitness station
    const station = stations[i];
    workoutExercises.push({
      exerciseRef: makeExerciseRef(
        `hyrox_station_${raceLegNumber}`,
        `${station.name} — ${station.work}`,
        'hyrox_station',
      ),
      role: 'primary', sets: station.sets, reps: station.reps, loadLbs: 0, restSeconds: 0,
      setDurationSeconds: station.stationSeconds,
      exerciseTotalSeconds: station.stationSeconds,
      groupType: null, groupId: null,
    });
  }

  const totalSeconds = workoutExercises.reduce((s, e) => s + e.exerciseTotalSeconds, 0);
  const simLabel = fullRace ? 'Full Simulation' : 'Half Simulation';
  return {
    exercises: workoutExercises,
    warmup: [],
    cooldown: [],
    recovery: [],
    estimatedWorkingSeconds: totalSeconds,
    estimatedTotalSeconds: totalSeconds,
    targetMuscles: [],
    focus: [],
    engineStyle: 'hyrox',
    metconFormat: simLabel,
    metconTimeCap: null,
    metconRounds: null,
    feedbackApplied: false,
    planApplied: false,
    selectedFormat: simLabel,
    sessionArchitectureUsed: 'hyrox',
  };
}

export function runEngine(params: EngineParams): EngineResult {
  __DEV__ && console.log('[EngineV2] === ENGINE START ===');

  // ═══════════════════════════════════════════════════════
  // HYROX SIMULATION OVERRIDE
  // ═══════════════════════════════════════════════════════
  if (params.style === 'hyrox' || params.style === 'Hyrox') {
    const splitLower = params.split.toLowerCase();
    if (splitLower === 'full simulation' || splitLower === 'half simulation') {
      // A race can't be trimmed station by station, so restricted profiles get station practice.
      if (!canRaceSimulate(safetyOf(params))) {
        params = { ...params, split: 'Station Practice', targetDuration: Math.min(params.targetDuration, 60) };
      } else {
        // An easy week never asks for a full race: half of one.
        return buildHyroxSimulation(splitLower === 'full simulation' && !params.planPrescription?.easyWeek, params);
      }
    }
  }

  const seedOff = params.seedOffset ?? 0;
  const perCallVariance = Math.floor(Math.random() * 99991);
  const rng = seededRandom(
    getDaySeed() + params.style.length * 31 + params.split.length * 17
    + params.specificMuscles.length * 7 + Math.round(params.restSlider * 1000)
    + params.targetDuration * 13 + (params.warmUp ? 1 : 0) + (params.coolDown ? 2 : 0)
    + (params.addCardio ? 4 : 0) + (params.recovery ? 8 : 0) + seedOff * 9973
    + perCallVariance
  );

  const safety = safetyOf(params);

  const s1 = stage1PlanCheck(params);

  const targetMuscles = stage2SplitResolution(s1.effectiveSplit, params.specificMuscles);

  const pool = stage3PoolFiltering(
    s1.effectiveStyle,
    targetMuscles,
    params.availableEquipment,
    safety,
    params.muscleReadiness,
  );

  const prefs = params.exercisePreferences ?? {};
  const dislikedSet = new Set(
    Object.entries(prefs)
      .filter(([, v]) => v === 'disliked')
      .map(([id]) => id)
  );
  const hardFilteredPool = dislikedSet.size > 0
    ? pool.filter(ex => !dislikedSet.has(ex.id))
    : pool;
  if (dislikedSet.size > 0) {
    __DEV__ && console.log('[EngineV2] Hard-blocked', pool.length - hardFilteredPool.length, 'disliked exercises from pool');
  }

  // A body-part day only takes work that is mainly for that part: an incline press also hits the
  // front delt, but it is not shoulder day work. Too few left (very little equipment) keeps them all.
  const isBodyPartDay = params.specificMuscles.length === 0 && BODY_PART_DAYS.has(s1.effectiveSplit);
  const onPart = isBodyPartDay ? hardFilteredPool.filter(ex => targetMuscles.includes(ex.primary_muscles[0])) : [];
  const dayPool = onPart.length >= 6 ? onPart : hardFilteredPool;

  // Favorites take turns: the ones up today lead the ranking, the rest wait for next time.
  const sessionSize = getExerciseCountForDuration(s1.effectiveStyle, s1.effectiveDuration)?.min ?? (MIN_EXERCISES_PER_STYLE[s1.effectiveStyle] ?? 4);
  const lastDone = new Map<string, string>();
  for (const entry of params.trainingLog ?? []) {
    if (entry.date > (lastDone.get(entry.exerciseId) ?? '')) lastDone.set(entry.exerciseId, entry.date);
  }
  const favorites = dayPool.filter(ex => prefs[ex.id] === 'favorite' && ex.primary_muscles.some(m => targetMuscles.includes(m)));
  const inTurn = new Set(favoritesInTurn(favorites.map(ex => ex.id), lastDone, favoriteSlots(sessionSize), rng));
  const scoringPrefs: ExercisePrefs = { ...prefs };
  for (const [id, pref] of Object.entries(prefs)) {
    if (pref === 'favorite' && !inTurn.has(id)) scoringPrefs[id] = 'neutral';
  }

  const rawScored = stage4Scoring(
    dayPool,
    targetMuscles,
    s1.effectiveStyle,
    s1.effectiveSplit,
    params.fitnessLevel,
    params.availableEquipment,
    scoringPrefs,
    params.trainingLog ?? [],
    rng,
    params.muscleReadiness,
    safety,
  );

  const CORE_MUSCLES_SET = new Set(['core', 'obliques', 'transverse_abdominis']);
  const isCoreDay = s1.effectiveSplit.toLowerCase().includes('core');
  const isStrengthOrBB = s1.effectiveStyle === 'strength' || s1.effectiveStyle === 'bodybuilding';
  const splitLowerForCore = s1.effectiveSplit.toLowerCase().trim();
  const isNoCoreDay = [
    'push', 'push day', 'pull', 'pull day',
    'upper', 'upper body',
    'legs', 'leg day', 'lower', 'lower body',
    'chest', 'back', 'shoulders', 'arms',
  ].includes(splitLowerForCore);
  const isLegsOrLowerDay = ['legs', 'leg day', 'lower', 'lower body'].includes(splitLowerForCore);
  const maxCoreExercises = isCoreDay ? 99 : (isStrengthOrBB && isLegsOrLowerDay) ? 1 : isNoCoreDay ? 0 : 1;
  let scored = rawScored;
  if (isStrengthOrBB) {
    let coreCount = 0;
    scored = rawScored.filter(s => {
      const isCoreEx = s.exercise.primary_muscles.every(m => CORE_MUSCLES_SET.has(m as string));
      if (isCoreEx) {
        coreCount++;
        if (coreCount > maxCoreExercises) {
          __DEV__ && console.log('[EngineV2] Core cap: removing', s.exercise.name, '(core count', coreCount, ', max:', maxCoreExercises, ')');
          return false;
        }
      }
      return true;
    });
    __DEV__ && console.log('[EngineV2] Core cap applied:', rawScored.length - scored.length, 'exercises removed, maxCore:', maxCoreExercises);
  }

  // Health settings can leave a day with too little to fill the chosen time (every shoulder move
  // ruled out on a push day). Pad with the best safe work from the rest of the pool, after the day's own.
  if (hasSafetyRules(safety)) {
    const wanted = getExerciseCountForDuration(s1.effectiveStyle, s1.effectiveDuration)?.min ?? (MIN_EXERCISES_PER_STYLE[s1.effectiveStyle] ?? 4);
    if (scored.length < wanted) {
      const have = new Set(scored.map(s => s.exercise.id));
      const widePool = stage3PoolFiltering(s1.effectiveStyle, [], params.availableEquipment, safety, params.muscleReadiness)
        .filter(ex => !have.has(ex.id) && !dislikedSet.has(ex.id));
      const extras = stage4Scoring(
        widePool, targetMuscles, s1.effectiveStyle, s1.effectiveSplit, params.fitnessLevel, params.availableEquipment,
        scoringPrefs, params.trainingLog ?? [], rng, params.muscleReadiness, safety,
      ).filter(s => !(isStrengthOrBB && s.exercise.primary_muscles.every(m => CORE_MUSCLES_SET.has(m as string))));
      scored = [...scored, ...extras.slice(0, wanted - scored.length)];
      __DEV__ && console.log('[EngineV2] Padded thin day to', scored.length, 'exercises from the wider safe pool');
    }
  }

  // Required movements move to the front and the main lifts are named. Custom muscle picks
  // get exactly the muscles asked for, so they only get the main-lift naming.
  let requiredCount = 0;
  if (usesSplitStructure(s1.effectiveStyle)) {
    const arranged = arrangeForSplit(scored, params.specificMuscles.length === 0 ? s1.effectiveSplit : '');
    requiredCount = arranged.requiredCount;
    scored = arranged.list.map(item => {
      const role: ExerciseRole = arranged.mainIds.has(item.exercise.id) ? 'primary'
        : item.exercise.is_compound ? 'secondary' : 'accessory';
      return { ...item, role, restTier: determineRestTier(item.exercise, role) };
    });
  }

  // A favorite whose turn it is goes in even if another move would have had its place.
  if (inTurn.size > 0) {
    scored = bringForward(scored, s => inTurn.has(s.exercise.id), requiredCount, sessionSize, s => String(s.exercise.primary_muscles[0] ?? ''));
  }

  const sliderMultiplier = resolveSliderMultiplier(params.restSlider);

  const withLoadReps = stage5LoadAndReps(
    scored,
    s1.effectiveStyle,
    params.sex,
    params.fitnessLevel,
    sliderMultiplier,
    params.trainingLog ?? [],
    s1.volumeModifier,
    s1.intensityModifier,
    rng,
    params.bodyweightLbs,
    params.availableEquipment,
    safety,
    params.planPrescription?.repTargets,
    params.goalRule,
  );

  const fitted = FITTED_STYLES.has(s1.effectiveStyle);
  const distraction = DISTRACTION_FACTOR_BY_STYLE[s1.effectiveStyle] ?? DISTRACTION_BUFFER_FACTOR;
  // The chosen time covers everything, so the lifting gets what the rest of the session leaves.
  const extraStretchSeconds = params.coolDown ? (params.goalRule?.extraStretches ?? 0) * COOLDOWN_ITEM_SECONDS : 0;
  const outside = fitted ? expectedOutsideSeconds(params, params.cardioSeconds ?? 0, s1.effectiveDuration) + extraStretchSeconds : 0;
  const targetSeconds = s1.effectiveDuration * 60;
  const workBudget = Math.max(targetSeconds - outside, targetSeconds * 0.4) * distraction;

  const timeValidated = stage6TimeValidation(
    withLoadReps,
    s1.effectiveDuration,
    s1.effectiveStyle,
    requiredCount,
    workBudget,
  );

  const easyWeek = !!params.planPrescription?.easyWeek;
  // An easy week takes sets out below, so nothing should move them back in.
  const volumeBiased = easyWeek ? timeValidated : applyWeeklyVolumeBias(timeValidated, s1.effectiveStyle, workBudget);

  const focusAreas = areasOnDay(params.focusAreas ?? [], targetMuscles);
  const picked = focusAreas.length ? pickFocusLifts(volumeBiased, withLoadReps, focusAreas, requiredCount) : volumeBiased;

  const { adjusted: fedBack, applied: feedbackApplied, volumeFactor: feedbackVolume = 1 } = stage8FeedbackAdjustment(
    picked,
    params.feedbackData,
    s1.planApplied,
  );
  // HIIT and Hyrox set their round counts while grouping, so theirs are cut after it.
  const cutsRounds = s1.effectiveStyle === 'hiit' || s1.effectiveStyle === 'hyrox';
  const adjusted = easyWeek && !cutsRounds ? cutForEasyWeek(fedBack, requiredCount) : fedBack;

  const timeSaverPairs = adjusted.filter(sel => sel.supersetPartnerId).map(sel => [sel.exercise.id, sel.supersetPartnerId as string] as const);

  const workoutExercises: EngineWorkoutExercise[] = adjusted.map(sel => ({
    exerciseRef: sel.exercise,
    role: sel.role,
    sets: sel.sets,
    reps: sel.reps,
    // Feedback can nudge a load up past what is owned.
    loadLbs: Math.min(sel.loadLbs, Math.max(weightCapFor(sel.exercise, params.availableEquipment) ?? Infinity, sel.lastLoadLbs ?? 0)),
    restSeconds: sel.restSeconds,
    setDurationSeconds: sel.setDurationSeconds,
    exerciseTotalSeconds: sel.exerciseTotalSeconds,
    groupType: null,
    groupId: null,
    ...(sel.safetyTip ? { safetyTip: sel.safetyTip } : {}),
  }));

  // Final compound-before-isolation reorder: Stage 6 may have added overflow
  // exercises at the end of the list (to fill the time budget), placing compounds
  // after the architecture's isolation phases. Re-sort so all compounds lead.
  // Skip for Hybrid — the architecture orders strength block first, conditioning
  // second, and a global reorder would interleave them.
  if (STYLE_ENGINE_CONFIGS[s1.effectiveStyle]?.compounds_first && s1.effectiveStyle !== 'hybrid') {
    const compounds = workoutExercises.filter(e => e.exerciseRef.is_compound);
    const isolations = workoutExercises.filter(e => !e.exerciseRef.is_compound);
    workoutExercises.length = 0;
    workoutExercises.push(...compounds, ...isolations);
    __DEV__ && console.log('[EngineV2] Post-Stage6 reorder: compounds first (' + compounds.length + 'C, ' + isolations.length + 'I)');
  }

  const isCoreExercise = (ex: EngineWorkoutExercise): boolean =>
    ex.exerciseRef.primary_muscles.some(m => m === 'core' || m === 'obliques' || m === 'transverse_abdominis');

  if (isStrengthOrBB && isLegsOrLowerDay) {
    const coreExercises = workoutExercises.filter(isCoreExercise);
    const nonCoreExercises = workoutExercises.filter(e => !isCoreExercise(e));
    const keepCore = coreExercises.slice(0, 1);
    workoutExercises.length = 0;
    workoutExercises.push(...nonCoreExercises, ...keepCore);
    for (const ce of keepCore) {
      ce.groupType = null;
      ce.groupId = null;
    }
    __DEV__ && console.log('[EngineV2] Core finisher: moved', keepCore.length, 'core exercise(s) to end as individual movement');
  }

  // Time-saving supersets chosen in Stage 6 (Strength: only when time is short, accessories only).
  // Group each pair so the UI shows what the time estimate assumed; keep partners adjacent.
  if (s1.effectiveStyle === 'strength' || s1.effectiveStyle === 'bodybuilding') {
    let pairNo = 0;
    for (const [firstId, secondId] of timeSaverPairs) {
      if (pairNo >= 2) break;
      const fi = workoutExercises.findIndex(e => e.exerciseRef.id === firstId);
      const si = workoutExercises.findIndex(e => e.exerciseRef.id === secondId);
      if (fi < 0 || si < 0 || workoutExercises[fi].groupType || workoutExercises[si].groupType) continue;
      const [partner] = workoutExercises.splice(si, 1);
      const at = workoutExercises.findIndex(e => e.exerciseRef.id === firstId);
      workoutExercises.splice(at + 1, 0, partner);
      pairNo += 1;
      workoutExercises[at].groupType = 'superset';
      workoutExercises[at].groupId = `superset_t${pairNo}`;
      partner.groupType = 'superset';
      partner.groupId = `superset_t${pairNo}`;
      const sets = Math.min(workoutExercises[at].sets, partner.sets);
      workoutExercises[at].sets = sets;
      partner.sets = sets;
    }
  }

  const styleConfig = STYLE_ENGINE_CONFIGS[s1.effectiveStyle];
  let selectedFormat: string | null = null;

  const groupingResult = applyStyleAwareGrouping(
    workoutExercises,
    s1.effectiveStyle,
    styleConfig ?? { allow_supersets: false, superset_min: 0, superset_max: 0, compounds_first: false, pattern_priority: [] },
    params.fitnessLevel,
    rng,
    params.availableEquipment,
    easyWeek && !cutsRounds ? Math.round(params.targetDuration * EASY_WEEK_DURATION) : params.targetDuration,
    params.split,
    Math.round(outside / 60),
  );

  const metconFormat = groupingResult.format;
  const metconTimeCap = groupingResult.timeCap;
  const metconRounds = groupingResult.rounds;
  selectedFormat = groupingResult.format;
  if (params.goalRule?.pairSmallLifts && isStrengthOrBB) pairSmallLifts(workoutExercises);

  // Hybrid: group conditioning exercises (cardio/plyometric/carry) as a circuit.
  // These come from the conditioning_block phase and sit at the end of the list.
  if (s1.effectiveStyle === 'hybrid') {
    const conditioningExercises = workoutExercises.filter(ex => {
      const mp = ex.exerciseRef.movement_pattern as string;
      return mp === 'cardio' || mp === 'plyometric' || mp === 'carry';
    });
    if (conditioningExercises.length >= 2) {
      const gid = 'conditioning_1';
      for (const ex of conditioningExercises) {
        ex.groupType = 'circuit';
        ex.groupId = gid;
      }
      __DEV__ && console.log('[EngineV2] Hybrid: grouped', conditioningExercises.length, 'conditioning exercises as circuit');
      // Match set counts across the circuit so rounds are consistent.
      normalizeGroupSets(workoutExercises);
    }
  }

  if (easyWeek && cutsRounds) {
    for (const ex of workoutExercises) {
      const sets = Math.max(1, Math.round(ex.sets * EASY_WEEK_SETS));
      ex.exerciseTotalSeconds = Math.round(ex.exerciseTotalSeconds * sets / ex.sets);
      ex.sets = sets;
    }
  }
  const easyRounds = easyWeek && cutsRounds && metconRounds ? Math.max(1, Math.round(metconRounds * EASY_WEEK_SETS)) : metconRounds;

  const shortSession = fitted && s1.effectiveDuration <= SHORT_SESSION_MINUTES;
  const { warmup, cooldown, recovery } = stage7WarmupCooldown(
    params.warmUp,
    params.coolDown,
    params.recovery,
    shortSession,
    rng,
    workoutExercises,
    safety,
    normalizeEquipment(params.availableEquipment),
  );

  const supplementalSeconds =
    warmup.length * WARMUP_ITEM_SECONDS +
    cooldown.length * COOLDOWN_ITEM_SECONDS +
    recovery.length * RECOVERY_ITEM_SECONDS;
  if (params.goalRule?.powerFirst && s1.effectiveDuration >= POWER_FIRST_MINUTES) {
    const opener = pickPowerOpener(workoutExercises, params, safety, targetMuscles, rng);
    if (opener) workoutExercises.unshift(opener);
  }
  markRampLifts(s1.effectiveStyle, workoutExercises, s1.effectiveDuration);
  const clock: SessionClock = {
    factor: distraction,
    buffer: TRANSITION_BUFFER_BY_STYLE[s1.effectiveStyle] ?? TRANSITION_BUFFER_SECONDS,
    outsideSeconds: supplementalSeconds + (params.cardioSeconds ?? 0),
    blockMinutes: s1.effectiveStyle === 'crossfit' ? metconTimeCap : null,
  };
  // An easy week is meant to finish early.
  if (fitted && !easyWeek) {
    // After hard weeks the session is allowed to run that much shorter.
    fitSession(workoutExercises, targetSeconds * Math.min(1, feedbackVolume), clock, {
      requiredIds: new Set(scored.slice(0, requiredCount).map((e) => e.exercise.id)),
      // Muscles already well covered this week only take sets if nothing else can.
      prefers: (e) => {
        const muscle = (e as EngineWorkoutExercise).exerciseRef.primary_muscles[0] ?? '';
        const done = weeklyVolumeProvider?.()?.[normalizeMuscleGroup(muscle)] ?? 0;
        return done < (s1.effectiveStyle === 'bodybuilding' ? 20 : 16);
      },
      dropRequired: s1.effectiveDuration <= 20,
    });
  }
  // Focus areas come last, so nothing after them evens the sets out again.
  const refOf = (e: unknown) => (e as EngineWorkoutExercise).exerciseRef;
  const focus = focusAreas.filter((area) => {
    const grew = focusSession(
      workoutExercises, targetSeconds, clock,
      (e) => ((e as EngineWorkoutExercise).safetyTip ? null : areaMatch(refOf(e), area)),
      (e) => focusAreas.some((a) => areaMatch(refOf(e), a) === 2),
    );
    return grew || picked.some((p) => !volumeBiased.includes(p) && areaMatch(p.exercise, area) === 2);
  });
  // Fitting can change which muscles get the work, so the moves are matched to the final session.
  const prep = buildPrep(
    sessionMovesOf(workoutExercises.map((e) => ({ name: e.exerciseRef.name, sets: e.sets, exerciseRef: e.exerciseRef }))),
    { warmUp: params.warmUp, coolDown: params.coolDown },
    shortSession, seededRandom(getDaySeed() + (params.seedOffset ?? 0) * 97 + 17), safety, normalizeEquipment(params.availableEquipment),
    params.goalRule?.extraStretches,
  );
  clock.outsideSeconds += (prep.warmup.length - warmup.length) * WARMUP_ITEM_SECONDS
    + (prep.cooldown.length - cooldown.length) * COOLDOWN_ITEM_SECONDS;
  warmup.splice(0, warmup.length, ...prep.warmup);
  cooldown.splice(0, cooldown.length, ...prep.cooldown);
  const estimatedWorkingSeconds = workoutExercises.reduce((sum, e) => sum + e.exerciseTotalSeconds, 0);
  // Cardio is added by the caller, which owns that block.
  const estimatedTotalSeconds = fitted
    ? sessionSeconds(workoutExercises, clock) - (params.cardioSeconds ?? 0)
    : estimatedWorkingSeconds + supplementalSeconds;

  const architecture = getArchitectureForStyle(s1.effectiveStyle, s1.effectiveSplit);

  __DEV__ && console.log('[EngineV2] === ENGINE COMPLETE (Style System v1.1) ===');
  __DEV__ && console.log('[EngineV2] Style:', s1.effectiveStyle, '| Format:', selectedFormat ?? 'straight_sets');
  __DEV__ && console.log('[EngineV2] Architecture:', architecture.phases.length, 'phases');
  __DEV__ && console.log('[EngineV2] Exercises:', workoutExercises.length);
  __DEV__ && console.log('[EngineV2] Working time:', Math.round(estimatedWorkingSeconds / 60), 'min');
  __DEV__ && console.log('[EngineV2] Total estimated time:', Math.round(estimatedTotalSeconds / 60), 'min');
  __DEV__ && console.log('[EngineV2] Warmup:', warmup.length, 'Cooldown:', cooldown.length, 'Recovery:', recovery.length);
  __DEV__ && console.log('[EngineV2] Feedback applied:', feedbackApplied, 'Plan applied:', s1.planApplied);

  return {
    exercises: workoutExercises,
    warmup,
    cooldown,
    recovery,
    estimatedWorkingSeconds,
    estimatedTotalSeconds,
    targetMuscles,
    engineStyle: s1.effectiveStyle,
    metconFormat,
    metconTimeCap,
    metconRounds: easyRounds,
    feedbackApplied,
    planApplied: s1.planApplied,
    focus,
    resolvedSplit: s1.effectiveSplit,
    selectedFormat,
    sessionArchitectureUsed: s1.effectiveStyle,
  };
}

// ═══════════════════════════════════════════════════════
// CONVERSION HELPERS — EngineResult → Legacy Interfaces
// ═══════════════════════════════════════════════════════

const MUSCLE_DISPLAY_MAP: Record<string, string> = {
  chest: 'Chest', upper_chest: 'Chest', lower_chest: 'Chest',
  front_delt: 'Shoulders', side_delt: 'Shoulders', rear_delt: 'Rear Delts',
  lats: 'Lats', upper_back: 'Back', lower_back: 'Lower Back',
  traps: 'Traps', rhomboids: 'Back',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes',
  hip_flexors: 'Hip Flexors', adductors: 'Adductors', abductors: 'Abductors',
  calves: 'Calves', core: 'Core', obliques: 'Obliques',
  transverse_abdominis: 'Core', pelvic_floor: 'Core', neck: 'Neck',
};

const EQUIPMENT_DISPLAY_MAP: Record<string, string> = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', kettlebell: 'Kettlebell',
  ez_curl_bar: 'EZ Bar', cable_machine: 'Cable', bodyweight: 'Bodyweight',
  resistance_bands: 'Bands', pull_up_bar: 'Pull-Up Bar', dip_station: 'Dip Station',
  flat_bench: 'Bench', adjustable_bench: 'Bench', squat_rack: 'Rack',
  power_rack: 'Rack', smith_machine: 'Smith Machine',
  lat_pulldown_machine: 'Lat Pulldown', leg_press_machine: 'Leg Press',
  leg_curl_machine: 'Leg Curl', leg_extension_machine: 'Leg Extension',
  pec_deck_machine: 'Pec Deck', rowing_machine: 'Rower',
  assault_bike: 'Assault Bike', ski_erg: 'Ski Erg',
  treadmill: 'Treadmill', medicine_ball: 'Med Ball',
  foam_roller: 'Foam Roller', ab_wheel: 'Ab Wheel',
  plyo_box: 'Plyo Box', battle_ropes: 'Battle Ropes',
  sled: 'Sled', jump_rope: 'Jump Rope', trx_suspension: 'TRX',
  trap_bar: 'Trap Bar',
};

function deriveMovementTypeFromEngine(ex: EngineWorkoutExercise): MovementType {
  const z = ex.exerciseRef;
  if (z.movement_pattern === 'cardio' || z.movement_pattern === 'plyometric') return 'circuit';
  if (z.is_compound && z.spinal_load === 'heavy') return 'heavyCompound';
  if (z.is_compound) return 'moderateCompound';
  return 'isolation';
}

function formatRestTime(seconds: number): string {
  if (seconds === 0) return 'None';
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  return `${seconds}s`;
}

function formatLoadDisplay(loadLbs: number, exercise: EngineWorkoutExercise): string {
  if (!isFinite(loadLbs) || isNaN(loadLbs)) return '';
  const z = exercise.exerciseRef;
  const isBodyweight = z.equipment_required.length === 0 ||
    (z.equipment_required.length === 1 && z.equipment_required[0] === 'bodyweight');
  if (isBodyweight && loadLbs === 0) return 'BW';
  if (loadLbs === 0) return 'BW';
  return `${loadLbs} lb`;
}

function hashStringToInt(s: string): number {
  // Stable tiny hash for deterministic formatting choices (no crypto needs)
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeCrossfitRepsString(
  engineEx: EngineWorkoutExercise,
  fallbackReps: string,
  metconFormat?: string | null,
): string {
  const z = engineEx.exerciseRef;

  // v1.5: If the exercise has a non-reps tracking_metric, Stage 5 already
  // generated the correct metric-aware value and displayReps is pre-formatted
  // with units (e.g. "15 cal", "400m", "30s"). Return as-is.
  const trackingMetric = (z as any).tracking_metric?.primary ?? 'reps';
  if (trackingMetric !== 'reps') return fallbackReps;

  const name = (z.name ?? '').toLowerCase();
  const id = (z.id ?? '').toLowerCase();
  const equip = z.equipment_required ?? [];
  const pattern = (z.movement_pattern as unknown as string) ?? '';
  const base = Number.isFinite(engineEx.reps) ? engineEx.reps : 0;

  const isPlankLike =
    name.includes('plank') ||
    id.includes('plank') ||
    name.includes('hollow hold') ||
    id.includes('hollow') ||
    name.includes('superman hold') ||
    id.includes('superman') ||
    name.includes('l-sit') ||
    id.includes('l_sit');

  if (isPlankLike) {
    const seconds = clampInt(base * 5, 20, 120);
    return `${seconds}s`;
  }

  const isCarryLike =
    pattern === 'carry' ||
    name.includes('carry') ||
    id.includes('carry');

  if (isCarryLike) {
    const meters = clampInt(base * 10, 20, 400);
    return `${meters}m`;
  }

  // Rowing machine is the only "row" that should convert to meters/calories.
  // Barbell/dumbbell rows must remain reps.
  const usesFreeWeights =
    equip.includes('barbell' as never) ||
    equip.includes('dumbbell' as never) ||
    equip.includes('kettlebell' as never);

  const isRowingMachine =
    equip.includes('rowing_machine' as never) ||
    // Some data sources name this differently; keep a small fallback gate.
    (pattern === 'cardio' && (name.includes('rowing') || name.includes('rower') || name.includes('erg') || id.includes('rowing')));

  if (isRowingMachine && !usesFreeWeights) {
    // Ladders read better in calories (incrementing by +2/round is intuitive).
    if ((metconFormat ?? '').toLowerCase() === 'ladder') {
      const cals = clampInt(base * 2, 6, 50);
      return `${cals} cal`;
    }

    const useMeters = hashStringToInt(`${z.id}|${z.name}`) % 2 === 0;
    if (useMeters) {
      const meters = clampInt(base * 100, 200, 2000);
      return `${meters}m`;
    }
    const cals = clampInt(base * 2, 10, 60);
    return `${cals} cal`;
  }

  const isAssaultBike =
    equip.includes('assault_bike' as never) ||
    (pattern === 'cardio' && (name.includes('assault bike') || id.includes('assault_bike')));
  if (isAssaultBike) {
    const cals = clampInt(base * 2, 10, 90);
    return `${cals} cal`;
  }

  const isSkiErg =
    equip.includes('ski_erg' as never) ||
    (pattern === 'cardio' && (name.includes('ski') || id.includes('ski_erg')));
  if (isSkiErg) {
    const meters = clampInt(base * 100, 200, 2000);
    return `${meters}m`;
  }

  const isRunLike =
    equip.includes('treadmill' as never) ||
    (pattern === 'cardio' && (name.includes('run') || id.includes('treadmill') || id.includes('run')));
  if (isRunLike) {
    const meters = clampInt(base * 100, 200, 1600);
    return `${meters}m`;
  }

  return fallbackReps;
}

function findLegacyExercise(id: string): Exercise | undefined {
  return getExerciseDatabase().find(e => e.id === id);
}

function convertEngineExerciseToLegacy(
  engineEx: EngineWorkoutExercise,
  index: number,
  displayStyle: string,
  metconFormat?: string | null,
): WorkoutExercise {
  const z = engineEx.exerciseRef;
  const legacyEx = findLegacyExercise(z.id);
  const movementType = deriveMovementTypeFromEngine(engineEx);

  const primaryDisplay = z.primary_muscles
    .map(m => MUSCLE_DISPLAY_MAP[m] ?? m)
    .filter((v, i, a) => a.indexOf(v) === i)[0] ?? 'Full Body';

  const equipDisplay = z.equipment_required.length > 0
    ? (EQUIPMENT_DISPLAY_MAP[z.equipment_required[0]] ?? z.equipment_required[0])
    : 'Bodyweight';

  // Hyrox simulation exercises need special display values:
  // - Run legs get type 'hyroxRun' so the UI renders the dedicated run-divider strip,
  //   and reps '1 km' so the divider shows "RUN — 1 km".
  // - Station exercises get a clean name (strip the work volume suffix) and
  //   the work volume ('1000m', '50m', '100 reps', …) surfaced as the reps string
  //   so it appears naturally in the exercise subtitle row.
  const isHyroxRun = z.variation_family === 'hyrox_run';
  const isHyroxStation = z.variation_family === 'hyrox_station';

  let displayName = z.name;
  const trackingMetric: string = (z as any).tracking_metric?.primary ?? 'reps';
  const executionLogic: string = (z as any).execution_logic ?? 'bilateral';

  // Format reps string based on tracking metric
  let displayReps: string;
  if (trackingMetric === 'time_seconds') {
    const secs = engineEx.reps;
    if (secs >= 60) {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      displayReps = s > 0 ? `${m}:${s.toString().padStart(2, '0')}` : `${m} min`;
    } else {
      displayReps = `${secs}s`;
    }
  } else if (trackingMetric === 'calories') {
    displayReps = `${engineEx.reps} cal`;
  } else if (trackingMetric === 'distance_meters') {
    displayReps = `${engineEx.reps}m`;
  } else {
    displayReps = `${engineEx.reps}`;
  }

  let displayType = displayStyle;

  if (isHyroxRun) {
    displayType = 'hyroxRun';
    displayReps = '1 km';
  } else if (isHyroxStation) {
    // Name format is "StationName — workVolume" (e.g. "SkiErg — 1000m")
    const dashIdx = z.name.indexOf(' — ');
    if (dashIdx !== -1) {
      displayName = z.name.slice(0, dashIdx);            // "SkiErg"
      displayReps = z.name.slice(dashIdx + 3);           // "1000m"
    }
  }

  // CrossFit metadata normalization: ensure carries are in meters, row is meters or calories,
  // and planks/holds are time-based. The UI infers time-based movements by suffixes like "s"/"min".
  if (displayStyle === 'CrossFit' && !isHyroxRun && !isHyroxStation) {
    displayReps = normalizeCrossfitRepsString(engineEx, displayReps, metconFormat);

    // Clean up machine naming (avoid "intervals" wording in WOD context).
    const req = z.equipment_required ?? [];
    const isRower = req.includes('rowing_machine' as never) || z.id === 'rowing_machine_intervals';
    if (isRower) displayName = 'Rowing Machine';
    const isBike = req.includes('assault_bike' as never) || z.id === 'assault_bike_intervals';
    if (isBike) displayName = 'Assault Bike';
  }

  return {
    id: `${z.id}_${index}`,
    name: displayName,
    sets: engineEx.sets,
    reps: displayReps,
    rest: formatRestTime(engineEx.restSeconds),
    ...(engineEx.warmups ? { warmupSets: engineEx.warmups } : {}),
    muscleGroup: primaryDisplay,
    equipment: equipDisplay,
    notes: engineEx.safetyTip ?? z.name,
    ...(engineEx.safetyTip ? { safetyTip: engineEx.safetyTip } : {}),
    type: displayType,
    movementType,
    groupType: engineEx.groupType,
    groupId: engineEx.groupId,
    suggestedWeight: formatLoadDisplay(engineEx.loadLbs, engineEx),
    lastSessionWeight: '',
    lastSessionReps: '',
    trackingMetric,
    executionLogic,
    mediaUrl: z.media_url || '',
    exerciseRef: (legacyEx ? {
      ...legacyEx,
      // Overlay loadability signals so the tracker can infer weight inputs for
      // exercises that are bodyweight-required but load-optional (glute bridge,
      // calf raise, lunges, etc.). See getExerciseTrackingType in workout.tsx.
      equipment_optional: z.equipment_optional,
      weight_increment: z.weight_increment,
    } : {
      id: z.id,
      name: z.name,
      movementType,
      movement_pattern: z.movement_pattern,
      movementPattern: z.movement_pattern === 'push' ? 'push'
        : z.movement_pattern === 'pull' ? 'pull'
        : z.movement_pattern === 'hinge' ? 'hinge'
        : z.movement_pattern === 'squat' ? 'squat'
        : z.movement_pattern === 'lunge' ? 'lunge'
        : z.movement_pattern === 'carry' ? 'carry'
        : z.movement_pattern === 'cardio' || z.movement_pattern === 'plyometric' ? 'conditioning'
        : 'core',
      primary_muscles: z.primary_muscles,
      secondary_muscles: z.secondary_muscles,
      primaryMuscles: z.primary_muscles.map(m => MUSCLE_DISPLAY_MAP[m] ?? m).filter((v, i, a) => a.indexOf(v) === i),
      secondaryMuscles: z.secondary_muscles.map(m => MUSCLE_DISPLAY_MAP[m] ?? m).filter((v, i, a) => a.indexOf(v) === i),
      equipment_required: z.equipment_required,
      equipment_optional: z.equipment_optional,
      weight_increment: z.weight_increment,
      equipment: z.equipment_required.filter(e => e !== 'bodyweight'),
      position: z.position,
      is_unilateral: z.is_unilateral,
      description: z.name,
      setup: '',
      steps: [],
      styles: z.eligible_styles.map(s => mapEngineStyleToDisplay(s)),
      contraindications: z.contraindication_tags,
    }) as any,
  };
}

const MACHINE_CARDIO: [string, string][] = [
  ['Battle Ropes', 'battle_ropes'], ['Jump Rope', 'jump_rope'], ['Rowing Machine', 'rowing_machine'],
  ['Assault Bike', 'assault_bike'], ['Treadmill Run', 'treadmill'],
];
const LOW_IMPACT_CARDIO: [string, string][] = [['Stationary Bike', 'stationary_bike'], ['Elliptical', 'elliptical']];
const BODYWEIGHT_CARDIO = ['Outdoor Run', 'High Knees', 'Burpee', 'Mountain Climber'];

/** Shorter sessions go straight to the lifts. */
const POWER_FIRST_MINUTES = 30;
/** Jumps for a day that trains legs, a throw for one that doesn't. Easiest first. */
const LEG_OPENERS = ['box_jump', 'broad_jump', 'jump_squat'];
const UPPER_OPENERS = ['medicine_ball_slam'];
const LEG_MUSCLES = new Set(['quads', 'glutes', 'hamstrings', 'calves']);

/** A fresh, low-rep jump or throw to open the session. Nothing when health, soreness, level or gear rule it out. */
function pickPowerOpener(
  session: EngineWorkoutExercise[],
  params: EngineParams,
  safety: SafetyProfile,
  targetMuscles: string[],
  rng: () => number,
): EngineWorkoutExercise | null {
  const legs = targetMuscles.some((m) => LEG_MUSCLES.has(m));
  const gear = normalizeEquipment(params.availableEquipment);
  // Beginners learn the lifts first; the throw needs no practice.
  const ids = legs && params.fitnessLevel !== 'beginner' ? LEG_OPENERS : legs ? [] : UPPER_OPENERS;
  if (['pregnant', 'postpartum', 'chronic_pain'].includes(safety.specialLifeCase ?? '')) return null;
  const tired = (m: string) => (params.muscleReadiness?.[normalizeMuscleGroup(m)] ?? 100) < 50;
  const options = getZealExerciseDatabase().filter((ex) =>
    ids.includes(ex.id) && !isNever(ex.id) && isExerciseSafe(ex, safety) && areasToWatch(ex, safety).length === 0 && canDoWith(ex, gear)
    && !session.some((s) => s.exerciseRef.id === ex.id) && !ex.primary_muscles.some(tired));
  if (options.length === 0) return null;
  const ex = options[Math.floor(rng() * options.length)];
  const reps = Math.max(ex.rep_range_floor ?? 5, 4);
  const [sets, restSeconds] = [3, 75];
  const setDurationSeconds = calculateSetDuration(ex, reps);
  return {
    exerciseRef: ex,
    role: 'secondary',
    sets,
    reps,
    loadLbs: 0,
    restSeconds,
    setDurationSeconds,
    exerciseTotalSeconds: calculateExerciseTime(setDurationSeconds, restSeconds, sets, ex.setup_time_seconds, TRANSITION_BUFFER_SECONDS),
    groupType: null,
    groupId: null,
  };
}

/** The 5 to 10 minute cardio some goals end on. It uses the machine they have, or moves that need nothing. */
function goalFinishItems(minutes: number, goal: string, fitnessLevel: string, rng: () => number, safety: SafetyProfile, gear: Record<string, number>): CardioItem[] {
  if (minutes <= 0) return [];
  const gentle = ['pregnant', 'postpartum', 'chronic_pain'].includes(safety.specialLifeCase ?? '');
  const steady = gentle || goal === 'Tone Up' || fitnessLevel === 'beginner';
  const { choices, noGear } = cardioChoices(safety, gear);
  // With no machine, a steady finish is a walk or an easy run; hard bursts can be moves on the spot.
  const usable = steady && noGear ? choices.filter((n) => n === 'Outdoor Run' || n === 'Brisk Walk') : choices.filter((n) => n !== 'Outdoor Run' || !noGear);
  const name = (usable.length ? usable : choices)[Math.floor(rng() * (usable.length || choices.length))];
  if (!name) return [];
  return [{
    name,
    duration: `${minutes} min`,
    format: steady ? 'Steady' : 'Intervals',
    rpe: gentle ? '4-5' : steady ? '5-6' : '7',
    notes: '',
    protocol: steady ? 'One steady pace you can hold to the end' : '30 sec hard, 30 sec easy, to the end',
    goalFinish: true,
  }];
}

/** Cardio that suits their gear and health. */
function cardioChoices(safety: SafetyProfile, gear: Record<string, number>): { choices: string[]; noGear: boolean } {
  const usable = (list: [string, string][]) =>
    safeNames(list.filter(([, id]) => gear[id] > 0).map(([name]) => name), safety).filter((name) => !isNeverCardio(name));
  let choices = usable(MACHINE_CARDIO);
  // Low-impact machines only join when something had to be taken out.
  if (choices.length < MACHINE_CARDIO.length) choices = [...choices, ...usable(LOW_IMPACT_CARDIO)];
  // No cardio gear: bodyweight moves, or a walk when none of those suit.
  const noGear = choices.length === 0;
  if (noGear) {
    choices = safeNames(BODYWEIGHT_CARDIO, safety).filter((name) => !isNeverCardio(name));
    const seated = safety.specialLifeCase === 'disability' && parseHealthDetail(safety.specialLifeCaseDetail).seatedOnly;
    if (choices.length === 0 && !seated) choices = ['Brisk Walk'];
  }
  return { choices, noGear };
}

function generateCardioItems(
  addCardio: boolean,
  style: string,
  rng: () => number,
  safety: SafetyProfile,
  gear: Record<string, number>,
): CardioItem[] {
  if (!addCardio) return [];
  const { choices: cardioExercises, noGear } = cardioChoices(safety, gear);
  if (cardioExercises.length === 0) return [];
  // Pregnancy, postpartum and chronic pain get easy steady work only.
  const gentle = ['pregnant', 'postpartum', 'chronic_pain'].includes(safety.specialLifeCase ?? '');
  const cardioFormats = gentle ? ['Steady State'] : ['Intervals', 'Steady State', 'Tempo'];
  const format = cardioFormats[Math.floor(rng() * cardioFormats.length)];
  // A 20 minute block has to be something you can hold: with no gear that is a run or a walk.
  const sustained = noGear ? cardioExercises.filter(n => n === 'Outdoor Run' || n === 'Brisk Walk') : cardioExercises;
  const steadyChoices = sustained.length ? sustained : ['Brisk Walk'];
  const choices = format === 'Intervals' ? cardioExercises : steadyChoices;
  const ex1 = choices[Math.floor(rng() * choices.length)];
  const ex2 = choices[Math.floor(rng() * choices.length)];
  const items: CardioItem[] = [];
  if (format === 'Intervals') {
    items.push({
      name: `${ex1}: 40s all-out waves`,
      duration: '10min',
      format: `Intervals (${ex1} & ${ex2})`,
      rpe: '7',
      notes: noGear ? 'Soft landings, steady breathing' : 'Quick wrists, soft knees',
      protocol: '40s all-out effort → 20s easy/rest — repeat for 10 min',
    });
    if (ex1 !== ex2) {
      items.push({
        name: ex2,
        duration: '10min',
        format: 'Intervals',
        rpe: '6-7',
        notes: 'Stay relaxed, steady pace',
        protocol: 'Alternate 1 min moderate / 1 min easy — repeat for 10 min',
      });
    }
  } else {
    items.push({
      name: `${ex1} ${format}`,
      duration: '20min',
      format,
      rpe: format === 'Tempo' ? '7-8' : '5-6',
      notes: format === 'Tempo' ? 'Push the pace, controlled effort' : 'Easy, conversational pace',
      protocol: format === 'Tempo'
        ? 'Sustained hard effort for 20 min — stay at RPE 7-8 throughout'
        : 'Maintain a consistent, conversational pace for 20 min',
    });
  }
  return items;
}

export function estimateCardioSeconds(items: CardioItem[]): number {
  return items.reduce((sum, item) => {
    const match = item.duration.match(/(\d+(?:\.\d+)?)/);
    return sum + (match ? Math.round(parseFloat(match[1]) * 60) : 0);
  }, 0);
}

// ═══════════════════════════════════════════════════════
// PUBLIC GENERATION API
// ═══════════════════════════════════════════════════════

export interface PlanAwareParams extends GenerateWorkoutParams {
  planPrescription?: DayPrescription | null;
}

export function calculateRest(movementType: MovementType, sliderValue: number): number {
  const sliderMultiplier = clamp((sliderValue / 100) * 2.0, 0.5, 2.0);
  let restTier: RestTier;
  if (movementType === 'heavyCompound') restTier = 'heavy_compound';
  else if (movementType === 'moderateCompound') restTier = 'moderate_compound';
  else if (movementType === 'circuit') restTier = 'quick_bodyweight';
  else restTier = 'isolation';
  return calculateTieredRest(restTier, sliderMultiplier);
}

/**
 * A first weight for a move you have never logged: what the generator would give it. Swaps, added moves and
 * stand-ins use it, so they start where a freshly built workout would. 0 when there is nothing to load.
 */
export function firstWeight(ex: ZealExercise, who: { targetReps: number; style: string; role: LoadRole; sex: string; fitnessLevel: string; bodyweightLbs: number }): number {
  const table = ex.default_load_table as unknown as Record<string, LoadEntry> | undefined;
  const entry = table?.[getDifficultyKey(who.sex, who.fitnessLevel)] ?? table?.male_intermediate;
  if (!entry || (ex.equipment_required as string[]).every((q) => q === 'bodyweight')) return 0;
  const step = ex.weight_increment > 0 ? ex.weight_increment : 5;
  const upper = ex.primary_muscles.some((m) => UPPER_BODY_MUSCLES.has(m as never));
  return suggestLoad({
    targetReps: (ex.tracking_metric?.primary ?? 'reps') === 'reps' ? who.targetReps : 8,
    style: who.style.toLowerCase().replace(/[\s-]+/g, '_'),
    role: who.role,
    step,
    minWeight: minLoadFor(ex.equipment_required as string[], step),
    increment: upper ? PROGRESSIVE_OVERLOAD.upper_body_increment_lbs : PROGRESSIVE_OVERLOAD.lower_body_increment_lbs,
    history: [],
    dumbbell: ex.equipment_required.includes('dumbbell' as never),
    standards: { bodyweightLbs: who.bodyweightLbs, sex: who.sex, multiplier: entry.multiplier, fallbackLbs: entry.absolute_fallback_lbs },
  }).weight;
}

/** Build full workout rows from saved-workout refs (id + display name only). */
export function workoutExercisesFromSavedRefs(
  refs: { exerciseId: string; name: string; sets?: number; reps?: string }[],
  workoutStyle: string,
): WorkoutExercise[] {
  const db = getZealExerciseDatabase();
  const styleKey = workoutStyle.trim() || 'Strength';

  return refs.map((ref) => {
    const ze = db.find(z => z.id === ref.exerciseId)
      ?? db.find(z => z.name === ref.name)
      ?? db.find(z => z.aliases.some(a => a.toLowerCase() === ref.name.toLowerCase()));
    const id = `loaded_${ref.exerciseId}_${Math.random().toString(36).slice(2, 9)}`;

    if (ze) {
      const primaryMuscle = ze.primary_muscles[0] ?? 'full_body';
      const muscleLabel = primaryMuscle
        .split('_')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      const equipLabel = ze.equipment_required[0]
        ? ze.equipment_required[0].split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        : 'Bodyweight';
      const movementType: MovementType = ze.is_compound ? 'moderateCompound' : 'isolation';
      const sets = ref.sets ?? (styleKey.toLowerCase().includes('strength') ? 4 : 3);
      return {
        id,
        name: ze.name,
        sets,
        reps: ref.reps ?? '10',
        rest: '90 sec',
        muscleGroup: muscleLabel,
        equipment: equipLabel,
        notes: '',
        type: styleKey,
        movementType,
        groupType: null,
        groupId: null,
        suggestedWeight: '',
        lastSessionWeight: '',
        lastSessionReps: '',
        exerciseRef: ze,
      };
    }

    return {
      id,
      name: ref.name,
      sets: ref.sets ?? 3,
      reps: ref.reps ?? '10',
      rest: '90 sec',
      muscleGroup: 'Full Body',
      equipment: 'Bodyweight',
      notes: '',
      type: styleKey,
      movementType: 'moderateCompound' as MovementType,
      groupType: null,
      groupId: null,
      suggestedWeight: '',
      lastSessionWeight: '',
      lastSessionReps: '',
      exerciseRef: null,
    };
  });
}

export function generateWorkoutFromSavedExercises(
  exercises: WorkoutExercise[],
  restSlider: number,
  sex: string,
  fitnessLevel: string,
  warmUp: boolean,
  coolDown: boolean,
  recovery: boolean,
  safety: SafetyProfile,
  availableEquipment: EquipmentSelection = {},
): GeneratedWorkout {
  const gear = normalizeEquipment(availableEquipment);
  __DEV__ && console.log('[WorkoutEngine] generateWorkoutFromSavedExercises:', exercises.length, 'exercises');
  const rng = seededRandom(getDaySeed() + exercises.length * 7);

  const prep = buildPrep(sessionMovesOf(exercises), { warmUp, coolDown }, false, rng, safety, gear);
  const warmupItems: WarmupItem[] = prep.warmup.map((w) => ({ name: w.name, description: w.description, swappable: w.swappable }));
  const cooldownItems: CooldownItem[] = prep.cooldown.map((c) => ({ name: c.name, description: c.description }));

  const recoveryItems: RecoveryItem[] = recovery
    ? shuffleArray(RECOVERY_ITEMS, rng).slice(0, 2 + Math.floor(rng() * 2))
    : [];

  const estimatedDuration = Math.max(15, Math.round(exercises.length * 4.5));

  return {
    warmup: warmupItems,
    workout: exercises,
    cardio: [],
    cooldown: cooldownItems,
    recovery: recoveryItems,
    estimatedDuration,
    style: 'Saved',
    split: 'Custom',
    metconFormat: null,
    metconTimeCap: null,
    metconRounds: null,
  };
}

/** "2m 30s" style rest label from seconds. */
function restLabel(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} sec`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

/**
 * The closest safe exercise for one your health settings rule out: it works the same muscle, is
 * measured the same way, and needs only gear you have. Null when nothing fits.
 */
export function safeStandIn(
  ex: ZealExercise, used: Set<string>, safety: SafetyProfile, gear: Record<string, number>,
  /** One more rule a stand-in has to pass (an area that hurts today). */
  also: (c: ZealExercise) => boolean = () => true,
): ZealExercise | null {
  // Conditioning moves may be replaced by conditioning moves; lifts only by lifts.
  const lifts = (c: ZealExercise) => c.eligible_styles.some((s) => (s as string) === 'strength' || (s as string) === 'bodybuilding');
  const isLifting = (c: ZealExercise) => lifts(c) || !lifts(ex);
  const score = (c: ZealExercise) =>
    (ex.substitutes.includes(c.id) ? 4 : 0)
    + (c.movement_pattern === ex.movement_pattern ? 4 : 0)
    + (c.primary_muscles[0] === ex.primary_muscles[0] ? 3 : 0)
    + (c.is_compound === ex.is_compound ? 2 : 0)
    + (c.equipment_required.some((e) => ex.equipment_required.includes(e)) ? 1 : 0)
    - 3 * areasToWatch(c, safety).length;
  let best: ZealExercise | null = null;
  for (const c of getZealExerciseDatabase()) {
    if (used.has(c.id) || isNever(c.id) || !isLifting(c) || c.difficulty_tier === 'advanced') continue;
    if (c.tracking_metric?.primary !== ex.tracking_metric?.primary) continue;
    if (!c.primary_muscles.some((m) => ex.primary_muscles.includes(m))) continue;
    if (!isExerciseSafe(c, safety) || !canDoWith(c, gear) || !also(c)) continue;
    if (!best || score(c) > score(best)) best = c;
  }
  return best;
}

type PlannedLift = NonNullable<DayPrescription['curated_exercises']>[number];
type SafeLift = PlannedLift & { careful?: string };
const TRAVEL_MIN_REPS = 8;

/** A library day held to your health settings, your Never list, and the equipment you have when you travel: lifts that don't fit are swapped, or left out when nothing does. */
function safePlannedLifts(lifts: PlannedLift[], params: GenerateWorkoutParams): SafeLift[] {
  // Your level doesn't rule out a lift here: you chose the plan. Health settings do.
  const safety: SafetyProfile = { ...safetyOf(params), fitnessLevel: 'intermediate' };
  if (!hasSafetyRules(safety) && !params.travel && !lifts.some((l) => isNever(l.exerciseId))) return lifts;
  const db = getZealExerciseDatabase();
  const gear = normalizeEquipment(params.availableEquipment);
  const used = new Set(lifts.map((l) => l.exerciseId));
  const out: SafeLift[] = [];
  for (const lift of lifts) {
    const ex = db.find((z) => z.id === lift.exerciseId);
    const watched = ex ? areasToWatch(ex, safety) : [];
    const safe = !ex || isExerciseSafe(ex, safety);
    const off = !!ex && isNever(ex.id);
    if (ex && (off || (params.travel && !canDoWith(ex, gear)))) {
      const away = safeStandIn(ex, used, safety, gear);
      if (!away) continue;
      used.add(away.id);
      const watch = areasToWatch(away, safety);
      // Percentages and low reps belong to the barbell lift, not to its stand-in.
      const { percent, ...kept } = lift;
      const low = parseInt(lift.reps, 10) < TRAVEL_MIN_REPS && away.tracking_metric?.primary === 'reps';
      out.push({
        ...kept, exerciseId: away.id, name: away.name, note: off ? `In place of ${lift.name}, which you set to Never` : `In place of ${lift.name} while you travel`,
        ...(percent !== undefined && !low ? { load: 1 } : {}),
        ...(low ? { reps: '8-12' } : {}),
        ...(watch.length ? { careful: lighterTip(watch) } : {}),
      });
      continue;
    }
    if (safe && watched.length === 0) { out.push(lift); continue; }
    const standIn = !safe || healthMode(safety) === 'safer' ? safeStandIn(ex!, used, safety, gear) : null;
    if (standIn && (!safe || areasToWatch(standIn, safety).length === 0)) {
      used.add(standIn.id);
      const stillWatched = areasToWatch(standIn, safety);
      out.push({
        ...lift, exerciseId: standIn.id, name: standIn.name,
        note: `In place of ${lift.name}, because of your health settings`,
        ...(stillWatched.length ? { careful: lighterTip(stillWatched) } : {}),
      });
    } else if (safe) {
      out.push({ ...lift, careful: lighterTip(watched) });
    }
  }
  return out;
}

/** How this week's weight compares with the one you'd normally use for these reps. */
function plannedLoad(lift: SafeLift, ex: WorkoutExercise, style: string, day: DayPrescription): Pick<WorkoutExercise, 'planLoadFactor' | 'planReps' | 'planRir' | 'plannedLoads'> {
  const careful = lift.careful ? LIGHTER_LOAD_FACTOR : 1;
  // Days saved before lifts carried their own weights still get a lighter easy week.
  const saved = day.is_deload_week || day.phase === 'deload' ? LIBRARY_DELOAD_LOAD : day.phase === 'taper' ? EASY_WEEK_LOAD : 1;
  const setReps = lift.reps.split(',').map((r) => parseInt(r, 10)).filter((n) => n > 0);
  const percent = lift.percent ?? (setReps.length === 3 && lift.reps === '5, 3, 1+' ? [75, 85, 95] : undefined);
  if (percent === undefined) {
    const factor = (lift.load ?? saved) * careful;
    return factor === 1 ? {} : { planLoadFactor: factor };
  }
  const baseReps = setReps[0] ?? 5;
  const rir = targetRir(style, roleFromExercise(ex.movementType, ex.equipment));
  const factors = (Array.isArray(percent) ? percent : [percent]).map((p) => percentLoadFactor(p, baseReps, rir) * careful);
  const top = Math.max(...factors);
  return {
    planLoadFactor: top,
    planReps: baseReps,
    planRir: rir,
    ...(Array.isArray(percent) ? { plannedLoads: factors.map((f, i) => ({ reps: setReps[i] ?? baseReps, share: f / top })) } : {}),
  };
}

/**
 * A curated plan's lifting day (services/planLibrary): build exactly the listed
 * exercises with their sets, reps and rest, apart from swaps your health settings need.
 * No engine picks, no randomness in the main work; warm-up and cool-down still come
 * from the usual builder.
 */
function buildCuratedWorkout(params: GenerateWorkoutParams, prescription: DayPrescription): GeneratedWorkout {
  const refs = safePlannedLifts(prescription.curated_exercises ?? [], params);
  const style = prescription.style || params.style;
  const mapped = workoutExercisesFromSavedRefs(
    refs.map((r) => ({ exerciseId: r.exerciseId, name: r.name, sets: r.sets, reps: r.reps })),
    style,
  ).map((ex, i) => ({
    ...ex,
    rest: restLabel(refs[i].rest_seconds),
    notes: refs[i].note ?? ex.notes,
    ...plannedLoad(refs[i], ex, style, prescription),
    ...(refs[i].careful ? { safetyTip: refs[i].careful } : {}),
  }));
  if (prescription.curated_circuit && mapped.length > 1) {
    mapped.forEach((ex) => { ex.groupType = 'circuit'; ex.groupId = 'plan_circuit'; });
  } else {
    // The lighter sets that lead into the first lifts, as in any other workout.
    rampCounts(mapped.map((ex) => {
      const ref = ex.exerciseRef as ZealExercise | null;
      return { compound: !!ref?.is_compound, loaded: (ref?.weight_increment ?? 0) > 0, reps: parseInt(ex.reps, 10) || 10 };
    })).forEach((count, i) => { if (count) mapped[i].warmupSets = count; });
  }
  const w = generateWorkoutFromSavedExercises(
    mapped,
    params.restSlider,
    params.sex,
    params.fitnessLevel,
    params.warmUp,
    params.coolDown,
    params.recovery,
    { specialLifeCase: params.specialLifeCase, specialLifeCaseDetail: params.specialLifeCaseDetail, fitnessLevel: params.fitnessLevel },
    params.availableEquipment,
  );
  return {
    ...w,
    style,
    split: prescription.session_type,
    estimatedDuration: prescription.target_duration || w.estimatedDuration,
    fixedTitle: prescription.session_type,
  };
}

export function generateWorkout(params: GenerateWorkoutParams, prescription?: DayPrescription | null): GeneratedWorkout {
  if (prescription?.curated_exercises?.length) return buildCuratedWorkout(params, prescription);
  // Easy weeks are built as a normal session, then sets are taken out, so the session ends early.
  const easyWeek = !!prescription && isEasyWeek(prescription);
  const loadFactor = prescription ? planLoadFactor(prescription) : 1;
  const buildMinutes = prescription ? (easyWeek ? sessionMinutes(prescription) : prescription.target_duration) : params.targetDuration;
  const planPrescriptionForEngine = prescription ? {
    style: prescription.style,
    split: prescription.session_type,
    targetDurationMinutes: buildMinutes,
    volumeModifier: easyWeek ? 1 : prescription.volume_modifier,
    intensityModifier: loadFactor,
    easyWeek,
    repTargets: prescription.rep_targets,
  } : undefined;

  // Plan days follow the plan's own goal.
  const goalRule = prescription ? null : goalRuleFor(params.goal, params.style);

  const engineParams: EngineParams = {
    style: params.style,
    split: params.split,
    targetDuration: buildMinutes,
    restSlider: params.restSlider,
    availableEquipment: params.availableEquipment,
    fitnessLevel: params.fitnessLevel,
    sex: params.sex,
    specialLifeCase: params.specialLifeCase,
    specialLifeCaseDetail: params.specialLifeCaseDetail,
    warmUp: params.warmUp,
    coolDown: params.coolDown,
    recovery: params.recovery,
    addCardio: params.addCardio,
    specificMuscles: params.specificMuscles,
    seedOffset: params.seedOffset,
    planPrescription: planPrescriptionForEngine,
    // ── Closed-loop feedback signals ──
    // Engine actively consumes these in Stages 3, 4, 5, and 8. Forwarding
    // them here is what turns the post-workout reflection into actual
    // generation behavior. See services/feedbackProjection.ts for how the
    // calling context builds trainingLog + feedbackData from history.
    exercisePreferences: params.exercisePreferences,
    trainingLog: params.trainingLog,
    feedbackData: params.feedbackData,
    muscleReadiness: params.muscleReadiness,
    bodyweightLbs: params.bodyweightLbs,
    goalRule,
    focusAreas: !prescription && goalShapesStyle(params.style) ? cleanFocus(params.focusAreas) : [],
  };

  // Cardio is built first so the lifting leaves room for it.
  const cardioRng = seededRandom(getDaySeed() + params.style.length);
  const cardioGear = normalizeEquipment(params.availableEquipment);
  // The full cardio add-on replaces the short finish, never both.
  const cardioItems = goalRule && !params.addCardio && params.goalFinish !== false
    ? goalFinishItems(finishMinutesFor(params.goal, params.style, buildMinutes), params.goal!, params.fitnessLevel, cardioRng, safetyOf(params), cardioGear)
    : generateCardioItems(params.addCardio, params.style, cardioRng, safetyOf(params), cardioGear);
  const result = runEngine({ ...engineParams, cardioSeconds: estimateCardioSeconds(cardioItems) });
  const displayStyle = mapEngineStyleToDisplay(result.engineStyle);

  const convertedExercises = result.exercises.map((ex, i) =>
    convertEngineExerciseToLegacy(ex, i, displayStyle, result.metconFormat)
  );
  // Different exercises can share a display name (e.g. two rowing machines both shown as "Rowing Machine").
  // Keep the first so a workout never lists the same movement twice.
  const seenDisplayNames = new Set<string>();
  const workoutExercises = convertedExercises.filter((ex) => {
    const key = ex.name.trim().toLowerCase();
    if (seenDisplayNames.has(key)) return false;
    seenDisplayNames.add(key);
    return true;
  });

  const warmupItems: WarmupItem[] = result.warmup.map(w => ({
    name: w.name,
    description: w.description,
    swappable: w.swappable,
  }));

  const cooldownItems: CooldownItem[] = result.cooldown.map(c => ({
    name: c.name,
    description: c.description,
  }));

  const estimatedMin = Math.round((result.estimatedTotalSeconds + estimateCardioSeconds(cardioItems)) / 60);

  __DEV__ && console.log('[WorkoutEngine] generateWorkout complete:', workoutExercises.length, 'exercises,', estimatedMin, 'min');

  // The screens work weights out from your history, so each exercise carries the week's factor.
  if (loadFactor !== 1) workoutExercises.forEach((ex) => { ex.planLoadFactor = loadFactor; });

  return {
    ...(prescription ? { planStamp: planStamp(params) } : {}),
    ...(goalRule && params.goal ? { goal: params.goal } : {}),
    ...(result.focus.length ? { focus: result.focus } : {}),
    warmup: warmupItems,
    workout: workoutExercises,
    cardio: cardioItems,
    cooldown: cooldownItems,
    recovery: result.recovery,
    estimatedDuration: estimatedMin,
    style: params.style || displayStyle,
    split: (params.split ?? '').trim().toLowerCase() === 'auto' && result.resolvedSplit ? result.resolvedSplit
      // A simulation swapped for station practice says so.
      : result.engineStyle === 'hyrox' && / simulation$/i.test(params.split) && !canRaceSimulate(safetyOf(params)) ? 'Station Practice'
      : easyWeek && result.engineStyle === 'hyrox' && /^full simulation$/i.test(params.split) ? 'Half Simulation'
      : params.split,
    metconFormat: result.metconFormat,
    metconTimeCap: result.metconTimeCap,
    metconRounds: result.metconRounds,
  };
}

// ─────────────────────────────────────────────────────────────
// PUBLIC HELPER — used by AI workout path to generate warmup /
// cooldown / recovery via the rule engine instead of AI
// ─────────────────────────────────────────────────────────────

const HIGH_INTENSITY_STYLES = new Set(['CrossFit', 'HIIT', 'Hybrid', 'Hyrox']);
const LOW_INTENSITY_STYLES  = new Set(['Mobility', 'Pilates', 'Low-Impact']);

function normalizeMuscleGroupToEnums(muscleGroup: string): string[] {
  const g = muscleGroup.toLowerCase();
  if (g.includes('quad') || g === 'legs' || g === 'lower body') return ['quads'];
  if (g.includes('hamstring'))                                    return ['hamstrings'];
  if (g.includes('glute') || g.includes('hip flexor'))           return ['glutes', 'hip_flexors'];
  if (g.includes('chest') || g.includes('pec'))                  return ['chest'];
  if (g.includes('lat') || (g.includes('back') && !g.includes('lower'))) return ['lats', 'upper_back'];
  if (g.includes('lower back') || g.includes('erector'))         return ['lower_back'];
  if (g.includes('shoulder') || g.includes('delt'))              return ['front_delt', 'side_delt'];
  if (g.includes('core') || g.includes('abs') || g.includes('oblique')) return ['core'];
  if (g.includes('bicep'))                                        return ['biceps'];
  if (g.includes('tricep'))                                       return ['triceps'];
  if (g.includes('calf') || g.includes('calv'))                  return ['calves'];
  if (g.includes('full body') || g.includes('compound'))         return ['quads', 'chest', 'lats', 'core'];
  return [];
}

export function buildWarmupCooldownRecovery(
  params: GenerateWorkoutParams,
  workoutExercises: WorkoutExercise[],
): { warmup: WarmupItem[]; cooldown: CooldownItem[]; recovery: RecoveryItem[] } {
  const rng = seededRandom(
    getDaySeed() + params.style.length * 31 + params.split.length * 17
  );
  const safety = safetyOf(params);
  const gear = normalizeEquipment(params.availableEquipment);

  const prep = buildPrep(
    sessionMovesOf(workoutExercises),
    { warmUp: params.warmUp, coolDown: params.coolDown },
    params.targetDuration <= SHORT_SESSION_MINUTES,
    rng,
    safety,
    gear,
  );
  const warmup: WarmupItem[] = prep.warmup.map((w) => ({ name: w.name, description: w.description, swappable: w.swappable }));
  const cooldown: CooldownItem[] = prep.cooldown.map((c) => ({ name: c.name, description: c.description }));

  // Style-aware recovery
  const recovery: RecoveryItem[] = [];
  if (params.recovery) {
    const intensity = HIGH_INTENSITY_STYLES.has(params.style) ? 'high'
      : LOW_INTENSITY_STYLES.has(params.style) ? 'low'
      : 'medium';
    const eligible = RECOVERY_ITEMS.filter(r => r.intensity === intensity || r.intensity === 'any');
    const count = 2 + Math.floor(rng() * 2);
    // Deduplicate by name before slicing
    const seen = new Set<string>();
    const deduped = shuffleArray(eligible, rng).filter(r => {
      if (seen.has(r.name)) return false;
      seen.add(r.name);
      return true;
    });
    recovery.push(...deduped.slice(0, count).map(r => ({
      name: r.name,
      description: r.description,
      benefit: r.benefit,
    })));
  }

  return { warmup, cooldown, recovery };
}

// ─── Core Finisher (Engine-Based) ────────────────────────────────────────────
// Replaces the previous AI-based generateCoreFinisher. Selects 4 core exercises
// from the exercise DB synchronously — reliable, instant, equipment-aware.

const CORE_FINISHER_MUSCLES = new Set(['core', 'obliques', 'transverse_abdominis']);
const EXCLUDED_CORE_PATTERNS = new Set(['mobility', 'stretch']);
const PREFERRED_CORE_IDS = new Set([
  'plank', 'hanging_leg_raise', 'russian_twist', 'ab_wheel_rollout',
  'bicycle_crunch', 'mountain_climber', 'dead_bug', 'cable_woodchop',
  'hollow_body_hold', 'toes_to_bar', 'side_plank', 'knees_to_elbow',
  'pallof_press', 'medicine_ball_slam',
]);

export function generateCoreFinisherFromEngine(params: {
  fitnessLevel: string;
  availableEquipment: Record<string, number>;
  specialLifeCase: string;
  specialLifeCaseDetail: string;
}): WorkoutExercise[] {
  const db = getZealExerciseDatabase();
  const seed = getDaySeed();
  const rng = seededRandom(seed);

  // Filter to core-primary exercises, excluding mobility/stretch patterns
  const corePool = db.filter(ex =>
    !isNever(ex.id) &&
    isExerciseSafe(ex, params) &&
    ex.primary_muscles.some(m => CORE_FINISHER_MUSCLES.has(m as string)) &&
    !EXCLUDED_CORE_PATTERNS.has(ex.movement_pattern as string)
  );

  // Filter by available equipment (allow if bodyweight-only OR all required gear is available)
  const gear = normalizeEquipment(params.availableEquipment);
  const equipFiltered = corePool.filter(ex => canDoWith(ex, gear));

  // Exclude advanced exercises for beginners
  const byDifficulty = params.fitnessLevel === 'beginner'
    ? equipFiltered.filter(ex => ex.difficulty_tier !== 'advanced')
    : equipFiltered;

  // Prioritize popular core exercises, then non-Pilates, then Pilates
  const base = byDifficulty.length >= 2 ? byDifficulty : equipFiltered;
  const preferred = base.filter(ex => PREFERRED_CORE_IDS.has(ex.id as string));
  const standard = base.filter(ex => !PREFERRED_CORE_IDS.has(ex.id as string) && ex.movement_pattern !== 'pilates');
  const pilates = base.filter(ex => !PREFERRED_CORE_IDS.has(ex.id as string) && ex.movement_pattern === 'pilates');
  const pool = [...shuffleArray(preferred, rng), ...shuffleArray(standard, rng), ...shuffleArray(pilates, rng)];
  const selected = pool.slice(0, 4);

  const isAdvanced = params.fitnessLevel === 'advanced';
  const isIntermediate = params.fitnessLevel === 'intermediate';
  const sets = params.fitnessLevel === 'beginner' ? 2 : 3;

  return selected.map((ex, i) => {
    // Prefer the authoritative tracking_metric; fall back to the old heuristic
    // (isolation + rep_range_ceiling<=3) only when metadata is missing.
    const tm = (ex as any).tracking_metric?.primary as string | undefined;
    const isTimeBased = tm === 'time_seconds'
      || (!tm && ex.movement_pattern === 'isolation' && ex.rep_range_ceiling <= 3);
    const reps = isTimeBased
      ? (isAdvanced ? '60s' : isIntermediate ? '45s' : '30s')
      : String(
          isAdvanced ? ex.rep_range_ceiling
          : isIntermediate ? Math.round((ex.rep_range_floor + ex.rep_range_ceiling) / 2)
          : ex.rep_range_floor
        );

    const externalGear = ex.equipment_required.filter(e => e !== 'bodyweight');
    const equipDisplay = externalGear.length > 0
      ? (externalGear[0] as string).split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      : 'Bodyweight';

    return {
      id: `core_finisher_${i}_${seed}`,
      name: ex.name,
      sets,
      reps,
      rest: '30s',
      muscleGroup: 'Core',
      equipment: equipDisplay,
      notes: '',
      type: 'Core',
      movementType: ex.movement_pattern as string,
      groupType: null as null,
      groupId: null as null,
      suggestedWeight: externalGear.length > 0 ? '' : 'BW',
      lastSessionWeight: '',
      lastSessionReps: '',
      trackingMetric: tm,
      exerciseRef: {
        movement_pattern: ex.movement_pattern as string,
        equipment_required: ex.equipment_required as string[],
        equipment_optional: (ex as any).equipment_optional as string[] | undefined,
        weight_increment: (ex as any).weight_increment as number | undefined,
      } as any,
    };
  });
}
