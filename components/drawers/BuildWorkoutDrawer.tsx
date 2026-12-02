import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { FieldRow, GroupedSection, ListRow, SearchRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

import { useZealTheme, useAppContext, type SavedWorkout } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import EmptyState from '@/components/ui/EmptyState';
import { getExerciseDatabase, type Exercise } from '@/mocks/exerciseDatabase';

interface Props {
  visible: boolean;
  onClose: () => void;
  onLoadWorkout: (workout: SavedWorkout) => void;
}

type TabKey = 'build' | 'saved';
type AddMode = 'exercise' | 'superset' | 'circuit' | null;
type FilterKey = 'recent' | 'all' | 'az';

interface BuildExercise {
  id: string;
  exerciseId: string;
  name: string;
  groupType: 'superset' | 'circuit' | null;
  groupLabel: string | null;
}

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
}

export default function BuildWorkoutDrawer({ visible, onClose, onLoadWorkout }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const [tab, setTab] = useState<TabKey>('build');
  const [workoutName, setWorkoutName] = useState('Custom Workout');
  const [exercises, setExercises] = useState<BuildExercise[]>([]);
  const [addMode, setAddMode] = useState<AddMode>(null);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [groupLabel, setGroupLabel] = useState('');

  const [savedSearch, setSavedSearch] = useState('');
  const [savedFilter, setSavedFilter] = useState<FilterKey>('recent');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setTab('build');
      setWorkoutName('Custom Workout');
      setExercises([]);
      setAddMode(null);
      setExerciseSearch('');
      setGroupLabel('');
      setSavedSearch('');
      setSavedFilter('recent');
      setEditingId(null);
    }
  }, [visible]);

  const searchResults = useMemo(() => {
    if (!exerciseSearch.trim()) return [];
    const q = exerciseSearch.toLowerCase();
    return getExerciseDatabase().filter(ex =>
      ex.name.toLowerCase().includes(q) ||
      ex.primaryMuscles.some(m => m.toLowerCase().includes(q))
    ).slice(0, 15);
  }, [exerciseSearch]);

  const handleAddExercise = useCallback((ex: Exercise) => {
    const newEx: BuildExercise = {
      id: generateId(),
      exerciseId: ex.id,
      name: ex.name,
      groupType: addMode === 'superset' ? 'superset' : addMode === 'circuit' ? 'circuit' : null,
      groupLabel: addMode === 'superset' || addMode === 'circuit' ? (groupLabel || (addMode === 'superset' ? 'SUPERSET' : 'CIRCUIT')) : null,
    };
    setExercises(prev => [...prev, newEx]);
    setExerciseSearch('');
  }, [addMode, groupLabel]);

  const handleRemoveExercise = useCallback((id: string) => {
    setExercises(prev => prev.filter(e => e.id !== id));
  }, []);

  const handleMoveUp = useCallback((index: number) => {
    if (index <= 0) return;
    setExercises(prev => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
  }, []);

  const handleMoveDown = useCallback((index: number) => {
    setExercises(prev => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      [next[index], next[index + 1]] = [next[index + 1], next[index]];
      return next;
    });
  }, []);

  const handleSetAddMode = useCallback((mode: AddMode) => {
    if (addMode === mode) {
      setAddMode(null);
      setGroupLabel('');
    } else {
      setAddMode(mode);
      setGroupLabel(mode === 'superset' ? 'SUPERSET' : mode === 'circuit' ? 'CIRCUIT' : '');
    }
    setExerciseSearch('');
  }, [addMode]);

  const canSave = workoutName.trim().length > 0 && exercises.length > 0;

  const handleSave = useCallback(() => {
    if (!canSave) return;
    if (!hasPro && !editingId && ctx.savedWorkouts.length >= 1) {
      showProGate('savedWorkouts', openPaywall);
      return;
    }
    const newWorkout: SavedWorkout = {
      id: editingId ?? generateId(),
      name: workoutName.trim(),
      exercises: exercises.map(e => ({ exerciseId: e.exerciseId, name: e.name })),
      defaultFocus: 'Custom',
      createdAt: editingId ? (ctx.savedWorkouts.find(w => w.id === editingId)?.createdAt ?? new Date().toISOString()) : new Date().toISOString(),
      lastUsed: new Date().toISOString(),
    };
    let updated: SavedWorkout[];
    if (editingId) {
      updated = ctx.savedWorkouts.map(w => w.id === editingId ? newWorkout : w);
    } else {
      updated = [newWorkout, ...ctx.savedWorkouts];
    }
    ctx.saveSavedWorkouts(updated);
    setEditingId(null);
    setTab('saved');
  }, [canSave, workoutName, exercises, editingId, ctx]);

  const handleDeleteSaved = useCallback((id: string) => {
    const updated = ctx.savedWorkouts.filter(w => w.id !== id);
    ctx.saveSavedWorkouts(updated);
  }, [ctx]);

  const handleEditSaved = useCallback((workout: SavedWorkout) => {
    setEditingId(workout.id);
    setWorkoutName(workout.name);
    setExercises(workout.exercises.map(e => ({
      id: generateId(),
      exerciseId: e.exerciseId,
      name: e.name,
      groupType: null,
      groupLabel: null,
    })));
    setTab('build');
  }, []);

  const handleLoadForToday = useCallback((workout: SavedWorkout) => {
    const updated = ctx.savedWorkouts.map(w =>
      w.id === workout.id ? { ...w, lastUsed: new Date().toISOString() } : w
    );
    ctx.saveSavedWorkouts(updated);
    onLoadWorkout(workout);
    onClose();
  }, [ctx, onLoadWorkout, onClose]);

  const filteredSaved = useMemo(() => {
    let list = [...ctx.savedWorkouts];
    if (savedSearch.trim()) {
      const q = savedSearch.toLowerCase();
      list = list.filter(w => w.name.toLowerCase().includes(q));
    }
    if (savedFilter === 'recent') {
      list.sort((a, b) => new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime());
    } else if (savedFilter === 'az') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [ctx.savedWorkouts, savedSearch, savedFilter]);

  const modeName = addMode === 'superset' ? 'Superset' : addMode === 'circuit' ? 'Circuit' : 'Exercise';
  const groupRow = (mode: 'superset' | 'circuit', label: string, icon: 'arrow-left-right' | 'rotate-ccw') => (
    <ListRow
      label={label}
      icon={icon}
      iconColor={hasPro ? undefined : colors.textMuted}
      value={hasPro ? undefined : 'Pro'}
      trailing={addMode === mode ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : undefined}
      onPress={() => (hasPro ? handleSetAddMode(mode) : showProGate('supersets', openPaywall))}
    />
  );

  const reorderButton = (icon: 'chevron-up' | 'chevron-down', label: string, disabled: boolean, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={disabled ? styles.faded : null}>
      <PlatformIcon name={icon} size={14} color={colors.textSecondary} />
    </Pressable>
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title={editingId ? 'Edit workout' : 'Workouts'}
      onDone={tab === 'build' ? handleSave : undefined}
      doneDisabled={!canSave}
      doneTestID="build-save"
      headerExtra={
        <InsightsSegments
          items={[{ key: 'build', label: 'Build new' }, { key: 'saved', label: 'Saved' }]}
          value={tab}
          onChange={setTab}
          testIDPrefix="build-tab"
        />
      }
      hasTextInput
      expand
      groupedBackground
    >
      {tab === 'build' ? (
        <>
          <GroupedSection>
            <FieldRow label="Name" value={workoutName} onChangeText={setWorkoutName} placeholder="Workout name" />
          </GroupedSection>

          <GroupedSection title="Add">
            <ListRow
              label="Exercise"
              icon="plus"
              trailing={addMode === 'exercise' ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : undefined}
              onPress={() => handleSetAddMode('exercise')}
            />
            {groupRow('superset', 'Superset', 'arrow-left-right')}
            {groupRow('circuit', 'Circuit', 'rotate-ccw')}
          </GroupedSection>

          {addMode !== null ? (
            <GroupedSection title={`Add to ${modeName.toLowerCase()}`}>
              <SearchRow
                value={exerciseSearch}
                onChangeText={setExerciseSearch}
                placeholder="Search exercises"
                autoFocus
              />
              {searchResults.map((ex) => (
                <ListRow key={ex.id} label={ex.name} subtitle={ex.primaryMuscles[0]} onPress={() => handleAddExercise(ex)} />
              ))}
              <ListRow label="Done adding" icon="check" onPress={() => { setAddMode(null); setGroupLabel(''); setExerciseSearch(''); }} />
            </GroupedSection>
          ) : null}

          {exercises.length > 0 ? (
            <GroupedSection title="Exercises" footer="The checkmark saves this workout.">
              {exercises.map((ex, idx) => (
                <View key={ex.id} style={styles.exerciseRow}>
                  <View style={styles.reorder}>
                    {reorderButton('chevron-up', `Move ${ex.name} up`, idx === 0, () => handleMoveUp(idx))}
                    {reorderButton('chevron-down', `Move ${ex.name} down`, idx === exercises.length - 1, () => handleMoveDown(idx))}
                  </View>
                  <View style={styles.exerciseText}>
                    <Text style={[text.body, { color: colors.text }]}>{ex.name}</Text>
                    {ex.groupType ? <Text style={[text.footnote, { color: accent }]}>{ex.groupLabel}</Text> : null}
                  </View>
                  <Pressable onPress={() => handleRemoveExercise(ex.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${ex.name}`}>
                    <PlatformIcon name="x" size={16} color={colors.textSecondary} />
                  </Pressable>
                </View>
              ))}
            </GroupedSection>
          ) : (
            <Text style={[text.footnote, styles.hint, { color: colors.textSecondary }]}>Add exercises to save.</Text>
          )}
        </>
      ) : (
        <>
          <GroupedSection>
            <SearchRow value={savedSearch} onChangeText={setSavedSearch} placeholder="Search workouts" />
          </GroupedSection>

          <View style={styles.filters}>
            <InsightsSegments
              items={[{ key: 'recent', label: 'Recent' }, { key: 'all', label: 'All' }, { key: 'az', label: 'A-Z' }]}
              value={savedFilter}
              onChange={setSavedFilter}
            />
          </View>

          {!hasPro && ctx.savedWorkouts.length >= 1 ? (
            <GroupedSection>
              <ListRow label="Save unlimited workouts" subtitle="Upgrade to Pro" icon="crown" iconColor={PRO_GOLD} chevron onPress={() => showProGate('savedWorkouts', openPaywall)} />
            </GroupedSection>
          ) : null}

          {filteredSaved.length === 0 ? (
            <EmptyState icon="dumbbell" title="No saved workouts yet" />
          ) : (
            filteredSaved.map((workout) => (
              <GroupedSection
                key={workout.id}
                title={workout.name}
                footer={`${workout.defaultFocus} · ${workout.exercises.length} exercise${workout.exercises.length !== 1 ? 's' : ''} · used ${new Date(workout.lastUsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
              >
                <ListRow label="Load for today" icon="play" onPress={() => handleLoadForToday(workout)} />
                <ListRow label="Edit" icon="pencil" onPress={() => handleEditSaved(workout)} />
                <ListRow label="Delete" icon="trash" destructive onPress={() => handleDeleteSaved(workout.id)} />
              </GroupedSection>
            ))
          )}
        </>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: drawerNative.rowMinHeight,
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: space[2],
  },
  reorder: { gap: space[2] },
  exerciseText: { flex: 1 },
  faded: { opacity: 0.25 },
  hint: { textAlign: 'center' },
  // The segmented control brings its own side margin; the drawer already has one.
  filters: { marginHorizontal: -space[4], marginBottom: drawerNative.sectionGap },
});
