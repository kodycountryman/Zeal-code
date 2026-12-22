import { EASY_WEEK_DURATION } from '@/services/planLoad';
import { runWeekMiles, shareRunMiles } from '@/services/runMileage';
import { paceTable, type RecentRun } from '@/services/runPaces';
import { runDay, runLabel, runTypesForWeek, runWeekPlaces } from '@/services/runWorkouts';
import { repTargetsByWeek, type RepTargets } from '@/services/planReps';
import { eventDays, eventPlanFor, eventWeek, meetDay, meetSession, type EventPlan } from '@/services/eventPlans';
import { type PlanGoal, type PlanPhase, type PlanLength, type ExperienceLevel, type PhaseWeek, type WeeklyTemplate, type RunType, type RunPlanConfig, type HybridSlot, eventTaperWeeks, RUN_PLAN_CONFIGS, isRunPlanGoal, buildHybridWeeklyTemplate, HYBRID_STRENGTH_ROTATIONS, getPhaseStructure, EXPERIENCE_MODIFIERS, REST_DAY_SUGGESTIONS, EVENT_SPECIFIC_MODIFICATIONS, VOLUME_GUARDRAILS, MISSED_DAY_RULES } from '@/services/planConstants';


export interface DayPrescription {
  day_of_week: number;
  week_number: number;
  date: string;
  phase: PlanPhase;
  style: string;
  session_type: string;
  target_duration: number;
  /** The plan's normal session length; easy days are listed shorter than this. */
  session_minutes?: number;
  volume_modifier: number;
  intensity_modifier: number;
  is_rest: boolean;
  rest_suggestion: string;
  notes: string;
  is_deload_week: boolean;
  /** The event itself, on the plan's last day: "Marathon". */
  event_milestone?: string;
  /** Custom lifting days: this week's reps for each kind of lift. Missing on plans made before Phase 27 Wave 2. */
  rep_targets?: RepTargets;
  // ── Run-specific fields (populated only for run-mode plans) ────────────
  /** Activity type: 'strength' | 'run' | 'rest' — defaults to 'strength' on existing plans */
  activity_type?: 'strength' | 'run' | 'rest' | 'cross_train';
  /** Run workout classification (easy, tempo, long_run, etc) */
  run_type?: RunType;
  /** Target distance in miles for run prescriptions */
  target_distance_miles?: number;
  /** Target pace range (seconds per mile) for the prescribed effort */
  target_pace_min_sec_per_mile?: number;
  target_pace_max_sec_per_mile?: number;
  /** Short human-readable description: "4 miles easy + 6x strides" */
  run_description?: string;
  // ── Curated plans (services/planLibrary) ──────────────────────────────
  /** Lifting days: the exact exercises to do, in order. Built as-is, not picked by the engine. */
  curated_exercises?: { exerciseId: string; name: string; sets: number; reps: string; rest_seconds: number; note?: string; percent?: number | number[]; load?: number }[];
  /** The exercises are one circuit: a set of each in turn, round after round. */
  curated_circuit?: boolean;
  /** The session's sport: lift, run, swim, bike, walk, brick or mobility. */
  curated_kind?: 'lift' | 'run' | 'swim' | 'bike' | 'walk' | 'brick' | 'mobility';
  /** Effort label: "Easy", "Zone 2", "Tempo". */
  curated_effort?: string;
  /** "4 mi", "1200 yd". */
  curated_distance_label?: string;
  /** Structured interval spec for interval/fartlek/hill workouts */
  intervals?: {
    warmup_minutes?: number;
    cooldown_minutes?: number;
    repeats: {
      work_seconds?: number;
      work_distance_meters?: number;
      recovery_seconds?: number;
      count: number;
      target_pace_sec_per_mile?: number;
      description?: string;
    }[];
  };
}

export interface GeneratedPlanSchedule {
  weeks: WeekSchedule[];
  total_training_days: number;
  total_rest_days: number;
  phases_used: PlanPhase[];
}

export interface WeekSchedule {
  week_number: number;
  phase: PlanPhase;
  phase_week: PhaseWeek;
  days: DayPrescription[];
  is_deload: boolean;
  notes: string;
}

export interface PlanGenerationInput {
  goal: PlanGoal;
  style: string;
  event: string[];
  daysPerWeek: number;
  sessionDuration: number;
  experienceLevel: ExperienceLevel;
  planLength: PlanLength;
  startDate: string;
  trainingSplit?: string;
  is75Hard?: boolean;
}

function addDays(dateStr: string, days: number): string {
  // Use UTC to avoid DST shifts — local midnight can jump to previous day during spring-forward
  const [y, m, d] = dateStr.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + days * 86_400_000;
  const result = new Date(ms);
  return `${result.getUTCFullYear()}-${String(result.getUTCMonth() + 1).padStart(2, '0')}-${String(result.getUTCDate()).padStart(2, '0')}`;
}

function getDayOfWeek(dateStr: string): number {
  const d = new Date(dateStr + 'T00:00:00');
  return d.getDay();
}

function buildWeeklyTemplate(
  daysPerWeek: number,
  style: string,
  goal: PlanGoal,
  trainingSplit?: string,
): WeeklyTemplate[] {
  __DEV__ && console.log('[PlanEngine] Building weekly template: days=', daysPerWeek, 'style=', style, 'split=', trainingSplit);

  const template: WeeklyTemplate[] = [];
  const totalDays = 7;
  const restDays = totalDays - daysPerWeek;

  const trainingDayIndices: number[] = [];
  if (daysPerWeek <= 3 && style === 'Running') {
    // The long run (or the race) is the last day of the week.
    trainingDayIndices.push(...[1, 3, 6].slice(3 - daysPerWeek));
  } else if (daysPerWeek <= 3) {
    const spread = [1, 3, 5];
    for (let i = 0; i < daysPerWeek; i++) {
      trainingDayIndices.push(spread[i]);
    }
  } else if (daysPerWeek === 4 && style === 'Running') {
    // A rest day sits between the last hard run and the long run.
    trainingDayIndices.push(1, 2, 4, 6);
  } else if (daysPerWeek === 4) {
    trainingDayIndices.push(1, 2, 4, 5);
  } else if (daysPerWeek === 5) {
    trainingDayIndices.push(1, 2, 3, 5, 6);
  } else if (daysPerWeek === 6) {
    trainingDayIndices.push(1, 2, 3, 4, 5, 6);
  } else {
    for (let i = 0; i < 7; i++) trainingDayIndices.push(i);
  }

  const trainingSet = new Set(trainingDayIndices);
  let sessionIdx = 0;

  const splitRotation = getSplitRotation(style, daysPerWeek, goal, trainingSplit);

  for (let dayNum = 0; dayNum < 7; dayNum++) {
    if (trainingSet.has(dayNum)) {
      const sessionType = splitRotation[sessionIdx % splitRotation.length];
      template.push({
        day_number: dayNum,
        is_rest: false,
        style,
        session_type: sessionType,
      });
      sessionIdx++;
    } else {
      const suggestion = REST_DAY_SUGGESTIONS[dayNum % REST_DAY_SUGGESTIONS.length];
      template.push({
        day_number: dayNum,
        is_rest: true,
        style: '',
        session_type: '',
        rest_suggestion: suggestion,
      });
    }
  }

  return template;
}

const SPLIT_NAME_TO_ROTATION: Record<string, string[]> = {
  'Full Body':             ['Full Body'],
  'Upper / Lower':         ['Upper', 'Lower'],
  'Push / Pull / Legs':    ['Push', 'Pull', 'Legs'],
  'Upper / Lower / Full':  ['Upper', 'Lower', 'Full Body'],
  'Body Part Split':       ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Full Body'],
};

function getSplitRotation(style: string, daysPerWeek: number, goal: PlanGoal, trainingSplit?: string): string[] {
  // If user explicitly selected a split, expand it to fill daysPerWeek
  if (trainingSplit) {
    const base = SPLIT_NAME_TO_ROTATION[trainingSplit];
    if (base) {
      const rotation: string[] = [];
      for (let i = 0; i < daysPerWeek; i++) {
        rotation.push(base[i % base.length]);
      }
      return rotation;
    }
  }
  // Fallback: hardcoded rotation for styles that don't use user-selected splits
  switch (style) {
    case 'Strength':
    case 'Bodybuilding': {
      if (daysPerWeek <= 2) return ['Full Body', 'Full Body'];
      if (daysPerWeek === 3) return ['Push', 'Pull', 'Legs'];
      if (daysPerWeek === 4) return ['Upper', 'Lower', 'Upper', 'Lower'];
      if (daysPerWeek === 5) return ['Push', 'Pull', 'Legs', 'Upper', 'Lower'];
      if (daysPerWeek === 6) return ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
      return ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Full Body'];
    }
    case 'Hybrid': {
      if (daysPerWeek <= 2) return ['Full Body', 'Full Body'];
      if (daysPerWeek === 3) return ['Push', 'Pull', 'Legs'];
      if (daysPerWeek === 4) return ['Upper', 'Lower', 'Upper', 'Lower'];
      if (daysPerWeek === 5) return ['Push', 'Pull', 'Legs', 'Upper', 'Lower'];
      if (daysPerWeek === 6) return ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs'];
      return ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body', 'Full Body'];
    }
    case 'CrossFit':
      return ['Auto', 'Auto', 'Auto', 'Auto', 'Auto', 'Auto', 'Auto'].slice(0, daysPerWeek);
    case 'Hyrox': {
      // Simulations are placed by date (hyroxSimulations), never part of the weekly rotation.
      if (daysPerWeek <= 2) return ['Compromised Run', 'Station Practice'];
      const week = ['Strength Circuit', 'Compromised Run', 'Station Practice', 'Compromised Run', 'Strength Circuit', 'Compromised Run', 'Station Practice'];
      return week.slice(0, daysPerWeek);
    }
    case 'HIIT': {
      if (daysPerWeek <= 2) return ['Full Body', 'Full Body'];
      if (daysPerWeek === 3) return ['Full Body', 'Upper', 'Lower'];
      return ['Full Body', 'Upper', 'Lower', 'Core Blast', 'Full Body'].slice(0, daysPerWeek);
    }
    case 'Mobility':
      return ['Full-Body Flow', 'Targeted', 'Foam Rolling + Stretch', 'Recovery Day', 'Auto', 'Full-Body Flow', 'Targeted'].slice(0, daysPerWeek);
    case 'Pilates':
      return ['Classical Mat Flow', 'Themed Flow', 'Pilates Circuit', 'Reformer Flow', 'Auto', 'Classical Mat Flow', 'Themed Flow'].slice(0, daysPerWeek);
    case 'Low-Impact': {
      if (daysPerWeek <= 2) return ['Full Body', 'Full Body'];
      if (daysPerWeek === 3) return ['Full Body', 'Upper', 'Lower'];
      if (daysPerWeek === 4) return ['Full Body', 'Upper', 'Lower', 'Push Day'];
      if (daysPerWeek === 5) return ['Full Body', 'Upper', 'Lower', 'Push Day', 'Pull Day'];
      return ['Full Body', 'Upper', 'Lower', 'Push Day', 'Pull Day', 'Seated Circuit'].slice(0, daysPerWeek);
    }
    case 'Running': {
      // Goal-aware: each session maps to a RunType in generateRunPlanSchedule(). The long run
      // comes last, with an easy run or a rest day before it and between hard runs.
      const speed = goal === 'run_marathon' || goal === 'run_half_marathon' ? 'Tempo' : 'Intervals';
      const second = goal === 'run_marathon' ? 'Threshold' : 'Intervals';
      if (daysPerWeek <= 1) return ['Long Run'];
      if (daysPerWeek === 2) return [speed, 'Long Run'];
      if (daysPerWeek === 3) return ['Easy Run', speed, 'Long Run'];
      if (daysPerWeek === 4) {
        return speed === 'Tempo' ? ['Easy Run', 'Tempo', 'Easy Run', 'Long Run'] : ['Intervals', 'Easy Run', 'Tempo', 'Long Run'];
      }
      if (daysPerWeek === 5) {
        if (goal === 'run_marathon') return ['Easy Run', 'Threshold', 'Easy Run', 'Recovery Run', 'Long Run'];
        return ['Intervals', 'Easy Run', 'Tempo', goal === 'run_5k' ? 'Recovery Run' : 'Easy Run', 'Long Run'];
      }
      const six = ['Easy Run', second, 'Easy Run', 'Tempo', 'Recovery Run', 'Long Run'];
      return daysPerWeek === 6 ? six : ['Recovery Run', ...six];
    }
    default:
      return Array(daysPerWeek).fill('Full Body');
  }
}

function applyExperienceModifiers(
  phaseWeeks: PhaseWeek[],
  level: ExperienceLevel,
): PhaseWeek[] {
  const mods = EXPERIENCE_MODIFIERS[level];
  return phaseWeeks.map(pw => ({
    ...pw,
    volume_modifier: Math.min(mods.volume_cap, pw.volume_modifier * mods.progression_rate),
    intensity_rpe: Math.min(mods.intensity_cap_rpe, pw.intensity_rpe),
  }));
}

function applyEventModifications(
  phaseWeeks: PhaseWeek[],
  events: string[],
  planLength: number,
): PhaseWeek[] {
  if (events.length === 0 || events.includes('No specific event')) return phaseWeeks;

  const primaryEvent = events[0];
  const taperWeeks = eventTaperWeeks(primaryEvent, planLength);
  const mods = EVENT_SPECIFIC_MODIFICATIONS[primaryEvent];

  if (taperWeeks > 0) {
    for (let i = phaseWeeks.length - taperWeeks; i < phaseWeeks.length; i++) {
      phaseWeeks[i] = {
        ...phaseWeeks[i],
        phase: 'taper',
        volume_modifier: 0.55 + (phaseWeeks.length - i - 1) * 0.05,
        intensity_modifier: 0.80,
        is_deload: false,
        notes: i === phaseWeeks.length - 1 ? 'Event week: short and easy, so you show up fresh' : 'Less work at the same effort, so the rest pays off',
      };
    }
  }

  return phaseWeeks;
}

function validateSchedule(weeks: WeekSchedule[]): void {
  for (const week of weeks) {
    const trainingDays = week.days.filter(d => !d.is_rest);
    if (trainingDays.length > VOLUME_GUARDRAILS.max_training_days_per_week) {
      __DEV__ && console.warn('[PlanEngine] Week', week.week_number, 'exceeds max training days:', trainingDays.length);
    }

    const restDays = week.days.filter(d => d.is_rest);
    if (restDays.length < VOLUME_GUARDRAILS.min_rest_days_per_week && trainingDays.length < 7) {
      __DEV__ && console.warn('[PlanEngine] Week', week.week_number, 'has fewer than minimum rest days:', restDays.length);
    }
  }
  __DEV__ && console.log('[PlanEngine] Schedule validation complete:', weeks.length, 'weeks');
}

/** A Hyrox race plan has its own sessions, so a lifting split doesn't apply to it. */
export const isHyroxRace = (events: string[] | undefined) => events?.[0] === 'Hyrox Race';

/**
 * Which weeks of a Hyrox race plan end in a simulation. A half race closes each hard block; the
 * last hard week gets the full race (half for beginners, or in a plan too short to build to one).
 * Easy and taper weeks never have one, and beginners start with station practice.
 */
function hyroxSimulations(phaseWeeks: PhaseWeek[], level: ExperienceLevel): Map<number, string> {
  const easy = (pw: PhaseWeek | undefined) => !pw || pw.is_deload || pw.phase === 'deload' || pw.phase === 'taper';
  const blockEnds = phaseWeeks.map((_, i) => i).filter((i) => !easy(phaseWeeks[i]) && easy(phaseWeeks[i + 1]));
  const out = new Map<number, string>();
  blockEnds.forEach((week, n) => {
    const isLast = n === blockEnds.length - 1;
    if (level === 'beginner' && n === 0) return;
    out.set(week, isLast && level !== 'beginner' && phaseWeeks.length >= 8 ? 'Full Simulation' : 'Half Simulation');
  });
  return out;
}
/** About how long each takes, so the day is listed honestly. */
const SIMULATION_MINUTES: Record<string, number> = { 'Half Simulation': 45, 'Full Simulation': 80 };

export function generatePlanSchedule(input: PlanGenerationInput): GeneratedPlanSchedule {
  __DEV__ && console.log('[PlanEngine] === PLAN GENERATION START ===');
  __DEV__ && console.log('[PlanEngine] Goal:', input.goal, 'Style:', input.style, 'Length:', input.planLength, 'weeks');
  __DEV__ && console.log('[PlanEngine] Days/week:', input.daysPerWeek, 'Duration:', input.sessionDuration, 'min');
  __DEV__ && console.log('[PlanEngine] Experience:', input.experienceLevel, 'Events:', input.event);

  let phaseWeeks = getPhaseStructure(input.planLength, input.goal);
  __DEV__ && console.log('[PlanEngine] Step 1: Phase structure loaded,', phaseWeeks.length, 'weeks');

  phaseWeeks = applyEventModifications(phaseWeeks, input.event, input.planLength);
  __DEV__ && console.log('[PlanEngine] Step 2: Event modifications applied');

  const hyroxRace = input.style === 'Hyrox' && isHyroxRace(input.event);
  const trainingSplit = hyroxRace ? undefined : input.trainingSplit;
  const simulations = hyroxRace ? hyroxSimulations(phaseWeeks, input.experienceLevel) : new Map<number, string>();
  const weeklyTemplate = buildWeeklyTemplate(input.daysPerWeek, input.style, input.goal, trainingSplit);
  __DEV__ && console.log('[PlanEngine] Step 3: Weekly template built,', weeklyTemplate.length, 'days/week');

  phaseWeeks = applyExperienceModifiers(phaseWeeks, input.experienceLevel);
  __DEV__ && console.log('[PlanEngine] Step 4: Experience modifiers applied');

  const weeks: WeekSchedule[] = [];
  let totalTraining = 0;
  let totalRest = 0;
  const phasesUsed = new Set<PlanPhase>();

  // The rotation carries on from week to week, so every day gets equal turns. Running weeks are
  // built around their long run, so they repeat as laid out.
  const cycle = input.style === 'Running' || hyroxRace ? null
    : (trainingSplit && SPLIT_NAME_TO_ROTATION[trainingSplit])
      || getSplitRotation(input.style, input.daysPerWeek, input.goal);
  const repTargets = repTargetsByWeek(input.style, input.experienceLevel, phaseWeeks);
  let turn = 0;
  const nextSession = (weekly: string) => (cycle ? cycle[turn++ % cycle.length] : weekly);

  for (let w = 0; w < phaseWeeks.length; w++) {
    const pw = phaseWeeks[w];
    phasesUsed.add(pw.phase);

    const weekStartDate = addDays(input.startDate, w * 7);
    const days: DayPrescription[] = [];

    for (let d = 0; d < 7; d++) {
      const dayDate = addDays(weekStartDate, d);
      const tmpl = weeklyTemplate[d];

      if (tmpl.is_rest || pw.is_deload) {
        const isDeloadTraining = pw.is_deload && !tmpl.is_rest;

        if (isDeloadTraining) {
          days.push({
            day_of_week: d,
            week_number: pw.week_number,
            date: dayDate,
            phase: pw.phase,
            style: input.style,
            session_type: nextSession(tmpl.session_type),
            target_duration: Math.round(input.sessionDuration * EASY_WEEK_DURATION),
            session_minutes: input.sessionDuration,
            volume_modifier: pw.volume_modifier,
            intensity_modifier: pw.intensity_modifier,
            is_rest: false,
            rest_suggestion: '',
            notes: `Deload — ${pw.notes}`,
            is_deload_week: true,
            ...(repTargets[w] ? { rep_targets: repTargets[w] } : {}),
          });
          totalTraining++;
        } else if (tmpl.is_rest) {
          days.push({
            day_of_week: d,
            week_number: pw.week_number,
            date: dayDate,
            phase: pw.phase,
            style: '',
            session_type: '',
            target_duration: 0,
            volume_modifier: 0,
            intensity_modifier: 0,
            is_rest: true,
            rest_suggestion: tmpl.rest_suggestion ?? REST_DAY_SUGGESTIONS[d % REST_DAY_SUGGESTIONS.length],
            notes: 'Rest day',
            is_deload_week: pw.is_deload,
          });
          totalRest++;
        }
      } else {
        days.push({
          day_of_week: d,
          week_number: pw.week_number,
          date: dayDate,
          phase: pw.phase,
          style: input.style,
          session_type: nextSession(tmpl.session_type),
          target_duration: pw.phase === 'taper' ? Math.round(input.sessionDuration * EASY_WEEK_DURATION) : input.sessionDuration,
          session_minutes: input.sessionDuration,
          volume_modifier: pw.volume_modifier,
          intensity_modifier: pw.intensity_modifier,
          is_rest: false,
          rest_suggestion: '',
          notes: pw.notes,
          is_deload_week: false,
          ...(repTargets[w] ? { rep_targets: repTargets[w] } : {}),
        });
        totalTraining++;
      }
    }

    const simulation = simulations.get(w);
    const lastSession = simulation ? [...days].reverse().find((d) => !d.is_rest) : undefined;
    if (simulation && lastSession) {
      lastSession.session_type = simulation;
      lastSession.target_duration = SIMULATION_MINUTES[simulation];
      lastSession.session_minutes = SIMULATION_MINUTES[simulation];
      lastSession.notes = 'Race practice: run and stations in order, at a pace you can hold';
    }

    weeks.push({
      week_number: pw.week_number,
      phase: pw.phase,
      phase_week: pw,
      days,
      is_deload: pw.is_deload,
      notes: pw.notes,
    });
  }

  __DEV__ && console.log('[PlanEngine] Step 5: Schedule generated,', weeks.length, 'weeks');

  validateSchedule(weeks);
  __DEV__ && console.log('[PlanEngine] Step 6: Validation complete');

  __DEV__ && console.log('[PlanEngine] Total training days:', totalTraining, 'rest days:', totalRest);
  __DEV__ && console.log('[PlanEngine] Phases used:', [...phasesUsed].join(', '));
  __DEV__ && console.log('[PlanEngine] === PLAN GENERATION COMPLETE ===');

  return {
    weeks,
    total_training_days: totalTraining,
    total_rest_days: totalRest,
    phases_used: [...phasesUsed],
  };
}

/**
 * 75 Hard — generates an 11-week, 7-day/week schedule with no rest days.
 * Periodization: foundation (wk 1-2) → build (wk 3-5) → intensify (wk 6-8) → peak (wk 9-11)
 * Deload baked into week 4 and week 8 (reduced volume, still training).
 * Duration locked at 45 min per 75 Hard rules.
 */
export function generate75HardSchedule(input: PlanGenerationInput): GeneratedPlanSchedule {
  __DEV__ && console.log('[PlanEngine] === 75 HARD SCHEDULE GENERATION START ===');

  const TOTAL_WEEKS = 11;
  const SESSION_DURATION = 45;

  // Phase assignments by week (1-indexed)
  const phaseByWeek: { phase: PlanPhase; volMod: number; intMod: number; isDeload: boolean; notes: string }[] = [
    { phase: 'foundation', volMod: 0.85, intMod: 0.80, isDeload: false, notes: 'Foundation — build habits, moderate volume' },
    { phase: 'foundation', volMod: 0.90, intMod: 0.85, isDeload: false, notes: 'Foundation — ramp up' },
    { phase: 'build',      volMod: 1.00, intMod: 0.90, isDeload: false, notes: 'Build — increasing volume & intensity' },
    { phase: 'deload',     volMod: 0.60, intMod: 0.70, isDeload: true,  notes: 'Deload — recovery week' },
    { phase: 'build',      volMod: 1.05, intMod: 0.95, isDeload: false, notes: 'Build — pushing volume' },
    { phase: 'intensify',  volMod: 1.10, intMod: 1.00, isDeload: false, notes: 'Intensify — peak training stress' },
    { phase: 'intensify',  volMod: 1.10, intMod: 1.05, isDeload: false, notes: 'Intensify — high intensity' },
    { phase: 'deload',     volMod: 0.60, intMod: 0.70, isDeload: true,  notes: 'Deload — mid-challenge recovery' },
    { phase: 'peak',       volMod: 1.00, intMod: 1.10, isDeload: false, notes: 'Peak — sharpen performance' },
    { phase: 'peak',       volMod: 1.00, intMod: 1.10, isDeload: false, notes: 'Peak — maintain intensity' },
    { phase: 'peak',       volMod: 0.95, intMod: 1.05, isDeload: false, notes: 'Peak — final push' },
  ];

  // Build 7-day split rotation (all training, no rest)
  const splitRotation = getSplitRotation(input.style, 7, input.goal, input.trainingSplit);

  const weeks: WeekSchedule[] = [];
  let totalTraining = 0;
  const phasesUsed = new Set<PlanPhase>();
  let globalDayIdx = 0;

  for (let w = 0; w < TOTAL_WEEKS; w++) {
    const pw = phaseByWeek[w];
    phasesUsed.add(pw.phase);

    const weekStartDate = addDays(input.startDate, w * 7);
    const days: DayPrescription[] = [];

    for (let d = 0; d < 7; d++) {
      // Stop at 75 days total
      if (globalDayIdx >= 75) {
        break;
      }

      const dayDate = addDays(weekStartDate, d);
      const sessionType = splitRotation[globalDayIdx % splitRotation.length];
      const duration = pw.isDeload ? Math.round(SESSION_DURATION * 0.7) : SESSION_DURATION;

      days.push({
        day_of_week: d,
        week_number: w + 1,
        date: dayDate,
        phase: pw.phase,
        style: input.style,
        session_type: sessionType,
        target_duration: pw.isDeload ? Math.round(duration * EASY_WEEK_DURATION) : duration,
        session_minutes: duration,
        volume_modifier: pw.volMod,
        intensity_modifier: pw.intMod,
        is_rest: false,
        rest_suggestion: '',
        notes: pw.notes,
        is_deload_week: pw.isDeload,
      });

      totalTraining++;
      globalDayIdx++;
    }

    if (days.length === 0) break;

    const phaseWeek: PhaseWeek = {
      week_number: w + 1,
      phase: pw.phase,
      volume_level: pw.isDeload ? 'deload' : pw.volMod >= 1.1 ? 'very_high' : pw.volMod >= 1.0 ? 'high' : 'moderate',
      intensity_rpe: pw.isDeload ? 5 : pw.intMod >= 1.05 ? 9 : pw.intMod >= 0.95 ? 8 : 7,
      volume_modifier: pw.volMod,
      intensity_modifier: pw.intMod,
      is_deload: pw.isDeload,
      notes: pw.notes,
    };

    weeks.push({
      week_number: w + 1,
      phase: pw.phase,
      phase_week: phaseWeek,
      days,
      is_deload: pw.isDeload,
      notes: pw.notes,
    });
  }

  __DEV__ && console.log('[PlanEngine] 75 Hard schedule: ', totalTraining, 'training days across', weeks.length, 'weeks');
  __DEV__ && console.log('[PlanEngine] === 75 HARD SCHEDULE GENERATION COMPLETE ===');

  return {
    weeks,
    total_training_days: totalTraining,
    total_rest_days: 0,
    phases_used: [...phasesUsed],
  };
}

// ═══════════════════════════════════════════════════════════════════════
// RUN PLAN GENERATION
// ═══════════════════════════════════════════════════════════════════════

/** Map a session_type label (from getSplitRotation) to its RunType. */
function sessionTypeToRunType(sessionType: string): RunType {
  const s = sessionType.toLowerCase();
  if (s.includes('easy')) return 'easy';
  if (s.includes('recovery')) return 'recovery';
  if (s.includes('tempo')) return 'tempo';
  if (s.includes('threshold')) return 'threshold';
  if (s.includes('interval')) return 'interval';
  if (s.includes('long')) return 'long_run';
  if (s.includes('hill')) return 'hill_repeats';
  if (s.includes('fartlek')) return 'fartlek';
  if (s.includes('progression')) return 'progression';
  if (s.includes('race')) return 'race';
  return 'easy';
}

export interface GenerateRunPlanInput extends PlanGenerationInput {
  /** The pace the goal time needs (seconds per mile). Sets race pace. */
  targetPaceSecPerMile?: number;
  /** A recent run or race. Sets every training pace. */
  recentRun?: RecentRun;
  /** Optional runner-supplied starting weekly mileage override. */
  startingWeeklyMiles?: number;
}

/** What a run plan really adds up to, for the builder to quote: first week, biggest week and longest run, in miles. */
export function runPlanMiles(cfg: RunPlanConfig, experienceLevel: ExperienceLevel, daysPerWeek: number, weeksLong: number = cfg.defaultWeeks): { start: number; peak: number; long: number } {
  const weeks = generateRunPlanSchedule({
    goal: cfg.id, style: 'Running', event: cfg.event ? [cfg.event] : [], daysPerWeek, sessionDuration: 60,
    experienceLevel, planLength: weeksLong, startDate: '2026-01-05', trainingSplit: 'Running',
  }).weeks.map((w) => w.days.filter((d) => d.activity_type === 'run' && d.run_type !== 'race'));
  const totals = weeks.map((runs) => runs.reduce((n, d) => n + (d.target_distance_miles ?? 0), 0));
  const longs = weeks.flat().filter((d) => d.run_type === 'long_run').map((d) => d.target_distance_miles ?? 0);
  return { start: Math.round(totals[0]), peak: Math.round(Math.max(...totals)), long: Math.max(...longs) };
}

/**
 * Generate a run-mode training plan.
 *
 * Wraps `generatePlanSchedule` — leveraging all existing phase / taper /
 * experience / calendar logic — and then post-processes each DayPrescription
 * to fill in the run-specific fields (distance, pace, run_type, description).
 */
export function generateRunPlanSchedule(input: GenerateRunPlanInput): GeneratedPlanSchedule {
  if (!isRunPlanGoal(input.goal)) {
    throw new Error(`[PlanEngine] generateRunPlanSchedule called with non-run goal: ${input.goal}`);
  }
  const cfg = RUN_PLAN_CONFIGS[input.goal as 'run_5k' | 'run_10k' | 'run_half_marathon' | 'run_marathon' | 'run_general'];

  // Force style to 'Running' so getSplitRotation picks our run session mix.
  // Append the race event if this plan targets a race (makes the existing
  // event-taper logic inside generatePlanSchedule kick in automatically).
  const runningInput: PlanGenerationInput = {
    ...input,
    style: 'Running',
    event: input.event.length > 0
      ? input.event
      : cfg.event ? [cfg.event] : [],
  };

  __DEV__ && console.log('[PlanEngine] === RUN PLAN GENERATION START ===');
  __DEV__ && console.log('[PlanEngine] Goal:', cfg.id, cfg.label);

  // Reuse the core generator — it returns a schedule with empty run fields
  const schedule = generatePlanSchedule(runningInput);

  // ─── Post-process: fill in run-specific fields on each DayPrescription ──
  const level = input.experienceLevel;
  const milesByWeek = runWeekMiles({
    phases: schedule.weeks.map((w) => w.phase_week), cfg, level, runDays: input.daysPerWeek, startingWeeklyMiles: input.startingWeeklyMiles,
  });
  const paces = paceTable({ level, raceMiles: cfg.raceDistanceMiles, goalPace: input.targetPaceSecPerMile, recentRun: input.recentRun });
  const places = runWeekPlaces(schedule.weeks.map((w) => w.phase_week), cfg.raceDistanceMiles !== null);

  schedule.weeks.forEach((week, weekIdx) => {
    const place = places[weekIdx];
    const planned = week.days.filter((d) => !d.is_rest).map((d) => sessionTypeToRunType(d.session_type));
    const types = runTypesForWeek(planned, place, cfg);
    const distances = shareRunMiles(types, milesByWeek[weekIdx], cfg.raceDistanceMiles);
    let runIdx = -1;
    for (const day of week.days) {
      if (day.is_rest) {
        day.activity_type = 'rest';
        continue;
      }
      runIdx += 1;
      const type = types[runIdx];
      Object.assign(day, runDay({ type, miles: distances[runIdx], paces, cfg, level, place, hasGoal: !!input.targetPaceSecPerMile }), {
        activity_type: 'run', session_type: runLabel(type),
      });
      if (type === 'race') day.event_milestone = runningInput.event[0];
    }
  });

  __DEV__ && console.log('[PlanEngine] === RUN PLAN GENERATION COMPLETE ===');
  return schedule;
}

// ═══════════════════════════════════════════════════════════════════════
// HYBRID PLAN GENERATION (lift + run)
// ═══════════════════════════════════════════════════════════════════════

export interface GenerateHybridPlanInput extends PlanGenerationInput {
  /** Run goal driving the run side of the hybrid plan. */
  runGoal: Extract<PlanGoal, 'run_5k' | 'run_10k' | 'run_half_marathon' | 'run_marathon' | 'run_general'>;
  /** Strength style — 'Strength' | 'Bodybuilding' | etc. */
  strengthStyle: string;
  /** Strength split — key from HYBRID_STRENGTH_ROTATIONS. */
  strengthSplit: string;
  /** How many strength days per week. */
  strengthDays: number;
  /** How many run days per week. */
  runDays: number;
  /** The pace the goal time needs (sec/mile). Sets race pace. */
  targetPaceSecPerMile?: number;
  /** A recent run or race. Sets every training pace. */
  recentRun?: RecentRun;
  /** Override starting weekly mileage. */
  startingWeeklyMiles?: number;
  /** A week laid out for an event, long run last. Without it the usual hybrid week is used. */
  template?: HybridSlot[];
  /** The run goal's race isn't the event (an obstacle race), so nothing ends in it. */
  withoutRace?: boolean;
}

/**
 * Generate a hybrid training plan combining strength and running.
 *
 * Architecture:
 *   1. Phase structure driven by the RUN goal (race is typically the primary
 *      driver). Event taper, experience modifiers all applied normally.
 *   2. Weekly template from `buildHybridWeeklyTemplate` decides which day-of-
 *      week is strength / run / rest, with smart placement (long run Sunday,
 *      hard run ≥2 days from legs, ≥1 rest/week).
 *   3. For strength slots — generate a DayPrescription with the strength
 *      style + session from the template.
 *   4. For run slots — compute distance + pace using the same helpers as
 *      `generateRunPlanSchedule` so metrics are identical.
 */
export function generateHybridPlanSchedule(input: GenerateHybridPlanInput): GeneratedPlanSchedule {
  if (input.strengthDays + input.runDays > 7) {
    throw new Error('[PlanEngine] strengthDays + runDays cannot exceed 7');
  }
  if (input.strengthDays < 1 || input.runDays < 1) {
    throw new Error('[PlanEngine] Hybrid plan requires at least 1 strength day and 1 run day');
  }

  __DEV__ && console.log('[PlanEngine] === HYBRID PLAN GENERATION START ===');
  __DEV__ && console.log('[PlanEngine] Strength:', input.strengthStyle, input.strengthSplit, `${input.strengthDays}d/wk`);
  __DEV__ && console.log('[PlanEngine] Run:', input.runGoal, `${input.runDays}d/wk`);

  const runCfg: RunPlanConfig = input.withoutRace
    ? { ...RUN_PLAN_CONFIGS[input.runGoal], raceDistanceMiles: null }
    : RUN_PLAN_CONFIGS[input.runGoal];

  // Phase structure driven by run goal (the race drives periodization)
  let phaseWeeks = getPhaseStructure(input.planLength, input.runGoal);
  const eventList = input.event.length > 0 ? input.event : runCfg.event ? [runCfg.event] : [];
  phaseWeeks = applyEventModifications(phaseWeeks, eventList, input.planLength);
  phaseWeeks = applyExperienceModifiers(phaseWeeks, input.experienceLevel);

  // Weekly template — which day-of-week gets which activity
  const template = input.template ?? buildHybridWeeklyTemplate(
    input.strengthDays,
    input.runDays,
    input.strengthSplit,
    input.runGoal,
  );

  // Run pacing / mileage prep
  const milesByWeek = runWeekMiles({
    phases: phaseWeeks, cfg: runCfg, level: input.experienceLevel, runDays: input.runDays, startingWeeklyMiles: input.startingWeeklyMiles,
  });
  const plannedRuns = template.filter((s) => s.activity_type === 'run').map((s): RunType => s.run_type ?? 'easy');

  // With fewer lifting days than the split has sessions, the split carries on into the next week,
  // so every session gets its turn (two days of Push / Pull / Legs would never reach Legs).
  const rotation = HYBRID_STRENGTH_ROTATIONS[input.strengthSplit] ?? ['Full Body'];
  const rotates = input.strengthDays < rotation.length;
  let liftTurn = 0;
  const paces = paceTable({
    level: input.experienceLevel, raceMiles: runCfg.raceDistanceMiles, goalPace: input.targetPaceSecPerMile, recentRun: input.recentRun,
  });
  const places = runWeekPlaces(phaseWeeks, runCfg.raceDistanceMiles !== null);
  const repTargets = repTargetsByWeek(input.strengthStyle, input.experienceLevel, phaseWeeks);

  const weeks: WeekSchedule[] = [];
  let totalTraining = 0;
  let totalRest = 0;
  const phasesUsed = new Set<PlanPhase>();

  for (let w = 0; w < phaseWeeks.length; w++) {
    const pw = phaseWeeks[w];
    phasesUsed.add(pw.phase);
    const weekStartDate = addDays(input.startDate, w * 7);
    const place = places[w];
    const runTypes = runTypesForWeek(plannedRuns, place, runCfg);
    const distances = shareRunMiles(runTypes, milesByWeek[w], runCfg.raceDistanceMiles);
    let runIdx = -1;
    const days: DayPrescription[] = [];

    for (let d = 0; d < 7; d++) {
      const dayDate = addDays(weekStartDate, d);
      const slot = template[d];

      if (slot.activity_type === 'rest') {
        days.push({
          day_of_week: d,
          week_number: pw.week_number,
          date: dayDate,
          phase: pw.phase,
          style: '',
          session_type: '',
          target_duration: 0,
          volume_modifier: 0,
          intensity_modifier: 0,
          is_rest: true,
          rest_suggestion: REST_DAY_SUGGESTIONS[d % REST_DAY_SUGGESTIONS.length],
          notes: 'Rest day',
          is_deload_week: pw.is_deload,
          activity_type: 'rest',
        });
        totalRest++;
        continue;
      }

      if (slot.activity_type === 'strength') {
        const durationMultiplier = place.isRecovery || place.isTaper ? EASY_WEEK_DURATION : 1;
        days.push({
          day_of_week: d,
          week_number: pw.week_number,
          date: dayDate,
          phase: pw.phase,
          style: input.strengthStyle,
          session_type: rotates ? rotation[liftTurn++ % rotation.length] : slot.strength_session ?? 'Full Body',
          target_duration: Math.round(input.sessionDuration * durationMultiplier),
          session_minutes: input.sessionDuration,
          volume_modifier: pw.volume_modifier,
          intensity_modifier: pw.intensity_modifier,
          is_rest: false,
          rest_suggestion: '',
          notes: pw.is_deload ? `Deload — ${pw.notes}` : pw.notes,
          is_deload_week: pw.is_deload,
          activity_type: 'strength',
          ...(repTargets[w] ? { rep_targets: repTargets[w] } : {}),
        });
        totalTraining++;
        continue;
      }

      // Run slot
      runIdx += 1;
      const runType = runTypes[runIdx];
      days.push({
        day_of_week: d,
        week_number: pw.week_number,
        date: dayDate,
        phase: pw.phase,
        style: 'Running',
        session_type: runLabel(runType),
        volume_modifier: pw.volume_modifier,
        intensity_modifier: pw.intensity_modifier,
        is_rest: false,
        rest_suggestion: '',
        notes: pw.is_deload ? 'Deload — all easy effort' : pw.notes,
        is_deload_week: pw.is_deload,
        activity_type: 'run',
        ...(runType === 'race' ? { event_milestone: eventList[0] } : {}),
        ...runDay({
          type: runType, miles: distances[runIdx], paces, cfg: runCfg, level: input.experienceLevel, place, hasGoal: !!input.targetPaceSecPerMile,
        }),
      });
      totalTraining++;
    }

    weeks.push({
      week_number: pw.week_number,
      phase: pw.phase,
      phase_week: pw,
      days,
      is_deload: pw.is_deload,
      notes: pw.notes,
    });
  }

  __DEV__ && console.log('[PlanEngine] Hybrid schedule:', weeks.length, 'weeks,', totalTraining, 'training days,', totalRest, 'rest');
  __DEV__ && console.log('[PlanEngine] === HYBRID PLAN GENERATION COMPLETE ===');

  return {
    weeks,
    total_training_days: totalTraining,
    total_rest_days: totalRest,
    phases_used: [...phasesUsed],
  };
}

export interface BuilderPlanInput extends PlanGenerationInput {
  /** The event's date. The plan's weeks are counted back from it. */
  raceDate?: string;
  /** Running events: the pace the goal time needs (sec/mile). */
  targetPaceSecPerMile?: number;
  recentRun?: RecentRun;
}

/** Plans with runs in them show those days on the Run tab too. */
export function builderPlanMode(goal: PlanGoal, events: string[]): 'hybrid' | undefined {
  return goal === 'hybrid_lift_run' || (goal === 'event_preparation' && eventPlanFor(events)?.kind === 'run') ? 'hybrid' : undefined;
}

const allDays = (schedule: GeneratedPlanSchedule) => schedule.weeks.flatMap((w) => w.days);

function recount(schedule: GeneratedPlanSchedule): GeneratedPlanSchedule {
  const days = allDays(schedule);
  return { ...schedule, total_training_days: days.filter((d) => !d.is_rest).length, total_rest_days: days.filter((d) => d.is_rest).length };
}

const asRest = (day: DayPrescription, suggestion: string): DayPrescription => ({
  day_of_week: day.day_of_week, week_number: day.week_number, date: day.date, phase: day.phase, style: '', session_type: '',
  target_duration: 0, volume_modifier: 0, intensity_modifier: 0, is_rest: true, rest_suggestion: suggestion, notes: 'Rest day',
  is_deload_week: day.is_deload_week, activity_type: 'rest',
});

/** The plan's last day is the event, and nothing heavy or hard comes in the two days before it. */
function finishOnEvent(schedule: GeneratedPlanSchedule, event: string): GeneratedPlanSchedule {
  const last = schedule.weeks[schedule.weeks.length - 1];
  const end = last.days.length - 1;
  last.days = last.days.map((day, i) => {
    if (i === end) return day.event_milestone ? day : { ...asRest(day, `${event} today. Trust your training`), event_milestone: event };
    const shakeout = day.activity_type === 'run' && i < end - 1;
    return i >= end - 2 && !day.is_rest && !shakeout ? asRest(day, 'Rest up for your event') : day;
  });
  return recount(schedule);
}

/** Squat, bench and deadlift days, written lift by lift, ending in the meet. */
function powerliftingSchedule(input: PlanGenerationInput): GeneratedPlanSchedule {
  const schedule = generatePlanSchedule({ ...input, trainingSplit: 'Full Body' });
  const places = runWeekPlaces(schedule.weeks.map((w) => w.phase_week), true);
  schedule.weeks.forEach((week, w) => {
    const place = places[w];
    const kind = place.isRace ? 'meet' : place.isTaper ? 'openers' : place.isRecovery ? 'deload' : 'build';
    let turn = 0;
    week.days = week.days.map((day, i) => {
      const write = (s: ReturnType<typeof meetDay>): DayPrescription => ({
        ...day, is_rest: false, style: 'Strength', session_type: s.title, curated_exercises: s.lifts, target_duration: s.minutes,
        session_minutes: s.minutes, volume_modifier: week.phase_week.volume_modifier, intensity_modifier: week.phase_week.intensity_modifier,
        rest_suggestion: '', notes: week.notes, rep_targets: undefined,
      });
      if (place.isRace && i === week.days.length - 1) return { ...write(meetDay()), event_milestone: input.event[0] };
      if (day.is_rest) return day;
      return write(meetSession({ daysPerWeek: input.daysPerWeek, turn: turn++, week: kind, progress: place.progress, level: input.experienceLevel, minutes: input.sessionDuration }));
    });
  });
  return finishOnEvent(schedule, input.event[0]);
}

function eventSchedule(plan: EventPlan, input: BuilderPlanInput): GeneratedPlanSchedule {
  const daysPerWeek = eventDays(plan, input.daysPerWeek);
  const base = { ...input, daysPerWeek, style: plan.style };
  if (plan.kind === 'powerlifting') return powerliftingSchedule({ ...base, goal: plan.goal });
  let schedule: GeneratedPlanSchedule;
  if (plan.kind === 'run' && plan.runGoal) {
    const strengthDays = plan.otherDays?.[daysPerWeek] ?? 1;
    schedule = generateHybridPlanSchedule({
      ...base, runGoal: plan.runGoal, withoutRace: !plan.isRace, template: eventWeek(plan, daysPerWeek),
      strengthStyle: plan.otherStyle ?? 'Strength', strengthSplit: 'Full Body', strengthDays, runDays: daysPerWeek - strengthDays,
    });
  } else {
    schedule = generatePlanSchedule({ ...base, goal: plan.goal, trainingSplit: plan.picksSplit ? input.trainingSplit : undefined });
  }
  return input.raceDate || plan.isRace ? finishOnEvent(schedule, input.event[0]) : schedule;
}

/** Move the plan up so its first session is on the start date, not a rest day. */
function startOnFirstSession(schedule: GeneratedPlanSchedule, startDate: string): GeneratedPlanSchedule {
  const lead = schedule.weeks[0]?.days.findIndex((d) => !d.is_rest) ?? 0;
  if (lead <= 0) return schedule;
  for (const week of schedule.weeks) {
    week.days = week.days.map((d) => ({ ...d, date: addDays(d.date, -lead) })).filter((d) => d.date >= startDate);
  }
  return recount(schedule);
}

/** The date of the plan's last day. */
export const scheduleEndDate = (schedule: GeneratedPlanSchedule): string => allDays(schedule).at(-1)?.date ?? '';

/**
 * A plan from the plan builder. Event plans train for the event, hybrid plans split the days
 * between lifting and running, and the rest are one style. Creating and editing a plan both come
 * through here. With a race date the plan ends on it; otherwise the first session is on the start date.
 */
export function generateBuilderSchedule(input: BuilderPlanInput): GeneratedPlanSchedule {
  const event = input.goal === 'event_preparation' ? eventPlanFor(input.event) : undefined;
  const startDate = input.raceDate ? addDays(input.raceDate, 1 - input.planLength * 7) : input.startDate;
  const dated = { ...input, startDate };
  let schedule: GeneratedPlanSchedule;
  if (event) {
    schedule = eventSchedule(event, dated);
  } else if (input.goal === 'hybrid_lift_run') {
    const strengthDays = input.daysPerWeek <= 2 ? 1 : Math.max(2, Math.floor(input.daysPerWeek / 2));
    schedule = generateHybridPlanSchedule({
      ...dated,
      runGoal: 'run_general',
      strengthStyle: 'Strength',
      strengthSplit: input.trainingSplit || 'Upper / Lower',
      strengthDays,
      runDays: Math.max(1, input.daysPerWeek - strengthDays),
    });
  } else {
    schedule = generatePlanSchedule(dated);
  }
  return input.raceDate ? schedule : startOnFirstSession(schedule, startDate);
}

export interface MissedDayResult {
  action: 'slide_forward' | 'resume' | 'repeat_week' | 'restart_phase';
  message: string;
}

export function handleMissedDays(
  missedDayCount: number,
  missedConsecutiveDays: number,
): MissedDayResult {
  if (missedConsecutiveDays >= MISSED_DAY_RULES.restart_phase_threshold_days) {
    return {
      action: 'restart_phase',
      message: 'You\'ve missed 2+ weeks. Consider restarting the current phase to rebuild momentum.',
    };
  }
  if (missedConsecutiveDays >= MISSED_DAY_RULES.repeat_week_threshold_days) {
    return {
      action: 'repeat_week',
      message: 'Full week missed. This week will be repeated to maintain your progress.',
    };
  }
  if (missedDayCount >= MISSED_DAY_RULES.resume_threshold) {
    return {
      action: 'resume',
      message: '3+ days missed. Resuming at your next scheduled session — no cramming.',
    };
  }
  return {
    action: 'slide_forward',
    message: 'Missed day will slide forward. Your split order is preserved.',
  };
}

export function getEventMilestones(
  events: string[],
  planLength: number,
  startDate: string,
): { week: number; date: string; label: string }[] {
  if (events.length === 0 || events.includes('No specific event')) return [];

  const milestones: { week: number; date: string; label: string }[] = [];
  const primaryEvent = events[0];

  const halfwayWeek = Math.floor(planLength / 2);
  milestones.push({
    week: halfwayWeek,
    date: addDays(startDate, halfwayWeek * 7),
    label: 'Halfway point',
  });

  const taperStart = planLength - eventTaperWeeks(primaryEvent, planLength);
  if (taperStart > 0 && taperStart < planLength) {
    milestones.push({
      week: taperStart + 1,
      date: addDays(startDate, taperStart * 7),
      label: `Taper begins for ${primaryEvent}`,
    });
  }

  milestones.push({
    week: planLength,
    date: addDays(startDate, planLength * 7 - 1),
    label: `${primaryEvent}`,
  });

  return milestones;
}
