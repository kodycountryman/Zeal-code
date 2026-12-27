import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, TextInput, ActivityIndicator } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow, OptionRow, SearchRow } from '@/components/drawers/GroupedList';
import { useZealTheme, useAppContext, type PlannedWorkout, type MuscleReadinessItem } from '@/context/AppContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { tripOn } from '@/services/planTrip';
import { useGearFilter } from '@/hooks/useGearFilter';
import { useSubscription } from '@/context/SubscriptionContext';
import { WORKOUT_STYLE_COLORS, TRAINING_SPLITS, withAlpha } from '@/theme/color';
import { type WorkoutExercise } from '@/services/workoutEngine';
import { generateWorkoutAsync } from '@/services/aiWorkoutGenerator';
import { isNever } from '@/services/exercisePrefs';
import { getZealExerciseDatabase, type ZealExercise } from '@/mocks/exerciseDatabase';
import type { AppIconName } from '@/constants/iconMap';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STYLE_OPTIONS = ['Strength', 'Bodybuilding', 'CrossFit', 'HIIT', 'Hyrox', 'Mobility', 'Pilates', 'Low-Impact', 'Hybrid'] as const;

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return `${DAY_NAMES[d.getDay()]}, ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function getTopMuscles(muscleReadiness: MuscleReadinessItem[], count: number = 3): string[] {
  return muscleReadiness
    .filter(m => m.status !== 'recovering')
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
    .map(m => m.name);
}

function getConflictingSplits(plannedWorkouts: PlannedWorkout[], targetDate: string): string[] {
  const target = new Date(targetDate + 'T00:00:00');
  const conflicts: string[] = [];
  for (const pw of plannedWorkouts) {
    if (pw.date === targetDate) continue;
    const d = new Date(pw.date + 'T00:00:00');
    const diffDays = Math.abs((target.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 1) conflicts.push(pw.split);
  }
  return conflicts;
}

function generateId(): string {
  return `pw_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
}

function zealToWorkoutEx(ze: ZealExercise, sets: number, reps: string, rest: string): WorkoutExercise {
  return {
    id: `ws_${ze.id}_${Math.random().toString(36).substr(2, 5)}`,
    name: ze.name,
    sets,
    reps,
    rest,
    muscleGroup: ze.primary_muscles.slice(0, 2).map(m => m.replace(/_/g, ' ')).join(', '),
    equipment: (ze.equipment_required[0] ?? 'bodyweight').replace(/_/g, ' '),
    notes: '',
    type: ze.movement_pattern,
    movementType: ze.is_compound ? 'moderateCompound' : 'isolation',
    groupType: null,
    groupId: null,
    suggestedWeight: '',
    lastSessionWeight: '',
    lastSessionReps: '',
    exerciseRef: ze,
  };
}

function estimateDuration(count: number, fallback: number): number {
  if (count === 0) return fallback;
  return Math.max(15, Math.round(count * 4.5));
}

interface Props {
  visible: boolean;
  targetDate: string | null;
  onClose: () => void;
}

type Step = 'existing' | 'style' | 'split' | 'confirm' | 'workout';

export default function PlanWorkoutSheet({ visible, targetDate, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro } = useSubscription();
  const safety = useSafetyFilter();
  const planned = tripOn(ctx.activePlan, targetDate ?? '')?.equipment ?? ctx.activePlan?.equipment;
  const gear = useGearFilter(planned);

  const [step, setStep] = useState<Step>('style');
  const [selectedStyle, setSelectedStyle] = useState<string>('');
  const [selectedSplit, setSelectedSplit] = useState<string>('');
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const [genExercises, setGenExercises] = useState<WorkoutExercise[]>([]);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isGenError, setIsGenError] = useState<boolean>(false);
  const [genSeedOffset, setGenSeedOffset] = useState<number>(0);

  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [swapAlts, setSwapAlts] = useState<ZealExercise[]>([]);

  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [editSets, setEditSets] = useState<string>('');
  const [editReps, setEditReps] = useState<string>('');

  const [showAddPanel, setShowAddPanel] = useState<boolean>(false);
  const [addQuery, setAddQuery] = useState<string>('');

  const [reorderActiveId, setReorderActiveId] = useState<string | null>(null);

  const existingPlan = useMemo(() => {
    if (!targetDate) return null;
    return ctx.getPlannedWorkoutForDate(targetDate);
  }, [targetDate, ctx]);

  const conflictingSplits = useMemo(() => {
    if (!targetDate) return [];
    return getConflictingSplits(ctx.plannedWorkouts, targetDate);
  }, [targetDate, ctx.plannedWorkouts]);

  const topMuscles = useMemo(() => getTopMuscles(ctx.muscleReadiness), [ctx.muscleReadiness]);

  const splitOptions = useMemo(() => TRAINING_SPLITS[selectedStyle] ?? ['Full Body'], [selectedStyle]);

  const recommendedSplit = useMemo(() => {
    if (!splitOptions.length) return '';
    const filtered = splitOptions.filter(sp => !conflictingSplits.some(c =>
      c.toLowerCase().includes(sp.toLowerCase()) || sp.toLowerCase().includes(c.toLowerCase())
    ));
    return filtered[0] ?? splitOptions[0];
  }, [splitOptions, conflictingSplits]);

  const styleColor = WORKOUT_STYLE_COLORS[selectedStyle] ?? accent;

  const addFilteredExercises = useMemo(() => {
    if (!addQuery.trim()) return [];
    const q = addQuery.toLowerCase().trim();
    const db = getZealExerciseDatabase();
    return db.filter(z =>
      !isNever(z.id, ctx.exercisePreferences) &&
      (z.name.toLowerCase().includes(q) ||
      z.primary_muscles.some(m => m.replace(/_/g, ' ').includes(q)))
    ).slice(0, 25);
  }, [addQuery, ctx.exercisePreferences]);

  useEffect(() => {
    if (visible && targetDate) {
      const defaultStyle = ctx.workoutStyle || 'Strength';
      setSelectedStyle(defaultStyle);
      setSelectedSplit('');
      setGenExercises([]);
      setGenSeedOffset(0);
      setSwapTargetId(null);
      setSwapAlts([]);
      setEditTargetId(null);
      setShowAddPanel(false);
      setAddQuery('');
      setReorderActiveId(null);
      setStep(existingPlan ? 'existing' : 'style');
    }
  }, [visible, targetDate, ctx.workoutStyle, existingPlan]);

  useEffect(() => {
    if (selectedStyle && step === 'split' && !selectedSplit) {
      setSelectedSplit(recommendedSplit);
    }
  }, [step, selectedStyle, selectedSplit, recommendedSplit]);

  const transitionStep = useCallback((nextStep: Step, nextSplit?: string) => {
    Animated.timing(fadeAnim, {
      toValue: 0, duration: 100, useNativeDriver: true,
    }).start(() => {
      if (nextSplit !== undefined) setSelectedSplit(nextSplit);
      if (nextStep === 'style') setGenExercises([]);
      setSwapTargetId(null);
      setSwapAlts([]);
      setEditTargetId(null);
      setShowAddPanel(false);
      setReorderActiveId(null);
      setStep(nextStep);
      Animated.timing(fadeAnim, {
        toValue: 1, duration: 160, useNativeDriver: true,
      }).start();
    });
  }, [fadeAnim]);

  const doGenerate = useCallback((seedOff: number) => {
    __DEV__ && console.log('[PlanWorkoutSheet] Generating workout — style:', selectedStyle, 'split:', selectedSplit || recommendedSplit, 'seed:', seedOff);
    setIsGenerating(true);
    setIsGenError(false);
    setSwapTargetId(null);
    setSwapAlts([]);
    setEditTargetId(null);
    setShowAddPanel(false);
    setReorderActiveId(null);
    try {
      const result = generateWorkoutAsync({
        style: selectedStyle,
        split: selectedSplit || recommendedSplit,
        targetDuration: ctx.targetDuration,
        restSlider: ctx.restBetweenSets,
        availableEquipment: planned ?? ctx.selectedEquipment,
        fitnessLevel: ctx.fitnessLevel,
        sex: ctx.sex,
        specialLifeCase: ctx.specialLifeCase,
        specialLifeCaseDetail: ctx.specialLifeCaseDetail,
        warmUp: false,
        coolDown: false,
        recovery: false,
        addCardio: false,
        goal: ctx.workoutGoal,
        // Warm-up and cool-down are left off here too: this is just the lifts.
        goalFinish: false,
        focusAreas: ctx.focusAreas,
        specificMuscles: topMuscles,
        seedOffset: seedOff,
      }, undefined, hasPro);
      setGenExercises(result.workout);
      __DEV__ && console.log('[PlanWorkoutSheet] Generated', result.workout.length, 'exercises');
    } catch (e) {
      __DEV__ && console.log('[PlanWorkoutSheet] Generation error:', e);
      setGenExercises([]);
      setIsGenError(true);
    } finally {
      setIsGenerating(false);
    }
  }, [selectedStyle, selectedSplit, recommendedSplit, ctx, planned, topMuscles]);

  useEffect(() => {
    if (step === 'workout' && genExercises.length === 0 && !isGenerating) {
      doGenerate(genSeedOffset);
    }
  }, [step, genExercises.length, isGenerating, doGenerate, genSeedOffset]);

  const handleRegeneratePress = useCallback(() => {
    const next = genSeedOffset + 1;
    setGenSeedOffset(next);
    doGenerate(next);
  }, [genSeedOffset, doGenerate]);

  const handleStyleSelect = useCallback((style: string) => {
    setSelectedStyle(style);
    setGenExercises([]);
  }, []);

  const handleStyleNext = useCallback(() => {
    const splits = TRAINING_SPLITS[selectedStyle] ?? ['Full Body'];
    const rec = splits.filter(sp => !conflictingSplits.some(c =>
      c.toLowerCase().includes(sp.toLowerCase()) || sp.toLowerCase().includes(c.toLowerCase())
    ))[0] ?? splits[0];
    transitionStep('split', rec);
  }, [selectedStyle, conflictingSplits, transitionStep]);

  const handleSplitNext = useCallback(() => {
    transitionStep('confirm');
  }, [transitionStep]);

  const handleConfirmNext = useCallback(() => {
    transitionStep('workout');
  }, [transitionStep]);

  const handlePlanIt = useCallback(() => {
    if (!targetDate) return;
    const estDur = estimateDuration(genExercises.length, ctx.targetDuration);
    const workout: PlannedWorkout = {
      id: generateId(),
      date: targetDate,
      style: selectedStyle,
      split: selectedSplit || recommendedSplit,
      muscles: topMuscles,
      duration: estDur,
      createdAt: new Date().toISOString(),
      exercises: genExercises.length > 0 ? genExercises : undefined,
    };
    __DEV__ && console.log('[PlanWorkoutSheet] Saving planned workout with', genExercises.length, 'exercises');
    ctx.savePlannedWorkout(workout);
    onClose();
  }, [targetDate, selectedStyle, selectedSplit, recommendedSplit, topMuscles, genExercises, ctx, onClose]);

  const handleDelete = useCallback(() => {
    if (!existingPlan) return;
    ctx.deletePlannedWorkout(existingPlan.id);
    onClose();
  }, [existingPlan, ctx, onClose]);

  const handleSwapTap = useCallback((ex: WorkoutExercise) => {
    if (swapTargetId === ex.id) {
      setSwapTargetId(null);
      setSwapAlts([]);
      return;
    }
    const zealRef = ex.exerciseRef as ZealExercise | null;
    const subIds: string[] = (zealRef as any)?.substitutes ?? [];
    const db = getZealExerciseDatabase();
    const alts = db.filter(z => subIds.includes(z.id) && !isNever(z.id) && safety.isSafe(z) && gear.canDo(z)).slice(0, 6);
    setSwapAlts(alts);
    setSwapTargetId(ex.id);
    setEditTargetId(null);
    setReorderActiveId(null);
  }, [swapTargetId, safety, gear]);

  const handleSwapConfirm = useCallback((alt: ZealExercise) => {
    setGenExercises(prev => prev.map(ex => {
      if (ex.id !== swapTargetId) return ex;
      return zealToWorkoutEx(alt, ex.sets, ex.reps, ex.rest);
    }));
    setSwapTargetId(null);
    setSwapAlts([]);
  }, [swapTargetId]);

  const handleEditTap = useCallback((ex: WorkoutExercise) => {
    if (editTargetId === ex.id) {
      setEditTargetId(null);
      return;
    }
    setEditTargetId(ex.id);
    setEditSets(String(ex.sets));
    setEditReps(ex.reps);
    setSwapTargetId(null);
    setSwapAlts([]);
    setReorderActiveId(null);
  }, [editTargetId]);

  const handleEditConfirm = useCallback(() => {
    const sets = parseInt(editSets, 10);
    if (!editTargetId) return;
    setGenExercises(prev => prev.map(ex => {
      if (ex.id !== editTargetId) return ex;
      return { ...ex, sets: Math.min(10, Math.max(1, isNaN(sets) ? ex.sets : sets)), reps: editReps.trim() || ex.reps };
    }));
    setEditTargetId(null);
  }, [editTargetId, editSets, editReps]);

  const handleRemoveExercise = useCallback((id: string) => {
    setGenExercises(prev => prev.filter(ex => ex.id !== id));
    if (swapTargetId === id) { setSwapTargetId(null); setSwapAlts([]); }
    if (editTargetId === id) setEditTargetId(null);
    if (reorderActiveId === id) setReorderActiveId(null);
  }, [swapTargetId, editTargetId, reorderActiveId]);

  const handleMoveUp = useCallback((id: string) => {
    setGenExercises(prev => {
      const idx = prev.findIndex(e => e.id === id);
      if (idx <= 0) return prev;
      const next = [...prev];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return next;
    });
  }, []);

  const handleMoveDown = useCallback((id: string) => {
    setGenExercises(prev => {
      const idx = prev.findIndex(e => e.id === id);
      if (idx < 0 || idx >= prev.length - 1) return prev;
      const next = [...prev];
      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      return next;
    });
  }, []);

  const handleAddExercise = useCallback((ze: ZealExercise) => {
    const newEx = zealToWorkoutEx(ze, 3, '10', '60s');
    setGenExercises(prev => [...prev, newEx]);
    setShowAddPanel(false);
    setAddQuery('');
  }, []);

  const dateLabel = targetDate ? formatDateLabel(targetDate) : '';

  const toolButton = (icon: AppIconName, label: string, active: boolean, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={[styles.tool, active && { backgroundColor: withAlpha(styleColor, 0.14) }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
      <PlatformIcon name={icon} size={14} color={active ? styleColor : colors.textSecondary} strokeWidth={2} />
    </Pressable>
  );

  const renderExerciseRow = (ex: WorkoutExercise, index: number, total: number) => {
    const isSwapTarget = swapTargetId === ex.id;
    const isEditTarget = editTargetId === ex.id;
    const isReorderActive = reorderActiveId === ex.id;
    const inputStyle = [styles.editInput, { color: colors.text, backgroundColor: colors.cardSecondary }];

    return (
      <View key={ex.id} style={styles.exRow}>
        <View style={styles.exMain}>
          {toolButton('arrow-up-down', `Reorder ${ex.name}`, isReorderActive, () => {
            setReorderActiveId(isReorderActive ? null : ex.id);
            setSwapTargetId(null);
            setEditTargetId(null);
          })}
          <View style={styles.exText}>
            <Text style={[text.body, { color: colors.text }]} numberOfLines={1}>{ex.name}</Text>
            <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>
              {[ex.muscleGroup, ex.rest ? `${ex.rest} rest` : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Pressable
            onPress={() => handleEditTap(ex)}
            style={[styles.setsReps, { backgroundColor: withAlpha(styleColor, isEditTarget ? 0.2 : 0.12) }]}
            accessibilityRole="button"
            accessibilityLabel={`Edit sets and reps for ${ex.name}`}
          >
            <Text style={[styles.setsRepsText, { color: styleColor }]}>{ex.sets}×{ex.reps}</Text>
          </Pressable>
          {toolButton('repeat', `Swap ${ex.name}`, isSwapTarget, () => handleSwapTap(ex))}
          {toolButton('trash', `Remove ${ex.name}`, false, () => handleRemoveExercise(ex.id))}
        </View>

        {isEditTarget ? (
          <View style={styles.panel}>
            <Text style={[text.footnote, { color: colors.textSecondary }]}>Sets</Text>
            <TextInput style={inputStyle} value={editSets} onChangeText={setEditSets} keyboardType="number-pad" maxLength={2} selectTextOnFocus />
            <Text style={[text.footnote, { color: colors.textSecondary }]}>Reps</Text>
            <TextInput
              style={[inputStyle, styles.editInputReps]}
              value={editReps}
              onChangeText={setEditReps}
              maxLength={8}
              placeholder="e.g. 8-10"
              placeholderTextColor={colors.textMuted}
              selectTextOnFocus
            />
            <View style={styles.panelEnd}>
              <Button label="Done" size="sm" onPress={handleEditConfirm} />
            </View>
          </View>
        ) : null}

        {isReorderActive ? (
          <View style={styles.panel}>
            <Button label="Up" icon="arrow-up" size="sm" variant="secondary" disabled={index === 0} onPress={() => handleMoveUp(ex.id)} />
            <Button label="Down" icon="arrow-down" size="sm" variant="secondary" disabled={index === total - 1} onPress={() => handleMoveDown(ex.id)} />
            <View style={styles.panelEnd}>
              <Button label="Done" size="sm" onPress={() => setReorderActiveId(null)} />
            </View>
          </View>
        ) : null}

        {isSwapTarget ? (
          <View>
            <Text style={[styles.swapTitle, { color: colors.textSecondary }]}>
              {swapAlts.length === 0 ? 'No alternatives found' : 'Swap with'}
            </Text>
            {swapAlts.map(alt => (
              <ListRow key={alt.id} label={alt.name} subtitle={alt.primary_muscles[0]?.replace(/_/g, ' ')} chevron onPress={() => handleSwapConfirm(alt)} />
            ))}
            <ListRow label="Cancel" onPress={() => { setSwapTargetId(null); setSwapAlts([]); }} />
          </View>
        ) : null}
      </View>
    );
  };

  const isConflicting = (sp: string) => conflictingSplits.some(c =>
    c.toLowerCase().includes(sp.toLowerCase()) || sp.toLowerCase().includes(c.toLowerCase())
  );

  const primaryButton = (label: string, onPress: () => void, disabled?: boolean) => (
    <Button label={label} onPress={onPress} disabled={disabled} size="lg" fullWidth />
  );

  const onBack = step === 'split' ? () => transitionStep('style')
    : step === 'confirm' ? () => transitionStep('split')
    : step === 'workout' ? () => transitionStep('confirm')
    : undefined;

  const stepTitle = step === 'style' ? 'Step 1 of 4 · Choose a style'
    : step === 'split' ? 'Step 2 of 4 · Choose a focus'
    : step === 'confirm' ? 'Step 3 of 4 · Confirm plan'
    : 'Step 4 of 4 · Build your workout';

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      onBack={onBack}
      title={existingPlan && step === 'existing' ? 'Planned Workout' : 'Plan Workout'}
      headerExtra={
        <Text style={[text.footnote, styles.headerDate, { color: colors.textSecondary }]}>
          {step === 'existing' ? dateLabel : `${dateLabel} · ${stepTitle}`}
        </Text>
      }
      hasTextInput
      groupedBackground
    >
      <Animated.View style={{ opacity: fadeAnim }}>
        {step === 'existing' && existingPlan ? (
          <>
            <GroupedSection title={existingPlan.split}>
              <ListRow label="Style" value={existingPlan.style} />
              <ListRow label="Duration" value={`${existingPlan.duration} min`} />
              {existingPlan.muscles.length > 0 ? <ListRow label="Muscles" value={existingPlan.muscles.slice(0, 2).join(', ')} /> : null}
            </GroupedSection>

            {existingPlan.exercises && existingPlan.exercises.length > 0 ? (
              <GroupedSection
                title="Exercises"
                footer={existingPlan.exercises.length > 6 ? `+${existingPlan.exercises.length - 6} more exercises` : undefined}
              >
                {existingPlan.exercises.slice(0, 6).map((ex) => (
                  <ListRow key={ex.id} label={ex.name} value={`${ex.sets}×${ex.reps}`} />
                ))}
              </GroupedSection>
            ) : null}

            <GroupedSection>
              <ListRow label="Change Workout Plan" chevron onPress={() => transitionStep('style')} />
              <ListRow label="Remove Plan" icon="trash" destructive onPress={handleDelete} />
            </GroupedSection>
          </>
        ) : null}

        {step === 'style' ? (
          <>
            <GroupedSection footer={topMuscles.length > 0 ? `Freshest muscles: ${topMuscles.join(', ')}` : undefined}>
              {STYLE_OPTIONS.map((s) => (
                <OptionRow
                  key={s}
                  label={s}
                  detail={s === ctx.workoutStyle ? 'Recommended' : undefined}
                  selected={selectedStyle === s}
                  onPress={() => handleStyleSelect(s)}
                />
              ))}
            </GroupedSection>
            {primaryButton('Next', handleStyleNext, !selectedStyle)}
          </>
        ) : null}

        {step === 'split' ? (
          <>
            <GroupedSection footer={conflictingSplits.length > 0 ? `An adjacent day has ${conflictingSplits.join(', ')}.` : undefined}>
              {splitOptions.map((sp) => (
                <OptionRow
                  key={sp}
                  label={sp}
                  detail={isConflicting(sp) ? 'Similar to an adjacent day' : sp === recommendedSplit ? 'Recommended' : undefined}
                  selected={selectedSplit === sp || (!selectedSplit && sp === recommendedSplit)}
                  onPress={() => setSelectedSplit(sp)}
                />
              ))}
            </GroupedSection>
            {primaryButton('Next', handleSplitNext)}
          </>
        ) : null}

        {step === 'confirm' ? (
          <>
            <GroupedSection footer="Next you'll preview and customize the generated exercise list">
              <ListRow label="Date" value={dateLabel} />
              <ListRow label="Style" value={selectedStyle} />
              <ListRow label="Focus" value={selectedSplit || recommendedSplit} />
              <ListRow label="Duration" value={`${ctx.targetDuration} min`} />
              {topMuscles.length > 0 ? <ListRow label="Target muscles" subtitle={topMuscles.join(', ')} /> : null}
            </GroupedSection>
            {primaryButton('Build Workout', handleConfirmNext)}
          </>
        ) : null}

        {step === 'workout' ? (
          <>
            {isGenerating ? (
              <View style={styles.loading}>
                <ActivityIndicator color={styleColor} />
                <Text style={[text.footnote, { color: colors.textSecondary }]}>Generating workout…</Text>
              </View>
            ) : isGenError ? (
              <EmptyState
                icon="alert-circle"
                title="Generation failed"
                message="Couldn't reach the AI. Check your connection and try again."
                actionLabel="Try Again"
                onAction={() => doGenerate(genSeedOffset + 1)}
              />
            ) : showAddPanel ? (
              <GroupedSection
                title="Add exercise"
                footer={addQuery.length === 0 ? 'Type to search exercises' : addFilteredExercises.length === 0 ? 'No exercises found' : undefined}
              >
                <SearchRow value={addQuery} onChangeText={setAddQuery} placeholder="Search by name or muscle…" autoFocus />
                {addFilteredExercises.map(ze => (
                  <ListRow
                    key={ze.id}
                    label={ze.name}
                    subtitle={[ze.primary_muscles[0]?.replace(/_/g, ' '), (ze.equipment_required[0] ?? 'bodyweight').replace(/_/g, ' '), safety.caution(ze), gear.caution(ze)].filter(Boolean).join(' · ')}
                    trailing={<PlatformIcon name="plus" size={16} color={styleColor} strokeWidth={2.5} />}
                    onPress={() => handleAddExercise(ze)}
                  />
                ))}
                <ListRow label="Cancel" onPress={() => { setShowAddPanel(false); setAddQuery(''); }} />
              </GroupedSection>
            ) : (
              <>
                {genExercises.length > 0 ? (
                  <GroupedSection
                    title={`~${estimateDuration(genExercises.length, ctx.targetDuration)} min · ${genExercises.length} ${genExercises.length === 1 ? 'exercise' : 'exercises'}`}
                  >
                    {genExercises.map((ex, i) => renderExerciseRow(ex, i, genExercises.length))}
                  </GroupedSection>
                ) : (
                  <EmptyState icon="dumbbell" title="No exercises" message="Tap Add or Regenerate" />
                )}
                <GroupedSection>
                  <ListRow label="Add Exercise" icon="plus" onPress={() => { setShowAddPanel(true); setAddQuery(''); }} />
                  <ListRow label="Regenerate" icon="refresh" onPress={handleRegeneratePress} />
                </GroupedSection>
              </>
            )}
            {primaryButton('Plan It', handlePlanIt)}
          </>
        ) : null}
      </Animated.View>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  headerDate: { textAlign: 'center', paddingHorizontal: drawerNative.gutter },
  loading: { alignItems: 'center', gap: space[3], paddingVertical: space[6] },
  exRow: { minHeight: drawerNative.rowMinHeight },
  exMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingLeft: space[3],
    paddingRight: space[3],
    paddingVertical: space[2],
  },
  exText: { flex: 1 },
  tool: { width: 30, height: 30, borderRadius: radius.meta, alignItems: 'center', justifyContent: 'center' },
  setsReps: { borderRadius: radius.meta, paddingHorizontal: space[2], paddingVertical: space[1] },
  setsRepsText: { ...text.footnote, fontWeight: '700' },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingBottom: space[3],
  },
  panelEnd: { flex: 1, alignItems: 'flex-end' },
  editInput: { ...text.body, lineHeight: undefined, minWidth: 44, borderRadius: radius.meta, paddingHorizontal: space[2], paddingVertical: space[1], textAlign: 'center' },
  editInputReps: { minWidth: 76 },
  swapTitle: { ...text.footnote, paddingHorizontal: drawerNative.rowPaddingH, paddingTop: space[2] },
});
