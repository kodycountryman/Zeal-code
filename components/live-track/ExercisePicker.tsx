/**
 * ExercisePicker — page-sheet modal for adding exercises in Live Track.
 *
 * Three sources:
 *   Recents  — unique exercises from the last 30 days of workout history
 *   Search   — full ZealExercise DB, filtered by name as you type
 *   Custom   — free-text exercise (any name, Phase 2 auto-fill will back-fill DB lookup)
 */
import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { useGearFilter } from '@/hooks/useGearFilter';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { DrawerLookContext } from '@/components/drawers/drawerLook';
import { FieldRow, GroupedSection, ListRow, SearchRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import EmptyState from '@/components/ui/EmptyState';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { isNever } from '@/services/exercisePrefs';
import { getZealExerciseDatabase, type ZealExercise } from '@/mocks/exerciseDatabase';
import {
  getTemplates,
  deleteTemplate,
  type WorkoutTemplate,
} from '@/services/workoutTemplateService';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: WorkoutExercise) => void;
  /** Load all exercises from a template at once */
  onLoadTemplate: (exercises: WorkoutExercise[]) => void;
}

type Tab = 'recents' | 'search' | 'templates';

const TABS: { key: Tab; label: string }[] = [
  { key: 'recents', label: 'Recents' },
  { key: 'search', label: 'Search' },
  { key: 'templates', label: 'Templates' },
];

// ─── Converters ──────────────────────────────────────────────────────────────

export function zealToWorkoutExercise(ze: ZealExercise): WorkoutExercise {
  return {
    id: `lt_${ze.id}_${Date.now()}`,
    name: ze.name,
    sets: 3,
    reps: `${ze.rep_range_floor}–${ze.rep_range_ceiling}`,
    rest: `${ze.default_rest_sec}s`,
    muscleGroup: ze.primary_muscles[0] ?? 'Full Body',
    equipment: ze.equipment_required[0] ?? 'None',
    notes: '',
    type: ze.movement_pattern,
    movementType: ze.movement_pattern,
    groupType: null,
    groupId: null,
    suggestedWeight: '',
    lastSessionWeight: '',
    lastSessionReps: '',
    exerciseRef: {
      movement_pattern: ze.movement_pattern,
      equipment_required: ze.equipment_required as string[],
    },
    trackingMetric: ze.tracking_metric.primary,
    executionLogic: ze.execution_logic,
    mediaUrl: ze.media_url ?? '',
  };
}

function customToWorkoutExercise(name: string): WorkoutExercise {
  return {
    id: `lt_custom_${Date.now()}`,
    name: name.trim(),
    sets: 3,
    reps: '8–12',
    rest: '60s',
    muscleGroup: 'Other',
    equipment: 'Other',
    notes: '',
    type: 'Custom',
    movementType: 'other',
    groupType: null,
    groupId: null,
    suggestedWeight: '',
    lastSessionWeight: '',
    lastSessionReps: '',
    exerciseRef: null,
    trackingMetric: 'reps',
    executionLogic: 'bilateral',
    mediaUrl: '',
  };
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function ExercisePicker({ visible, onClose, onSelect, onLoadTemplate }: Props) {
  const { colors, accent } = useZealTheme();
  const { workoutHistory } = useWorkoutTracking();
  const safety = useSafetyFilter();
  const gear = useGearFilter();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<Tab>('recents');
  const [query, setQuery] = useState('');
  const [customText, setCustomText] = useState('');
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);

  // Load templates when the sheet opens
  React.useEffect(() => {
    if (visible) {
      getTemplates().then(setTemplates).catch(() => {});
    }
  }, [visible]);

  // ── Recents: unique exercises from the last 30 days ───────────────────────
  const recentExercises = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const seen = new Set<string>();
    const result: { name: string; muscleGroup: string }[] = [];
    for (const log of workoutHistory) {
      if (new Date(log.date).getTime() < cutoff) break; // history is newest-first
      for (const ex of log.exercises) {
        const key = ex.exerciseName.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          result.push({ name: ex.exerciseName, muscleGroup: ex.muscleGroup });
        }
      }
    }
    return result.slice(0, 25);
  }, [workoutHistory]);

  // ── DB search ─────────────────────────────────────────────────────────────
  const { exercisePreferences } = useAppContext();
  const allExercises = useMemo(() => getZealExerciseDatabase().filter((e) => !isNever(e.id, exercisePreferences)), [exercisePreferences]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Before anything is typed the list is a suggestion, so it only offers what suits the profile.
    if (!q) return allExercises.filter(e => safety.isSafe(e) && gear.canDo(e)).slice(0, 40);
    return allExercises
      .filter(e =>
        e.name.toLowerCase().includes(q) ||
        (e.aliases ?? []).some(a => a.toLowerCase().includes(q)) ||
        (e.primary_muscles ?? []).some(m => m.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [allExercises, query, safety, gear]);

  const handleSelectRecent = useCallback((name: string, muscleGroup: string) => {
    // Try to look up in DB for full data; fall back to minimal object
    const dbMatch = allExercises.find(e => e.name.toLowerCase() === name.toLowerCase());
    if (dbMatch) {
      onSelect(zealToWorkoutExercise(dbMatch));
    } else {
      onSelect({
        id: `lt_recent_${Date.now()}`,
        name,
        sets: 3,
        reps: '8–12',
        rest: '60s',
        muscleGroup,
        equipment: 'Other',
        notes: '',
        type: 'Custom',
        movementType: 'other',
        groupType: null,
        groupId: null,
        suggestedWeight: '',
        lastSessionWeight: '',
        lastSessionReps: '',
        exerciseRef: null,
        trackingMetric: 'reps',
        executionLogic: 'bilateral',
        mediaUrl: '',
      });
    }
    handleClose();
  }, [allExercises, onSelect]);

  const handleSelectDB = useCallback((ze: ZealExercise) => {
    onSelect(zealToWorkoutExercise(ze));
    handleClose();
  }, [onSelect]);

  const handleAddCustom = useCallback(() => {
    const name = customText.trim();
    if (!name) return;
    onSelect(customToWorkoutExercise(name));
    setCustomText('');
    handleClose();
  }, [customText, onSelect]);

  const handleLoadTemplate = useCallback((template: WorkoutTemplate) => {
    // Re-ID each exercise so multiple loads of the same template don't collide
    const reIded = template.exercises.map(ex => ({
      ...ex,
      id: `lt_tmpl_${ex.id}_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    }));
    onLoadTemplate(reIded);
    handleClose();
  }, [onLoadTemplate]);

  const handleDeleteTemplate = useCallback((id: string) => {
    deleteTemplate(id).then(() =>
      getTemplates().then(setTemplates)
    ).catch(() => {});
  }, []);

  const handleTab = useCallback((tab: Tab) => setActiveTab(tab), []);

  const handleClose = useCallback(() => {
    setQuery('');
    setCustomText('');
    setActiveTab('recents');
    onClose();
  }, [onClose]);

  // ── Render ────────────────────────────────────────────────────────────────
  const addIcon = <PlatformIcon name="plus" size={18} color={accent} />;

  const emptyNote = (title: string, message: string, icon: 'clock' | 'bookmark') => (
    <EmptyState icon={icon} title={title} message={message} />
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={handleClose}
    >
      <DrawerLookContext.Provider value="native">
        <KeyboardAvoidingView
          style={[styles.root, { backgroundColor: colors.background }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.header}>
            <DrawerHeader title="Add Exercise" onClose={handleClose} />
            <InsightsSegments items={TABS} value={activeTab} onChange={handleTab} testIDPrefix="picker-tab" />
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {activeTab === 'recents' &&
              (recentExercises.length === 0 ? (
                emptyNote('No recent exercises yet', 'Search or add a custom exercise below.', 'clock')
              ) : (
                <GroupedSection title="Last 30 days">
                  {recentExercises.map(item => (
                    <ListRow
                      key={item.name}
                      label={item.name}
                      subtitle={item.muscleGroup}
                      trailing={addIcon}
                      onPress={() => handleSelectRecent(item.name, item.muscleGroup)}
                    />
                  ))}
                </GroupedSection>
              ))}

            {activeTab === 'search' && (
              <>
                <GroupedSection>
                  <SearchRow
                    plain
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search exercises or muscle"
                    returnKeyType="search"
                    autoFocus
                  />
                </GroupedSection>
                {searchResults.length > 0 ? (
                  <GroupedSection>
                    {searchResults.map(item => (
                      <ListRow
                        key={item.id}
                        label={item.name}
                        subtitle={[`${item.primary_muscles[0]} · ${item.equipment_required[0] ?? 'bodyweight'}`.replace(/_/g, ' '), safety.caution(item), gear.caution(item)].filter(Boolean).join(' · ')}
                        trailing={addIcon}
                        onPress={() => handleSelectDB(item)}
                      />
                    ))}
                  </GroupedSection>
                ) : null}
              </>
            )}

            {activeTab === 'templates' &&
              (templates.length === 0 ? (
                emptyNote('No saved templates yet', 'Finish a Live Track session and save it as a template.', 'bookmark')
              ) : (
                <GroupedSection footer="Tap a template to load it.">
                  {templates.map(item => (
                    <ListRow
                      key={item.id}
                      label={item.name}
                      subtitle={[
                        `${item.exerciseCount} exercise${item.exerciseCount !== 1 ? 's' : ''}`,
                        item.muscleGroups.slice(0, 3).join(', '),
                      ].filter(Boolean).join(' · ')}
                      trailing={
                        <Pressable
                          onPress={() => handleDeleteTemplate(item.id)}
                          hitSlop={space[3]}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${item.name}`}
                        >
                          <PlatformIcon name="trash" size={16} color={colors.textSecondary} />
                        </Pressable>
                      }
                      onPress={() => handleLoadTemplate(item)}
                    />
                  ))}
                </GroupedSection>
              ))}
          </ScrollView>

          {/* Custom exercise: always visible at the bottom */}
          <View style={[styles.custom, { paddingBottom: insets.bottom }]}>
            <GroupedSection style={styles.customSection}>
              <FieldRow
                label="Custom"
                value={customText}
                onChangeText={setCustomText}
                placeholder="Exercise name"
                returnKeyType="done"
                onSubmitEditing={handleAddCustom}
              />
              {customText.trim() ? <ListRow label="Add custom exercise" icon="plus" onPress={handleAddCustom} /> : null}
            </GroupedSection>
          </View>
        </KeyboardAvoidingView>
      </DrawerLookContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingTop: space[4], paddingBottom: space[3], gap: space[3] },
  list: { flex: 1 },
  listContent: { paddingHorizontal: drawerNative.gutter, paddingTop: drawerNative.contentTop },
  custom: { paddingHorizontal: drawerNative.gutter, paddingTop: space[2] },
  customSection: { marginBottom: space[2] },
});
