import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import { GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme, useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate } from '@/services/proGate';
import {
  RUN_PLAN_GOAL_OPTIONS,
  RUN_PLAN_CONFIGS,
  type RunPlanConfig,
  type PlanGoal,
  type ExperienceLevel,
} from '@/services/planConstants';
import { generateRunPlanSchedule, runPlanMiles, scheduleEndDate, type GenerateRunPlanInput } from '@/services/planEngine';
import { EVENT_PLANS, raceWindow } from '@/services/eventPlans';
import { formatPace } from '@/services/runPaces';
import { NO_TIMES, RaceDateSection, RaceTimesSections, readRaceTimes, type RaceTimes } from '@/components/plan/RaceSetup';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { notice } from '@/services/confirm';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type StepId = 'goal' | 'date' | 'level' | 'days' | 'times' | 'review';

const EXPERIENCE_OPTIONS: { value: ExperienceLevel; label: string; description: string }[] = [
  { value: 'beginner',     label: 'Beginner',     description: 'New to running or returning after a break' },
  { value: 'intermediate', label: 'Intermediate', description: 'Regular runner — 15-25 miles per week' },
  { value: 'advanced',     label: 'Advanced',     description: 'Experienced — 30+ miles per week' },
];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const prettyDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export default function RunPlanBuilderDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const { hasPro, openPaywall } = useSubscription();

  const [step, setStep] = useState(1);
  const [selectedGoal, setSelectedGoal] = useState<PlanGoal | null>(null);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel | null>(null);
  const [daysPerWeek, setDaysPerWeek] = useState<number | null>(null);
  const [raceDate, setRaceDate] = useState<string | null>(null);
  const [times, setTimes] = useState<RaceTimes>(NO_TIMES);
  const [isSaving, setIsSaving] = useState(false);

  const cfg: RunPlanConfig | null = useMemo(() => {
    if (!selectedGoal) return null;
    return RUN_PLAN_CONFIGS[selectedGoal as keyof typeof RUN_PLAN_CONFIGS] ?? null;
  }, [selectedGoal]);

  const isRace = !!cfg?.raceDistanceMiles;
  // A general plan has no race day to ask about.
  const steps: StepId[] = ['goal', ...(isRace || !cfg ? ['date' as const] : []), 'level', 'days', 'times', 'review'];
  const at = steps[step - 1];
  const race = cfg && isRace && raceDate ? raceWindow(todayStr(), raceDate) : null;
  const weeks = race?.weeks ?? cfg?.defaultWeeks ?? 8;
  const read = readRaceTimes(times, cfg?.raceDistanceMiles ?? null);

  // Quoted from the plan itself, so the builder never promises miles the schedule doesn't have.
  const milesByLevel = useMemo(
    () => new Map(cfg ? EXPERIENCE_OPTIONS.map((o) => [o.value, runPlanMiles(cfg, o.value, daysPerWeek ?? cfg.defaultDaysPerWeek, weeks)]) : []),
    [cfg, daysPerWeek, weeks],
  );
  const planMiles = experienceLevel ? milesByLevel.get(experienceLevel) : undefined;

  // ─── Reset on close ────────────────────────────────────────────────────
  const reset = useCallback(() => {
    setStep(1);
    setSelectedGoal(null);
    setExperienceLevel(null);
    setDaysPerWeek(null);
    setRaceDate(null);
    setTimes(NO_TIMES);
    setIsSaving(false);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  // ─── Navigation ────────────────────────────────────────────────────────
  const canAdvance = at === 'goal' ? !!selectedGoal
    : at === 'level' ? !!experienceLevel
      : at === 'days' ? !!daysPerWeek
        : at === 'times' ? read.valid
          : true;

  const handleBack = useCallback(() => {
    if (step === 1) return handleClose();
    setStep((prev) => Math.max(1, prev - 1));
  }, [step, handleClose]);

  const handleNext = useCallback(() => {
    if (!canAdvance) return;
    if (step === 1 && cfg) {
      // Pre-fill sensible defaults when we move off step 1
      if (!daysPerWeek) setDaysPerWeek(cfg.defaultDaysPerWeek);
    }
    setStep((prev) => Math.min(steps.length, prev + 1));
  }, [canAdvance, step, steps.length, cfg, daysPerWeek]);

  // ─── Generate Plan ─────────────────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    if (!selectedGoal || !cfg || !experienceLevel || !daysPerWeek) return;
    setIsSaving(true);
    try {
      const startDate = race?.startDate ?? todayStr();
      const planLength = weeks;

      const genInput: GenerateRunPlanInput = {
        goal: selectedGoal,
        style: 'Running',
        event: cfg.event ? [cfg.event] : [],
        daysPerWeek,
        sessionDuration: 60, // run duration computed per-day by the engine
        experienceLevel,
        planLength,
        startDate,
        trainingSplit: 'Running',
        targetPaceSecPerMile: read.goalPace,
        recentRun: read.recentRun,
      };

      const schedule = generateRunPlanSchedule(genInput);

      const planId = `run_plan_${Date.now()}`;
      const plan: WorkoutPlan = {
        id: planId,
        name: cfg.label,
        goal: cfg.label,
        goalId: selectedGoal,
        style: 'Running',
        event: cfg.event ? [cfg.event] : [],
        daysPerWeek,
        sessionDuration: 60,
        trainingSplit: 'Running',
        experienceLevel,
        planLength,
        startDate,
        endDate: scheduleEndDate(schedule),
        raceDate: race && raceDate ? raceDate : undefined,
        targetRaceTimeSeconds: read.goalSeconds,
        createdAt: new Date().toISOString(),
        active: true,
        schedule,
        missedDays: [],
        completedDays: [],
        equipment: {},
        mode: 'run',
        targetPaceSecPerMile: read.goalPace,
        recentRun: read.recentRun,
      };

      ctx.saveActivePlan(plan, schedule);
      handleClose();
    } catch (e) {
      __DEV__ && console.error('[RunPlanBuilderDrawer] Failed to generate plan:', e);
      void notice('Error', 'Failed to create your run plan. Please try again.');
      setIsSaving(false);
    }
  }, [selectedGoal, cfg, experienceLevel, daysPerWeek, weeks, race?.startDate, raceDate, times, ctx, handleClose]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Render ────────────────────────────────────────────────────────────
  const progressWidth = `${(step / steps.length) * 100}%` as const;
  const check = <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} />;

  const footerButton = (
    <View style={styles.footer}>
      <Button
        label={at === 'review' ? 'Start Plan' : 'Continue'}
        onPress={at === 'review' ? handleGenerate : handleNext}
        disabled={!canAdvance || isSaving}
        loading={isSaving}
        size="lg"
        fullWidth
      />
    </View>
  );

  return (
    <Drawer
      visible={visible}
      onClose={handleClose}
      onBack={step > 1 ? handleBack : undefined}
      title="New Run Plan"
      headerExtra={
        <View style={[styles.progressBar, { backgroundColor: colors.border }]} accessibilityLabel={`Step ${step} of ${steps.length}`}>
          <View style={[styles.progressFill, { width: progressWidth, backgroundColor: accent }]} />
        </View>
      }
      pinnedFooter={footerButton}
      expand
      scrollResetKey={step}
      hasTextInput
      groupedBackground
    >
      {/* ── Step 1: Goal ── */}
      {at === 'goal' && (
        <GroupedSection title="What are you training for?" footer="Pick a goal — we'll build a periodized plan around it.">
          {RUN_PLAN_GOAL_OPTIONS.map((opt) => {
            const selected = selectedGoal === opt.id;
            const isLocked = !hasPro && opt.id !== 'run_5k';
            const meta = `${opt.defaultWeeks} weeks · ${opt.defaultDaysPerWeek} days/wk${opt.raceDistanceMiles ? ` · ${opt.raceDistanceMiles} mi race` : ''}`;
            return (
              <ListRow
                key={opt.id}
                icon={opt.icon as AppIconName}
                iconColor={selected ? accent : colors.textSecondary}
                label={opt.label}
                subtitle={`${opt.description}\n${meta}`}
                value={isLocked ? 'Pro' : undefined}
                trailing={selected ? check : undefined}
                onPress={() => {
                  if (isLocked) {
                    showProGate('runPlans', openPaywall);
                    return;
                  }
                  setSelectedGoal(opt.id);
                  setRaceDate(null);
                  setTimes((t) => ({ ...t, goal: '' }));
                }}
              />
            );
          })}
        </GroupedSection>
      )}

      {/* ── Race date ── */}
      {at === 'date' && cfg && (
        <RaceDateSection
          event={cfg.event ?? cfg.shortLabel}
          from={todayStr()}
          raceDate={raceDate}
          onChange={setRaceDate}
          suggestedWeeks={cfg.defaultWeeks}
          goodWeeks={cfg.event ? EVENT_PLANS[cfg.event]?.goodWeeks : undefined}
        />
      )}

      {/* ── Experience ── */}
      {at === 'level' && (
        <GroupedSection title="What's your experience level?" footer="We'll scale your weekly mileage to match.">
          {EXPERIENCE_OPTIONS.map((opt) => (
            <OptionRow
              key={opt.value}
              label={opt.label}
              detail={cfg
                ? `${opt.description}\nStart: ~${milesByLevel.get(opt.value)?.start} mi/wk · Peak: ~${milesByLevel.get(opt.value)?.peak} mi/wk`
                : opt.description}
              selected={experienceLevel === opt.value}
              onPress={() => setExperienceLevel(opt.value)}
            />
          ))}
        </GroupedSection>
      )}

      {/* ── Days per week ── */}
      {at === 'days' && cfg && (
        <GroupedSection
          title="How many days per week can you run?"
          footer={`Recommended: ${cfg.defaultDaysPerWeek} days/week for ${cfg.shortLabel}`}
        >
          <View style={styles.chips}>
            {[3, 4, 5, 6].map((days) => (
              <Chip key={days} label={`${days} days`} variant="selectable" selected={daysPerWeek === days} onPress={() => setDaysPerWeek(days)} />
            ))}
          </View>
        </GroupedSection>
      )}

      {/* ── Times (optional) ── */}
      {at === 'times' && cfg && (
        <RaceTimesSections times={times} onChange={setTimes} raceMiles={cfg.raceDistanceMiles} level={experienceLevel ?? 'intermediate'} />
      )}

      {/* ── Review ── */}
      {at === 'review' && cfg && experienceLevel && daysPerWeek && (
        <>
          <GroupedSection title="Ready to go?">
            <ListRow icon={cfg.icon as AppIconName} label={cfg.label} subtitle={cfg.description} />
          </GroupedSection>
          <GroupedSection title="Your plan at a glance">
            <ListRow label="Length" value={`${weeks} weeks`} />
            {race && raceDate ? <ListRow label="Race day" value={prettyDate(raceDate)} /> : null}
            {race && race.startDate !== todayStr() ? <ListRow label="Starts" value={prettyDate(race.startDate)} /> : null}
            <ListRow label="Days per week" value={String(daysPerWeek)} />
            <ListRow label="Peak long run" value={`${planMiles?.long ?? cfg.longRunPeakMiles} mi`} />
            <ListRow label="Experience" value={EXPERIENCE_OPTIONS.find(e => e.value === experienceLevel)?.label} />
            <ListRow label="Weekly mileage" value={`${planMiles?.start} → ${planMiles?.peak} mi`} />
            {read.goalPace ? (
              <ListRow label="Race pace" value={formatPace(read.goalPace)} />
            ) : null}
          </GroupedSection>
        </>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  progressBar: { height: 3, marginHorizontal: drawerNative.gutter, borderRadius: radius.bar },
  progressFill: { height: 3, borderRadius: radius.bar },
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
});
