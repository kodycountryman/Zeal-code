import { useMemo } from 'react';
import { useAppContext } from '@/context/AppContext';
import { tripOn } from '@/services/planTrip';
import { normalizeEquipment, canDoWith, equipmentCaution, type EquipmentSelection } from '@/services/equipment';

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type Equipped = { equipment_required?: readonly string[] };

/** What the user's equipment allows, for swap suggestions and search results. */
export function useGearFilter(override?: EquipmentSelection) {
  const { selectedEquipment, activePlan } = useAppContext();
  // While traveling, swaps come from what the trip has.
  const selection = override ?? tripOn(activePlan, localToday())?.equipment ?? selectedEquipment;
  return useMemo(() => {
    const gear = normalizeEquipment(selection);
    return {
      gear,
      canDo: (ex: Equipped) => canDoWith(ex, gear),
      /** "Needs barbell", or null when the gear is there. */
      caution: (ex: Equipped) => equipmentCaution(ex, gear),
    };
  }, [selection]);
}
