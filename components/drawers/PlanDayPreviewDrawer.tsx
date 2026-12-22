import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { WORKOUT_STYLE_COLORS, SEMANTIC } from '@/theme/color';
import { PHASE_DISPLAY_NAMES } from '@/services/planConstants';
import type { PlanPhase } from '@/services/planConstants';
import type { DayPrescription } from '@/services/planEngine';
import { generateWorkoutAsync, enforceStyleGrouping } from '@/services/aiWorkoutGenerator';
import { generateCoreFinisherFromEngine, type GeneratedWorkout, type WorkoutExercise } from '@/services/workoutEngine';
import { planStamp } from '@/services/planLoad';
import { formatPace } from '@/services/runTrackingService';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';
import { drawerNative } from '@/theme/drawer';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate } from '@/services/proGate';
import { askChoice, notice } from '@/services/confirm';
import { formatRouteDistance } from '@/services/routePlanner';
import { loadSavedRoutes, useSavedRoutes } from '@/services/savedRoutes';
import { loadPlanDayRoutes, planDayKey, setPlanDayRoute, usePlanDayRoutes } from '@/services/planDayRoutes';
import { space } from '@/theme/shape';

const PLAN_DAY_CACHE_PREFIX = '@zeal_plan_day_workout_';
const RUN_BLUE = SEMANTIC.info;

// Maps session type keywords → muscle group names (matching MuscleReadinessItem.name)
const SESSION_MUSCLES: Array<{ keys: string[]; muscles: string[] }> = [
  { keys: ['push'],         muscles: ['Chest', 'Shoulders', 'Triceps'] },
  { keys: ['pull'],         muscles: ['Back', 'Biceps'] },
  { keys: ['leg', 'lower'], muscles: ['Quads', 'Hamstrings', 'Glutes', 'Calves'] },
  { keys: ['upper'],        muscles: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'] },
  { keys: ['chest'],        muscles: ['Chest', 'Triceps'] },
  { keys: ['back'],         muscles: ['Back', 'Biceps'] },
  { keys: ['shoulder'],     muscles: ['Shoulders'] },
  { keys: ['arm'],          muscles: ['Biceps', 'Triceps'] },
  { keys: ['core', 'ab'],   muscles: ['Core'] },
  { keys: ['glute', 'hip'], muscles: ['Glutes'] },
  { keys: ['full body', 'total body'], muscles: ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes'] },
];

function getPrimaryMuscles(sessionType: string): string[] {
  const lower = sessionType.toLowerCase();
  for (const entry of SESSION_MUSCLES) {
    if (entry.keys.some(k => lower.includes(k))) return entry.muscles;
  }
  return [];
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onClosePlan: () => void;
  day: DayPrescription | null;
}

function toTitle(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function getLocalDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatRunDistance(miles: number | undefined, units: 'imperial' | 'metric'): string | null {
  if (!miles || miles <= 0) return null;
  if (units === 'metric') return `${((miles * METERS_PER_MILE) / METERS_PER_KM).toFixed(1)} km`;
  return `${miles.toFixed(miles >= 10 && Number.isInteger(miles) ? 0 : 1)} mi`;
}

function formatRunPace(day: DayPrescription, units: 'imperial' | 'metric'): string | null {
  if (!day.target_pace_min_sec_per_mile || !day.target_pace_max_sec_per_mile) return null;
  if (units === 'metric') {
    const min = day.target_pace_min_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    const max = day.target_pace_max_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    return min === max ? `${formatPace(min)}/km` : `${formatPace(min)}-${formatPace(max)}/km`;
  }
  if (day.target_pace_min_sec_per_mile === day.target_pace_max_sec_per_mile) return `${formatPace(day.target_pace_min_sec_per_mile)}/mi`;
  return `${formatPace(day.target_pace_min_sec_per_mile)}-${formatPace(day.target_pace_max_sec_per_mile)}/mi`;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function PlanDayPreviewDrawer({ visible, onClose, onClosePlan, day }: Props) {
  const { accent } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const router = useRouter();

  const { hasPro, openPaywall } = useSubscription();
  const savedRoutes = useSavedRoutes();
  const dayRoutes = usePlanDayRoutes();
  useEffect(() => { void loadSavedRoutes(); void loadPlanDayRoutes(); }, []);

  const [workout, setWorkout] = useState<GeneratedWorkout | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRunDay = day?.activity_type === 'run' && !day.is_rest;
  const styleColor = isRunDay ? RUN_BLUE : day ? (WORKOUT_STYLE_COLORS[day.style] ?? accent) : accent;

  // Muscle readiness warning
  const fatigued = day && !day.is_rest
    ? getPrimaryMuscles(day.session_type || day.style).filter(muscle => {
        const item = ctx.muscleReadiness.find(r => r.name === muscle);
        return item && item.status === 'recovering';
      })
    : [];

  const isGeneratingInBackground = !!(ctx.planGenProgress && (ctx.planGenProgress.phase === 'week1' || ctx.planGenProgress.phase === 'background'));

  useEffect(() => {
    if (!visible || !day || day.is_rest || isRunDay) {
      setWorkout(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setWorkout(null);
    setError(null);

    const cacheKey = `${PLAN_DAY_CACHE_PREFIX}${ctx.activePlan?.id}_${day.date}`;

    AsyncStorage.getItem(cacheKey)
      .then(cached => {
        if (cancelled) return;
        if (cached) {
          try {
            const parsed: GeneratedWorkout = JSON.parse(cached);
            // Built under older plan rules or other add-on switches: build it again.
            if (parsed.planStamp === planStamp(ctx)) {
              parsed.workout = enforceStyleGrouping(parsed.workout, parsed.style);
              setWorkout(parsed);
              setLoading(false);
              return;
            }
          } catch {
            // Cache corrupt — fall through
          }
        }

        if (isGeneratingInBackground) {
          setLoading(false);
          setError('still_generating');
          return;
        }

        const params = {
          style: day.style,
          split: day.session_type,
          targetDuration: day.target_duration,
          restSlider: ctx.restBetweenSets,
          availableEquipment: ctx.activePlan?.equipment ?? ctx.selectedEquipment,
          fitnessLevel: ctx.fitnessLevel,
          sex: ctx.sex,
          specialLifeCase: ctx.specialLifeCase,
          specialLifeCaseDetail: ctx.specialLifeCaseDetail,
          warmUp: ctx.warmUp,
          coolDown: ctx.coolDown,
          recovery: ctx.recovery,
          addCardio: ctx.addCardio,
          specificMuscles: [],
          planPhase: day.phase,
          volumeModifier: day.volume_modifier,
        };

        try {
          const result = generateWorkoutAsync(params, day);
          if (ctx.coreFinisher && (day.volume_modifier ?? 1) >= 0.75) {
            result.coreFinisher = generateCoreFinisherFromEngine(params);
          }
          if (!cancelled) {
            setWorkout(result);
            setLoading(false);
            AsyncStorage.setItem(cacheKey, JSON.stringify(result)).catch(() => {});
          }
        } catch {
          if (!cancelled) {
            setError('Could not preview this workout. You can still start it.');
            setLoading(false);
          }
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (isGeneratingInBackground) {
          setLoading(false);
          setError('still_generating');
          return;
        }
        setError('Could not preview this workout. You can still start it.');
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [visible, day?.date, isGeneratingInBackground, isRunDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStart = useCallback(() => {
    if (!day) return;
    if (isRunDay) {
      onClose();
      onClosePlan();
      setTimeout(() => router.navigate('/run'), 400);
      return;
    }
    if (!workout) return;
    // Tag with planDayDate so the tracking context recognizes this as a plan workout
    const taggedWorkout = { ...workout, planDayDate: day.date };
    tracking.setCurrentGeneratedWorkout(taggedWorkout);
    onClose();
    onClosePlan();
    setTimeout(() => router.navigate('/train' as any), 400);
  }, [day, isRunDay, workout, onClose, onClosePlan, router, tracking]);

  if (!day) return null;

  const phaseLabel = PHASE_DISPLAY_NAMES[day.phase as PlanPhase] ?? day.phase;
  const exerciseCount = workout?.workout?.length ?? 0;
  const warmupCount = workout?.warmup?.length ?? 0;
  const groupedExercises = workout ? buildExerciseGroups(workout.workout) : [];
  const runDistance = formatRunDistance(day.target_distance_miles, run.preferences.units);
  const runPace = formatRunPace(day, run.preferences.units);
  const isTodayRunDay = isRunDay && day.date === getLocalDateStr();

  const exerciseRow = (ex: WorkoutExercise) => (
    <ListRow
      key={ex.id}
      label={ex.name}
      subtitle={[ex.muscleGroup, ex.rest ? `${ex.rest} rest` : null].filter(Boolean).join(' · ')}
      value={`${ex.sets} × ${ex.reps}`}
    />
  );

  // Runs of single exercises share one section; each superset or circuit gets its own.
  const sections: { title: string; items: WorkoutExercise[]; single: boolean }[] = [];
  for (const item of groupedExercises) {
    if (item.type === 'group') {
      const type = item.exercises[0]?.groupType;
      const title = type === 'superset' ? 'Superset' : type === 'circuit' ? 'Circuit' : 'Rounds';
      sections.push({ title, items: item.exercises, single: false });
      continue;
    }
    const last = sections[sections.length - 1];
    if (last?.single) last.items.push(item.exercise);
    else sections.push({ title: 'Exercises', items: [item.exercise], single: true });
  }

  // A planned run can carry a saved route; Start Run on that day then begins guided (Pro).
  const dayKey = isRunDay ? planDayKey((ctx.activeRunPlan ?? ctx.activePlan)?.id, day.date) : null;
  const linkedRoute = dayKey ? savedRoutes.find((r) => r.id === dayRoutes[dayKey]) ?? null : null;
  const pickRoute = () => {
    if (!dayKey) return;
    if (!hasPro) { showProGate('routePlanner', openPaywall); return; }
    if (savedRoutes.length === 0) {
      void notice('No saved routes yet', 'Plan a route on the Run tab and tap Save, then pick it here.');
      return;
    }
    const recent = [...savedRoutes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
    askChoice('Route for this run', undefined, [
      ...recent.map((r) => ({
        // Default names already carry the distance; a renamed route gets it added.
        label: /\d/.test(r.name) ? r.name : `${r.name || 'Route'} · ${formatRouteDistance(r.distanceMeters, run.preferences.units)}`,
        onPress: () => { void setPlanDayRoute(dayKey, r.id); },
      })),
      ...(linkedRoute ? [{ label: 'Remove route', destructive: true, onPress: () => { void setPlanDayRoute(dayKey, null); } }] : []),
    ]);
  };

  const startLabel = isRunDay ? (isTodayRunDay ? 'Start This Run' : 'Open Run Tab') : 'Start This Workout';

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Day Preview"
      stackBehavior="push"
      groupedBackground
      pinnedFooter={
        <View style={styles.footer}>
          <Button label={startLabel} onPress={handleStart} size="lg" fullWidth />
        </View>
      }
    >
      <GroupedSection
        title={isRunDay ? day.run_description || toTitle(day.run_type ?? 'Run') : day.session_type || day.style}
        footer={day.notes || undefined}
      >
        <ListRow label="Style" value={`${isRunDay ? 'Run' : day.style}${day.is_deload_week ? ' · Deload' : ''}`} />
        <ListRow label="Phase" value={phaseLabel} />
        <ListRow label="Duration" value={`${day.target_duration} min`} />
        {!isRunDay && exerciseCount > 0 ? <ListRow label="Exercises" value={String(exerciseCount)} /> : null}
        {!isRunDay && warmupCount > 0 ? <ListRow label="Warm-up" value={String(warmupCount)} /> : null}
        {isRunDay && runDistance ? <ListRow label="Distance" value={runDistance} /> : null}
        {isRunDay && runPace ? <ListRow label="Pace" value={runPace} /> : null}
        {isRunDay && day.run_type ? <ListRow label="Run type" value={toTitle(day.run_type)} /> : null}
        {isRunDay && dayKey ? (
          <ListRow
            label="Route"
            value={linkedRoute ? linkedRoute.name || 'Planned route' : 'Choose'}
            chevron
            onPress={pickRoute}
            testID="plan-day-route"
          />
        ) : null}
      </GroupedSection>

      {fatigued.length > 0 ? (
        <GroupedSection>
          <ListRow
            label={`${fatigued.join(', ')} still recovering`}
            subtitle="Consider lighter loads or extra warm-up."
            icon="alert-triangle"
            iconColor={SEMANTIC.warning}
          />
        </GroupedSection>
      ) : null}

      {loading && !isRunDay ? <ActivityIndicator color={styleColor} /> : null}

      {error === 'still_generating' && !loading && !isRunDay ? (
        <EmptyState
          icon="sparkles"
          title="Still building this workout"
          message={`Check back in a moment.${ctx.planGenProgress ? ` (${ctx.planGenProgress.current}/${ctx.planGenProgress.total})` : ''}`}
        />
      ) : null}

      {error && error !== 'still_generating' && !loading && !isRunDay ? (
        <EmptyState icon="alert-triangle" title="No preview" message={error} />
      ) : null}

      {!loading && !isRunDay && workout && workout.workout.length > 0
        ? sections.map((section) => (
            <GroupedSection key={section.items[0].id} title={section.title}>
              {section.items.map(exerciseRow)}
            </GroupedSection>
          ))
        : null}
    </Drawer>
  );
}

// ── Group builder ─────────────────────────────────────────────────────────────

type ExerciseGroupItem =
  | { type: 'solo'; exercise: WorkoutExercise }
  | { type: 'group'; exercises: WorkoutExercise[] };

function buildExerciseGroups(exercises: WorkoutExercise[]): ExerciseGroupItem[] {
  const result: ExerciseGroupItem[] = [];
  const seen = new Set<string>();

  for (const ex of exercises) {
    if (seen.has(ex.id)) continue;
    if (ex.groupId) {
      seen.add(ex.groupId);
      const members = exercises.filter(e => e.groupId === ex.groupId);
      members.forEach(e => seen.add(e.id));
      result.push({ type: 'group', exercises: members });
    } else {
      seen.add(ex.id);
      result.push({ type: 'solo', exercise: ex });
    }
  }
  return result;
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
});
