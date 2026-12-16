import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TouchableOpacity, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow, SearchRow, useListLook } from '@/components/drawers/GroupedList';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { useGearFilter } from '@/hooks/useGearFilter';
import { useSubscription } from '@/context/SubscriptionContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { zealExToWorkoutExercise } from '@/components/AddToWorkoutSheet';
import { showProGate } from '@/services/proGate';
import { askChoice } from '@/services/confirm';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';
import { getZealExerciseDatabase, type ZealExercise, type MuscleGroup, type EquipmentId } from '@/mocks/exerciseDatabase';
import ExerciseDetailDrawer from '@/components/drawers/ExerciseDetailDrawer';
import type { WorkoutExercise } from '@/services/workoutEngine';
import { DISLIKE, ON_ACCENT, SEMANTIC, withAlpha } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

/** Pick mode: tapping a row ticks it instead of opening it (used by the workout builder). */
export interface CatalogPick {
  selectedIds: string[];
  onToggle: (ex: ZealExercise) => void;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onBack?: () => void;
  pick?: CatalogPick;
}

// ─── Data: muscle groups, equipment kinds, movement type ───────────────────

interface MuscleGroupCategory {
  id: string;
  label: string;
  muscleGroups?: MuscleGroup[];
}

const MUSCLE_CATEGORIES: MuscleGroupCategory[] = [
  { id: 'chest', label: 'Chest', muscleGroups: ['chest', 'upper_chest', 'lower_chest'] },
  { id: 'back', label: 'Back', muscleGroups: ['lats', 'upper_back', 'lower_back', 'traps', 'rhomboids'] },
  { id: 'shoulders', label: 'Shoulders', muscleGroups: ['front_delt', 'side_delt', 'rear_delt'] },
  { id: 'arms', label: 'Arms', muscleGroups: ['biceps', 'triceps', 'forearms'] },
  { id: 'legs', label: 'Legs & Glutes', muscleGroups: ['quads', 'hamstrings', 'glutes', 'hip_flexors', 'adductors', 'abductors', 'calves'] },
  { id: 'core', label: 'Core', muscleGroups: ['core', 'obliques', 'transverse_abdominis', 'pelvic_floor'] },
  { id: 'cardio', label: 'Cardio & Conditioning' },
  { id: 'mobility', label: 'Mobility & Stretch' },
];

const EQUIP_BUCKETS = [
  { id: 'barbell', label: 'Barbell' },
  { id: 'dumbbell_kb', label: 'Dumbbell & Kettlebell' },
  { id: 'machine_cable', label: 'Machine & Cable' },
  { id: 'bodyweight', label: 'Bodyweight' },
] as const;
type BucketId = typeof EQUIP_BUCKETS[number]['id'];

const BARBELL_EQUIP = new Set<EquipmentId>(['barbell', 'squat_rack', 'power_rack', 'ez_curl_bar', 'trap_bar', 'smith_machine']);
const MACHINE_CABLE_EQUIP = new Set<EquipmentId>(['cable_machine', 'lat_pulldown_machine', 'leg_press_machine', 'leg_curl_machine', 'leg_extension_machine', 'pec_deck_machine', 'chest_press_machine', 'shoulder_press_machine', 'seated_row_machine', 'hack_squat_machine', 'lateral_raise_machine', 'roman_chair']);
const DUMBBELL_KB_EQUIP = new Set<EquipmentId>(['dumbbell', 'kettlebell']);

function getEquipmentBucket(ex: ZealExercise): BucketId {
  const equip = ex.equipment_required.filter(e => e !== 'bodyweight');
  if (equip.length === 0) return 'bodyweight';
  if (equip.some(e => BARBELL_EQUIP.has(e))) return 'barbell';
  if (equip.some(e => MACHINE_CABLE_EQUIP.has(e))) return 'machine_cable';
  if (equip.some(e => DUMBBELL_KB_EQUIP.has(e))) return 'dumbbell_kb';
  return 'bodyweight';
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

function exerciseSubtitle(ex: ZealExercise, showEquipment = false): string {
  const muscles = [...new Set(ex.primary_muscles.map(m => MUSCLE_DISPLAY_MAP[m] ?? m))].join(', ');
  const kind = ex.is_compound ? 'Compound' : 'Isolation';
  const equip = showEquipment ? EQUIP_BUCKETS.find(b => b.id === getEquipmentBucket(ex))?.label : null;
  return [equip ?? muscles, kind].join(' · ');
}

function matchesSearch(ex: ZealExercise, q: string): boolean {
  return ex.name.toLowerCase().includes(q)
    || (ex.aliases ?? []).some(a => a.toLowerCase().includes(q))
    || (ex.primary_muscles ?? []).some(m => m.toLowerCase().includes(q))
    || (ex.secondary_muscles ?? []).some(m => m.toLowerCase().includes(q));
}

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

// ─── Navigation and filters ─────────────────────────────────────────────────

type Route = { kind: 'home' } | { kind: 'group'; id: string } | { kind: 'liked' } | { kind: 'disliked' };
type Pref = 'liked' | 'disliked' | 'neutral';
type MoveFilter = 'all' | 'compound' | 'isolation';
type EquipFilter = 'all' | 'mine' | BucketId;

const EQUIP_FILTERS: { key: EquipFilter; title: string }[] = [
  { key: 'all', title: 'All equipment' },
  { key: 'mine', title: 'My equipment' },
  ...EQUIP_BUCKETS.map(b => ({ key: b.id as EquipFilter, title: `Only ${b.label.toLowerCase()}` })),
];

// ─── One exercise row: tap to open, swipe right to like, left to dislike ───

const ACTION_W = 88;

interface CatalogRowProps {
  ex: ZealExercise;
  pref: Pref;
  subtitle: string;
  caution: string;
  onOpen: (ex: ZealExercise) => void;
  onSetPref: (ex: ZealExercise, pref: Pref) => void;
  /** Pick mode: no swipe actions, a tick or plus on the right. */
  pickMode?: boolean;
  picked?: boolean;
}

const CatalogRow = React.memo(function CatalogRow({ ex, pref, subtitle, caution, onOpen, onSetPref, pickMode, picked }: CatalogRowProps) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  const ref = useRef<SwipeableMethods>(null);
  const liked = pref === 'liked';
  const disliked = pref === 'disliked';

  const action = (kind: 'like' | 'dislike' | 'clear') => {
    const bg = kind === 'like' ? accent : kind === 'dislike' ? DISLIKE : colors.textMuted;
    const label = kind === 'like' ? 'Like' : kind === 'dislike' ? 'Dislike' : 'Clear';
    const icon = kind === 'like' ? 'heart' : kind === 'dislike' ? 'minus-circle' : 'x';
    return (
      <View style={[styles.action, { backgroundColor: bg }]}>
        <PlatformIcon name={icon} size={20} color={ON_ACCENT} strokeWidth={2.2} fill={kind === 'like' ? ON_ACCENT : undefined} />
        <Text style={[styles.actionText, { color: ON_ACCENT }]}>{label}</Text>
      </View>
    );
  };

  // Swiping right shows the left action (Like, or Clear on a liked one); left shows Dislike or Clear.
  const onOpenSide = (direction: 'left' | 'right') => {
    ref.current?.close();
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (direction === 'right') onSetPref(ex, liked ? 'neutral' : 'liked');
    else onSetPref(ex, disliked ? 'neutral' : 'disliked');
  };

  const onLongPress = () => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    askChoice(ex.name, undefined, [
      { label: liked ? 'Remove like' : 'Like', onPress: () => onSetPref(ex, liked ? 'neutral' : 'liked') },
      { label: disliked ? 'Remove dislike' : 'Dislike', onPress: () => onSetPref(ex, disliked ? 'neutral' : 'disliked') },
      { label: 'View exercise', onPress: () => onOpen(ex) },
    ]);
  };

  const rowView = (
      <Pressable
        onPress={() => onOpen(ex)}
        onLongPress={pickMode ? undefined : onLongPress}
        style={({ pressed }) => [styles.row, look.rowStyle, { backgroundColor: pressed ? look.pressed : look.group }]}
        accessibilityRole="button"
        accessibilityLabel={`${ex.name}${picked ? ', added' : ''}${liked ? ', liked' : disliked ? ', disliked' : ''}`}
        accessibilityHint={pickMode ? 'Adds or removes this exercise.' : 'Opens the exercise. Swipe right to like, left to dislike.'}
        testID={`catalog-ex-${ex.id}`}
      >
        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: disliked ? colors.textMuted : colors.text }]} numberOfLines={1}>{ex.name}</Text>
          <Text style={[styles.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>
            {subtitle}
            {caution ? <Text style={{ color: SEMANTIC.warning }}> · {caution}</Text> : null}
          </Text>
        </View>
        {liked ? <PlatformIcon name="heart" size={17} color={accent} fill={accent} /> : null}
        {disliked ? <PlatformIcon name="minus-circle" size={17} color={DISLIKE} strokeWidth={2.2} /> : null}
        {pickMode
          ? <PlatformIcon name={picked ? 'check-circle' : 'plus'} size={picked ? 22 : 18} color={picked ? accent : colors.textMuted} strokeWidth={picked ? 2.4 : 2.6} />
          : <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />}
      </Pressable>
  );

  if (pickMode) return rowView;

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1}
      overshootLeft={false}
      overshootRight={false}
      leftThreshold={ACTION_W * 0.6}
      rightThreshold={ACTION_W * 0.6}
      renderLeftActions={() => action(liked ? 'clear' : 'like')}
      renderRightActions={() => action(disliked ? 'clear' : 'dislike')}
      onSwipeableOpen={(direction) => onOpenSide(direction as 'left' | 'right')}
      dragOffsetFromLeftEdge={12}
      dragOffsetFromRightEdge={12}
    >
      {rowView}
    </ReanimatedSwipeable>
  );
});

// ─── The catalog ────────────────────────────────────────────────────────────

export default function ExerciseCatalogDrawer({ visible, onClose, pick }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const safety = useSafetyFilter();
  const gear = useGearFilter();
  const tracking = useWorkoutTracking();

  const [route, setRoute] = useState<Route>({ kind: 'home' });
  const [search, setSearch] = useState('');
  const [equipFilter, setEquipFilter] = useState<EquipFilter>('all');
  const [moveFilter, setMoveFilter] = useState<MoveFilter>('all');

  const [detailExercise, setDetailExercise] = useState<WorkoutExercise | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (visible) {
      setRoute({ kind: 'home' });
      setSearch('');
      setMoveFilter('all');
    }
  }, [visible]);

  const go = useCallback((next: Route) => {
    setRoute(next);
    setSearch('');
    setMoveFilter('all');
  }, []);

  const allExercises = useMemo(() => getZealExerciseDatabase(), []);
  const prefs = ctx.exercisePreferences;
  const prefOf = useCallback((ex: ZealExercise): Pref => (prefs[ex.id] as Pref | undefined) ?? 'neutral', [prefs]);

  // The equipment filter applies everywhere.
  const visibleExercises = useMemo(() => allExercises.filter(ex => {
    if (equipFilter === 'all') return true;
    if (equipFilter === 'mine') return gear.canDo(ex);
    return getEquipmentBucket(ex) === equipFilter;
  }), [allExercises, equipFilter, gear]);

  const byCategory = useMemo(() => {
    const map: Record<string, ZealExercise[]> = {};
    for (const cat of MUSCLE_CATEGORIES) map[cat.id] = [];
    for (const ex of visibleExercises) map[getMuscleCategory(ex)]?.push(ex);
    return map;
  }, [visibleExercises]);

  const likedCount = useMemo(() => allExercises.filter(ex => prefOf(ex) === 'liked').length, [allExercises, prefOf]);
  const dislikedCount = useMemo(() => allExercises.filter(ex => prefOf(ex) === 'disliked').length, [allExercises, prefOf]);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleOpenDetail = useCallback((ex: ZealExercise) => {
    if (pick) { pick.onToggle(ex); return; }
    setDetailExercise(zealExToWorkoutEx(ex));
    setDetailVisible(true);
  }, [pick]);

  const handleCloseDetail = useCallback(() => {
    setDetailVisible(false);
    setDetailExercise(null);
    setJustAdded(false);
  }, []);

  // Add the open exercise to today's generated workout. Not offered during a live session.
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

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const handleSetPref = useCallback((ex: ZealExercise, next: Pref) => {
    if (!hasPro) { showProGate('exercisePrefs', openPaywall); return; }
    ctx.saveExercisePreferences({ ...prefsRef.current, [ex.id]: next });
  }, [ctx, hasPro, openPaywall]);

  // ── Rows and sections ────────────────────────────────────────────────────
  const row = (ex: ZealExercise, showEquipment = false) => (
    <CatalogRow
      key={ex.id}
      ex={ex}
      pref={prefOf(ex)}
      subtitle={exerciseSubtitle(ex, showEquipment)}
      caution={[safety.caution(ex), gear.caution(ex)].filter(Boolean).join(' · ')}
      onOpen={handleOpenDetail}
      onSetPref={handleSetPref}
      pickMode={!!pick}
      picked={pick ? pick.selectedIds.includes(ex.id) : false}
    />
  );

  const q = search.trim().toLowerCase();
  const noResults = <EmptyState icon="search" title="No exercises found" message="Try another name or muscle." />;

  /** Sections by muscle group, for search results and the Liked / Disliked lists. */
  const byMuscleSections = (list: ZealExercise[]) => MUSCLE_CATEGORIES.map(cat => {
    const items = list.filter(ex => getMuscleCategory(ex) === cat.id);
    if (items.length === 0) return null;
    return (
      <GroupedSection key={cat.id} title={`${cat.label} · ${items.length}`}>
        {items.map(ex => row(ex, true))}
      </GroupedSection>
    );
  });

  // ── Header: back on inner pages, the equipment filter as a native pull-down ──
  const filterOn = equipFilter !== 'all';
  const filterIndex = EQUIP_FILTERS.findIndex(f => f.key === equipFilter);
  const pickFilter = (i: number) => { const f = EQUIP_FILTERS[i]; if (f) setEquipFilter(f.key); };
  const filterButton = route.kind === 'liked' || route.kind === 'disliked' ? undefined : (
    <View>
      <DrawerHeaderButton
        symbol={filterOn ? 'line.3.horizontal.decrease.circle.fill' : 'line.3.horizontal.decrease.circle'}
        kind={filterOn ? 'primary' : 'secondary'}
        prominent={filterOn}
        tint={filterOn ? accent : undefined}
        diameter={drawerNative.headerButton}
        onPress={() => {
          if (isMenuButtonAvailable) return;
          askChoice('Equipment', undefined, EQUIP_FILTERS.map((f, i) => ({ label: i === filterIndex ? `✓ ${f.title}` : f.title, onPress: () => pickFilter(i) })));
        }}
        testID="catalog-filter"
      >
        <TouchableOpacity
          onPress={() => askChoice('Equipment', undefined, EQUIP_FILTERS.map((f, i) => ({ label: i === filterIndex ? `✓ ${f.title}` : f.title, onPress: () => pickFilter(i) })))}
          hitSlop={8}
          style={[styles.fallbackBtn, filterOn && { backgroundColor: withAlpha(accent, 0.18) }]}
          accessibilityLabel="Filter by equipment"
        >
          <PlatformIcon name="sliders-horizontal" size={18} color={filterOn ? accent : colors.textMuted} strokeWidth={2} />
        </TouchableOpacity>
      </DrawerHeaderButton>
      {isMenuButtonAvailable ? (
        <MenuButton
          options={EQUIP_FILTERS.map(f => ({ title: f.title }))}
          selectedIndex={filterIndex}
          onSelect={pickFilter}
          accessibilityLabel={`Filter by equipment, ${EQUIP_FILTERS[filterIndex]?.title ?? ''}`}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );

  const group = route.kind === 'group' ? MUSCLE_CATEGORIES.find(c => c.id === route.id) : undefined;
  const groupAll = group ? byCategory[group.id] ?? [] : [];
  const groupCompound = groupAll.filter(ex => ex.is_compound).length;
  const title = route.kind === 'home' ? (pick ? 'Add exercises' : 'Exercise Catalog')
    : route.kind === 'liked' ? 'Liked'
    : route.kind === 'disliked' ? 'Disliked'
    : group?.label ?? 'Exercises';

  // ── Pages ────────────────────────────────────────────────────────────────
  let body: React.ReactNode;
  if (route.kind === 'home') {
    const results = q ? visibleExercises.filter(ex => matchesSearch(ex, q)) : [];
    body = (
      <>
        <GroupedSection>
          <SearchRow value={search} onChangeText={setSearch} placeholder={`Search ${visibleExercises.length} exercises`} />
        </GroupedSection>
        {q ? (results.length === 0 ? noResults : byMuscleSections(results)) : (
          <>
            <GroupedSection footer="Liked exercises are always included in your workouts. Disliked ones never are.">
              <ListRow label="Liked" icon="heart" iconColor={accent} value={String(likedCount)} chevron onPress={() => go({ kind: 'liked' })} testID="catalog-liked" />
              <ListRow label="Disliked" icon="minus-circle" iconColor={DISLIKE} value={String(dislikedCount)} chevron onPress={() => go({ kind: 'disliked' })} testID="catalog-disliked" />
            </GroupedSection>
            <GroupedSection title="Muscle groups" footer={filterOn ? `Showing ${EQUIP_FILTERS[filterIndex]?.title.toLowerCase()}.` : undefined}>
              {MUSCLE_CATEGORIES.map(cat => (
                <ListRow
                  key={cat.id}
                  label={cat.label}
                  value={String(byCategory[cat.id]?.length ?? 0)}
                  chevron
                  onPress={() => go({ kind: 'group', id: cat.id })}
                  testID={`catalog-group-${cat.id}`}
                />
              ))}
            </GroupedSection>
          </>
        )}
      </>
    );
  } else if (route.kind === 'group') {
    const shown = groupAll.filter(ex => moveFilter === 'all' || (moveFilter === 'compound') === ex.is_compound);
    body = shown.length === 0 ? noResults : (
      <>
        {EQUIP_BUCKETS.map(bucket => {
          const items = shown.filter(ex => getEquipmentBucket(ex) === bucket.id);
          if (items.length === 0) return null;
          return (
            <GroupedSection key={bucket.id} title={bucket.label}>
              {items.map(ex => row(ex))}
            </GroupedSection>
          );
        })}
      </>
    );
  } else {
    const want: Pref = route.kind;
    const list = allExercises.filter(ex => prefOf(ex) === want && (!q || matchesSearch(ex, q)));
    const total = route.kind === 'liked' ? likedCount : dislikedCount;
    body = (
      <>
        <GroupedSection>
          <SearchRow value={search} onChangeText={setSearch} placeholder={`Search ${total} ${route.kind}`} />
        </GroupedSection>
        {list.length === 0
          ? (q ? noResults : <EmptyState icon={route.kind === 'liked' ? 'heart' : 'minus-circle'} title={route.kind === 'liked' ? 'No liked exercises yet' : 'No disliked exercises'} message="Swipe right on an exercise to like it, left to dislike it." />)
          : byMuscleSections(list)}
        {list.length > 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>Swipe left to clear.</Text> : null}
      </>
    );
  }

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        onBack={route.kind === 'home' ? undefined : () => go({ kind: 'home' })}
        title={title}
        onDone={pick ? onClose : undefined}
        doneTestID="catalog-pick-done"
        rightContent={filterButton}
        headerExtra={group ? (
          <InsightsSegments
            items={[
              { key: 'all', label: `All ${groupAll.length}` },
              { key: 'compound', label: `Compound ${groupCompound}` },
              { key: 'isolation', label: `Isolation ${groupAll.length - groupCompound}` },
            ]}
            value={moveFilter}
            onChange={setMoveFilter}
            testIDPrefix="catalog-move"
          />
        ) : undefined}
        scrollResetKey={`${route.kind}-${route.kind === 'group' ? route.id : ''}`}
        hasTextInput
        groupedBackground
        expand
      >
        {body}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: drawerNative.rowMinHeight,
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: space[2],
  },
  rowText: { flex: 1, gap: 2 },
  rowName: { ...text.body },
  rowSub: { ...text.footnote },
  action: { width: ACTION_W, alignItems: 'center', justifyContent: 'center', gap: space[1] },
  actionText: { ...text.footnote, ...FONT.semibold },
  fallbackBtn: { width: 34, height: 34, borderRadius: drawerNative.headerButton / 2, alignItems: 'center', justifyContent: 'center' },
  note: { ...text.footnote, textAlign: 'center', marginTop: space[2] },
});
