import { isHardWeek } from '@/services/planLoad';
import { usePlanFinish } from '@/components/medals/usePlanFinish';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Image, Modal, Pressable, Dimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import Stat from '@/components/ui/Stat';
import { GroupedSection, ListRow, MenuRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import PlanScheduleDrawer from '@/components/drawers/PlanScheduleDrawer';
import type { DayPrescription } from '@/services/planEngine';

import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useTrain } from '@/context/TrainContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS, BRAND_ORANGE, SEMANTIC, WHITE, white, black, grey } from '@/theme/color';
import { PHASE_DISPLAY_NAMES } from '@/services/planConstants';
import type { WeekSchedule } from '@/services/planEngine';
import { generatePlanSchedule, getEventMilestones, handleMissedDays } from '@/services/planEngine';
import type { PlanPhase } from '@/services/planConstants';
import type { PlanGenerationInput } from '@/services/planEngine';
import type { GenerateWorkoutParams } from '@/services/workoutEngine';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import { isDayFullyComplete } from '@/services/seventyFiveHardTypes';
import { FONT, text, TYPE_SIZE } from '@/theme/type';
import { drawerNative } from '@/theme/drawer';
import { radius, space, radiusStep } from '@/theme/shape';
import { confirm, notice } from '@/services/confirm';
import { swatch } from '@/theme/palette';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const EDITABLE_STYLES = ['Strength', 'Bodybuilding', 'CrossFit', 'HIIT', 'Mobility', 'Pilates', 'Low-Impact'];
const EDITABLE_LEVELS = ['beginner', 'intermediate', 'advanced'];
const EDITABLE_DAYS = [2, 3, 4, 5, 6, 7];
const EDITABLE_DURATIONS = [30, 45, 60, 75, 90];

interface Props {
  visible: boolean;
  onClose: () => void;
  onStartNewPlan: () => void;
  onEditPlan: () => void;
  initialTab?: 0 | 1 | 2;
}

function formatDateShort(dateStr: string): string {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch { return dateStr; }
}

function formatDateFull(dateStr: string): string {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return dateStr; }
}

function getWeeksLeft(endDate: string): number {
  const now = new Date();
  const end = new Date(endDate + 'T00:00:00');
  const diff = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (7 * 24 * 60 * 60 * 1000)));
}

function getCurrentWeek(startDate: string): number {
  const now = new Date();
  const start = new Date(startDate + 'T00:00:00');
  const diff = now.getTime() - start.getTime();
  return Math.max(1, Math.ceil(diff / (7 * 24 * 60 * 60 * 1000)));
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const SFHARD_GREEN = SEMANTIC.success;
const SFHARD_YELLOW = SEMANTIC.warning;
const SFHARD_RED = SEMANTIC.danger;
const SFHARD_GRAY = grey(0.3);
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

export default function ActivePlanDrawer({ visible, onClose, onStartNewPlan, onEditPlan, initialTab }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const router = useRouter();
  const { setMode: setTrainMode } = useTrain();
  const sfHard = useSeventyFiveHard();

  const plan = ctx.activePlan;
  const schedule = ctx.planSchedule;

  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number>(0);
  const [previewDay, setPreviewDay] = useState<DayPrescription | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [fullPlanVisible, setFullPlanVisible] = useState(false);
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);

  // ── Edit mode state ──
  const [isEditMode, setIsEditMode] = useState(false);
  const [editStyle, setEditStyle] = useState<string | null>(null);
  const [editLevel, setEditLevel] = useState<string | null>(null);
  const [editDaysPerWeek, setEditDaysPerWeek] = useState<number | null>(null);
  const [editDuration, setEditDuration] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const hasChanges = useMemo(() => {
    if (!plan) return false;
    return (
      (editStyle !== null && editStyle !== plan.style) ||
      (editLevel !== null && editLevel !== plan.experienceLevel) ||
      (editDaysPerWeek !== null && editDaysPerWeek !== plan.daysPerWeek) ||
      (editDuration !== null && editDuration !== plan.sessionDuration)
    );
  }, [plan, editStyle, editLevel, editDaysPerWeek, editDuration]);

  const enterEditMode = useCallback(() => {
    if (!plan) return;
    setEditStyle(plan.style);
    setEditLevel(plan.experienceLevel);
    setEditDaysPerWeek(plan.daysPerWeek);
    setEditDuration(plan.sessionDuration);
    setIsEditMode(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, [plan]);

  const exitEditMode = useCallback(() => {
    setIsEditMode(false);
    setEditStyle(null);
    setEditLevel(null);
    setEditDaysPerWeek(null);
    setEditDuration(null);
  }, []);

  const handleSaveEdits = useCallback(async () => {
    if (!plan || !schedule || !hasChanges) return;
    setIsSaving(true);
    try {
      const updatedStyle = editStyle ?? plan.style;
      const updatedLevel = editLevel ?? plan.experienceLevel;
      const updatedDays = editDaysPerWeek ?? plan.daysPerWeek;
      const updatedDuration = editDuration ?? plan.sessionDuration;

      const genInput: PlanGenerationInput = {
        goal: plan.goalId as any,
        style: updatedStyle,
        event: plan.event ?? [],
        daysPerWeek: updatedDays,
        sessionDuration: updatedDuration,
        experienceLevel: updatedLevel as any,
        planLength: plan.planLength as any,
        startDate: plan.startDate,
        trainingSplit: plan.trainingSplit,
        is75Hard: plan.is75Hard,
      };

      const newSchedule = generatePlanSchedule(genInput);

      // Clear only future cached workouts
      const todayStr = getTodayStr();
      const allKeys = await AsyncStorage.getAllKeys();
      const prefix = `@zeal_plan_day_workout_${plan.id}_`;
      const futureKeys = allKeys.filter(k => k.startsWith(prefix) && k.slice(prefix.length) >= todayStr);
      if (futureKeys.length > 0) await AsyncStorage.multiRemove(futureKeys);

      const updatedPlan = {
        ...plan,
        style: updatedStyle,
        experienceLevel: updatedLevel,
        daysPerWeek: updatedDays,
        sessionDuration: updatedDuration,
        name: plan.name,
      };

      const genParamsFactory = (d: DayPrescription): GenerateWorkoutParams => ({
        style: d.style,
        split: d.session_type,
        targetDuration: d.target_duration,
        restSlider: ctx.restBetweenSets,
        availableEquipment: updatedPlan.equipment ?? {},
        fitnessLevel: updatedLevel as any,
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
        cacheVariantKey: `${updatedPlan.id}_${d.date}`,
      });

      ctx.saveActivePlan(updatedPlan, newSchedule);
      await ctx.startPlanGeneration(updatedPlan, newSchedule, genParamsFactory);
      await tracking.ensureTodayWorkoutGenerated();

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      exitEditMode();
    } catch (e) {
      void notice('Error', 'Failed to save changes. Please try again.');
      __DEV__ && console.error('[ActivePlanDrawer] Save edits error:', e);
    } finally {
      setIsSaving(false);
    }
  }, [plan, schedule, hasChanges, editStyle, editLevel, editDaysPerWeek, editDuration, ctx, tracking, exitEditMode]);

  // ── Tab state (Upcoming / Details / Progress) ──
  const [activeTab, setActiveTab] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (visible) {
      if (initialTab !== undefined) setActiveTab(initialTab);
      if (plan && schedule) {
        const cw = getCurrentWeek(plan.startDate);
        setSelectedWeekIdx(Math.max(0, Math.min(cw - 1, schedule.weeks.length - 1)));
      }
    } else {
      // Reset edit mode when drawer closes
      if (isEditMode) exitEditMode();
    }
  }, [visible, plan, schedule]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePausePlan = useCallback(() => {
    if (!plan) return;
    const today = getTodayStr();
    ctx.saveActivePlan({ ...plan, pausedAt: today }, schedule ?? null);
  }, [ctx, plan, schedule]);

  const handleResumePlan = useCallback(() => {
    if (!plan) return;
    const { pausedAt: _, ...rest } = plan;
    ctx.saveActivePlan({ ...rest }, schedule ?? null);
  }, [ctx, plan, schedule]);

  const handleCancelPlan = useCallback(() => {
    void confirm({
      title: 'Cancel Plan',
      message: 'Are you sure you want to cancel your current workout plan? This cannot be undone.',
      cancelLabel: 'Keep Plan',
      confirmLabel: 'Cancel Plan',
      destructive: true,
    }).then((yes) => {
      if (!yes) return;
      onClose();
      setTimeout(() => {
        ctx.saveActivePlan(null, null);
        if (plan?.is75Hard) sfHard.endChallenge();
      }, 400);
    });
  }, [ctx, onClose]);

  const finishPlan = usePlanFinish();
  const handleFinishPlan = useCallback(() => {
    if (!plan) return;
    finishPlan(plan, onClose);
  }, [plan, finishPlan, onClose]);

  const handleStartNew = useCallback(() => {
    onClose();
    setTimeout(() => onStartNewPlan(), 350);
  }, [onClose, onStartNewPlan]);

  const handlePrevWeek = useCallback(() => {
    setSelectedWeekIdx(prev => Math.max(0, prev - 1));
  }, []);

  const handleNextWeek = useCallback(() => {
    if (!schedule) return;
    setSelectedWeekIdx(prev => Math.min(schedule.weeks.length - 1, prev + 1));
  }, [schedule]);

  const selectedWeek: WeekSchedule | null = useMemo(() => {
    if (!schedule || selectedWeekIdx >= schedule.weeks.length) return null;
    return schedule.weeks[selectedWeekIdx];
  }, [schedule, selectedWeekIdx]);

  const milestones = useMemo(() => {
    if (!plan) return [];
    return getEventMilestones(plan.event, plan.planLength, plan.startDate);
  }, [plan]);

  const currentWeekMilestone = useMemo(() => {
    if (!selectedWeek || milestones.length === 0) return null;
    return milestones.find(m => m.week === selectedWeek.week_number) ?? null;
  }, [selectedWeek, milestones]);

  // Today's prescription from plan schedule
  const todayPrescription = useMemo(() => {
    return ctx.getTodayPrescription();
  }, [ctx, visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Missed day recovery recommendation
  const missedRecovery = useMemo(() => {
    if (!plan?.missedDays?.length) return null;
    const total = plan.missedDays.length;
    // Count consecutive days missed backwards from yesterday
    const today = getTodayStr();
    let consecutive = 0;
    for (let i = 1; i <= total; i++) {
      const d = new Date(today + 'T00:00:00');
      d.setDate(d.getDate() - i);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (plan.missedDays.includes(ds)) {
        consecutive++;
      } else {
        break;
      }
    }
    return handleMissedDays(total, consecutive);
  }, [plan?.missedDays]);

  // ── 75 Hard progress data (only used when plan.is75Hard) ──
  const [selectedPhoto, setSelectedPhoto] = useState<{ uri: string; date: string } | null>(null);

  const sfStats = useMemo(() => {
    if (!plan?.is75Hard) return null;
    return sfHard.getAdherenceStats();
  }, [plan?.is75Hard, sfHard.getAdherenceStats, sfHard.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const sfAdherenceBars = useMemo(() => {
    if (!sfStats) return [];
    return [
      { label: 'Workout 1', icon: 'dumbbell', count: sfStats.workout1, total: sfStats.total, color: BRAND_ORANGE },
      { label: 'Workout 2', icon: 'sun', count: sfStats.workout2, total: sfStats.total, color: swatch.cyan500 },
      { label: 'Water', icon: 'droplets', count: sfStats.water, total: sfStats.total, color: swatch.blue400 },
      { label: 'Reading', icon: 'book-open', count: sfStats.reading, total: sfStats.total, color: swatch.violet400 },
      { label: 'Diet', icon: 'utensils', count: sfStats.diet, total: sfStats.total, color: SEMANTIC.success },
      { label: 'Photos', icon: 'camera', count: sfStats.photo, total: sfStats.total, color: swatch.pink500 },
    ];
  }, [sfStats]);

  const sfHeatmapCells = useMemo(() => {
    if (!sfHard.state || !plan?.is75Hard) return [];
    const cells: { day: number; color: string }[] = [];
    const start = new Date(sfHard.state.startDate + 'T00:00:00');
    for (let i = 0; i < 75; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      if (dateStr > todayStr) {
        cells.push({ day: i + 1, color: SFHARD_GRAY });
      } else {
        const dayData = sfHard.state.days[dateStr];
        if (!dayData) {
          cells.push({ day: i + 1, color: dateStr < todayStr ? SFHARD_RED : SFHARD_GRAY });
        } else if (isDayFullyComplete(dayData)) {
          cells.push({ day: i + 1, color: SFHARD_GREEN });
        } else {
          const checked = [dayData.workout1Complete, dayData.workout2Complete, dayData.waterComplete, dayData.readingComplete, dayData.dietComplete, dayData.photoComplete].filter(Boolean).length;
          cells.push({ day: i + 1, color: checked > 0 ? SFHARD_YELLOW : SFHARD_RED });
        }
      }
    }
    return cells;
  }, [sfHard.state, plan?.is75Hard]);

  const sfPhotoTimeline = useMemo(() => {
    if (!sfHard.state || !plan?.is75Hard) return [];
    return Object.values(sfHard.state.days)
      .filter(d => d.photoUri)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [sfHard.state, plan?.is75Hard]);

  const handleSfEndChallenge = useCallback(() => {
    void confirm({ title: 'End 75 Hard?', message: 'This will clear all progress. This cannot be undone.', confirmLabel: 'End Challenge', destructive: true }).then((yes) => {
      if (yes) { sfHard.endChallenge(); onClose(); }
    });
  }, [sfHard, onClose]);

  const handleSfReset = useCallback(() => {
    void confirm({ title: 'Reset to Day 1?', message: "Your progress will be cleared and you'll start fresh. Reset history will be preserved.", confirmLabel: 'Reset', destructive: true }).then((yes) => {
      if (yes) sfHard.resetChallenge();
    });
  }, [sfHard]);

  if (!plan) return null;

  const today = getTodayStr();
  const styleColor = WORKOUT_STYLE_COLORS[plan.style] ?? accent;
  const currentWeek = getCurrentWeek(plan.startDate);
  const weeksLeft = getWeeksLeft(plan.endDate);
  const isPlanComplete = plan.endDate < today;
  const isPlanPaused = !!plan.pausedAt;

  // Adherence stats
  const totalTrainingDays = schedule
    ? schedule.weeks.reduce((sum, w) => sum + w.days.filter(d => !d.is_rest).length, 0)
    : plan.daysPerWeek * plan.planLength;
  const completedCount = plan.completedDays?.length ?? 0;
  const completedPct = totalTrainingDays > 0
    ? Math.min(100, Math.round((completedCount / totalTrainingDays) * 100))
    : 0;
  // Time-elapsed progress: always reflects how far through the plan calendar we are
  const planTotalCalendarDays = plan.is75Hard ? 75 : plan.planLength * 7;
  const elapsedCalendarDays = Math.max(0, Math.min(
    planTotalCalendarDays,
    Math.floor((new Date().getTime() - new Date(plan.startDate + 'T00:00:00').getTime()) / (24 * 60 * 60 * 1000)) + 1,
  ));
  const elapsedPct = Math.round((elapsedCalendarDays / planTotalCalendarDays) * 100);
  // Show whichever is higher: workouts done or time elapsed
  const progressPct = Math.max(completedPct, elapsedPct);
  // Rate = completed / training days elapsed so far (days up to and including today)
  const daysElapsedTraining = schedule
    ? schedule.weeks.reduce((sum, w) => sum + w.days.filter(d => !d.is_rest && d.date <= today).length, 0)
    : 0;
  const adherencePct = daysElapsedTraining > 0 ? Math.round((completedCount / daysElapsedTraining) * 100) : 0;

  const capitalize = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

  const editRow = <T extends string | number>(label: string, options: readonly T[], value: T, show: (v: T) => string, onPick: (v: T) => void) => (
    isEditMode ? (
      <MenuRow
        label={label}
        options={options.map((o) => ({ title: show(o) }))}
        selectedIndex={options.indexOf(value)}
        onSelect={(i) => onPick(options[i])}
      />
    ) : <ListRow label={label} value={show(value)} />
  );

  const statRow = (stats: { value: string; label: string; color?: string }[]) => (
    <View style={styles.statRow}>
      {stats.map((stat) => <Stat key={stat.label} value={stat.value} label={stat.label} color={stat.color} />)}
    </View>
  );

  const bar = (pct: number, color: string) => (
    <View style={[styles.track, { backgroundColor: colors.border }]}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );

  const isRunToday = todayPrescription?.activity_type === 'run';
  const equipmentCount = plan.equipment ? Object.values(plan.equipment).filter(v => v > 0).length : 0;

  return (
    <>
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Active Plan"
      onDone={isEditMode && activeTab === 1 ? handleSaveEdits : undefined}
      doneDisabled={!hasChanges || isSaving}
      doneTestID="plan-edit-save"
      headerExtra={
        <InsightsSegments
          items={[
            { key: '0', label: 'Upcoming' },
            { key: '1', label: 'Details' },
            ...(plan.is75Hard ? [{ key: '2', label: 'Progress' }] : []),
          ]}
          value={String(activeTab)}
          onChange={(key) => setActiveTab(Number(key) as 0 | 1 | 2)}
          testIDPrefix="plan-tab"
        />
      }
      expand
      scrollResetKey={activeTab}
      groupedBackground
    >
      {/* ═══ UPCOMING TAB ═══ */}
      {activeTab === 0 ? (<>
        {isPlanComplete ? (
          <GroupedSection title="Plan Complete" footer={`${formatDateShort(plan.startDate)} → ${formatDateShort(plan.endDate)}`}>
            <ListRow label={plan.name} icon="trophy" iconColor={SEMANTIC.success} />
            {statRow([
              { value: String(completedCount), label: 'days done', color: SEMANTIC.success },
              { value: `${adherencePct}%`, label: 'adherence', color: SEMANTIC.success },
              { value: String(plan.planLength), label: 'weeks', color: SEMANTIC.success },
            ])}
          </GroupedSection>
        ) : (
          <GroupedSection title={plan.name}>
            <View style={styles.block}>
              <View style={styles.between}>
                <Text style={[text.body, { color: colors.text }]}>Week {currentWeek} of {plan.planLength}</Text>
                <Text style={[text.footnote, { color: colors.textSecondary }]}>{weeksLeft}w left</Text>
              </View>
              {bar(progressPct, styleColor)}
              <Text style={[text.footnote, { color: colors.textSecondary }]}>{progressPct}% complete</Text>
            </View>
            {isPlanPaused ? (
              <ListRow
                label="Plan Paused"
                subtitle={`Paused ${plan.pausedAt ? `on ${formatDateShort(plan.pausedAt)}` : ''}. Resume it from the Details tab.`}
                icon="pause"
                iconColor={SEMANTIC.info}
              />
            ) : null}
            {missedRecovery && !recoveryDismissed ? (
              <ListRow
                label={plan.missedDays!.length === 1 ? '1 missed day' : `${plan.missedDays!.length} missed days`}
                subtitle={missedRecovery.message}
                icon="alert-triangle"
                iconColor={SEMANTIC.warning}
                trailing={
                  <Pressable onPress={() => setRecoveryDismissed(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss">
                    <PlatformIcon name="x" size={14} color={colors.textSecondary} />
                  </Pressable>
                }
              />
            ) : null}
          </GroupedSection>
        )}

        {!isPlanComplete && todayPrescription ? (
          <GroupedSection title="Today">
            {todayPrescription.is_rest ? (
              <ListRow label="Recovery Day" subtitle={todayPrescription.rest_suggestion || undefined} icon="moon" iconColor={colors.textSecondary} />
            ) : (
              <ListRow
                label={isRunToday
                  ? (todayPrescription.run_description ?? todayPrescription.session_type ?? 'Run')
                  : (todayPrescription.session_type || todayPrescription.style)}
                subtitle={`${todayPrescription.target_duration} min · ${PHASE_DISPLAY_NAMES[todayPrescription.phase as PlanPhase] ?? todayPrescription.phase}`}
                icon={isRunToday ? 'figure-run' : 'dumbbell'}
                iconColor={isRunToday ? SEMANTIC.info : styleColor}
                chevron
                onPress={() => { setPreviewDay(todayPrescription); setPreviewVisible(true); }}
              />
            )}
          </GroupedSection>
        ) : null}

        {!isPlanComplete && todayPrescription && !todayPrescription.is_rest ? (
          <View style={styles.cta}>
            <Button
              label={isRunToday ? "Start Today's Run" : "Start Today's Workout"}
              onPress={() => {
                if (!isRunToday) tracking.ensureTodayWorkoutGenerated();
                onClose();
                setTrainMode(isRunToday ? 'run' : 'workout');
                setTimeout(() => router.navigate('/train' as any), 350);
              }}
              size="lg"
              fullWidth
            />
          </View>
        ) : null}

        {selectedWeek ? (
          <GroupedSection title="This week" footer={selectedWeek.notes || undefined}>
            {selectedWeek.days.map((day, dIdx) => {
              const isToday = day.date === today;
              const isMissed = !day.is_rest && plan.missedDays?.includes(day.date);
              const isCompleted = !day.is_rest && plan.completedDays?.includes(day.date);
              const isRun = day.activity_type === 'run';
              const weekday = DAY_LABELS[new Date(day.date + 'T00:00:00').getDay()] ?? `D${dIdx + 1}`;
              const details = [
                `${weekday}, ${formatDateShort(day.date)}`,
                isToday ? 'Today' : null,
                day.is_rest ? null : `${day.target_duration} min`,
                !day.is_rest && day.is_deload_week ? 'Deload' : null,
                // Running weeks scale effort; lifting weeks are normal, heavier or easy.
                isRun && !day.is_deload_week && day.intensity_modifier > 0 && day.intensity_modifier < 0.9
                  ? `~${Math.round(day.intensity_modifier * 100)}% effort` : null,
                !isRun && !day.is_rest && day.phase === 'taper' ? 'Taper' : null,
                !isRun && !day.is_rest && isHardWeek(day) ? 'Heavier' : null,
                isCompleted ? 'Done' : isMissed ? 'Missed' : null,
              ].filter(Boolean).join(' · ');
              return (
                <ListRow
                  key={dIdx}
                  label={day.is_rest ? 'Rest' : isRun ? (day.run_description ?? day.session_type ?? 'Run') : (day.session_type || day.style)}
                  subtitle={details}
                  icon={day.is_rest ? 'moon' : isCompleted ? 'check-circle' : isMissed ? 'x' : isRun ? 'figure-run' : 'dumbbell'}
                  iconColor={isCompleted ? SEMANTIC.success : isMissed ? SEMANTIC.danger : isToday ? styleColor : colors.textSecondary}
                  chevron={!day.is_rest}
                  onPress={day.is_rest ? undefined : () => { setPreviewDay(day); setPreviewVisible(true); }}
                />
              );
            })}
          </GroupedSection>
        ) : null}

        <GroupedSection>
          <ListRow label="View Full Workout Plan" icon="list-checks" chevron onPress={() => setFullPlanVisible(true)} />
        </GroupedSection>
      </>) : null}

      {/* ═══ DETAILS TAB ═══ */}
      {activeTab === 1 ? (<>
        {!isPlanComplete && completedCount > 0 ? (
          <GroupedSection title="Adherence">
            {statRow([
              { value: String(completedCount), label: 'done', color: SEMANTIC.success },
              { value: String(plan.missedDays?.length ?? 0), label: 'missed', color: plan.missedDays?.length ? SEMANTIC.danger : colors.textMuted },
              { value: String(totalTrainingDays), label: 'total' },
              { value: `${adherencePct}%`, label: 'rate', color: styleColor },
            ])}
          </GroupedSection>
        ) : null}

        <GroupedSection title="Plan" footer={isSaving ? 'Rebuilding your plan…' : isEditMode ? 'The checkmark saves your changes and rebuilds the plan.' : undefined}>
          {editRow('Style', EDITABLE_STYLES, editStyle ?? plan.style, String, setEditStyle)}
          <ListRow label="Goal" value={plan.goal} />
          {editRow('Level', EDITABLE_LEVELS, editLevel ?? plan.experienceLevel, capitalize, setEditLevel)}
          {editRow('Days per week', EDITABLE_DAYS, editDaysPerWeek ?? plan.daysPerWeek, (v) => `${v} days`, setEditDaysPerWeek)}
          {editRow('Duration', EDITABLE_DURATIONS, editDuration ?? plan.sessionDuration, (v) => `${v} min`, setEditDuration)}
          {plan.equipment !== undefined ? <ListRow label="Equipment" value={equipmentCount === 0 ? 'Bodyweight' : `${equipmentCount} items`} /> : null}
        </GroupedSection>

        <GroupedSection title="Schedule">
          <ListRow label="Start" value={formatDateShort(plan.startDate)} />
          <ListRow label="End" value={formatDateFull(plan.endDate)} />
          <ListRow label="Weeks left" value={`${weeksLeft} weeks`} />
          {schedule ? <ListRow label="Total training days" value={String(schedule.total_training_days)} /> : null}
          {schedule ? <ListRow label="Total rest days" value={String(schedule.total_rest_days)} /> : null}
        </GroupedSection>

        {isEditMode ? (
          <>
            {isSaving ? <ActivityIndicator color={styleColor} /> : null}
            <GroupedSection>
              <ListRow label="Cancel editing" icon="x" iconColor={colors.textSecondary} onPress={exitEditMode} />
            </GroupedSection>
          </>
        ) : (
          <>
            <GroupedSection>
              {!isPlanComplete && !plan?.curatedPlanId ? <ListRow label="Edit Plan" icon="pencil" onPress={enterEditMode} /> : null}
              <ListRow label="Start New Plan" icon="refresh" onPress={handleStartNew} />
              {!isPlanComplete ? (
                plan.pausedAt
                  ? <ListRow label="Resume Plan" icon="play" iconColor={SEMANTIC.success} onPress={handleResumePlan} />
                  : <ListRow label="Pause Plan" icon="pause" onPress={handlePausePlan} />
              ) : null}
              {!plan.is75Hard ? <ListRow label="Finish Plan" icon="trophy" iconColor={SEMANTIC.success} onPress={handleFinishPlan} testID="plan-finish-button" /> : null}
            </GroupedSection>
            <GroupedSection>
              <ListRow label="Cancel Plan" icon="trash" destructive onPress={handleCancelPlan} />
            </GroupedSection>
          </>
        )}
      </>) : null}

      {/* ═══ PROGRESS TAB (75 Hard only) ═══ */}
      {activeTab === 2 && plan.is75Hard ? (<>
        <GroupedSection title="Overview" footer={`${sfStats?.fullyComplete ?? 0}/75 days fully completed`}>
          {statRow([
            { value: String(sfHard.currentDay), label: 'Current Day', color: BRAND_ORANGE },
            { value: String(sfStats?.fullyComplete ?? 0), label: 'Perfect Days', color: SFHARD_GREEN },
            { value: String(75 - sfHard.currentDay + 1), label: 'Remaining' },
          ])}
          <View style={styles.block}>{bar(Math.round(((sfStats?.fullyComplete ?? 0) / 75) * 100), BRAND_ORANGE)}</View>
        </GroupedSection>

        <GroupedSection title="Category adherence">
          {sfAdherenceBars.map((item) => {
            const pct = item.total > 0 ? Math.round((item.count / item.total) * 100) : 0;
            return (
              <View key={item.label} style={styles.block}>
                <View style={styles.barLabel}>
                  <PlatformIcon name={item.icon as any} size={14} color={item.color} />
                  <Text style={[text.subhead, styles.flex, { color: colors.text }]}>{item.label}</Text>
                  <Text style={[text.footnote, { color: colors.textSecondary }]}>{pct}%</Text>
                </View>
                {bar(pct, item.color)}
              </View>
            );
          })}
        </GroupedSection>

        <GroupedSection title="75-day heatmap">
          <View style={styles.block}>
            <View style={styles.heatmap}>
              {sfHeatmapCells.map((cell) => <View key={cell.day} style={[styles.heatCell, { backgroundColor: cell.color }]} />)}
            </View>
            <View style={styles.legend}>
              {[{ color: SFHARD_GREEN, label: 'Complete' }, { color: SFHARD_YELLOW, label: 'Partial' }, { color: SFHARD_RED, label: 'Missed' }, { color: SFHARD_GRAY, label: 'Future' }].map(({ color, label }) => (
                <View key={label} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: color }]} />
                  <Text style={[text.caption, { color: colors.textSecondary }]}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        </GroupedSection>

        {sfPhotoTimeline.length > 0 ? (
          <GroupedSection title="Photo timeline">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
              {sfPhotoTimeline.map((day) => (
                <TouchableOpacity key={day.date} style={styles.photo} onPress={() => setSelectedPhoto({ uri: day.photoUri!, date: day.date })} activeOpacity={0.8}>
                  <Image source={{ uri: day.photoUri }} style={styles.photoThumb} resizeMode="cover" />
                  <Text style={[text.caption, { color: colors.textSecondary }]}>{formatDateShort(day.date)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </GroupedSection>
        ) : null}

        <GroupedSection
          footer={sfHard.state && sfHard.state.resetHistory.length > 0
            ? `Restarted ${sfHard.state.resetHistory.length} time${sfHard.state.resetHistory.length > 1 ? 's' : ''} — ${sfHard.state.resetHistory.map(formatDateShort).join(', ')}`
            : undefined}
        >
          <ListRow label="Reset to Day 1" icon="refresh" iconColor={colors.textSecondary} onPress={handleSfReset} />
          <ListRow label="End Challenge" icon="x" destructive onPress={handleSfEndChallenge} />
        </GroupedSection>
      </>) : null}

      <PlanDayPreviewDrawer
        visible={previewVisible}
        onClose={() => setPreviewVisible(false)}
        onClosePlan={onClose}
        day={previewDay}
      />

      <PlanScheduleDrawer
        visible={fullPlanVisible}
        onClose={() => setFullPlanVisible(false)}
        onClosePlan={onClose}
      />
    </Drawer>

    {/* ─── Full-screen photo overlay (75 Hard) ─── */}
    <Modal
      visible={!!selectedPhoto}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => setSelectedPhoto(null)}
    >
      <Pressable style={styles.sfOverlayBackdrop} onPress={() => setSelectedPhoto(null)}>
        <View style={styles.sfOverlayContent}>
          {selectedPhoto && (
            <>
              <Image
                source={{ uri: selectedPhoto.uri }}
                style={styles.sfOverlayImage}
                resizeMode="contain"
              />
              <Text style={styles.sfOverlayDate}>
                {new Date(selectedPhoto.date + 'T00:00:00').toLocaleDateString('en-US', {
                  weekday: 'short', month: 'long', day: 'numeric',
                })}
              </Text>
            </>
          )}
          <TouchableOpacity style={styles.sfOverlayClose} onPress={() => setSelectedPhoto(null)}>
            <PlatformIcon name="x" size={18} color={WHITE} />
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  statRow: { flexDirection: 'row', paddingHorizontal: space[3], paddingVertical: space[4] },
  block: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[3], gap: space[2] },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 6, borderRadius: radius.bar, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.bar },
  cta: { marginBottom: drawerNative.sectionGap },
  barLabel: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  heatmap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] },
  heatCell: { width: 14, height: 14, borderRadius: radius.bar },
  legend: { flexDirection: 'row', gap: space[3], marginTop: space[1] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  legendDot: { width: 8, height: 8, borderRadius: radius.bar },
  photos: { gap: space[2], padding: space[3] },
  photo: { alignItems: 'center', gap: space[1] },
  photoThumb: { width: 72, height: 96, borderRadius: radius.sub },
  sfOverlayBackdrop: { flex: 1, backgroundColor: black(0.92), justifyContent: 'center', alignItems: 'center' },
  sfOverlayContent: { width: SCREEN_W, alignItems: 'center', gap: 14 },
  sfOverlayImage: { width: SCREEN_W, height: SCREEN_H * 0.72 },
  sfOverlayDate: { color: white(0.7), fontSize: TYPE_SIZE.small, ...FONT.medium },
  sfOverlayClose: {
    position: 'absolute', top: -SCREEN_H * 0.38, right: 20,
    width: 36, height: 36, borderRadius: radiusStep.r18,
    backgroundColor: white(0.15), alignItems: 'center', justifyContent: 'center',
  },

});
