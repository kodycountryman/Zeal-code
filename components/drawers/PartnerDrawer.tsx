import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ExpandRow, FieldRow, ListRow, OptionRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { usePartnerStore, type Partner } from '@/services/partners';
import { FONT, IOS_TEXT } from '@/constants/typography';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Edit this partner; omit to add a new one. */
  partner?: Partner | null;
}

const LEVELS: Partner['level'][] = ['beginner', 'intermediate', 'advanced'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Add or edit a workout partner: name, sex, level, bodyweight. */
export default function PartnerDrawer({ visible, onClose, partner }: Props) {
  const { colors, accent } = useZealTheme();
  const save = usePartnerStore((s) => s.save);
  const remove = usePartnerStore((s) => s.remove);
  const [name, setName] = useState('');
  const [sex, setSex] = useState<Partner['sex']>('female');
  const [level, setLevel] = useState<Partner['level']>('beginner');
  const [weight, setWeight] = useState('');
  const [open, setOpen] = useState<null | 'sex' | 'level'>(null);

  useEffect(() => {
    if (!visible) return;
    setName(partner?.name ?? '');
    setSex(partner?.sex ?? 'female');
    setLevel(partner?.level ?? 'beginner');
    setWeight(partner?.bodyweightLbs ? String(partner.bodyweightLbs) : '');
    setOpen(null);
  }, [visible, partner]);

  const canSave = name.trim().length > 0;
  const handleSave = () => {
    if (!canSave) return;
    save({ id: partner?.id, name: name.trim(), sex, level, bodyweightLbs: parseFloat(weight) || 0 });
    onClose();
  };
  const handleDelete = () => {
    if (!partner) return;
    Alert.alert(`Remove ${partner.name}?`, 'This only removes them from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { remove(partner.id); onClose(); } },
    ]);
  };

  const footer = (
    <View style={styles.footer}>
      <Pressable
        onPress={handleSave}
        disabled={!canSave}
        testID="partner-save"
        accessibilityRole="button"
        style={({ pressed }) => [styles.saveBtn, { backgroundColor: accent, opacity: !canSave ? 0.4 : pressed ? 0.85 : 1 }]}
      >
        <Text style={styles.saveText}>{partner ? 'Save' : 'Add Partner'}</Text>
      </Pressable>
    </View>
  );

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      header={<DrawerHeader title={partner ? 'Edit Partner' : 'New Partner'} onClose={onClose} />}
      backgroundColor={colors.background}
      hasTextInput
      stackBehavior="push"
      pinnedFooter={footer}
    >
      <View style={styles.content}>
        <GroupedSection footer="Used to suggest their weights. Saved on this phone only.">
          <FieldRow label="Name" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" testID="partner-name" />
          <ExpandRow label="Sex" value={cap(sex)} expanded={open === 'sex'} onToggle={() => setOpen(open === 'sex' ? null : 'sex')}>
            <OptionRow label="Female" selected={sex === 'female'} onPress={() => { setSex('female'); setOpen(null); }} />
            <OptionRow label="Male" selected={sex === 'male'} onPress={() => { setSex('male'); setOpen(null); }} />
          </ExpandRow>
          <ExpandRow label="Experience" value={cap(level)} expanded={open === 'level'} onToggle={() => setOpen(open === 'level' ? null : 'level')}>
            {LEVELS.map((l) => (
              <OptionRow key={l} label={cap(l)} selected={level === l} onPress={() => { setLevel(l); setOpen(null); }} />
            ))}
          </ExpandRow>
          <FieldRow label="Bodyweight" unit="lb" value={weight} onChangeText={setWeight} placeholder="Optional" keyboardType="decimal-pad" />
        </GroupedSection>
        {partner ? (
          <GroupedSection>
            <ListRow label="Remove partner" destructive onPress={handleDelete} />
          </GroupedSection>
        ) : null}
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  saveBtn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  saveText: { ...IOS_TEXT.headline, ...FONT.semibold, color: '#fff' },
});
