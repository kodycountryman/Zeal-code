import { useMemo } from 'react';
import { useAppContext } from '@/context/AppContext';
import { normalizeEquipment, canDoWith, equipmentCaution, type EquipmentSelection } from '@/services/equipment';

type Equipped = { equipment_required?: readonly string[] };

/** What the user's equipment allows, for swap suggestions and search results. */
export function useGearFilter(override?: EquipmentSelection) {
  const { selectedEquipment } = useAppContext();
  const selection = override ?? selectedEquipment;
  return useMemo(() => {
    const gear = normalizeEquipment(selection);
    return {
      canDo: (ex: Equipped) => canDoWith(ex, gear),
      /** "Needs barbell", or null when the gear is there. */
      caution: (ex: Equipped) => equipmentCaution(ex, gear),
    };
  }, [selection]);
}
