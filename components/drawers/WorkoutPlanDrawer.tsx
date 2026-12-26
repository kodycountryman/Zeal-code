import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TouchableOpacity, ActivityIndicator } from 'react-native';
import * as Haptics from 'expo-haptics';

import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import Pill from '@/components/ui/Pill';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import EquipmentDrawer from '@/components/drawers/EquipmentDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { PRO_GOLD, PRO_STYLES_SET, showProGate } from '@/services/proGate';
import { WORKOUT_STYLE_COLORS, SEMANTIC, withAlpha, BRAND_ORANGE } from '@/theme/color';
import {
  builderPlanMode, generateBuilderSchedule, generate75HardSchedule, scheduleEndDate,
  type BuilderPlanInput, type PlanGenerationInput, type DayPrescription, type GeneratedPlanSchedule,
} from '@/services/planEngine';
import { eventDays, eventPlanFor, raceWindow } from '@/services/eventPlans';
import { NO_TIMES, RaceDateSection, RaceTimesSections, readRaceTimes, timesFromPlan, type RaceTimes } from '@/components/plan/RaceSetup';
import { COMMERCIAL_EQUIPMENT_PRESET, ALL_EQUIPMENT_IDS } from '@/mocks/equipmentData';
import type { GenerateWorkoutParams } from '@/services/workoutEngine';
import {
  PLAN_GOALS,
  PLAN_EVENTS,
  DAYS_PER_WEEK_OPTIONS,
  SESSION_DURATION_OPTIONS,
  PLAN_LENGTHS,
  EXPERIENCE_MODIFIERS,
  PHASE_COLORS,
  PHASE_DISPLAY_NAMES,
  RUN_PLAN_CONFIGS,
  type PlanGoal,
  type PlanLength,
  type PlanPhase,
  type ExperienceLevel,
} from '@/services/planConstants';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import { swatch } from '@/theme/palette';
import { gymSelection } from '@/services/equipment';

interface Props {
  visible: boolean;
  onClose: () => void;
  editPlan?: WorkoutPlan;
  /** Triathlon has its own ready-made plans in the library. */
  onPickTriathlon?: () => void;
}

// ── Local helpers ─────────────────────────────────────────────────────────────

const GOAL_COLORS: Record<string, string> = {
  build_strength:    WORKOUT_STYLE_COLORS.Strength     ?? swatch.violet400,
  build_muscle:      WORKOUT_STYLE_COLORS.Bodybuilding ?? swatch.orange500,
  lose_fat:          WORKOUT_STYLE_COLORS.HIIT         ?? SEMANTIC.danger,
  improve_endurance: WORKOUT_STYLE_COLORS.Cardio       ?? SEMANTIC.success,
  general_fitness:   WORKOUT_STYLE_COLORS.CrossFit     ?? BRAND_ORANGE,
  hybrid_lift_run:   WORKOUT_STYLE_COLORS.Hybrid       ?? SEMANTIC.info,
  event_preparation: WORKOUT_STYLE_COLORS.Hyrox        ?? swatch.cyan500,
  improve_mobility:  WORKOUT_STYLE_COLORS.Mobility     ?? swatch.green300,
};

function getStyleForGoal(goal: string): string {
  switch (goal) {
    case 'build_strength':    return 'Strength';
    case 'build_muscle':      return 'Bodybuilding';
    case 'lose_fat':          return 'HIIT';
    case 'improve_endurance': return 'HIIT';
    case 'general_fitness':   return 'CrossFit';
    case 'hybrid_lift_run':   return 'Hybrid';
    case 'improve_mobility':  return 'Mobility';
    default:                  return 'Strength';
  }
}

const SPLIT_BY_DAYS: Record<number, string[]> = {
  2: ['Full Body', 'Upper / Lower'],
  3: ['Full Body', 'Push / Pull / Legs', 'Upper / Lower / Full'],
  4: ['Upper / Lower', 'Push / Pull / Legs', 'Full Body'],
  5: ['Push / Pull / Legs', 'Upper / Lower / Full'],
  6: ['Push / Pull / Legs', 'Upper / Lower', 'Body Part Split'],
  7: ['Push / Pull / Legs', 'Body Part Split'],
};

const EXP_CONFIG: Record<ExperienceLevel, {
  label: string;
  description: string;
  rpeCap: number;
  note: string;
}> = {
  beginner: {
    label: 'Beginner',
    description: 'Less than 1 year of consistent training',
    rpeCap: EXPERIENCE_MODIFIERS.beginner.intensity_cap_rpe,
    note: 'Moderate volume · Focus on form',
  },
  intermediate: {
    label: 'Intermediate',
    description: '1–3 years of consistent training',
    rpeCap: EXPERIENCE_MODIFIERS.intermediate.intensity_cap_rpe,
    note: 'Progressive overload · Higher intensity',
  },
  advanced: {
    label: 'Advanced',
    description: '3+ years, comfortable with complex lifts',
    rpeCap: EXPERIENCE_MODIFIERS.advanced.intensity_cap_rpe,
    note: 'Max overreach · Full periodization',
  },
};

/** What the plan's days are called for events that set their own. */
const EVENT_SPLIT = { hyrox: 'Hyrox', run: 'Runs and lifting', powerlifting: 'Squat, bench, deadlift', sessions: 'CrossFit' } as const;

type StepId = 'goal' | 'event' | 'date' | 'days' | 'minutes' | 'level' | 'times' | 'equipment' | 'length' | 'review' | 'start75' | 'style75';

function addWeeks(dateStr: string, weeks: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}

function formatDateRange(start: string, end: string): string {
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const sStr = s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const eStr = e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${sStr} — ${eStr}`;
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface PhaseSegment { phase: PlanPhase; weeks: number; startWeek: number; }

/** Read off the plan itself, so tapers and short builds show as they are. */
function getPhaseSegments(weeks: { phase: PlanPhase; week_number: number }[]): PhaseSegment[] {
  const segments: PhaseSegment[] = [];
  for (const w of weeks) {
    const last = segments[segments.length - 1];
    if (last && last.phase === w.phase) {
      last.weeks += 1;
    } else {
      segments.push({ phase: w.phase, weeks: 1, startWeek: w.week_number });
    }
  }
  return segments;
}

// ── Phase Timeline ────────────────────────────────────────────────────────────

const PHASE_DESCRIPTIONS: Record<string, string> = {
  foundation:     'Build baseline strength and practice movement patterns at moderate intensity. Establishes the foundation for progressive overload.',
  accumulation:   'Increase training volume week over week. Higher rep ranges drive hypertrophy and build work capacity.',
  intensification:'Load increases while volume decreases. Heavier weights and lower reps develop max strength and neural efficiency.',
  peak:           'Push toward peak output. Intensity is highest, volume is lowest. Designed to express your full strength.',
  deload:         'Active recovery week. Reduced load lets your body adapt, reduces fatigue, and sets you up for the next block.',
  build:          'More work each week at a steady effort. This is where most of your progress is made.',
  intensify:      'The hardest weeks of the block: heavier or faster, with a little less of it.',
  taper:          'Less work, so you arrive at your event rested and sharp.',
  maintenance:    'Hold your current level of fitness. Lower intensity keeps you moving without adding new stress.',
};

interface TimelineProps { segments: PhaseSegment[]; accentColor: string; }

function PhaseTimeline({ segments, accentColor }: TimelineProps) {
  const { colors } = useZealTheme();
  const [expandedPhase, setExpandedPhase] = useState<string | null>(null);
  const total = segments.reduce((s, seg) => s + seg.weeks, 0);

  // Deduplicate legend: show each unique phase once with total weeks
  const uniquePhases = useMemo(() => {
    const map = new Map<string, { phase: PlanPhase; totalWeeks: number }>();
    for (const seg of segments) {
      const existing = map.get(seg.phase);
      if (existing) {
        existing.totalWeeks += seg.weeks;
      } else {
        map.set(seg.phase, { phase: seg.phase, totalWeeks: seg.weeks });
      }
    }
    return Array.from(map.values());
  }, [segments]);

  const getPhaseColor = (phase: PlanPhase) => PHASE_COLORS[phase] ?? accentColor;

  return (
    <View style={tlStyles.wrap}>
      {/* Bar */}
      <View style={tlStyles.barRow}>
        {segments.map((seg, i) => {
          const segColor = getPhaseColor(seg.phase);
          const pct = (seg.weeks / total) * 100;
          const isExpanded = expandedPhase === seg.phase;
          return (
            <TouchableOpacity
              key={i}
              style={[
                tlStyles.barSegment,
                { width: `${pct}%` as any, backgroundColor: segColor, opacity: seg.phase === 'deload' ? 0.5 : 1 },
              ]}
              onPress={() => setExpandedPhase(isExpanded ? null : seg.phase)}
              activeOpacity={0.75}
            />
          );
        })}
      </View>

      {/* Legend — deduplicated */}
      <View style={tlStyles.labelRow}>
        {uniquePhases.map(({ phase, totalWeeks }) => {
          const phaseColor = getPhaseColor(phase);
          const isExpanded = expandedPhase === phase;
          return (
            <TouchableOpacity
              key={phase}
              style={tlStyles.labelItem}
              onPress={() => setExpandedPhase(isExpanded ? null : phase)}
              activeOpacity={0.7}
            >
              <View style={[tlStyles.dot, { backgroundColor: phaseColor }]} />
              <Text style={[tlStyles.labelText, { color: phaseColor }]} numberOfLines={1}>
                {PHASE_DISPLAY_NAMES[phase]}
              </Text>
              <Text style={[tlStyles.labelWeeks, { color: colors.textSecondary }]}>{totalWeeks}w</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Expanded phase info */}
      {expandedPhase !== null && (() => {
        const desc = PHASE_DESCRIPTIONS[expandedPhase];
        if (!desc) return null;
        const phaseColor = getPhaseColor(expandedPhase as PlanPhase);
        return (
          <View style={[tlStyles.phaseInfo, { backgroundColor: withAlpha(phaseColor, 0.08) }]}>
            <Text style={[tlStyles.phaseInfoName, { color: phaseColor }]}>
              {PHASE_DISPLAY_NAMES[expandedPhase as PlanPhase] ?? expandedPhase}
            </Text>
            <Text style={[tlStyles.phaseInfoDesc, { color: colors.textSecondary }]}>{desc}</Text>
          </View>
        );
      })()}
    </View>
  );
}

const tlStyles = StyleSheet.create({
  wrap: { gap: space[3], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
  barRow: { flexDirection: 'row', height: 10, borderRadius: radius.badge, overflow: 'hidden', gap: space[1] / 2 },
  barSegment: { height: 10 },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  labelItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  dot: { width: 6, height: 6, borderRadius: radius.bar },
  labelText: { ...text.caption, fontWeight: '600' },
  labelWeeks: { ...text.caption },
  phaseInfo: { borderRadius: radius.sub, paddingHorizontal: space[4], paddingVertical: space[3], gap: space[1] },
  phaseInfoName: { ...text.footnote, fontWeight: '700' },
  phaseInfoDesc: { ...text.footnote },
});

// ── Main Component ────────────────────────────────────────────────────────────

// Goals that map to Pro-only styles. Strength remains the free workout-plan path.
const PRO_GOALS = new Set(['build_muscle']);

/** The plan goal closest to the goal they train to. */
const PLAN_GOAL_FOR: Record<string, PlanGoal> = {
  'Build Muscle': 'build_muscle',
  'Get Stronger': 'build_strength',
  'Tone Up': 'build_muscle',
  'Lose Weight': 'lose_fat',
  'Better Conditioning': 'improve_endurance',
  'Improve Flexibility': 'improve_mobility',
  'Sport Performance': 'build_strength',
};

export default function WorkoutPlanDrawer({ visible, onClose, editPlan, onPickTriathlon }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const seventyFiveHard = useSeventyFiveHard();
  const tracking = useWorkoutTracking();

  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState('');
  const [event, setEvent] = useState('');
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [selectedSplit, setSelectedSplit] = useState<string>('');
  const [sessionDuration, setSessionDuration] = useState(60);
  const [experience, setExperience] = useState<ExperienceLevel | ''>('');
  const [planLength, setPlanLength] = useState<PlanLength>(8);
  const [startDate] = useState(getTodayStr());
  const [raceDate, setRaceDate] = useState<string | null>(null);
  const [times, setTimes] = useState<RaceTimes>(NO_TIMES);
  const [preGenProgress, setPreGenProgress] = useState<{ current: number; total: number } | null>(null);
  const [planEquipment, setPlanEquipment] = useState<Record<string, number>>({});
  const [planEquipPresetId, setPlanEquipPresetId] = useState<string>('');
  const [showEquipmentDrawer, setShowEquipmentDrawer] = useState(false);

  // 75 Hard wizard state
  const [is75Hard, setIs75Hard] = useState(false);
  const [hard75PickUpDay, setHard75PickUpDay] = useState(1); // 1 = start fresh
  const [hard75StartFresh, setHard75StartFresh] = useState(true);
  const [hard75Style, setHard75Style] = useState('');

  const isEventGoal = goal === 'event_preparation';
  const eventPlan = isEventGoal ? eventPlanFor([event]) : undefined;
  const runCfg = eventPlan?.isRace && eventPlan.runGoal ? RUN_PLAN_CONFIGS[eventPlan.runGoal] : null;
  const steps: StepId[] = is75Hard ? ['goal', 'start75', 'style75', 'review']
    : isEventGoal ? ['goal', 'event', 'date', 'days', 'minutes', 'level', ...(eventPlan?.kind === 'run' ? ['times' as const] : []), 'equipment', 'review']
      : ['goal', 'days', 'minutes', 'level', 'equipment', 'length', 'review'];
  const totalSteps = steps.length;
  const at = steps[step - 1];
  const goalAccent = is75Hard ? SEMANTIC.warning : goal ? (GOAL_COLORS[goal] ?? accent) : accent;
  const autoStyle = eventPlan?.style ?? (goal ? getStyleForGoal(goal) : 'Strength');
  // Most events set their own sessions, so there is no split to pick.
  const ownSessions = !!eventPlan && !eventPlan.picksSplit;
  const planSplit = eventPlan && ownSessions ? EVENT_SPLIT[eventPlan.kind] : selectedSplit;
  const raceTimes = readRaceTimes(times, runCfg?.raceDistanceMiles ?? null);

  // Clear split selection when days/week changes so user must re-pick
  useEffect(() => {
    setSelectedSplit('');
  }, [daysPerWeek]);

  useEffect(() => {
    if (visible) {
      setPreGenProgress(null);

      if (editPlan) {
        // Edit mode — pre-fill from existing plan and jump to preview
        setIs75Hard(false); setHard75PickUpDay(1); setHard75StartFresh(true); setHard75Style('');
        setGoal(editPlan.goalId ?? '');
        setEvent(editPlan.event?.[0] ?? '');
        setDaysPerWeek(editPlan.daysPerWeek);
        setSessionDuration(editPlan.sessionDuration);
        setExperience((editPlan.experienceLevel as ExperienceLevel) || '');
        setPlanLength(editPlan.planLength as PlanLength);
        setRaceDate(editPlan.raceDate ?? null);
        setTimes(timesFromPlan(editPlan));
        setSelectedSplit(editPlan.trainingSplit ?? '');
        const equip = editPlan.equipment ?? ctx.selectedEquipment;
        setPlanEquipment({ ...equip });
        const count = Object.values(equip).filter(v => v > 0).length;
        if (count === 0) {
          setPlanEquipPresetId('no_equipment');
        } else {
          const matched = ctx.savedGyms.find(g => {
            const gKeys = Object.keys(g.equipment).filter(k => (g.equipment[k] ?? 0) > 0).sort().join(',');
            const eKeys = Object.keys(equip).filter(k => (equip[k] ?? 0) > 0).sort().join(',');
            return gKeys === eKeys;
          });
          setPlanEquipPresetId(matched?.id ?? 'custom');
        }
        // Jump to step 1 so user can change any setting, then advance to preview
        setStep(1);
      } else {
        // New plan — reset everything
        // Starts on their goal, unless that plan needs Pro.
        const start = PLAN_GOAL_FOR[ctx.workoutGoal ?? ''];
        setStep(1); setGoal(start && (hasPro || !PRO_GOALS.has(start)) ? start : ''); setEvent('');
        setDaysPerWeek(4); setSessionDuration(60);
        setExperience(''); setPlanLength(8);
        setRaceDate(null); setTimes(NO_TIMES);
        setSelectedSplit('');
        setIs75Hard(false); setHard75PickUpDay(1); setHard75StartFresh(true); setHard75Style('');
        // Initialize equipment from current settings — detect which preset matches
        const equip = ctx.selectedEquipment;
        setPlanEquipment({ ...equip });
        const count = Object.values(equip).filter(v => v > 0).length;
        if (count === 0) {
          setPlanEquipPresetId('no_equipment');
        } else {
          const matched = ctx.savedGyms.find(g => {
            const gKeys = Object.keys(g.equipment).filter(k => (g.equipment[k] ?? 0) > 0).sort().join(',');
            const eKeys = Object.keys(equip).filter(k => (equip[k] ?? 0) > 0).sort().join(',');
            return gKeys === eKeys;
          });
          setPlanEquipPresetId(matched?.id ?? 'custom');
        }
      }
    }
  }, [visible, editPlan, ctx.selectedEquipment, ctx.savedGyms]);

  const wantedStart = editPlan?.startDate ?? startDate;
  // A race date sets both the length and the first day.
  const race = isEventGoal && raceDate ? raceWindow(wantedStart, raceDate) : null;
  const weeks = race?.weeks ?? planLength;
  const effectiveStartDate = race?.startDate ?? wantedStart;

  const genInput = useMemo<BuilderPlanInput | null>(() => (goal && experience ? {
    goal: goal as PlanGoal,
    style: autoStyle,
    event: isEventGoal && event ? [event] : [],
    daysPerWeek,
    sessionDuration,
    experienceLevel: experience,
    planLength: weeks,
    startDate: effectiveStartDate,
    trainingSplit: planSplit,
    raceDate: race && raceDate ? raceDate : undefined,
    targetPaceSecPerMile: raceTimes.goalPace,
    recentRun: eventPlan?.kind === 'run' ? raceTimes.recentRun : undefined,
  } : null), [goal, experience, autoStyle, isEventGoal, event, daysPerWeek, sessionDuration, weeks, effectiveStartDate, planSplit, raceDate, times]); // eslint-disable-line react-hooks/exhaustive-deps

  // The review reads the real plan, so what it promises is what you get.
  const preview = useMemo<GeneratedPlanSchedule | null>(() => {
    if (at !== 'review' || is75Hard || !genInput) return null;
    try { return generateBuilderSchedule(genInput); } catch { return null; }
  }, [at, is75Hard, genInput]);
  const phaseSegments = useMemo<PhaseSegment[]>(() => (preview ? getPhaseSegments(preview.weeks) : []), [preview]);
  const endDate = preview ? scheduleEndDate(preview) : addWeeks(effectiveStartDate, weeks);
  const runMiles = useMemo(() => {
    if (!preview || eventPlan?.kind !== 'run') return null;
    const byWeek = preview.weeks.map((w) => w.days.filter((d) => d.activity_type === 'run' && d.run_type !== 'race').map((d) => d.target_distance_miles ?? 0));
    return { start: Math.round(byWeek[0].reduce((a, b) => a + b, 0)), peak: Math.round(Math.max(...byWeek.map((w) => w.reduce((a, b) => a + b, 0)))), long: Math.max(...byWeek.flat()) };
  }, [preview, eventPlan?.kind]);

  const canGoNext = (() => {
    switch (at) {
      case 'goal': return is75Hard || !!goal;
      case 'event': return !!event;
      case 'days': return !!planSplit;
      case 'level': return !!experience;
      case 'times': return raceTimes.valid;
      case 'style75': return !!hard75Style && !!selectedSplit;
      case 'review': return false;
      default: return true;
    }
  })();

  const handleNext = useCallback(() => {
    if (!canGoNext) return;
    if (step < totalSteps) setStep(s => s + 1);
  }, [canGoNext, step, totalSteps]);

  const handleBack = useCallback(() => {
    if (step > 1) setStep(s => s - 1);
  }, [step]);

  const handleGenerate = useCallback(async () => {
    // ── 75 Hard generation path ───────────────────────────────────────────
    if (is75Hard) {
      const pickUpDay = hard75StartFresh ? 1 : hard75PickUpDay;
      const genInput: PlanGenerationInput = {
        goal: 'general_fitness' as PlanGoal,
        style: hard75Style,
        event: [],
        daysPerWeek: 7,
        sessionDuration: 45,
        experienceLevel: (ctx.fitnessLevel as ExperienceLevel) || 'intermediate',
        planLength: 12 as PlanLength, // unused by generate75HardSchedule but required by type
        startDate: effectiveStartDate,
        trainingSplit: selectedSplit,
        is75Hard: true,
      };

      const schedule = generate75HardSchedule(genInput);

      const plan: WorkoutPlan = {
        id: `plan_${Date.now()}`,
        name: '75 Hard Challenge',
        goal: '75 Hard',
        goalId: 'general_fitness' as PlanGoal,
        style: hard75Style,
        event: [],
        daysPerWeek: 7,
        sessionDuration: 45,
        trainingSplit: selectedSplit,
        experienceLevel: ctx.fitnessLevel || 'intermediate',
        planLength: 11,
        startDate: effectiveStartDate,
        endDate: addWeeks(effectiveStartDate, 11),
        createdAt: new Date().toISOString(),
        active: true,
        schedule,
        missedDays: [],
        completedDays: [],
        equipment: planEquipment,
        is75Hard: true,
      };
      ctx.saveActivePlan(plan, schedule);

      // Initialize 75 Hard context state
      seventyFiveHard.startChallenge(pickUpDay);

      const genParamsFactory = (d: DayPrescription): GenerateWorkoutParams => ({
        style: d.style,
        split: d.session_type,
        targetDuration: d.target_duration,
        restSlider: ctx.restBetweenSets,
        availableEquipment: planEquipment,
        fitnessLevel: ctx.fitnessLevel || 'intermediate',
        sex: ctx.sex,
        specialLifeCase: ctx.specialLifeCase,
        specialLifeCaseDetail: ctx.specialLifeCaseDetail,
        warmUp: ctx.warmUp,
        coolDown: ctx.coolDown,
        recovery: ctx.recovery,
        addCardio: ctx.addCardio,
        specificMuscles: [],
        planPhase: d.phase,
        volumeModifier: d.volume_modifier,
        bodyweightLbs: ctx.weight,
        exercisePreferences: ctx.exercisePreferences,
        cacheVariantKey: `${plan.id}_${d.date}`,
      });

      setPreGenProgress({ current: 0, total: 1 });
      await ctx.startPlanGeneration(plan, schedule, genParamsFactory);
      setPreGenProgress(null);

      // Load today's pre-generated workout into memory so the workout tab
      // shows it immediately rather than triggering a fresh AI generation.
      await tracking.ensureTodayWorkoutGenerated();

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
      return;
    }

    // ── Normal plan generation path ───────────────────────────────────────
    if (!goal || !experience || !genInput) return;
    const goalOption = PLAN_GOALS.find(g => g.id === goal);
    const goalLabel = goalOption?.label ?? goal;
    const planName = `${weeks}-Week ${eventPlan ? event : goalLabel} Plan`;

    const schedule = generateBuilderSchedule(genInput);

    const plan: WorkoutPlan = {
      id: editPlan?.id ?? `plan_${Date.now()}`,
      name: planName,
      goal: goalLabel,
      goalId: goal as PlanGoal,
      style: autoStyle,
      // Phase 6a: hybrid plans get mode='hybrid' so run.tsx can recognize them
      // and surface today's run prescription. Non-hybrid stays default ('workout').
      mode: builderPlanMode(goal as PlanGoal, genInput.event),
      event: isEventGoal && event ? [event] : [],
      daysPerWeek,
      sessionDuration,
      trainingSplit: planSplit,
      experienceLevel: experience,
      planLength: weeks,
      startDate: effectiveStartDate,
      endDate: scheduleEndDate(schedule) || addWeeks(effectiveStartDate, weeks),
      createdAt: editPlan?.createdAt ?? new Date().toISOString(),
      active: true,
      schedule,
      missedDays: editPlan?.missedDays ?? [],
      completedDays: editPlan?.completedDays ?? [],
      equipment: planEquipment,
      raceDate: genInput.raceDate,
      targetPaceSecPerMile: genInput.targetPaceSecPerMile,
      targetRaceTimeSeconds: raceTimes.goalSeconds,
      recentRun: genInput.recentRun,
    };
    ctx.saveActivePlan(plan, schedule);

    // ── Generate workouts: Week 1 in parallel, rest in background ────────────
    // Plan days use the Add-ons switches in Settings, like any other workout.
    const genParamsFactory = (d: DayPrescription): GenerateWorkoutParams => ({
      style: d.style,
      split: d.session_type,
      targetDuration: d.target_duration,
      restSlider: ctx.restBetweenSets,
      availableEquipment: planEquipment,
      fitnessLevel: experience ?? ctx.fitnessLevel,
      sex: ctx.sex,
      specialLifeCase: ctx.specialLifeCase,
      specialLifeCaseDetail: ctx.specialLifeCaseDetail,
      warmUp: ctx.warmUp,
      coolDown: ctx.coolDown,
      recovery: ctx.recovery,
      addCardio: ctx.addCardio,
      specificMuscles: [],
      planPhase: d.phase,
      volumeModifier: d.volume_modifier,
      bodyweightLbs: ctx.weight,
      exercisePreferences: ctx.exercisePreferences,
      cacheVariantKey: `${plan.id}_${d.date}`,
    });

    setPreGenProgress({ current: 0, total: 1 });
    await ctx.startPlanGeneration(plan, schedule, genParamsFactory);
    setPreGenProgress(null);

    // Load today's pre-generated workout into memory so the workout tab
    // shows it immediately rather than triggering a fresh AI generation.
    await tracking.ensureTodayWorkoutGenerated();

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose();
  }, [goal, event, daysPerWeek, sessionDuration, experience, weeks, genInput, eventPlan, effectiveStartDate, autoStyle, isEventGoal, selectedSplit, planSplit, planEquipment, editPlan, ctx, onClose, is75Hard, hard75Style, hard75StartFresh, hard75PickUpDay, seventyFiveHard, tracking]);

  const goalOption = PLAN_GOALS.find(g => g.id === goal);
  const expConfig = experience ? EXP_CONFIG[experience] : null;
  const isPreviewStep = step === totalSteps;

  const progressWidth = `${(step / totalSteps) * 100}%` as const;

  const check = (color: string) => <PlatformIcon name="check" size={16} color={color} strokeWidth={3} />;

  const chipRow = <T extends number>(values: readonly T[], selected: number, label: (v: T) => string, onPick: (v: T) => void) => (
    <View style={styles.chips}>
      {values.map((v) => (
        <Chip key={v} label={label(v)} variant="selectable" selected={selected === v} onPress={() => onPick(v)} />
      ))}
    </View>
  );

  const splitRows = (sessions: string[]) => sessions.map((session, i) => (
    <OptionRow
      key={session}
      label={session}
      detail={i === 0 ? 'Recommended' : undefined}
      selected={selectedSplit === session}
      onPress={() => setSelectedSplit(session)}
    />
  ));

  const equipmentLabel = planEquipPresetId === 'no_equipment' ? 'Bodyweight only'
    : planEquipPresetId === 'commercial' ? 'Commercial Gym'
    : ctx.savedGyms.find(g => g.id === planEquipPresetId)?.name ?? `${Object.values(planEquipment).filter(v => v > 0).length} items`;

  const lengthRows = (
    <GroupedSection title="Plan length?" footer={`More weeks give you more time to build.\n${formatDateRange(effectiveStartDate, addWeeks(effectiveStartDate, planLength))}`}>
      {(PLAN_LENGTHS as readonly number[]).map(w => (
        <OptionRow key={w} label={`${w} weeks`} selected={planLength === w} onPress={() => setPlanLength(w)} />
      ))}
    </GroupedSection>
  );

  const footerButton = preGenProgress ? undefined : (
    <View style={styles.footer}>
      {!isPreviewStep ? (
        <Button label={step === totalSteps - 1 ? 'Review' : 'Next'} onPress={handleNext} disabled={!canGoNext} size="lg" fullWidth />
      ) : (
        <Button label={is75Hard ? 'Start Challenge' : 'Start Plan'} icon={is75Hard ? 'trophy' : 'sparkles'} onPress={handleGenerate} size="lg" fullWidth />
      )}
    </View>
  );

  return (<>
    <Drawer
      visible={visible}
      onClose={onClose}
      onBack={step > 1 && !preGenProgress ? handleBack : undefined}
      title={editPlan ? 'Edit Plan' : 'Workout Plan'}
      headerExtra={
        <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
          <View style={[styles.progressFill, { width: progressWidth, backgroundColor: goalAccent }]} />
        </View>
      }
      pinnedFooter={footerButton}
      expand
      hasTextInput
      scrollResetKey={step}
      groupedBackground
    >
      {/* ─── Step 1: Goal ─── */}
      {at === 'goal' ? (
        <GroupedSection title="What's your goal?" footer="Choose what you're training toward">
          <ListRow
            label="75 Hard Challenge"
            subtitle="75 days · 2 workouts/day · daily checklist"
            icon="trophy"
            iconColor={is75Hard ? SEMANTIC.warning : colors.textSecondary}
            trailing={!hasPro ? <Pill text="Pro" color={PRO_GOLD} /> : is75Hard ? check(SEMANTIC.warning) : <View />}
            onPress={() => {
              if (!hasPro) { showProGate('75hard', openPaywall); return; }
              setIs75Hard(true); setGoal('');
            }}
          />
          {PLAN_GOALS.map(g => {
            const isSelected = goal === g.id;
            const gColor = GOAL_COLORS[g.id] ?? accent;
            const isLocked = PRO_GOALS.has(g.id) && !hasPro;
            return (
              <ListRow
                key={g.id}
                label={g.label}
                subtitle={g.description}
                icon={g.icon as any}
                iconColor={isSelected ? gColor : colors.textSecondary}
                trailing={isLocked ? <PlatformIcon name="lock" size={14} color={colors.textMuted} /> : isSelected ? check(gColor) : <View />}
                onPress={() => {
                  if (isLocked) { openPaywall({ page: 'plans' }); return; }
                  setGoal(g.id); setIs75Hard(false);
                }}
              />
            );
          })}
        </GroupedSection>
      ) : null}

      {/* ─── 75 Hard: Step 2 — Start Fresh or Pick Up ─── */}
      {at === 'start75' ? (
        <>
          <GroupedSection title="Where are you starting?" footer="Start fresh or pick up where you left off">
            <OptionRow label="Start Fresh (Day 1)" detail="Begin the challenge from the start" selected={hard75StartFresh} onPress={() => { setHard75StartFresh(true); setHard75PickUpDay(1); }} />
            <OptionRow label="Pick Up Where I Am" detail="Resume from a specific day" selected={!hard75StartFresh} onPress={() => setHard75StartFresh(false)} />
          </GroupedSection>
          {!hard75StartFresh ? (
            <GroupedSection title="What day are you on?">
              {chipRow([5, 10, 15, 20, 25, 30, 40, 50, 60], hard75PickUpDay, (d) => `Day ${d}`, setHard75PickUpDay)}
            </GroupedSection>
          ) : null}
        </>
      ) : null}

      {/* ─── 75 Hard: Step 3 — Workout 1 Style + Split ─── */}
      {at === 'style75' ? (
        <>
          <GroupedSection title="Workout 1 style" footer="Your daily AI workout (45 min, indoor)">
            {(['Strength', 'Bodybuilding', 'CrossFit', 'HIIT', 'Hybrid', 'Mobility'] as const).map(s => (
              <OptionRow key={s} label={s} selected={hard75Style === s} onPress={() => setHard75Style(s)} />
            ))}
          </GroupedSection>
          {hard75Style ? (
            <GroupedSection title="Choose your split">{splitRows(SPLIT_BY_DAYS[7] ?? ['Push / Pull / Legs'])}</GroupedSection>
          ) : null}
        </>
      ) : null}

      {/* ─── Event ─── */}
      {at === 'event' ? (
        <GroupedSection title="Which event?" footer={eventPlan?.summary}>
          {PLAN_EVENTS.filter(e => e !== 'No specific event').map(ev => {
            const option = eventPlanFor([ev]);
            if (!option) {
              return onPickTriathlon ? (
                <ListRow key={ev} label={ev} value="Ready-made plans" chevron onPress={onPickTriathlon} testID="event-triathlon" />
              ) : null;
            }
            if (!hasPro && PRO_STYLES_SET.has(option.style)) {
              return <ListRow key={ev} label={ev} trailing={<PlatformIcon name="lock" size={14} color={colors.textMuted} />} onPress={() => openPaywall({ page: 'plans' })} />;
            }
            return (
              <OptionRow key={ev} label={ev} selected={event === ev} onPress={() => { if (ev !== event) setTimes((t) => ({ ...t, goal: '' })); setEvent(ev); setDaysPerWeek(eventDays(option, daysPerWeek)); }} />
            );
          })}
        </GroupedSection>
      ) : null}

      {/* ─── Event date, or how long without one ─── */}
      {at === 'date' ? (
        <>
          <RaceDateSection
            event={event}
            from={wantedStart}
            raceDate={raceDate}
            onChange={setRaceDate}
            suggestedWeeks={runCfg?.defaultWeeks ?? 12}
            goodWeeks={eventPlan?.goodWeeks}
          />
          {!raceDate ? lengthRows : null}
        </>
      ) : null}

      {/* ─── Race times ─── */}
      {at === 'times' ? (
        <RaceTimesSections times={times} onChange={setTimes} raceMiles={runCfg?.raceDistanceMiles ?? null} level={experience || 'intermediate'} />
      ) : null}

      {/* ─── Days Per Week ─── */}
      {at === 'days' ? (
        <>
          <GroupedSection title="Days per week?" footer={ownSessions ? eventPlan?.summary : "We'll build your weekly schedule around this"}>
            {chipRow(eventPlan?.days ?? (DAYS_PER_WEEK_OPTIONS as readonly number[]), daysPerWeek, String, setDaysPerWeek)}
          </GroupedSection>
          {ownSessions ? null : <GroupedSection title="Choose your split">{splitRows(SPLIT_BY_DAYS[daysPerWeek] ?? ['Full Body'])}</GroupedSection>}
        </>
      ) : null}

      {/* ─── Session Duration ─── */}
      {at === 'minutes' ? (
        <GroupedSection title={eventPlan?.kind === 'run' ? 'Lifting session length?' : 'Session length?'} footer="Includes warm-up and cool-down">
          {SESSION_DURATION_OPTIONS.map(d => (
            <OptionRow key={d} label={`${d} min`} selected={sessionDuration === d} onPress={() => setSessionDuration(d)} />
          ))}
        </GroupedSection>
      ) : null}

      {/* ─── Experience Level ─── */}
      {at === 'level' ? (
        <GroupedSection title="Your experience?" footer="Shapes volume, intensity, and block structure">
          {(Object.keys(EXP_CONFIG) as ExperienceLevel[]).map(lvl => {
            const cfg = EXP_CONFIG[lvl];
            return (
              <OptionRow
                key={lvl}
                label={cfg.label}
                detail={`${cfg.description}\nRPE cap ${cfg.rpeCap} · ${cfg.note}`}
                selected={experience === lvl}
                onPress={() => setExperience(lvl)}
              />
            );
          })}
        </GroupedSection>
      ) : null}

      {/* ─── Equipment ─── */}
      {at === 'equipment' ? (
        <GroupedSection title="What do you have access to?" footer="Equipment changes in Settings automatically apply to new workouts">
          {ctx.savedGyms.map(gym => {
            const isSelected = planEquipPresetId === gym.id;
            const itemCount = Object.values(gym.equipment).filter(v => v > 0).length;
            return (
              <ListRow
                key={gym.id}
                label={gym.name}
                subtitle={`${itemCount} items`}
                icon={gym.name.toLowerCase().includes('crossfit') ? 'zap' : 'home'}
                iconColor={isSelected ? goalAccent : colors.textSecondary}
                onPress={() => { setPlanEquipment(gymSelection(gym.equipment)); setPlanEquipPresetId(gym.id); }}
                trailing={
                  <View style={styles.gymTrailing}>
                    {isSelected ? check(goalAccent) : null}
                    <Pressable onPress={() => setShowEquipmentDrawer(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Edit ${gym.name} equipment`}>
                      <PlatformIcon name="settings" size={16} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                }
              />
            );
          })}
          {([
            { id: 'commercial', label: 'Commercial Gym', desc: 'Full gym access', icon: 'dumbbell', preset: COMMERCIAL_EQUIPMENT_PRESET },
            { id: 'no_equipment', label: 'No Equipment', desc: 'Bodyweight only', icon: 'user', preset: Object.fromEntries(ALL_EQUIPMENT_IDS.map((id: string) => [id, 0])) as Record<string, number> }, // explicit zeros = bodyweight only (an empty map means unconfigured)
          ] as { id: string; label: string; desc: string; icon: any; preset: Record<string, number> }[]).map(opt => {
            const isSelected = planEquipPresetId === opt.id;
            return (
              <ListRow
                key={opt.id}
                label={opt.label}
                subtitle={opt.desc}
                icon={opt.icon}
                iconColor={isSelected ? goalAccent : colors.textSecondary}
                trailing={isSelected ? check(goalAccent) : <View />}
                onPress={() => { setPlanEquipment({ ...opt.preset }); setPlanEquipPresetId(opt.id); }}
              />
            );
          })}
        </GroupedSection>
      ) : null}

      {/* ─── Plan Length ─── */}
      {at === 'length' ? lengthRows : null}

      {/* ─── 75 Hard: Step 4 — Confirm & Start ─── */}
      {is75Hard && isPreviewStep && !preGenProgress ? (
        <GroupedSection title="Ready to commit?" footer="Daily: 2 workouts · 1 gal water · 10 pages · strict diet · progress photo">
          <ListRow label="Challenge" value="75 Hard" />
          <ListRow label="Duration" value="75 days (11 weeks)" />
          <ListRow label="Workout 1" value={`${hard75Style} · ${selectedSplit}`} />
          <ListRow label="Workout 2" value="Outdoor (your choice daily)" />
          <ListRow label="Session" value="45 min minimum each" />
          <ListRow label="Starting" value={hard75StartFresh ? 'Day 1 (fresh start)' : `Day ${hard75PickUpDay} (picking up)`} />
        </GroupedSection>
      ) : null}

      {/* ─── Pre-generation loading screen ─── */}
      {preGenProgress ? (
        <View style={styles.preGenView}>
          <ActivityIndicator size="large" color={goalAccent} />
          <Text style={[text.title, { color: colors.text }]}>Generating this week</Text>
          <Text style={[text.subhead, { color: colors.textSecondary }]}>
            {ctx.planGenProgress
              ? `Workout ${ctx.planGenProgress.current + 1} of ${ctx.planGenProgress.total}`
              : 'Starting...'}
          </Text>
          {ctx.planGenProgress ? (
            <View style={[styles.preGenTrack, { backgroundColor: colors.border }]}>
              <View style={[styles.preGenFill, {
                width: `${Math.round((ctx.planGenProgress.current / ctx.planGenProgress.total) * 100)}%` as any,
                backgroundColor: goalAccent,
              }]} />
            </View>
          ) : null}
        </View>
      ) : null}

      {/* ─── Preview / Generate ─── */}
      {!is75Hard && isPreviewStep && !preGenProgress ? (
        <>
          <GroupedSection title="Your plan" footer="Looks good? We'll put it on your calendar.">
            <ListRow label="Goal" value={goalOption?.label ?? ''} />
            {isEventGoal && event ? <ListRow label="Event" value={event} /> : null}
            <ListRow label="Style" value={autoStyle} />
            <ListRow label="Schedule" value={`${daysPerWeek} days a week`} />
            <ListRow label="Training" value={planSplit} />
            <ListRow label={eventPlan?.kind === 'run' ? 'Lifting session' : 'Session'} value={`${sessionDuration} min`} />
            {runMiles ? <ListRow label="Weekly miles" value={`${runMiles.start} to ${runMiles.peak} mi`} /> : null}
            {runMiles ? <ListRow label="Longest run" value={`${runMiles.long} mi`} /> : null}
            {raceTimes.goalSeconds && runCfg ? <ListRow label="Goal time" value={times.goal.trim()} /> : null}
            <ListRow label="Level" value={expConfig?.label ?? ''} />
            <ListRow label="Equipment" value={equipmentLabel} />
            <ListRow label="Dates" value={formatDateRange(preview?.weeks[0].days[0].date ?? effectiveStartDate, endDate)} />
          </GroupedSection>
          {phaseSegments.length > 0 ? (
            <GroupedSection title="Periodization">
              <PhaseTimeline segments={phaseSegments} accentColor={goalAccent} />
            </GroupedSection>
          ) : null}
        </>
      ) : null}
    </Drawer>

    <EquipmentDrawer
      visible={showEquipmentDrawer}
      onClose={() => {
        setShowEquipmentDrawer(false);
        // Re-sync equipment from context after editing
        const equip = ctx.selectedEquipment;
        setPlanEquipment({ ...equip });
        const matched = ctx.savedGyms.find(g => {
          const gKeys = Object.keys(g.equipment).filter(k => (g.equipment[k] ?? 0) > 0).sort().join(',');
          const eKeys = Object.keys(equip).filter(k => (equip[k] ?? 0) > 0).sort().join(',');
          return gKeys === eKeys;
        });
        if (matched) setPlanEquipPresetId(matched.id);
      }}
    />
    </>
  );
}

const styles = StyleSheet.create({
  progressBar: { height: 3, marginHorizontal: drawerNative.gutter, borderRadius: radius.bar },
  progressFill: { height: 3, borderRadius: radius.bar },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
  gymTrailing: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
  preGenView: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
  preGenTrack: { width: '100%', height: 4, borderRadius: radius.bar, overflow: 'hidden' },
  preGenFill: { height: 4, borderRadius: radius.bar },
});
