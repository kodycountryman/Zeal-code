import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import Chip from '@/components/Chip';
import { GroupedSection, ListRow, OptionRow, FieldRow } from '@/components/drawers/GroupedList';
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
import { generateRunPlanSchedule, runPlanMiles, type GenerateRunPlanInput } from '@/services/planEngine';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import { notice } from '@/services/confirm';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type Step = 1 | 2 | 3 | 4 | 5;

const EXPERIENCE_OPTIONS: { value: ExperienceLevel; label: string; description: string }[] = [
  { value: 'beginner',     label: 'Beginner',     description: 'New to running or returning after a break' },
  { value: 'intermediate', label: 'Intermediate', description: 'Regular runner — 15-25 miles per week' },
  { value: 'advanced',     label: 'Advanced',     description: 'Experienced — 30+ miles per week' },
];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function parseTargetTime(input: string, distanceMiles: number | null): number | null {
  // Accept "H:MM:SS" or "MM:SS" — returns pace in seconds per mile
  if (!input.trim() || !distanceMiles || distanceMiles <= 0) return null;
  const parts = input.split(':').map(p => parseInt(p, 10));
  if (parts.some(p => isNaN(p))) return null;
  let totalSec = 0;
  if (parts.length === 3) totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else if (parts.length === 2) totalSec = parts[0] * 60 + parts[1];
  else return null;
  if (totalSec <= 0) return null;
  return Math.round(totalSec / distanceMiles);
}

function formatPaceDisplay(secPerMile: number | null): string {
  if (!secPerMile) return '';
  const min = Math.floor(secPerMile / 60);
  const sec = secPerMile % 60;
  return `${min}:${String(sec).padStart(2, '0')}/mi`;
}

export default function RunPlanBuilderDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const { hasPro, openPaywall } = useSubscription();

  const [step, setStep] = useState<Step>(1);
  const [selectedGoal, setSelectedGoal] = useState<PlanGoal | null>(null);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel | null>(null);
  const [daysPerWeek, setDaysPerWeek] = useState<number | null>(null);
  const [targetTimeInput, setTargetTimeInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const cfg: RunPlanConfig | null = useMemo(() => {
    if (!selectedGoal) return null;
    return RUN_PLAN_CONFIGS[selectedGoal as keyof typeof RUN_PLAN_CONFIGS] ?? null;
  }, [selectedGoal]);

  // Quoted from the plan itself, so the builder never promises miles the schedule doesn't have.
  const milesByLevel = useMemo(
    () => new Map(cfg ? EXPERIENCE_OPTIONS.map((o) => [o.value, runPlanMiles(cfg, o.value, daysPerWeek ?? cfg.defaultDaysPerWeek)]) : []),
    [cfg, daysPerWeek],
  );
  const planMiles = experienceLevel ? milesByLevel.get(experienceLevel) : undefined;

  const targetPaceSecPerMile = useMemo(() => {
    if (!cfg) return null;
    return parseTargetTime(targetTimeInput, cfg.raceDistanceMiles);
  }, [cfg, targetTimeInput]);

  // ─── Reset on close ────────────────────────────────────────────────────
  const reset = useCallback(() => {
    setStep(1);
    setSelectedGoal(null);
    setExperienceLevel(null);
    setDaysPerWeek(null);
    setTargetTimeInput('');
    setIsSaving(false);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  // ─── Navigation ────────────────────────────────────────────────────────
  const canAdvance = useMemo(() => {
    if (step === 1) return !!selectedGoal;
    if (step === 2) return !!experienceLevel;
    if (step === 3) return !!daysPerWeek;
    if (step === 4) return true; // target time is optional
    return true;
  }, [step, selectedGoal, experienceLevel, daysPerWeek]);

  const handleBack = useCallback(() => {
    if (step === 1) return handleClose();
    setStep((prev) => Math.max(1, prev - 1) as Step);
  }, [step, handleClose]);

  const handleNext = useCallback(() => {
    if (!canAdvance) return;
    if (step === 1 && cfg) {
      // Pre-fill sensible defaults when we move off step 1
      if (!daysPerWeek) setDaysPerWeek(cfg.defaultDaysPerWeek);
    }
    setStep((prev) => Math.min(5, prev + 1) as Step);
  }, [canAdvance, step, cfg, daysPerWeek]);

  // ─── Generate Plan ─────────────────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    if (!selectedGoal || !cfg || !experienceLevel || !daysPerWeek) return;
    setIsSaving(true);
    try {
      const startDate = todayStr();
      const planLength = cfg.defaultWeeks;
      const endDate = addDays(startDate, planLength * 7 - 1);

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
        targetPaceSecPerMile: targetPaceSecPerMile ?? undefined,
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
        endDate,
        createdAt: new Date().toISOString(),
        active: true,
        schedule,
        missedDays: [],
        completedDays: [],
        equipment: {},
        mode: 'run',
        targetPaceSecPerMile: targetPaceSecPerMile ?? undefined,
      };

      ctx.saveActivePlan(plan, schedule);
      handleClose();
    } catch (e) {
      __DEV__ && console.error('[RunPlanBuilderDrawer] Failed to generate plan:', e);
      void notice('Error', 'Failed to create your run plan. Please try again.');
      setIsSaving(false);
    }
  }, [selectedGoal, cfg, experienceLevel, daysPerWeek, targetPaceSecPerMile, ctx, handleClose]);

  // ─── Render ────────────────────────────────────────────────────────────
  const progressWidth = `${(step / 5) * 100}%` as const;
  const check = <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} />;

  const footerButton = (
    <View style={styles.footer}>
      <Button
        label={step === 5 ? 'Start Plan' : 'Continue'}
        onPress={step === 5 ? handleGenerate : handleNext}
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
        <View style={[styles.progressBar, { backgroundColor: colors.border }]} accessibilityLabel={`Step ${step} of 5`}>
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
      {step === 1 && (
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
                }}
              />
            );
          })}
        </GroupedSection>
      )}

      {/* ── Step 2: Experience ── */}
      {step === 2 && (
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

      {/* ── Step 3: Days per week ── */}
      {step === 3 && cfg && (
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

      {/* ── Step 4: Target time (optional) ── */}
      {step === 4 && cfg && (cfg.raceDistanceMiles ? (
        <GroupedSection
          title={`Target ${cfg.shortLabel} time? (Optional)`}
          footer={`Format: ${cfg.raceDistanceMiles >= 13 ? 'hours:minutes:seconds' : 'minutes:seconds'}. We'll calibrate your training paces around this goal. Skip if you don't have one.`}
        >
          <FieldRow
            label="Target time"
            value={targetTimeInput}
            onChangeText={setTargetTimeInput}
            placeholder={cfg.raceDistanceMiles >= 13 ? 'e.g. 1:45:00' : 'e.g. 25:00'}
            keyboardType="numbers-and-punctuation"
          />
          {targetPaceSecPerMile ? (
            <ListRow label="Target pace" value={formatPaceDisplay(targetPaceSecPerMile)} />
          ) : null}
        </GroupedSection>
      ) : (
        <GroupedSection title="Target pace? (Optional)" footer="Leave blank to use defaults based on your experience level.">
          <Text style={[text.subhead, styles.info, { color: colors.textSecondary }]}>
            General running plans rotate easy / tempo / speed / recovery weeks. Pace targets will use defaults calibrated to your experience level.
          </Text>
        </GroupedSection>
      ))}

      {/* ── Step 5: Review ── */}
      {step === 5 && cfg && experienceLevel && daysPerWeek && (
        <>
          <GroupedSection title="Ready to go?">
            <ListRow icon={cfg.icon as AppIconName} label={cfg.label} subtitle={cfg.description} />
          </GroupedSection>
          <GroupedSection title="Your plan at a glance">
            <ListRow label="Length" value={`${cfg.defaultWeeks} weeks`} />
            <ListRow label="Days per week" value={String(daysPerWeek)} />
            <ListRow label="Peak long run" value={`${planMiles?.long ?? cfg.longRunPeakMiles} mi`} />
            <ListRow label="Experience" value={EXPERIENCE_OPTIONS.find(e => e.value === experienceLevel)?.label} />
            <ListRow label="Weekly mileage" value={`${planMiles?.start} → ${planMiles?.peak} mi`} />
            {targetPaceSecPerMile ? (
              <ListRow label="Target pace" value={formatPaceDisplay(targetPaceSecPerMile)} />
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
  info: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
});
