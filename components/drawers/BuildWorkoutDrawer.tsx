// Favorites: the user's saved workouts, and the custom workout builder.
//   list    -> one row per workout (search and sort on top, "New custom workout" under them)
//   detail  -> a workout's exercises, "Do this workout today", Edit, Delete
//   build   -> name, exercises with sets x reps, "Save to Favorites", "Start workout"
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import { FieldRow, GroupedSection, ListRow, MenuRow, SearchRow, SwitchRow } from '@/components/drawers/GroupedList';
import ExerciseCatalogDrawer from '@/components/drawers/ExerciseCatalogDrawer';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { PlatformIcon } from '@/components/PlatformIcon';
import { confirm } from '@/services/confirm';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

import { useZealTheme, useAppContext, type SavedWorkout } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import EmptyState from '@/components/ui/EmptyState';
import type { ZealExercise } from '@/mocks/exerciseDatabase';

interface Props {
  visible: boolean;
  onClose: () => void;
  onLoadWorkout: (workout: SavedWorkout) => void;
}

type Page = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'build'; editingId: string | null };
type FilterKey = 'recent' | 'all' | 'az';

interface BuildItem {
  key: string;
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
}

const DEFAULT_SETS = 3;
const DEFAULT_REPS = '10';
const SET_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];
const REP_OPTIONS = ['5', '6', '8', '10', '12', '15', '20'];

function generateId(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const setsReps = (e: { sets?: number; reps?: string }) => `${e.sets ?? DEFAULT_SETS} × ${e.reps ?? DEFAULT_REPS}`;
const countLabel = (n: number) => `${n} exercise${n !== 1 ? 's' : ''}`;

export default function BuildWorkoutDrawer({ visible, onClose, onLoadWorkout }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const { hasPro, openPaywall } = useSubscription();

  const [page, setPage] = useState<Page>({ kind: 'list' });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('recent');

  const [name, setName] = useState('Custom Workout');
  const [items, setItems] = useState<BuildItem[]>([]);
  const [saveToFavorites, setSaveToFavorites] = useState(true);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setPage({ kind: 'list' });
      setSearch('');
      setFilter('recent');
      setCatalogOpen(false);
    }
  }, [visible]);

  const saved = ctx.savedWorkouts;
  const detail = page.kind === 'detail' ? saved.find((w) => w.id === page.id) : undefined;

  // ── List ─────────────────────────────────────────────────────────────────
  const shown = useMemo(() => {
    let list = [...saved];
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((w) => w.name.toLowerCase().includes(q));
    if (filter === 'recent') list.sort((a, b) => new Date(b.lastUsed).getTime() - new Date(a.lastUsed).getTime());
    else if (filter === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [saved, search, filter]);

  // ── Builder ──────────────────────────────────────────────────────────────
  const startNew = useCallback(() => {
    setName('Custom Workout');
    setItems([]);
    setSaveToFavorites(true);
    setOpenKey(null);
    setPage({ kind: 'build', editingId: null });
  }, []);

  const startEdit = useCallback((w: SavedWorkout) => {
    setName(w.name);
    setItems(w.exercises.map((e) => ({
      key: generateId(),
      exerciseId: e.exerciseId,
      name: e.name,
      sets: e.sets ?? DEFAULT_SETS,
      reps: e.reps ?? DEFAULT_REPS,
    })));
    setOpenKey(null);
    setPage({ kind: 'build', editingId: w.id });
  }, []);

  const toggleExercise = useCallback((ex: ZealExercise) => {
    setItems((prev) => (prev.some((i) => i.exerciseId === ex.id)
      ? prev.filter((i) => i.exerciseId !== ex.id)
      : [...prev, { key: generateId(), exerciseId: ex.id, name: ex.name, sets: DEFAULT_SETS, reps: DEFAULT_REPS }]));
  }, []);

  const patchItem = useCallback((key: string, patch: Partial<BuildItem>) => {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
    setOpenKey(null);
  }, []);

  const moveItem = useCallback((index: number, by: -1 | 1) => {
    setItems((prev) => {
      const to = index + by;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });
  }, []);

  const canSubmit = name.trim().length > 0 && items.length > 0;

  const buildWorkout = useCallback((id: string, createdAt?: string): SavedWorkout => ({
    id,
    name: name.trim(),
    exercises: items.map((i) => ({ exerciseId: i.exerciseId, name: i.name, sets: i.sets, reps: i.reps })),
    defaultFocus: 'Custom',
    createdAt: createdAt ?? new Date().toISOString(),
    lastUsed: new Date().toISOString(),
  }), [name, items]);

  const overFreeLimit = !hasPro && saved.length >= 1;

  // Edit existing: save and go back to its page.
  const saveChanges = useCallback(() => {
    if (!canSubmit || page.kind !== 'build' || !page.editingId) return;
    const prior = saved.find((w) => w.id === page.editingId);
    const next = buildWorkout(page.editingId, prior?.createdAt);
    ctx.saveSavedWorkouts(saved.map((w) => (w.id === next.id ? next : w)));
    setPage({ kind: 'detail', id: next.id });
  }, [canSubmit, page, saved, buildWorkout, ctx]);

  // New: start it now, and keep it in Favorites if the switch is on.
  const startNow = useCallback(() => {
    if (!canSubmit) return;
    const workout = buildWorkout(generateId());
    if (saveToFavorites) {
      if (overFreeLimit) { showProGate('savedWorkouts', openPaywall); return; }
      ctx.saveSavedWorkouts([workout, ...saved]);
    }
    onLoadWorkout(workout);
    onClose();
  }, [canSubmit, buildWorkout, saveToFavorites, overFreeLimit, openPaywall, ctx, saved, onLoadWorkout, onClose]);

  // ── Detail ───────────────────────────────────────────────────────────────
  const doToday = useCallback((w: SavedWorkout) => {
    ctx.saveSavedWorkouts(saved.map((x) => (x.id === w.id ? { ...x, lastUsed: new Date().toISOString() } : x)));
    onLoadWorkout(w);
    onClose();
  }, [ctx, saved, onLoadWorkout, onClose]);

  const deleteWorkout = useCallback(async (w: SavedWorkout) => {
    const ok = await confirm({ title: `Delete ${w.name}?`, message: 'This removes it from Favorites.', confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    ctx.saveSavedWorkouts(saved.filter((x) => x.id !== w.id));
    setPage({ kind: 'list' });
  }, [ctx, saved]);

  const reorderButton = (icon: 'chevron-up' | 'chevron-down', label: string, disabled: boolean, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={disabled ? styles.faded : null}>
      <PlatformIcon name={icon} size={14} color={colors.textSecondary} />
    </Pressable>
  );

  // ── Pages ────────────────────────────────────────────────────────────────
  let title = 'Favorites';
  let onBack: (() => void) | undefined;
  let body: React.ReactNode;

  if (page.kind === 'build') {
    const editing = page.editingId !== null;
    title = editing ? 'Edit workout' : 'New workout';
    onBack = () => setPage(editing ? { kind: 'detail', id: page.editingId as string } : { kind: 'list' });
    body = (
      <>
        <GroupedSection>
          <FieldRow label="Name" value={name} onChangeText={setName} placeholder="Workout name" />
        </GroupedSection>

        <GroupedSection
          title="Exercises"
          footer={items.length > 0 ? 'Tap an exercise to change its sets and reps.' : undefined}
        >
          {items.map((it, idx) => {
            const open = openKey === it.key;
            return (
              <View key={it.key}>
                <View style={styles.exerciseRow}>
                  <View style={styles.reorder}>
                    {reorderButton('chevron-up', `Move ${it.name} up`, idx === 0, () => moveItem(idx, -1))}
                    {reorderButton('chevron-down', `Move ${it.name} down`, idx === items.length - 1, () => moveItem(idx, 1))}
                  </View>
                  <Pressable
                    style={styles.exerciseText}
                    onPress={() => setOpenKey(open ? null : it.key)}
                    accessibilityRole="button"
                    accessibilityLabel={`${it.name}, ${setsReps(it)}. Change sets and reps.`}
                  >
                    <Text style={[text.body, { color: colors.text }]} numberOfLines={1}>{it.name}</Text>
                    <Text style={[text.footnote, { color: open ? accent : colors.textSecondary }]}>{setsReps(it)}</Text>
                  </Pressable>
                  <Pressable onPress={() => removeItem(it.key)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${it.name}`}>
                    <PlatformIcon name="x" size={16} color={colors.textSecondary} />
                  </Pressable>
                </View>
                {open ? (
                  <>
                    <MenuRow
                      label="Sets"
                      popup
                      options={SET_OPTIONS.map((n) => ({ title: String(n) }))}
                      selectedIndex={SET_OPTIONS.indexOf(it.sets)}
                      onSelect={(i) => patchItem(it.key, { sets: SET_OPTIONS[i] })}
                    />
                    <MenuRow
                      label="Reps"
                      popup
                      options={REP_OPTIONS.map((r) => ({ title: r }))}
                      selectedIndex={REP_OPTIONS.indexOf(it.reps)}
                      onSelect={(i) => patchItem(it.key, { reps: REP_OPTIONS[i] })}
                    />
                  </>
                ) : null}
              </View>
            );
          })}
          <ListRow label="Add exercises" icon="plus" chevron onPress={() => setCatalogOpen(true)} testID="build-add-exercises" />
        </GroupedSection>

        {editing ? null : (
          <GroupedSection footer={overFreeLimit ? 'Free accounts keep one favorite. Turn this off to start without saving.' : undefined}>
            <SwitchRow label="Save to Favorites" icon="heart" value={saveToFavorites} onValueChange={setSaveToFavorites} testID="build-save-toggle" />
          </GroupedSection>
        )}

        <View style={styles.cta}>
          <Button
            label={editing ? 'Save changes' : 'Start workout'}
            onPress={editing ? saveChanges : startNow}
            disabled={!canSubmit}
            size="lg"
            fullWidth
            testID="build-primary"
          />
        </View>
      </>
    );
  } else if (page.kind === 'detail' && detail) {
    title = detail.name;
    onBack = () => setPage({ kind: 'list' });
    body = (
      <>
        <View style={styles.cta}>
          <Button label="Do this workout today" onPress={() => doToday(detail)} size="lg" fullWidth testID="favorite-do-today" />
        </View>

        <GroupedSection title={countLabel(detail.exercises.length)}>
          {detail.exercises.map((e, i) => (
            <ListRow key={`${e.exerciseId}-${i}`} label={e.name} value={setsReps(e)} />
          ))}
        </GroupedSection>

        <GroupedSection>
          <ListRow label="Edit" icon="pencil" onPress={() => startEdit(detail)} testID="favorite-edit" />
          <ListRow label="Delete" icon="trash" destructive onPress={() => void deleteWorkout(detail)} testID="favorite-delete" />
        </GroupedSection>
      </>
    );
  } else {
    body = (
      <>
        <GroupedSection>
          <SearchRow value={search} onChangeText={setSearch} placeholder="Search favorites" />
        </GroupedSection>

        <View style={styles.filters}>
          <InsightsSegments
            items={[{ key: 'recent', label: 'Recent' }, { key: 'all', label: 'All' }, { key: 'az', label: 'A-Z' }]}
            value={filter}
            onChange={setFilter}
          />
        </View>

        <GroupedSection>
          <ListRow label="New custom workout" subtitle="Pick your own exercises" icon="plus" chevron onPress={startNew} testID="favorites-new" />
        </GroupedSection>

        {overFreeLimit ? (
          <GroupedSection>
            <ListRow label="Save unlimited workouts" subtitle="Upgrade to Pro" icon="crown" iconColor={PRO_GOLD} chevron onPress={() => showProGate('savedWorkouts', openPaywall)} />
          </GroupedSection>
        ) : null}

        {shown.length === 0 ? (
          <EmptyState icon="heart" title={search.trim() ? 'No matches' : 'No favorites yet'} message={search.trim() ? undefined : 'Build a workout and keep it here.'} />
        ) : (
          <GroupedSection>
            {shown.map((w) => (
              <ListRow
                key={w.id}
                label={w.name}
                subtitle={`${countLabel(w.exercises.length)} · ${w.defaultFocus}`}
                chevron
                onPress={() => setPage({ kind: 'detail', id: w.id })}
                testID={`favorite-${w.id}`}
              />
            ))}
          </GroupedSection>
        )}
      </>
    );
  }

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        onBack={onBack}
        title={title}
        scrollResetKey={`${page.kind}-${page.kind === 'detail' ? page.id : ''}`}
        hasTextInput
        expand
        groupedBackground
      >
        {body}
      </Drawer>

      {catalogOpen ? (
        <ExerciseCatalogDrawer
          visible
          onClose={() => setCatalogOpen(false)}
          pick={{ selectedIds: items.map((i) => i.exerciseId), onToggle: toggleExercise }}
        />
      ) : null}
    </>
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
  cta: { marginBottom: drawerNative.sectionGap },
  // The segmented control brings its own side margin; the drawer already has one.
  filters: { marginHorizontal: -space[4], marginBottom: drawerNative.sectionGap },
});
