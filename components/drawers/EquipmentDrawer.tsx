import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useZealTheme, useAppContext, SavedGym } from '@/context/AppContext';
import { EQUIPMENT_CATEGORIES, ALL_EQUIPMENT_IDS } from '@/mocks/equipmentData';
import { gymSelection } from '@/services/equipment';
import Drawer from '@/components/ui/Drawer';
import { ExpandRow, GroupedSection, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { confirm, notice } from '@/services/confirm';
import { drawerNative } from '@/theme/drawer';
import { text } from '@/theme/type';

const ACTIVE_GYM_KEY = '@zeal_active_gym_id';

// Returns the best gym id: exact match first, then highest overlap, then first gym.
// Always returns a gym id when gyms exist — never leaves the user without a selection.
function findBestGym(equip: Record<string, number>, gyms: SavedGym[]): string | null {
  if (gyms.length === 0) return null;
  const selectedIds = new Set(
    Object.entries(equip).filter(([, v]) => v > 0).map(([k]) => k)
  );
  // 1. Exact match
  for (const gym of gyms) {
    const gymIds = new Set(Object.entries(gym.equipment).filter(([, v]) => v > 0).map(([k]) => k));
    if (selectedIds.size === gymIds.size && [...selectedIds].every(id => gymIds.has(id))) {
      return gym.id;
    }
  }
  // 2. Best overlap
  let bestId = gyms[0].id;
  let bestScore = -1;
  for (const gym of gyms) {
    const gymIds = new Set(Object.entries(gym.equipment).filter(([, v]) => v > 0).map(([k]) => k));
    const overlap = [...selectedIds].filter(id => gymIds.has(id)).length;
    if (overlap > bestScore) {
      bestScore = overlap;
      bestId = gym.id;
    }
  }
  return bestId;
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function EquipmentDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const { selectedEquipment, setSelectedEquipment, savedGyms, setSavedGyms, saveState, bumpSettingsSaveVersion } =
    useAppContext();

  const [localEquip, setLocalEquip] = useState<Record<string, number>>({});
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [activeGymId, setActiveGymId] = useState<string | null>(null);
  const [addGymMode, setAddGymMode] = useState(false);
  const [newGymName, setNewGymName] = useState('');

  // Refs so commitAndClose always reads fresh state without re-creating
  const localEquipRef = useRef(localEquip);
  useEffect(() => { localEquipRef.current = localEquip; }, [localEquip]);
  const activeGymIdRef = useRef(activeGymId);
  useEffect(() => { activeGymIdRef.current = activeGymId; }, [activeGymId]);

  // Read savedGyms without making it an effect dep (avoids reset mid-session)
  const savedGymsRef = useRef(savedGyms);
  useEffect(() => { savedGymsRef.current = savedGyms; }, [savedGyms]);

  useEffect(() => {
    if (!visible) return;

    const equip = { ...selectedEquipment };
    setLocalEquip(equip);
    setExpandedCats({});
    setAddGymMode(false);
    setNewGymName('');

    const gyms = savedGymsRef.current;

    // Synchronously pick best match so there's no flash of "nothing selected"
    const syncBest = findBestGym(equip, gyms);
    setActiveGymId(syncBest);

    // Then async: prefer the last-used gym if it still exists in the list
    if (gyms.length > 0) {
      AsyncStorage.getItem(ACTIVE_GYM_KEY).then(persistedId => {
        if (persistedId && savedGymsRef.current.find(g => g.id === persistedId)) {
          setActiveGymId(persistedId);
        }
      }).catch(() => {});
    }
  }, [visible, selectedEquipment]);

  // Save and close — called on every close path (Done, X, swipe down)
  const commitAndClose = useCallback(() => {
    const equip = localEquipRef.current;
    const gymId = activeGymIdRef.current;
    setSelectedEquipment(equip);
    if (gymId) {
      setSavedGyms(prev =>
        prev.map(g => g.id === gymId ? { ...g, equipment: { ...equip } } : g)
      );
      AsyncStorage.setItem(ACTIVE_GYM_KEY, gymId).catch(() => {});
    }
    requestAnimationFrame(() => {
      saveState();
      bumpSettingsSaveVersion();
    });
    onClose();
  }, [setSelectedEquipment, setSavedGyms, saveState, bumpSettingsSaveVersion, onClose]);

  const totalSelected = Object.values(localEquip).filter((v) => v > 0).length;
  const totalItems = ALL_EQUIPMENT_IDS.length;
  const allSelected = totalSelected === totalItems;
  const isNoEquipActive = Object.keys(localEquip).length > 0 && totalSelected === 0;

  const handleNoEquipment = () => {
    const none: Record<string, number> = {};
    ALL_EQUIPMENT_IDS.forEach((id) => { none[id] = 0; });
    setLocalEquip(none);
    setActiveGymId(null);
  };

  const handleCommercialGym = () => {
    const all: Record<string, number> = {};
    ALL_EQUIPMENT_IDS.forEach((id) => { all[id] = 1; });
    setLocalEquip(all);
    setActiveGymId(null);
  };

  const handleToggleItem = (id: string) => {
    setLocalEquip((prev) => ({
      ...prev,
      [id]: prev[id] && prev[id] > 0 ? 0 : 1,
    }));
  };

  const handleSelectAllCat = (items: { id: string }[]) => {
    const allCatSelected = items.every((item) => (localEquip[item.id] ?? 0) > 0);
    setLocalEquip((prev) => {
      const next = { ...prev };
      items.forEach((item) => { next[item.id] = allCatSelected ? 0 : 1; });
      return next;
    });
  };

  const toggleCat = (catId: string) => {
    setExpandedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleLoadGym = useCallback((gym: SavedGym) => {
    setLocalEquip(gymSelection(gym.equipment));
    setActiveGymId(gym.id);
    setAddGymMode(false);
  }, []);

  const handleCreateGym = () => {
    if (!newGymName.trim()) {
      void notice('Name required', 'Please enter a name for this gym preset.');
      return;
    }
    // Start with empty selection — user builds this gym from scratch
    const emptyEquip: Record<string, number> = {};
    ALL_EQUIPMENT_IDS.forEach((id) => { emptyEquip[id] = 0; });
    const newGym: SavedGym = {
      id: Date.now().toString(),
      name: newGymName.trim(),
      equipment: emptyEquip,
    };
    setSavedGyms(prev => [...prev, newGym]);
    setActiveGymId(newGym.id);
    setLocalEquip(emptyEquip);
    saveState();
    setAddGymMode(false);
    setNewGymName('');
  };

  const handleDeleteGym = async (gymId: string) => {
    const ok = await confirm({ title: 'Delete Gym', message: 'Remove this saved gym?', confirmLabel: 'Delete', destructive: true });
    if (!ok) return;
    setSavedGyms((prev) => prev.filter((g) => g.id !== gymId));
    if (activeGymId === gymId) setActiveGymId(null);
    saveState();
  };

  const handleClearAll = async () => {
    const ok = await confirm({ title: 'Clear All Equipment', message: 'Remove all items from your selection?', confirmLabel: 'Clear', destructive: true });
    if (!ok) return;
    const none: Record<string, number> = {};
    ALL_EQUIPMENT_IDS.forEach((id) => { none[id] = 0; });
    setLocalEquip(none);
  };

  return (
    <Drawer
      visible={visible}
      onClose={commitAndClose}
      title="Equipment"
      onDone={commitAndClose}
      doneTestID="equipment-done"
      hasTextInput
      stackBehavior="push"
      groupedBackground
      expand
    >
      <GroupedSection title="Presets">
        <OptionRow label="No Equipment" detail="Bodyweight only" selected={isNoEquipActive} onPress={handleNoEquipment} />
        <OptionRow label="Commercial Gym" detail="All equipment" selected={allSelected} onPress={handleCommercialGym} />
      </GroupedSection>

      <GroupedSection
        title="My gyms"
        footer={savedGyms.length === 0 ? 'Save your equipment setup to switch quickly between places you train.' : undefined}
      >
        {savedGyms.map((gym) => {
          const isActive = gym.id === activeGymId;
          // Active gym count updates live with current selection; inactive shows saved count
          const displayCount = isActive
            ? totalSelected
            : Object.values(gym.equipment).filter(v => v > 0).length;
          return (
            <ListRow
              key={gym.id}
              label={gym.name}
              subtitle={`${displayCount} item${displayCount !== 1 ? 's' : ''}`}
              onPress={() => handleLoadGym(gym)}
              accessibilityLabel={isActive ? `${gym.name}, selected` : gym.name}
              trailing={
                <View style={styles.gymActions}>
                  {isActive ? <PlatformIcon name="check" size={16} color={accent} strokeWidth={3} /> : null}
                  <TouchableOpacity
                    onPress={() => void handleDeleteGym(gym.id)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityLabel={`Delete ${gym.name}`}
                  >
                    <PlatformIcon name="trash" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              }
            />
          );
        })}

        {addGymMode ? (
          <View style={styles.gymInputRow}>
            <TextInput
              style={[styles.gymInput, { color: colors.text }]}
              value={newGymName}
              onChangeText={setNewGymName}
              placeholder="e.g. Home Gym, Gold's..."
              placeholderTextColor={colors.textMuted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreateGym}
            />
            <TouchableOpacity onPress={handleCreateGym} activeOpacity={0.7} hitSlop={8}>
              <Text style={[styles.gymCreate, { color: accent }]}>Create</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => { setAddGymMode(false); setNewGymName(''); }}
              activeOpacity={0.7}
              hitSlop={8}
              accessibilityLabel="Cancel new gym"
            >
              <PlatformIcon name="x" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ) : (
          <ListRow label="Add gym" icon="plus" onPress={() => setAddGymMode(true)} />
        )}
      </GroupedSection>

      <GroupedSection
        title="Equipment"
        footer={isNoEquipActive ? 'Bodyweight only.' : `${totalSelected} of ${totalItems} selected.`}
      >
        {EQUIPMENT_CATEGORIES.map((cat) => {
          const selectedInCat = cat.items.filter((i) => (localEquip[i.id] ?? 0) > 0).length;
          const allCatSelected = selectedInCat === cat.items.length;
          return (
            <ExpandRow
              key={cat.id}
              label={cat.name}
              value={selectedInCat > 0 ? String(selectedInCat) : undefined}
              expanded={expandedCats[cat.id] ?? false}
              onToggle={() => toggleCat(cat.id)}
            >
              {cat.items.map((item) => (
                <OptionRow
                  key={item.id}
                  label={item.name}
                  selected={(localEquip[item.id] ?? 0) > 0}
                  onPress={() => handleToggleItem(item.id)}
                />
              ))}
              <ListRow
                label={allCatSelected ? `Clear all ${cat.name}` : `Select all ${cat.name}`}
                onPress={() => handleSelectAllCat(cat.items)}
              />
            </ExpandRow>
          );
        })}
      </GroupedSection>

      {totalSelected > 0 ? (
        <GroupedSection>
          <ListRow label="Clear all equipment" destructive onPress={() => void handleClearAll()} />
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  gymActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  gymInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: drawerNative.rowMinHeight,
    paddingHorizontal: drawerNative.rowPaddingH,
  },
  gymInput: { ...text.body, flex: 1, lineHeight: undefined, paddingVertical: 10 },
  gymCreate: { ...text.headline },
});
