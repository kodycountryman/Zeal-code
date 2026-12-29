// Someone who signed up as a runner was never asked where they train, so it is asked the first time they start a
// workout. The same answers as sign-up; Equipment in Settings has the details.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Drawer, OptionRow, Section } from '@/components/ui';
import { ACTIVE_GYM_KEY } from '@/constants/storageKeys';
import { useAppContext } from '@/context/AppContext';
import { EQUIPMENT_SETUP_OPTIONS, type EquipmentSetupOption } from '@/mocks/equipmentData';
import { signUpEquipment } from '@/services/equipment';
import { haptic } from '@/theme/motion';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** `rebuilt`: today's workout is being made again for the equipment they picked. */
  onPicked: (rebuilt: boolean) => void;
}

export default function FirstGymDrawer({ visible, onClose, onPicked }: Props) {
  const { setSelectedEquipment, setSavedGyms, saveSides, bumpSettingsSaveVersion } = useAppContext();
  const pick = (option: EquipmentSetupOption) => {
    haptic.success();
    const none = option.key === 'bodyweight';
    if (!none) {
      const id = Date.now().toString();
      const equipment = signUpEquipment(option.key, option.equipment);
      setSelectedEquipment(equipment);
      setSavedGyms((gyms) => [...gyms, { id, name: option.label, equipment }]);
      AsyncStorage.setItem(ACTIVE_GYM_KEY, id).catch(() => {});
      bumpSettingsSaveVersion();
    }
    saveSides({ askGym: false });
    onPicked(!none);
  };
  return (
    <Drawer visible={visible} onClose={onClose} title="Where do you train?" groupedBackground>
      <Section footer="Workouts are built around what you have. Change it any time in Settings.">
        {EQUIPMENT_SETUP_OPTIONS.map((o) => (
          <OptionRow key={o.key} label={o.label} detail={o.desc} selected={false} onPress={() => pick(o)} testID={`first-gym-${o.key}`} />
        ))}
      </Section>
    </Drawer>
  );
}
