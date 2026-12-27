import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { ACTIVE_GYM_KEY } from '@/constants/storageKeys';
import { CURRENT_CHOICE, choiceEquipment, currentChoice, gymChoices } from '@/services/gyms';
import { askChoice } from '@/services/confirm';
import { haptic } from '@/theme/motion';
import { space, TOUCH_MIN } from '@/theme/shape';
import { FONT, IOS_TEXT } from '@/theme/type';
import { MenuButton, isMenuButtonAvailable } from '@/modules/zeal-native-sheet/src';

/** "Garage gym ⌃⌄": where today's workout is being done, and a menu to change it. */
export default function GymMenu({ onEdit }: { onEdit: () => void }) {
  const { accent } = useZealTheme();
  const { selectedEquipment, setSelectedEquipment, savedGyms, saveState, bumpSettingsSaveVersion } = useAppContext();
  const [preferred, setPreferred] = useState<string | null>(null);
  const [saveRequest, setSaveRequest] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(ACTIVE_GYM_KEY).then(setPreferred).catch(() => {});
  }, [selectedEquipment, savedGyms]);

  // Saved once the new equipment has rendered.
  const saveRef = useRef(saveState);
  saveRef.current = saveState;
  useEffect(() => { if (saveRequest > 0) saveRef.current(); }, [saveRequest]);

  const choices = gymChoices(selectedEquipment, savedGyms);
  const current = currentChoice(selectedEquipment, savedGyms, preferred);
  const selectedIndex = choices.findIndex(c => c.id === current);
  const name = choices[selectedIndex]?.name ?? 'Commercial gym';
  const options = [...choices.map(c => ({ title: c.name })), { title: 'Edit gyms…' }];

  const select = (i: number) => {
    const choice = choices[i];
    if (!choice) { onEdit(); return; }
    if (choice.id === current || choice.id === CURRENT_CHOICE) return;
    haptic.select();
    setSelectedEquipment(choiceEquipment(choice.id, savedGyms, selectedEquipment));
    setPreferred(choice.id);
    AsyncStorage.setItem(ACTIVE_GYM_KEY, choice.id).catch(() => {});
    // The workout screen rebuilds today's workout when this changes.
    bumpSettingsSaveVersion();
    setSaveRequest(n => n + 1);
  };

  const face = (
    <View style={styles.face}>
      <Text style={[styles.name, { color: accent }]} numberOfLines={1}>{name}</Text>
      <PlatformIcon name="chevron-up-down" size={13} color={accent} />
    </View>
  );

  if (Platform.OS === 'ios' && isMenuButtonAvailable) {
    return (
      <View style={styles.wrap} testID="gym-menu">
        {face}
        {/* The native button covers the label, so the system menu opens from it. */}
        <MenuButton options={options} selectedIndex={selectedIndex} onSelect={select} accessibilityLabel={`Gym: ${name}`} style={StyleSheet.absoluteFill} />
      </View>
    );
  }

  return (
    <Pressable
      style={styles.wrap}
      testID="gym-menu"
      accessibilityRole="button"
      accessibilityLabel={`Gym: ${name}`}
      onPress={() => askChoice('Where are you training?', undefined, options.map((o, i) => ({ label: o.title, onPress: () => select(i) })))}
    >
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', minHeight: TOUCH_MIN, justifyContent: 'center', maxWidth: '100%' },
  face: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  name: { ...IOS_TEXT.subheadline, ...FONT.semibold, flexShrink: 1 },
});
