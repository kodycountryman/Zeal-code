import React, { memo, useCallback, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import EmptyState from '@/components/ui/EmptyState';
import Card from '@/components/ui/Card';
import MuscleMap from '@/components/exercise/MuscleMap';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { drawerNative } from '@/theme/drawer';
import { circle, radius, space } from '@/theme/shape';
import { MUSCLE_MAP, withAlpha } from '@/theme/color';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';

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

/** Broad muscle names the body map has no single part for. */
const BROAD_MUSCLES: Record<string, string[]> = {
  back: ['upper_back'],
  arms: ['biceps', 'triceps'],
  legs: ['quads', 'hamstrings'],
  posterior_chain: ['hamstrings', 'glutes', 'lower_back'],
};

/** Sets per muscle, strongest first. */
function muscleSets(exercises: WorkoutExercise[]) {
  const totals = new Map<string, number>();
  for (const ex of exercises) {
    if (ex.muscleGroup) totals.set(ex.muscleGroup, (totals.get(ex.muscleGroup) ?? 0) + (ex.sets || 1));
  }
  return [...totals.entries()].sort((a, b) => b[1] - a[1]);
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
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const [warmupOpen, setWarmupOpen] = useState(false);

  const workout = tracking.currentGeneratedWorkout;
  const isGenerating = tracking.isGeneratingWorkout && !workout;
  const exercises = workout?.workout ?? [];
  const warmup = workout?.warmup ?? [];
  const muscles = muscleSets(exercises);
  const most = muscles[0]?.[1] ?? 1;
  const weights: Record<string, number> = {};
  for (const [name, sets] of muscles) {
    const key = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
    for (const part of BROAD_MUSCLES[key] ?? [key]) weights[part] = Math.max(weights[part] ?? 0, sets / most);
  }
  const mapTone = MUSCLE_MAP[isDark ? 'dark' : 'light'];

  const handleGoToWorkout = useCallback(() => {
    onClose();
    onGoToWorkout();
  }, [onClose, onGoToWorkout]);

  const footer = (label: string, testID: string) => (
    <View style={styles.footer}>
      <Button label={label} icon={workout ? 'play' : undefined} onPress={handleGoToWorkout} size="lg" fullWidth testID={testID} />
    </View>
  );

  let number = 0;

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Today's Workout"
      expand
      groupedBackground
      pinnedFooter={workout
        ? footer(tracking.isWorkoutActive ? 'Resume Workout' : 'Start Workout', 'preview-go-to-workout')
        : isGenerating ? undefined : footer('Go to Workout', 'preview-go-to-workout-empty')}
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
        <View style={styles.stack}>
          <Card>
            <View style={styles.hero}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{workout.split}</Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {`${workout.style} · ${workout.estimatedDuration ?? '~45'} min · ${exercises.length} exercises`}
              </Text>
              {muscles.length ? (
                <>
                  <View style={styles.map}>
                    <MuscleMap weights={weights} accent={accent} base={mapTone.silhouette} idle={mapTone.idle} labelColor={colors.textMuted} figureWidth={108} hideLabels />
                  </View>
                  <View style={styles.chips}>
                    {muscles.slice(0, 4).map(([name, sets]) => (
                      <View key={name} style={[styles.chip, { backgroundColor: colors.glass.chip }]}>
                        <Text style={[styles.sub, { color: colors.text }]}>{name}</Text>
                        <Text style={[styles.sub, { color: colors.textSecondary }]}>{sets} sets</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          </Card>

          {warmup.length ? (
            <Card>
              <Pressable style={styles.warmup} onPress={() => setWarmupOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: warmupOpen }} testID="preview-warmup">
                <PlatformIcon name="flame" size={16} color={colors.textSecondary} />
                <Text style={[styles.name, styles.flex, { color: colors.text }]}>Warm-up</Text>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>{warmup.length} moves</Text>
                <PlatformIcon name={warmupOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textSecondary} />
              </Pressable>
              {warmupOpen ? (
                <View style={styles.warmupList}>
                  {warmup.map((move, i) => <Text key={`${move.name}-${i}`} style={[styles.sub, { color: colors.textSecondary }]}>{move.name}</Text>)}
                </View>
              ) : null}
            </Card>
          ) : null}

          {toSections(exercises).map((section) => (
            <Card key={section.items[0].id}>
              <View style={styles.list}>
                {section.single ? null : <Text style={[styles.sub, { color: accent }]}>{section.title}</Text>}
                {section.items.map((ex) => {
                  number += 1;
                  return (
                    <View key={ex.id} style={styles.row} accessible>
                      <View style={[styles.badge, { backgroundColor: withAlpha(accent, 0.18) }]}>
                        <Text style={[styles.badgeText, { color: accent }]}>{number}</Text>
                      </View>
                      <View style={styles.flex}>
                        <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>{ex.name}</Text>
                        <Text style={[styles.sub, { color: colors.textSecondary }]}>
                          {[ex.muscleGroup, ex.rest && ex.rest !== 'None' ? `${ex.rest} rest` : null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Text style={[styles.volume, { color: colors.text }]}>{`${ex.sets} × ${ex.reps}`}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          ))}
        </View>
      )}
    </Drawer>
  );
}

export default memo(WorkoutPreviewModal);

const styles = StyleSheet.create({
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2] },
  stack: { gap: space[3], marginBottom: drawerNative.sectionGap },
  hero: { alignItems: 'center', gap: space[1] },
  title: { fontSize: TYPE_SIZE.display, fontFamily: 'Outfit_800ExtraBold' },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular },
  map: { marginTop: space[3], marginBottom: space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[2] },
  chip: { flexDirection: 'row', gap: space[1], borderRadius: radius.pill, paddingHorizontal: space[3], paddingVertical: space[1] },
  warmup: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  warmupList: { gap: space[2], marginTop: space[3] },
  list: { gap: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  badge: { ...circle(28), alignItems: 'center', justifyContent: 'center' },
  badgeText: { ...IOS_TEXT.footnote, ...FONT.bold },
  flex: { flex: 1 },
  name: { ...IOS_TEXT.body, ...FONT.semibold },
  volume: { ...IOS_TEXT.body, ...FONT.bold, fontVariant: ['tabular-nums'] },
});
