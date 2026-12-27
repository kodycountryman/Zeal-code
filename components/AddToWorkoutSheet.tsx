import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow, SearchRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { useGearFilter } from '@/hooks/useGearFilter';
import { getZealExerciseDatabase, type ZealExercise } from '@/mocks/exerciseDatabase';
import { isNever, isNeverCardio, type ExercisePrefs } from '@/services/exercisePrefs';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

export type AddMode = 'exercise' | 'superset' | 'circuit';

interface Props {
  visible: boolean;
  mode: AddMode;
  workoutStyle: string;
  muscleGroupFilter?: string;
  swapSourceExercise?: WorkoutExercise | null;
  onClose: () => void;
  onAdd: (exercises: WorkoutExercise[]) => void;
}

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function getStyleDefaults(style: string): { sets: number; reps: string; rest: string } {
  switch (style) {
    case 'Strength': return { sets: 4, reps: '5', rest: '3 min' };
    case 'Bodybuilding': return { sets: 3, reps: '10–12', rest: '90 sec' };
    case 'CrossFit': return { sets: 3, reps: '10', rest: '60 sec' };
    case 'HIIT': return { sets: 3, reps: '40 sec', rest: '20 sec' };
    case 'Hyrox': return { sets: 3, reps: '10', rest: '60 sec' };
    case 'Mobility': return { sets: 2, reps: '30 sec', rest: '30 sec' };
    case 'Pilates': return { sets: 3, reps: '10', rest: '30 sec' };
    default: return { sets: 3, reps: '10', rest: '90 sec' };
  }
}

export function zealExToWorkoutExercise(
  ex: ZealExercise,
  style: string,
  groupType: WorkoutExercise['groupType'],
  groupId: string | null,
): WorkoutExercise {
  const defaults = getStyleDefaults(style);
  const primaryMuscle = (ex.primary_muscles ?? [])[0] ?? 'Full Body';
  const muscleLabel = primaryMuscle
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  const equipLabel = (ex.equipment_required ?? [])[0]
    ? (ex.equipment_required[0]).split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    : 'Bodyweight';

  // Override the style-default reps when the exercise is time/cal/distance
  // tracked — otherwise the prescription ("3×10–12") disagrees with the
  // tracker's input (seconds/cals/meters). Matches the format the engine
  // produces in services/workoutEngine.ts#toWorkoutExercise.
  const tm = (ex as any).tracking_metric?.primary as string | undefined;
  let repsOverride: string | null = null;
  if (tm === 'time_seconds') {
    const secs = (ex as any).default_tempo_seconds_per_rep ?? 30;
    repsOverride = secs >= 60
      ? (secs % 60 === 0 ? `${Math.floor(secs / 60)} min` : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`)
      : `${secs}s`;
  } else if (tm === 'calories') {
    repsOverride = '10 cal';
  } else if (tm === 'distance_meters') {
    repsOverride = '200m';
  }

  return {
    id: generateId(),
    name: ex.name,
    sets: defaults.sets,
    reps: repsOverride ?? defaults.reps,
    rest: defaults.rest,
    muscleGroup: muscleLabel,
    equipment: equipLabel,
    notes: '',
    type: 'main',
    movementType: ex.is_compound ? 'moderateCompound' : 'isolation',
    groupType,
    groupId,
    suggestedWeight: '',
    lastSessionWeight: '',
    lastSessionReps: '',
    trackingMetric: tm,
    exerciseRef: ex,
  };
}

function scoreForSwap(candidate: ZealExercise, source: ZealExercise): number {
  if (candidate.id === source.id || candidate.name === source.name) return -1;
  let score = 0;

  if (source.substitutes.includes(candidate.id)) score += 12;
  if (candidate.substitutes.includes(source.id)) score += 10;

  if (source.variation_family && candidate.variation_family === source.variation_family) score += 7;

  const primaryOverlap = candidate.primary_muscles.filter(m => source.primary_muscles.includes(m)).length;
  score += primaryOverlap * 5;

  const primaryMatchesSrcSecondary = candidate.primary_muscles.filter(m => source.secondary_muscles.includes(m)).length;
  score += primaryMatchesSrcSecondary * 2;

  if (candidate.movement_pattern === source.movement_pattern) score += 4;

  const secondaryOverlap = candidate.secondary_muscles.filter(m => source.secondary_muscles.includes(m)).length;
  score += secondaryOverlap * 1;

  if (candidate.is_compound === source.is_compound) score += 1;

  return score;
}

const CARDIO_SWAP_POOL = [
  'Rowing Machine', 'Assault Bike', 'Treadmill Run', 'Jump Rope',
  'Battle Ropes', 'Ski Erg', 'Elliptical', 'Cycling', 'Sled Push',
  'Stairmaster', 'Fan Bike', 'Air Bike', 'Bear Crawl',
];

function getRecommendations(
  source: WorkoutExercise,
  safety: ReturnType<typeof useSafetyFilter>,
  gear: ReturnType<typeof useGearFilter>,
  prefs: ExercisePrefs,
): ZealExercise[] {
  const sourceRef = source.exerciseRef as ZealExercise | null;
  const all = getZealExerciseDatabase();
  // Suggestions only offer what suits the profile and the equipment owned. Search shows everything.
  const db = all.filter(ex => !isNever(ex.id, prefs) && safety.isSafe(ex) && gear.canDo(ex));

  // Cardio-specific swap: find cardio exercises by movement pattern + hardcoded pool
  if (source.type === 'cardio' || source.muscleGroup === 'Cardio') {
    const sourceName = source.name.toLowerCase();
    const cardioResults = db.filter(ex =>
      ex.name.toLowerCase() !== sourceName &&
      (ex.movement_pattern === 'cardio' ||
       CARDIO_SWAP_POOL.some(name => ex.name.toLowerCase().includes(name.toLowerCase())))
    );
    if (cardioResults.length > 0) return cardioResults.slice(0, 12);
    // Fallback: return synthetic entries from the hardcoded pool
    return CARDIO_SWAP_POOL
      .filter(name => {
        const known = all.find(ex => ex.name === name);
        return !sourceName.includes(name.toLowerCase()) && !isNeverCardio(name, prefs) && safety.isNameSafe(name, all) && (!known || gear.canDo(known));
      })
      .slice(0, 10)
      .map((name, i) => ({
        id: `cardio_swap_${i}`,
        name,
        primary_muscles: ['cardio'] as any,
        secondary_muscles: [] as any,
        movement_pattern: 'cardio' as any,
        equipment_required: [] as any,
        is_compound: false,
        difficulty_tier: 'intermediate' as any,
        rep_range_floor: 1,
        rep_range_ceiling: 1,
        substitutes: [] as any,
        variation_family: '' as any,
      } as ZealExercise));
  }

  if (sourceRef && typeof sourceRef === 'object' && 'primary_muscles' in sourceRef) {
    return db
      .map(ex => ({ ex, score: scoreForSwap(ex, sourceRef) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map(({ ex }) => ex);
  }

  const muscleQuery = source.muscleGroup.split(',')[0].trim().toLowerCase();
  return db
    .filter(ex =>
      ex.name !== source.name &&
      ex.primary_muscles.some(m =>
        m.toLowerCase().replace(/_/g, ' ').includes(muscleQuery)
      )
    )
    .slice(0, 10);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = a[i - 1] === b[j - 1] ? dp[j - 1] : Math.min(dp[j - 1], dp[j], prev) + 1;
      dp[j - 1] = prev;
      prev = cur;
    }
    dp[b.length] = prev;
  }
  return dp[b.length];
}

function fuzzyScore(query: string, ex: ZealExercise): number {
  const q = normalize(query);
  const name = normalize(ex.name);
  const aliases = (ex.aliases ?? []).map(normalize);
  const muscles = (ex.primary_muscles ?? []).map(m => normalize(m));

  // Exact substring match on name or any alias
  if (name.includes(q) || aliases.some(a => a.includes(q))) return 5;

  const qWords = q.split(' ').filter(w => w.length > 1);
  const nameWords = name.split(' ');

  // All query words appear exactly in name
  if (qWords.every(qw => nameWords.some(nw => nw.includes(qw) || qw.includes(nw)))) return 4;

  // All query words match within 1 edit (typo tolerance)
  const typoMatch = qWords.every(qw =>
    nameWords.some(nw =>
      nw.includes(qw) || qw.includes(nw) ||
      (qw.length >= 4 && editDistance(qw, nw) <= 1)
    ) ||
    aliases.some(alias =>
      alias.split(' ').some(aw =>
        aw.includes(qw) || (qw.length >= 4 && editDistance(qw, aw) <= 1)
      )
    )
  );
  if (typoMatch && qWords.length > 0) return 3;

  // Majority of words match (handles missing/extra words)
  const matchCount = qWords.filter(qw =>
    nameWords.some(nw =>
      nw.includes(qw) || qw.includes(nw) ||
      (qw.length >= 4 && editDistance(qw, nw) <= 2)
    )
  ).length;
  if (matchCount > 0 && matchCount >= qWords.length * 0.6) return 2;

  // Muscle group name match
  const muscleStr = muscles.join(' ');
  if (qWords.some(qw => muscleStr.includes(qw))) return 1;

  return 0;
}

function formatEquipment(ex: ZealExercise): string {
  const first = (ex.equipment_required ?? [])[0];
  if (!first || first === 'bodyweight') return '';
  return first.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export default function AddToWorkoutSheet({ visible, mode, workoutStyle, muscleGroupFilter, swapSourceExercise, onClose, onAdd }: Props) {
  const { colors, accent } = useZealTheme();

  const isSwapMode = swapSourceExercise != null;
  const safety = useSafetyFilter();
  const gear = useGearFilter();
  const { exercisePreferences } = useAppContext();

  const [activeMode, setActiveMode] = useState<AddMode>(mode);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState<ZealExercise[]>([]);

  useEffect(() => {
    if (visible) {
      setActiveMode(mode);
      setSearch(isSwapMode ? '' : (muscleGroupFilter ?? ''));
      setPending([]);
    }
  }, [visible, mode, muscleGroupFilter, isSwapMode]);

  const recommendations = useMemo<ZealExercise[]>(() => {
    if (!swapSourceExercise) return [];
    return getRecommendations(swapSourceExercise, safety, gear, exercisePreferences);
  }, [swapSourceExercise, safety, gear, exercisePreferences]);

  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    const db = getZealExerciseDatabase();
    return db
      .filter(ex => !isNever(ex.id, exercisePreferences))
      .map(ex => ({ ex, score: fuzzyScore(search, ex) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 15)
      .map(({ ex }) => ex);
  }, [search, exercisePreferences]);

  const defaults = useMemo(() => getStyleDefaults(workoutStyle), [workoutStyle]);

  const handleSelectForSingle = useCallback((ex: ZealExercise) => {
    const we = zealExToWorkoutExercise(ex, workoutStyle, null, null);
    onAdd([we]);
    onClose();
  }, [workoutStyle, onAdd, onClose]);

  const handleAddToPending = useCallback((ex: ZealExercise) => {
    setPending(prev => {
      if (prev.some(p => p.id === ex.id)) return prev;
      return [...prev, ex];
    });
    setSearch('');
  }, []);

  const handleRemovePending = useCallback((id: string) => {
    setPending(prev => prev.filter(p => p.id !== id));
  }, []);

  const handleConfirmGroup = useCallback(() => {
    if (pending.length < 2) return;
    const groupId = generateId();
    const groupType: WorkoutExercise['groupType'] = activeMode === 'superset' ? 'superset' : 'circuit';
    const exercises = pending.map(ex => zealExToWorkoutExercise(ex, workoutStyle, groupType, groupId));
    onAdd(exercises);
    onClose();
  }, [pending, activeMode, workoutStyle, onAdd, onClose]);

  const handleSwitchMode = useCallback((m: AddMode) => {
    setActiveMode(m);
    setSearch('');
    setPending([]);
  }, []);

  const groupName = activeMode === 'superset' ? 'Superset' : 'Circuit';

  const primaryMuscleLabel = (ex: ZealExercise) => {
    const m = (ex.primary_muscles ?? [])[0] ?? '';
    return m.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const sourceMuscleName = swapSourceExercise
    ? swapSourceExercise.muscleGroup.split(',')[0].trim()
    : '';

  const exerciseRow = (ex: ZealExercise) => {
    const equipLabel = formatEquipment(ex);
    const caution = [safety.caution(ex), gear.caution(ex)].filter(Boolean).join(' · ');
    const isPending = pending.some(p => p.id === ex.id);
    return (
      <ListRow
        key={ex.id}
        label={ex.name}
        subtitle={[primaryMuscleLabel(ex), equipLabel, caution].filter(Boolean).join(' · ')}
        chevron={!isPending}
        trailing={isPending ? <PlatformIcon name="check-circle" size={16} color={accent} /> : undefined}
        onPress={() => (isSwapMode || activeMode === 'exercise' ? handleSelectForSingle(ex) : handleAddToPending(ex))}
      />
    );
  };

  // Mode switch and search sit in the header so they never scroll away.
  const headerExtra = (
    <View style={styles.headerExtra}>
      {isSwapMode ? (
        <Text style={[text.footnote, styles.replacing, { color: colors.textSecondary }]} numberOfLines={1}>
          Replacing {swapSourceExercise?.name ?? ''}
        </Text>
      ) : (
        <InsightsSegments
          items={[{ key: 'exercise', label: 'Exercise' }, { key: 'superset', label: 'Superset' }, { key: 'circuit', label: 'Circuit' }]}
          value={activeMode}
          onChange={handleSwitchMode}
          testIDPrefix="add-mode"
        />
      )}
      <View style={styles.search}>
        <GroupedSection style={styles.searchGroup}>
          <SearchRow
            value={search}
            onChangeText={setSearch}
            placeholder={
              isSwapMode
                ? 'Search any exercise...'
                : activeMode === 'exercise'
                  ? 'Search exercises...'
                  : `Search to add to ${activeMode}...`
            }
            autoFocus={!isSwapMode}
          />
        </GroupedSection>
      </View>
    </View>
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title={isSwapMode ? 'Swap Exercise' : 'Add to Workout'}
      headerExtra={headerExtra}
      hasTextInput
      snapPoints={['75%']}
      // Full height on iOS 27: a short glass sheet let the screen behind show through the hint.
      expand
      groupedBackground
    >
      {/* Pending group (superset/circuit builder) */}
      {!isSwapMode && activeMode !== 'exercise' && pending.length > 0 ? (
        <>
          <GroupedSection
            title={`${groupName} · ${pending.length} exercise${pending.length !== 1 ? 's' : ''}`}
            footer={pending.length < 2 ? `Search for at least 2 exercises to create a ${activeMode}` : undefined}
          >
            {pending.map((ex, i) => (
              <ListRow
                key={ex.id}
                label={ex.name}
                subtitle={`${i + 1} · ${primaryMuscleLabel(ex)}`}
                trailing={
                  <Pressable onPress={() => handleRemovePending(ex.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${ex.name}`}>
                    <PlatformIcon name="trash" size={16} color={colors.textSecondary} />
                  </Pressable>
                }
              />
            ))}
          </GroupedSection>
          <View style={styles.confirm}>
            <Button label={`Add ${groupName} to Workout`} icon="check-circle" onPress={handleConfirmGroup} disabled={pending.length < 2} size="lg" fullWidth />
          </View>
        </>
      ) : null}

      {/* Recommendations — shown in swap mode when no search query */}
      {isSwapMode && recommendations.length > 0 && !search.trim() ? (
        <>
          <GroupedSection title={sourceMuscleName ? `Best matches · ${sourceMuscleName}` : 'Best matches'}>
            {recommendations.slice(0, 3).map(exerciseRow)}
          </GroupedSection>
          {recommendations.length > 3 ? (
            <GroupedSection title="More options">{recommendations.slice(3).map(exerciseRow)}</GroupedSection>
          ) : null}
        </>
      ) : null}

      {searchResults.length > 0 ? <GroupedSection title="Results">{searchResults.map(exerciseRow)}</GroupedSection> : null}

      {search.trim().length > 0 && searchResults.length === 0 ? <EmptyState icon="search" title="No exercises found" /> : null}

      {!search.trim() && !isSwapMode ? (
        activeMode === 'exercise' ? (
          <EmptyState
            icon="dumbbell"
            title="Search for an exercise"
            message={`Type a name or muscle group above — exercises will be added with ${workoutStyle} defaults (${defaults.sets}×${defaults.reps})`}
          />
        ) : (
          <EmptyState
            icon={activeMode === 'superset' ? 'arrow-left-right' : 'rotate-ccw'}
            title={`Build a ${groupName}`}
            message={pending.length === 0
              ? `Search and add 2 or more exercises. They'll be grouped as a ${activeMode}.`
              : pending.length < 2
                ? `${pending.length} exercise selected. Add at least ${2 - pending.length} more.`
                : `${pending.length} exercises selected. Add more, or add the ${activeMode} to your workout.`}
          />
        )
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  headerExtra: { gap: space[3] },
  replacing: { textAlign: 'center', paddingHorizontal: drawerNative.gutter },
  search: { paddingHorizontal: drawerNative.gutter },
  searchGroup: { marginBottom: 0 },
  confirm: { marginBottom: drawerNative.sectionGap },
});
