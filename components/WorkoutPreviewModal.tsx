import React, { memo, useCallback } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';

interface Props {
  visible: boolean;
  onClose: () => void;
  onGoToWorkout: () => void;
}

function groupExercises(exercises: WorkoutExercise[]): (WorkoutExercise | WorkoutExercise[])[] {
  const result: (WorkoutExercise | WorkoutExercise[])[] = [];
  const visited = new Set<string>();

  for (const ex of exercises) {
    if (visited.has(ex.id)) continue;
    if (ex.groupId) {
      const group = exercises.filter((item) => item.groupId === ex.groupId);
      group.forEach((item) => visited.add(item.id));
      result.push(group);
    } else {
      visited.add(ex.id);
      result.push(ex);
    }
  }

  return result;
}

const GROUP_TITLES = { superset: 'Superset', circuit: 'Circuit', rounds: 'Rounds' } as const;

/** Runs of single exercises share one section; each superset or circuit gets its own. */
function toSections(exercises: WorkoutExercise[]) {
  const sections: { title: string; items: WorkoutExercise[]; single: boolean }[] = [];
  for (const item of groupExercises(exercises)) {
    if (Array.isArray(item)) {
      sections.push({ title: GROUP_TITLES[item[0]?.groupType ?? 'rounds'], items: item, single: false });
      continue;
    }
    const last = sections[sections.length - 1];
    if (last?.single) last.items.push(item);
    else sections.push({ title: 'Exercises', items: [item], single: true });
  }
  return sections;
}

function WorkoutPreviewModal({ visible, onClose, onGoToWorkout }: Props) {
  const { accent } = useZealTheme();
  const tracking = useWorkoutTracking();

  const workout = tracking.currentGeneratedWorkout;
  const isGenerating = tracking.isGeneratingWorkout && !workout;
  const warmupCount = workout?.warmup?.length ?? 0;

  const handleGoToWorkout = useCallback(() => {
    onClose();
    onGoToWorkout();
  }, [onClose, onGoToWorkout]);

  const goButton = (testID: string) => (
    <View style={styles.footer}>
      <Button label="Go to Workout" onPress={handleGoToWorkout} size="lg" fullWidth testID={testID} />
    </View>
  );

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Today's Workout"
      expand
      groupedBackground
      pinnedFooter={workout ? goButton('preview-go-to-workout') : isGenerating ? undefined : goButton('preview-go-to-workout-empty')}
    >
      {!workout ? (
        <>
          <EmptyState
            icon="dumbbell"
            title={isGenerating ? 'Building your workout...' : 'Workout not generated yet'}
            message={isGenerating ? 'Tailoring to your goals and equipment' : "Head to the Workout tab to generate today's session"}
          />
          {isGenerating ? <ActivityIndicator color={accent} /> : null}
        </>
      ) : (
        <>
          <GroupedSection title={workout.split}>
            <ListRow label="Style" value={workout.style} />
            <ListRow label="Duration" value={`${workout.estimatedDuration ?? '~45'} min`} />
            <ListRow label="Exercises" value={String(workout.workout?.length ?? 0)} />
            {warmupCount > 0 ? <ListRow label="Warm-up" value={String(warmupCount)} /> : null}
          </GroupedSection>

          {toSections(workout.workout ?? []).map((section) => (
            <GroupedSection key={section.items[0].id} title={section.title}>
              {section.items.map((ex) => (
                <ListRow
                  key={ex.id}
                  label={ex.name}
                  subtitle={[ex.muscleGroup, ex.rest && ex.rest !== 'None' ? `${ex.rest} rest` : null].filter(Boolean).join(' · ')}
                  value={`${ex.sets} × ${ex.reps}`}
                />
              ))}
            </GroupedSection>
          ))}
        </>
      )}
    </Drawer>
  );
}

export default memo(WorkoutPreviewModal);

const styles = StyleSheet.create({
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
});
