import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow, SearchRow } from '@/components/drawers/GroupedList';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { useGearFilter } from '@/hooks/useGearFilter';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { zealExToWorkoutExercise } from '@/components/AddToWorkoutSheet';
import { showProGate } from '@/services/proGate';
import { getZealExerciseDatabase, type ZealExercise, type MuscleGroup, type EquipmentId } from '@/mocks/exerciseDatabase';
import ExerciseDetailDrawer from '@/components/drawers/ExerciseDetailDrawer';
import type { WorkoutExercise } from '@/services/workoutEngine';
import type { AppIconName } from '@/constants/iconMap';
import { SEMANTIC, ON_ACCENT } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type TabId = 'muscle' | 'equipment';

interface Props {
  visible: boolean;
  onClose: () => void;
  onBack?: () => void;
}

interface MuscleGroupCategory {
  id: string;
  label: string;
  muscleGroups?: MuscleGroup[];
  isCardio?: boolean;
  isMobility?: boolean;
}

interface EquipmentBucket {
  id: string;
  label: string;
}

interface EquipCategory {
  id: string;
  label: string;
}

const MUSCLE_CATEGORIES: MuscleGroupCategory[] = [
  { id: 'chest', label: 'Chest', muscleGroups: ['chest', 'upper_chest', 'lower_chest'] },
  { id: 'back', label: 'Back', muscleGroups: ['lats', 'upper_back', 'lower_back', 'traps', 'rhomboids'] },
  { id: 'shoulders', label: 'Shoulders', muscleGroups: ['front_delt', 'side_delt', 'rear_delt'] },
  { id: 'arms', label: 'Arms', muscleGroups: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'Legs & Glutes', muscleGroups: ['quads', 'hamstrings', 'glutes', 'hip_flexors', 'adductors', 'abductors', 'calves'] },
  { id: 'core', label: 'Core', muscleGroups: ['core', 'obliques', 'transverse_abdominis', 'pelvic_floor'] },
  { id: 'cardio', label: 'Cardio & Conditioning', isCardio: true },
  { id: 'mobility', label: 'Mobility & Stretch', isMobility: true },
];

const EQUIP_BUCKETS: EquipmentBucket[] = [
  { id: 'barbell', label: 'Barbell' },
  { id: 'machine_cable', label: 'Machine & Cable' },
  { id: 'dumbbell_kb', label: 'Dumbbell & KB' },
  { id: 'bodyweight', label: 'Bodyweight' },
];

const EQUIP_CATEGORIES: EquipCategory[] = [
  { id: 'barbell',      label: 'Barbells' },
  { id: 'dumbbell_kb',  label: 'Dumbbells & KB' },
  { id: 'bodyweight',   label: 'Body Weight' },
  { id: 'cardio_equip', label: 'Cardio' },
  { id: 'machine_cable', label: 'Machines & Cable' },
  { id: 'other',        label: 'Other' },
];

const BARBELL_EQUIP = new Set<EquipmentId>(['barbell', 'squat_rack', 'power_rack', 'ez_curl_bar', 'trap_bar', 'smith_machine']);
const MACHINE_CABLE_EQUIP = new Set<EquipmentId>(['cable_machine', 'lat_pulldown_machine', 'leg_press_machine', 'leg_curl_machine', 'leg_extension_machine', 'pec_deck_machine', 'chest_press_machine', 'shoulder_press_machine', 'seated_row_machine', 'hack_squat_machine', 'lateral_raise_machine', 'roman_chair']);
const DUMBBELL_KB_EQUIP = new Set<EquipmentId>(['dumbbell', 'kettlebell']);

function getEquipmentBucket(ex: ZealExercise): string {
  const equip = ex.equipment_required.filter(e => e !== 'bodyweight');
  if (equip.length === 0) return 'bodyweight';
  if (equip.some(e => BARBELL_EQUIP.has(e))) return 'barbell';
  if (equip.some(e => MACHINE_CABLE_EQUIP.has(e))) return 'machine_cable';
  if (equip.some(e => DUMBBELL_KB_EQUIP.has(e))) return 'dumbbell_kb';
  return 'bodyweight';
}

function getEquipTabBucket(ex: ZealExercise): string {
  // Cardio/plyometric movement → Cardio bucket
  if (ex.movement_pattern === 'cardio' || ex.movement_pattern === 'plyometric') return 'cardio_equip';
  const equip = ex.equipment_required.filter(e => e !== 'bodyweight');
  if (equip.length === 0) return 'bodyweight';
  if (equip.some(e => BARBELL_EQUIP.has(e))) return 'barbell';
  if (equip.some(e => MACHINE_CABLE_EQUIP.has(e))) return 'machine_cable';
  if (equip.some(e => DUMBBELL_KB_EQUIP.has(e))) return 'dumbbell_kb';
  return 'other';
}

function getMuscleCategory(ex: ZealExercise): string {
  if (ex.movement_pattern === 'mobility' || ex.movement_pattern === 'pilates') return 'mobility';
  if (ex.movement_pattern === 'cardio' || ex.movement_pattern === 'plyometric') return 'cardio';
  for (const cat of MUSCLE_CATEGORIES) {
    if (cat.muscleGroups && ex.primary_muscles.some(m => (cat.muscleGroups as MuscleGroup[]).includes(m))) {
      return cat.id;
    }
  }
  if (ex.eligible_styles.some(s => String(s) === 'cardio' || s === 'hiit' || s === 'hyrox')) return 'cardio';
  if (ex.eligible_styles.some(s => s === 'mobility' || s === 'pilates')) return 'mobility';
  return 'core';
}

function getMovementLabel(ex: ZealExercise): string {
  if (ex.is_compound) return ex.spinal_load === 'heavy' ? 'Heavy Compound' : 'Compound';
  return 'Isolation';
}

const MUSCLE_DISPLAY_MAP: Partial<Record<MuscleGroup, string>> = {
  chest: 'Chest', upper_chest: 'Chest', lower_chest: 'Chest',
  front_delt: 'Shoulders', side_delt: 'Shoulders', rear_delt: 'Rear Delts',
  lats: 'Lats', upper_back: 'Upper Back', lower_back: 'Lower Back',
  traps: 'Traps', rhomboids: 'Back',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes',
  hip_flexors: 'Hip Flexors', adductors: 'Adductors', abductors: 'Abductors', calves: 'Calves',
  core: 'Core', obliques: 'Obliques', transverse_abdominis: 'Core', pelvic_floor: 'Core', neck: 'Neck',
};

function getPrimaryMuscleDisplay(ex: ZealExercise): string {
  return [...new Set(ex.primary_muscles.map(m => MUSCLE_DISPLAY_MAP[m] ?? m))].join(', ');
}

const MUSCLE_ICONS: Record<string, AppIconName> = {
  chest: 'target', back: 'layers', shoulders: 'zap', arms: 'dumbbell',
  legs: 'trending-up', core: 'move', cardio: 'flame', mobility: 'wind',
};
const EQUIP_CATEGORY_ICONS: Record<string, AppIconName> = {
  barbell: 'target', dumbbell_kb: 'dumbbell', bodyweight: 'user',
  cardio_equip: 'flame', machine_cable: 'layers', other: 'zap',
};
const BUCKET_ICONS: Record<string, AppIconName> = {
  barbell: 'target', machine_cable: 'layers', dumbbell_kb: 'dumbbell', bodyweight: 'user',
};

function zealExToWorkoutEx(ex: ZealExercise): WorkoutExercise {
  const primaryMuscle = (ex.primary_muscles ?? [])[0] ?? 'Full Body';
  const muscleLabel = primaryMuscle.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const equipRaw = (ex.equipment_required ?? []).filter((e: string) => e !== 'bodyweight')[0];
  const equipLabel = equipRaw
    ? equipRaw.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    : 'Bodyweight';
  return {
    id: ex.id,
    name: ex.name,
    sets: 3,
    reps: '8-12',
    rest: '60s',
    muscleGroup: muscleLabel,
    equipment: equipLabel,
    notes: '',
    type: 'main',
    movementType: ex.is_compound ? 'moderateCompound' : 'isolation',
    groupType: null,
    groupId: null,
    suggestedWeight: '',
    lastSessionWeight: '',
    lastSessionReps: '',
    mediaUrl: ex.media_url || '',
    exerciseRef: ex,
  };
}

export default function ExerciseCatalogDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const safety = useSafetyFilter();
  const gear = useGearFilter();
  const tracking = useWorkoutTracking();

  const [activeTab, setActiveTab] = useState<TabId>('muscle');
  const [search, setSearch] = useState('');

  // Muscle tab state
  const [expandedMuscle, setExpandedMuscle] = useState<string | null>(null);
  const [expandedEquip, setExpandedEquip] = useState<string | null>(null);

  // Equipment tab state
  const [expandedEquipCat, setExpandedEquipCat] = useState<string | null>(null);

  const [detailExercise, setDetailExercise] = useState<WorkoutExercise | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (visible) {
      setSearch('');
      setExpandedMuscle(null);
      setExpandedEquip(null);
      setExpandedEquipCat(null);
      setActiveTab('muscle');
    }
  }, [visible]);

  const handleTabSwitch = useCallback((tab: TabId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActiveTab(tab);
    setSearch('');
    setExpandedMuscle(null);
    setExpandedEquip(null);
    setExpandedEquipCat(null);
  }, []);

  const allExercises = useMemo(() => getZealExerciseDatabase(), []);

  // ── Muscle tab catalog ─────────────────────────────────────────────────────
  const catalogMap = useMemo(() => {
    const map: Record<string, Record<string, ZealExercise[]>> = {};
    for (const cat of MUSCLE_CATEGORIES) {
      map[cat.id] = {};
      for (const bucket of EQUIP_BUCKETS) map[cat.id][bucket.id] = [];
    }
    for (const ex of allExercises) {
      const muscleId = getMuscleCategory(ex);
      const equipId = getEquipmentBucket(ex);
      if (map[muscleId]) map[muscleId][equipId].push(ex);
    }
    return map;
  }, [allExercises]);

  const filteredCatalog = useMemo(() => {
    if (!search.trim()) return catalogMap;
    const q = search.toLowerCase();
    const result: Record<string, Record<string, ZealExercise[]>> = {};
    for (const cat of MUSCLE_CATEGORIES) {
      result[cat.id] = {};
      for (const bucket of EQUIP_BUCKETS) {
        result[cat.id][bucket.id] = (catalogMap[cat.id]?.[bucket.id] ?? []).filter(ex =>
          ex.name.toLowerCase().includes(q) ||
          (ex.aliases ?? []).some(a => a.toLowerCase().includes(q)) ||
          (ex.primary_muscles ?? []).some(m => m.toLowerCase().includes(q)) ||
          (ex.secondary_muscles ?? []).some(m => m.toLowerCase().includes(q))
        );
      }
    }
    return result;
  }, [catalogMap, search]);

  // ── Equipment tab catalog ──────────────────────────────────────────────────
  const equipCatalogMap = useMemo(() => {
    const map: Record<string, ZealExercise[]> = {
      barbell: [], dumbbell_kb: [], bodyweight: [],
      cardio_equip: [], machine_cable: [], other: [],
    };
    for (const ex of allExercises) {
      const bucket = getEquipTabBucket(ex);
      map[bucket]?.push(ex);
    }
    return map;
  }, [allExercises]);

  const filteredEquipCatalog = useMemo(() => {
    if (!search.trim()) return equipCatalogMap;
    const q = search.toLowerCase();
    const result: Record<string, ZealExercise[]> = {};
    for (const cat of EQUIP_CATEGORIES) {
      result[cat.id] = (equipCatalogMap[cat.id] ?? []).filter(ex =>
        ex.name.toLowerCase().includes(q) ||
        (ex.aliases ?? []).some(a => a.toLowerCase().includes(q)) ||
        (ex.primary_muscles ?? []).some(m => m.toLowerCase().includes(q)) ||
        (ex.secondary_muscles ?? []).some(m => m.toLowerCase().includes(q))
      );
    }
    return result;
  }, [equipCatalogMap, search]);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleOpenDetail = useCallback((ex: ZealExercise) => {
    setDetailExercise(zealExToWorkoutEx(ex));
    setDetailVisible(true);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDetailVisible(false);
    setDetailExercise(null);
    setJustAdded(false);
  }, []);

  // Add the open exercise to today's generated workout. The Workout tab picks
  // the change up from the tracking context. Not offered during a live session.
  const canAddToWorkout = !!tracking.currentGeneratedWorkout && !tracking.isWorkoutActive;
  const handleAddToWorkout = useCallback(() => {
    const current = tracking.currentGeneratedWorkout;
    const ref = detailExercise?.exerciseRef as ZealExercise | null | undefined;
    if (!current || !ref || justAdded) return;
    const we = zealExToWorkoutExercise(ref, current.style, null, null);
    tracking.setCurrentGeneratedWorkout({ ...current, workout: [...current.workout, we] });
    setJustAdded(true);
    setTimeout(() => {
      setDetailVisible(false);
      setDetailExercise(null);
      setJustAdded(false);
    }, 900);
  }, [tracking, detailExercise, justAdded]);

  const handleTogglePref = useCallback((exerciseId: string, pref: 'liked' | 'disliked') => {
    if (!hasPro) { showProGate('exercisePrefs', openPaywall); return; }
    const current = ctx.exercisePreferences[exerciseId] ?? 'neutral';
    const next: 'liked' | 'disliked' | 'neutral' = current === pref ? 'neutral' : pref;
    ctx.saveExercisePreferences({ ...ctx.exercisePreferences, [exerciseId]: next });
  }, [ctx, hasPro, openPaywall]);

  const toggleMuscleGroup = useCallback((muscleId: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedMuscle(prev => { if (prev === muscleId) { setExpandedEquip(null); return null; } setExpandedEquip(null); return muscleId; });
  }, []);

  const toggleEquipBucket = useCallback((muscleId: string, equipId: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const key = `${muscleId}_${equipId}`;
    setExpandedEquip(prev => prev === key ? null : key);
  }, []);

  const toggleEquipCat = useCallback((catId: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedEquipCat(prev => prev === catId ? null : catId);
  }, []);

  // ── Derived ────────────────────────────────────────────────────────────────
  const totalCount = allExercises.length;
  const hasAnyMuscleResults = useMemo(() => {
    if (!search.trim()) return true;
    return MUSCLE_CATEGORIES.some(cat => Object.values(filteredCatalog[cat.id] ?? {}).some(a => a.length > 0));
  }, [filteredCatalog, search]);

  const hasAnyEquipResults = useMemo(() => {
    if (!search.trim()) return true;
    return EQUIP_CATEGORIES.some(cat => (filteredEquipCatalog[cat.id] ?? []).length > 0);
  }, [filteredEquipCatalog, search]);

  // ── Shared row renderers ───────────────────────────────────────────────────
  const prefButton = (ex: ZealExercise, pref: 'liked' | 'disliked', on: boolean) => {
    const fill = pref === 'liked' ? SEMANTIC.success : SEMANTIC.danger;
    return (
      <TouchableOpacity
        style={[styles.prefBtn, { backgroundColor: on ? fill : colors.cardSecondary }]}
        onPress={(e) => { e.stopPropagation?.(); handleTogglePref(ex.id, pref); }}
        activeOpacity={0.7}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`${pref === 'liked' ? 'Like' : 'Dislike'} ${ex.name}`}
        accessibilityState={{ selected: on }}
      >
        <PlatformIcon name={pref === 'liked' ? 'thumbs-up' : 'thumbs-down'} size={16} color={on ? ON_ACCENT : colors.textMuted} strokeWidth={2} />
      </TouchableOpacity>
    );
  };

  const exerciseRow = (ex: ZealExercise) => {
    const pref = ctx.exercisePreferences[ex.id] ?? 'neutral';
    const isDisliked = pref === 'disliked';
    const caution = [safety.caution(ex), gear.caution(ex)].filter(Boolean).join(' · ');
    return (
      <Pressable key={ex.id} style={[styles.exRow, isDisliked && styles.exRowDisliked]} onPress={() => handleOpenDetail(ex)}>
        <View style={styles.exInfo}>
          <View style={styles.exNameRow}>
            <Text style={[styles.exName, { color: isDisliked ? colors.textMuted : colors.text }]} numberOfLines={1}>{ex.name}</Text>
            <PlatformIcon name="info" size={13} color={colors.textMuted} strokeWidth={2} />
          </View>
          <Text style={[text.footnote, { color: colors.textSecondary }]}>
            {getPrimaryMuscleDisplay(ex)} · {getMovementLabel(ex)}
            {caution ? <Text style={{ color: SEMANTIC.warning }}> · {caution}</Text> : null}
          </Text>
        </View>
        {prefButton(ex, 'liked', pref === 'liked')}
        {prefButton(ex, 'disliked', isDisliked)}
      </Pressable>
    );
  };

  const categoryRow = (label: string, icon: AppIconName, exercises: ZealExercise[], expanded: boolean, onPress: () => void) => {
    const liked = exercises.filter((ex) => ctx.exercisePreferences[ex.id] === 'liked').length;
    const disliked = exercises.filter((ex) => ctx.exercisePreferences[ex.id] === 'disliked').length;
    return (
      <ListRow
        key="category"
        label={label}
        subtitle={`${exercises.length} exercises`}
        icon={icon}
        iconColor={expanded ? accent : colors.textSecondary}
        onPress={onPress}
        trailing={
          <View style={styles.trailing}>
            {liked > 0 ? <Text style={[styles.count, { color: SEMANTIC.success }]}>{liked} liked</Text> : null}
            {disliked > 0 ? <Text style={[styles.count, { color: SEMANTIC.danger }]}>{disliked} disliked</Text> : null}
            <PlatformIcon name={expanded ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textMuted} strokeWidth={2.6} />
          </View>
        }
      />
    );
  };

  const noResults = (message: string) => <EmptyState icon="search" title="No exercises found" message={message} />;

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Exercise Catalog"
        headerExtra={
          <InsightsSegments
            items={[{ key: 'muscle', label: 'Muscle groups' }, { key: 'equipment', label: 'Equipment' }]}
            value={activeTab}
            onChange={handleTabSwitch}
            testIDPrefix="catalog-tab"
          />
        }
        hasTextInput
        groupedBackground
      >
        <GroupedSection footer={`${totalCount} exercises. Liked ones are always included, disliked ones never.`}>
          <SearchRow
            value={search}
            onChangeText={setSearch}
            placeholder={activeTab === 'muscle' ? 'Search exercises, muscles...' : 'Search exercises, equipment...'}
          />
        </GroupedSection>

        {activeTab === 'muscle' ? (
          <>
            {!hasAnyMuscleResults ? noResults('Try a different muscle, name, or equipment type') : null}
            {MUSCLE_CATEGORIES.map(cat => {
              const catData = filteredCatalog[cat.id] ?? {};
              const inCat = Object.values(catData).flat();
              if (inCat.length === 0) return null;
              const isExpanded = expandedMuscle === cat.id;
              return (
                <GroupedSection key={cat.id} style={styles.card}>
                  {categoryRow(cat.label, MUSCLE_ICONS[cat.id] ?? 'target', inCat, isExpanded, () => toggleMuscleGroup(cat.id))}
                  {isExpanded ? EQUIP_BUCKETS.flatMap((bucket) => {
                    const exercises = catData[bucket.id] ?? [];
                    if (exercises.length === 0) return [];
                    const open = expandedEquip === `${cat.id}_${bucket.id}`;
                    return [
                      <ListRow
                        key={bucket.id}
                        label={bucket.label}
                        icon={BUCKET_ICONS[bucket.id]}
                        iconColor={open ? accent : colors.textMuted}
                        value={String(exercises.length)}
                        chevron={open ? 'up' : 'down'}
                        onPress={() => toggleEquipBucket(cat.id, bucket.id)}
                      />,
                      ...(open ? exercises.map(exerciseRow) : []),
                    ];
                  }) : null}
                </GroupedSection>
              );
            })}
          </>
        ) : (
          <>
            {!hasAnyEquipResults ? noResults('Try a different exercise name or muscle') : null}
            {EQUIP_CATEGORIES.map(cat => {
              const exercises = filteredEquipCatalog[cat.id] ?? [];
              if (exercises.length === 0) return null;
              const isExpanded = expandedEquipCat === cat.id;
              return (
                <GroupedSection key={cat.id} style={styles.card}>
                  {categoryRow(cat.label, EQUIP_CATEGORY_ICONS[cat.id] ?? 'target', exercises, isExpanded, () => toggleEquipCat(cat.id))}
                  {isExpanded ? exercises.map(exerciseRow) : null}
                </GroupedSection>
              );
            })}
          </>
        )}
      </Drawer>

      <ExerciseDetailDrawer
        visible={detailVisible}
        exercise={detailExercise}
        workoutStyle="strength"
        onClose={handleCloseDetail}
        primaryAction={canAddToWorkout ? {
          label: justAdded ? 'Added to workout' : "Add to today's workout",
          onPress: handleAddToWorkout,
        } : undefined}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space[3] },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  count: { ...text.caption, fontWeight: '600' },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: drawerNative.rowMinHeight,
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: space[3],
  },
  exRowDisliked: { opacity: 0.6 },
  exInfo: { flex: 1, gap: space[1] },
  exNameRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  exName: { ...text.body, flexShrink: 1 },
  prefBtn: { width: 38, height: 38, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
