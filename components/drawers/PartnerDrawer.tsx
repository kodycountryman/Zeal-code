import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, FieldRow, ListRow, MenuRow } from '@/components/drawers/GroupedList';
import { confirm } from '@/components/ui';
import { usePartnerStore, type Partner } from '@/services/partners';
import { drawerNative } from '@/theme/drawer';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Edit this partner; omit to add a new one. */
  partner?: Partner | null;
}

const SEXES: Partner['sex'][] = ['female', 'male'];
const LEVELS: Partner['level'][] = ['beginner', 'intermediate', 'advanced'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Add or edit a workout partner: name, sex, level, bodyweight. */
export default function PartnerDrawer({ visible, onClose, partner }: Props) {
  const save = usePartnerStore((s) => s.save);
  const remove = usePartnerStore((s) => s.remove);
  const [name, setName] = useState('');
  const [sex, setSex] = useState<Partner['sex']>('female');
  const [level, setLevel] = useState<Partner['level']>('beginner');
  const [weight, setWeight] = useState('');

  useEffect(() => {
    if (!visible) return;
    setName(partner?.name ?? '');
    setSex(partner?.sex ?? 'female');
    setLevel(partner?.level ?? 'beginner');
    setWeight(partner?.bodyweightLbs ? String(partner.bodyweightLbs) : '');
  }, [visible, partner]);

  const canSave = name.trim().length > 0;
  const handleSave = () => {
    if (!canSave) return;
    save({ id: partner?.id, name: name.trim(), sex, level, bodyweightLbs: parseFloat(weight) || 0 });
    onClose();
  };
  const handleDelete = async () => {
    if (!partner) return;
    const ok = await confirm({
      title: `Remove ${partner.name}?`,
      message: 'This only removes them from this phone.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (ok) { remove(partner.id); onClose(); }
  };

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      resizable
      header={(
        <DrawerHeader
          title={partner ? 'Edit Partner' : 'New Partner'}
          onClose={onClose}
          onDone={handleSave}
          doneDisabled={!canSave}
          doneTestID="partner-save"
        />
      )}
      hasTextInput
      stackBehavior="push"
    >
      <View style={styles.content}>
        <GroupedSection footer="Used to suggest their weights. Saved on this phone only.">
          <FieldRow label="Name" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" testID="partner-name" />
          <MenuRow
            label="Sex"
            options={SEXES.map((v) => ({ title: cap(v) }))}
            selectedIndex={SEXES.indexOf(sex)}
            onSelect={(i) => setSex(SEXES[i])}
          />
          <MenuRow
            label="Experience"
            options={LEVELS.map((v) => ({ title: cap(v) }))}
            selectedIndex={LEVELS.indexOf(level)}
            onSelect={(i) => setLevel(LEVELS[i])}
          />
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
  content: {
    paddingHorizontal: drawerNative.gutter,
    paddingTop: drawerNative.contentTop,
    paddingBottom: drawerNative.contentBottom,
  },
});
