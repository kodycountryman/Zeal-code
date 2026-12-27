import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { ALL_EQUIPMENT_IDS, EQUIPMENT_CATEGORIES, EQUIPMENT_SETUP_OPTIONS, type EquipmentSetupOption } from '@/mocks/equipmentData';
import { gymSelection, heaviestWeight, type EquipmentSelection } from '@/services/equipment';
import {
  COMMERCIAL_CHOICE, CURRENT_CHOICE, DUMBBELL_WEIGHTS, NONE_CHOICE, OTHER_ITEMS, TILES, TILE_GROUPS, currentChoice, dumbbellKind, editableSelection,
  exerciseCount, freeGymName, itemName, ownedCount, setItems, tileDetail, tileOn, toggleTile, withDumbbells,
  type DumbbellKind, type EquipmentTile,
} from '@/services/gyms';
import { ACTIVE_GYM_KEY } from '@/constants/storageKeys';
import Drawer from '@/components/ui/Drawer';
import SegmentedControl from '@/components/ui/SegmentedControl';
import WheelPicker from '@/components/WheelPicker';
import { CheckRow, ExpandRow, FieldRow, GroupedSection, ListRow, SearchRow, useListLook } from '@/components/drawers/GroupedList';
import { confirm } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { circle, radius, space, TOUCH_MIN } from '@/theme/shape';
import { FONT, IOS_TEXT } from '@/theme/type';

const UNSAVED = 'unsaved';
type Page = { kind: 'main' } | { kind: 'tile'; tile: EquipmentTile } | { kind: 'other' } | { kind: 'new' };

const CATEGORY_OF: Record<string, string> = Object.fromEntries(EQUIPMENT_CATEGORIES.flatMap(c => c.items.map(i => [i.id, c.name])));
const DUMBBELL_KINDS: { key: DumbbellKind; label: string }[] = [
  { key: 'rack', label: 'Full rack' }, { key: 'adjustable', label: 'Adjustable' }, { key: 'pairs', label: 'Pairs' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Open on this saved gym instead of the one in use. */
  initialGymId?: string | null;
}

export default function EquipmentDrawer({ visible, onClose, initialGymId }: Props) {
  const { colors, accent } = useZealTheme();
  const { selectedEquipment, setSelectedEquipment, savedGyms, setSavedGyms, saveState, bumpSettingsSaveVersion } = useAppContext();

  // Either a saved gym is shown (edits go straight into it) or equipment no gym holds (`mine`).
  const [gymId, setGymId] = useState<string | null>(null);
  const [mine, setMine] = useState<EquipmentSelection | null>(null);
  const [page, setPage] = useState<Page>({ kind: 'main' });
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [exactOpen, setExactOpen] = useState(false);
  const [saveRequest, setSaveRequest] = useState(0);
  const before = useRef('');

  const gym = savedGyms.find(g => g.id === gymId) ?? null;
  const shown: EquipmentSelection = gym ? gymSelection(gym.equipment) : mine ?? editableSelection(selectedEquipment);

  useEffect(() => {
    if (!visible) return;
    setPage({ kind: 'main' });
    setQuery('');
    before.current = signature(editableSelection(selectedEquipment));
    if (initialGymId && savedGyms.some(g => g.id === initialGymId)) {
      setGymId(initialGymId);
      setMine(null);
      return;
    }
    const open = (preferred: string | null) => {
      const choice = currentChoice(selectedEquipment, savedGyms, preferred);
      const saved = savedGyms.some(g => g.id === choice);
      setGymId(saved ? choice : null);
      setMine(saved ? null : editableSelection(selectedEquipment));
    };
    open(null);
    AsyncStorage.getItem(ACTIVE_GYM_KEY).then(id => { if (id) open(id); }).catch(() => {});
    // Only on opening: edits change the gyms, and must not reset the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Saved once the new values have rendered.
  const saveRef = useRef(saveState);
  saveRef.current = saveState;
  useEffect(() => { if (saveRequest > 0) saveRef.current(); }, [saveRequest]);

  const edit = (next: EquipmentSelection) => {
    if (gym) setSavedGyms(prev => prev.map(g => (g.id === gym.id ? { ...g, equipment: next } : g)));
    else setMine(next);
  };

  // Called on every close path (Done, X, swipe down).
  const commitAndClose = () => {
    if (gym) AsyncStorage.setItem(ACTIVE_GYM_KEY, gym.id).catch(() => {});
    // The selection, and today's workout with it, only change when the equipment did.
    if (signature(shown) !== before.current) {
      setSelectedEquipment(shown);
      bumpSettingsSaveVersion();
    }
    setSaveRequest(n => n + 1);
    onClose();
  };

  // Counting walks the whole exercise list, so only when the equipment changes.
  const shownKey = signature(shown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const count = useMemo(() => exerciseCount(shown), [shownKey]);
  const owned = ownedCount(shown);

  const segments = [
    ...(mine ? [{ key: UNSAVED, label: unsavedName(mine) }] : []),
    ...savedGyms.map(g => ({ key: g.id, label: g.name })),
  ];

  const createGym = (option: EquipmentSetupOption | null) => {
    const id = Date.now().toString();
    const equipment = option ? { ...option.equipment } : gymSelection({});
    // The gym in use is saved alongside the new one, so there is still a way back to it.
    const kept = mine && [COMMERCIAL_CHOICE, CURRENT_CHOICE].includes(currentChoice(mine, savedGyms)) && signature(mine) !== signature(equipment)
      ? [{ id: `${id}-kept`, name: freeGymName(unsavedName(mine), savedGyms), equipment: mine }]
      : [];
    const name = freeGymName(newName.trim() || option?.label || 'My gym', [...savedGyms, ...kept]);
    setSavedGyms(prev => [...prev, ...kept, { id, name, equipment }]);
    if (kept.length) setMine(null);
    setGymId(id);
    setNewName('');
    setSaveRequest(n => n + 1);
    setPage({ kind: 'main' });
  };

  const deleteGym = async () => {
    if (!gym) return;
    const ok = await confirm({ title: `Delete ${gym.name}?`, message: 'The equipment stays selected until you pick another gym.', confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    setMine(shown);
    setGymId(null);
    setSavedGyms(prev => prev.filter(g => g.id !== gym.id));
    setSaveRequest(n => n + 1);
  };

  const clearAll = async () => {
    const ok = await confirm({ title: 'Clear all equipment?', message: 'Workouts will be bodyweight only.', confirmLabel: 'Clear', destructive: true });
    if (ok) edit(setItems(shown, ALL_EQUIPMENT_IDS, false));
  };

  const itemRows = (ids: string[], detail?: (id: string) => string) => ids.map(id => (
    <CheckRow key={id} label={itemName(id)} detail={detail?.(id)} checked={(shown[id] ?? 0) > 0} onPress={() => edit(setItems(shown, [id], !((shown[id] ?? 0) > 0)))} />
  ));

  const back = () => setPage({ kind: 'main' });
  const wanted = query.trim().toLowerCase();
  const found = wanted
    ? ALL_EQUIPMENT_IDS.filter(id => itemName(id).toLowerCase().includes(wanted) || TILES.some(t => t.items.includes(id) && t.name.toLowerCase().includes(wanted)))
    : [];

  return (
    <Drawer
      visible={visible}
      onClose={commitAndClose}
      title={page.kind === 'tile' ? page.tile.name : page.kind === 'other' ? 'Recovery and gear' : page.kind === 'new' ? 'New gym' : 'Equipment'}
      onBack={page.kind === 'main' ? undefined : back}
      onDone={page.kind === 'new' ? undefined : commitAndClose}
      doneTestID="equipment-done"
      scrollResetKey={page.kind === 'tile' ? page.tile.id : page.kind}
      hasTextInput
      stackBehavior="push"
      groupedBackground
      expand
    >
      {page.kind === 'main' ? (
        <>
          <View style={styles.gymBar}>
            {segments.length ? (
              <SegmentedControl
                style={styles.segments}
                options={segments}
                value={gymId ?? UNSAVED}
                onChange={(key) => setGymId(key === UNSAVED ? null : key)}
              />
            ) : <View style={styles.segments} />}
            <AddButton onPress={() => { setNewName(''); setPage({ kind: 'new' }); }} />
          </View>

          <GroupedSection>
            <SearchRow value={query} onChangeText={setQuery} placeholder="Search" accessibilityLabel="Search equipment" />
          </GroupedSection>

          {wanted ? (
            <GroupedSection footer={found.length ? undefined : 'No results'}>
              {itemRows(found, id => CATEGORY_OF[id])}
            </GroupedSection>
          ) : (
            <>
              <Meter can={count.can} total={count.total} />

              {TILE_GROUPS.map(group => {
                const full = group.tiles.every(t => tileOn(shown, t));
                return (
                  <GroupedSection
                    key={group.name}
                    title={group.name}
                    accessory={
                      <Pressable
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={`${full ? 'Clear' : 'Select all'} ${group.name}`}
                        onPress={() => edit(group.tiles.reduce(
                          (next, t) => (full ? setItems(next, t.items, false) : tileOn(next, t) ? next : setItems(next, t.add, true)),
                          shown,
                        ))}
                      >
                        <Text style={[styles.action, { color: accent }]}>{full ? 'Clear' : 'Select all'}</Text>
                      </Pressable>
                    }
                  >
                    {group.tiles.map(t => (
                      <CheckRow
                        key={t.id}
                        label={t.name}
                        detail={tileDetail(shown, t)}
                        checked={tileOn(shown, t)}
                        onPress={() => edit(toggleTile(shown, t))}
                        onInfo={t.items.length > 1 && !t.single ? () => { setExactOpen(false); setPage({ kind: 'tile', tile: t }); } : undefined}
                        testID={`equipment-${t.id}`}
                      />
                    ))}
                  </GroupedSection>
                );
              })}

              <GroupedSection footer="These don't change your workouts.">
                <ListRow
                  label="Recovery and lifting gear"
                  value={String(ownedCount(shown, OTHER_ITEMS) || '')}
                  chevron
                  onPress={() => setPage({ kind: 'other' })}
                />
              </GroupedSection>

              {gym || owned > 0 ? (
                <GroupedSection>
                  {owned > 0 ? <ListRow label="Clear all equipment" destructive onPress={() => void clearAll()} /> : null}
                  {gym ? <ListRow label={`Delete ${gym.name}`} destructive onPress={() => void deleteGym()} /> : null}
                </GroupedSection>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {page.kind === 'tile' && page.tile.id === 'dumbbells' ? (
        <DumbbellPage shown={shown} edit={edit}>
          <GroupedSection>
            <ExpandRow label="Pick exact items" expanded={exactOpen} onToggle={() => setExactOpen(v => !v)}>
              {itemRows(page.tile.items)}
            </ExpandRow>
          </GroupedSection>
        </DumbbellPage>
      ) : null}

      {page.kind === 'tile' && page.tile.id !== 'dumbbells' ? <GroupedSection>{itemRows(page.tile.items)}</GroupedSection> : null}

      {page.kind === 'other' ? <GroupedSection footer="These don't change your workouts.">{itemRows(OTHER_ITEMS)}</GroupedSection> : null}

      {page.kind === 'new' ? (
        <>
          <GroupedSection title="Name">
            <FieldRow label="Name" value={newName} onChangeText={setNewName} placeholder="Gold's, Office…" returnKeyType="done" />
          </GroupedSection>
          <GroupedSection title="Start from" footer="You can change anything next.">
            {EQUIPMENT_SETUP_OPTIONS.filter(o => o.key !== 'bodyweight').map(o => (
              <ListRow key={o.key} label={o.label} subtitle={o.desc} chevron onPress={() => createGym(o)} />
            ))}
            <ListRow label="Nothing yet" subtitle="Tick it all yourself" chevron onPress={() => createGym(null)} />
          </GroupedSection>
        </>
      ) : null}
    </Drawer>
  );
}

const signature = (selection: EquipmentSelection): string => Object.keys(selection).filter(id => selection[id] > 0).sort().join();

/** What to call equipment that no saved gym holds. */
function unsavedName(selection: EquipmentSelection): string {
  const choice = currentChoice(selection, []);
  return choice === COMMERCIAL_CHOICE ? 'Commercial gym' : choice === NONE_CHOICE ? 'No equipment' : 'My equipment';
}

function AddButton({ onPress }: { onPress: () => void }) {
  const { colors } = useZealTheme();
  const look = useListLook();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Add a gym" testID="equipment-add-gym" style={[styles.add, { backgroundColor: look.group }]}>
      <PlatformIcon name="plus" size={20} color={colors.text} />
    </Pressable>
  );
}

/** How much of the exercise list this equipment opens up, like a storage bar. */
function Meter({ can, total }: { can: number; total: number }) {
  const { colors, accent } = useZealTheme();
  const look = useListLook();
  return (
    <View style={[styles.meter, { backgroundColor: look.group, borderRadius: look.groupRadius }]} accessible accessibilityLabel={`${can} of ${total} exercises`}>
      <View style={styles.meterHead}>
        <Text style={[styles.meterCount, { color: colors.text }]}>{can} exercises</Text>
        <Text style={[styles.meterTotal, { color: colors.textSecondary }]}>of {total}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: look.divider }]}>
        <View style={[styles.fill, { backgroundColor: accent, width: `${Math.round((can / total) * 100)}%` }]} />
      </View>
    </View>
  );
}

function DumbbellPage({ shown, edit, children }: { shown: EquipmentSelection; edit: (next: EquipmentSelection) => void; children: React.ReactNode }) {
  const { colors, accent, isDark } = useZealTheme();
  const kind = dumbbellKind(shown);
  const heaviest = heaviestWeight('dumbbell', shown) ?? 50;
  return (
    <>
      <SegmentedControl
        style={styles.kinds}
        options={DUMBBELL_KINDS}
        value={kind}
        onChange={(k) => edit(withDumbbells(shown, k as DumbbellKind, heaviest))}
      />
      {kind === 'pairs' ? (
        <GroupedSection title="Heaviest you have" footer="Workouts never suggest a weight above this.">
          <View style={styles.wheel}>
            <WheelPicker
              values={DUMBBELL_WEIGHTS}
              selectedValue={heaviest}
              onValueChange={(lb) => { if (lb !== heaviest) edit(withDumbbells(shown, 'pairs', lb)); }}
              formatValue={(lb) => `${lb} lb`}
              textColor={colors.text}
              mutedColor={colors.textSecondary}
              accentColor={accent}
              // Solid, or the fades show as a box over the see-through group.
              bgColor={isDark ? drawerNative.dark.groupSolid : drawerNative.light.groupSolid}
              visibleItems={3}
            />
          </View>
        </GroupedSection>
      ) : (
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {kind ? 'No weight limit.' : 'Pick what kind of dumbbells you have.'}
        </Text>
      )}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  gymBar: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[3] },
  segments: { flex: 1 },
  add: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center' },
  action: { ...IOS_TEXT.subheadline, ...FONT.regular },
  meter: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], marginBottom: drawerNative.sectionGap },
  meterHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  meterCount: { ...IOS_TEXT.headline, ...FONT.semibold, fontVariant: ['tabular-nums'] },
  meterTotal: { ...IOS_TEXT.subheadline, ...FONT.regular },
  track: { height: 8, borderRadius: radius.bar, marginTop: space[3], overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.bar },
  kinds: { marginBottom: drawerNative.sectionGap },
  wheel: { paddingVertical: space[2], paddingHorizontal: space[4] },
  note: { ...IOS_TEXT.footnote, ...FONT.regular, marginHorizontal: drawerNative.rowPaddingH, marginBottom: drawerNative.sectionGap },
});
