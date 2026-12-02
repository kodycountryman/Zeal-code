import { useAppContext } from '@/context/AppContext';
import { partnerWeightFor, usePartnerSession, type Partner } from '@/services/partners';

/** The partner's weight and reps for a set: your numbers scaled to them, unless they changed them by hand. */
export function usePartnerSetValues(
  partner: Partner,
  exId: string,
  setIdx: number,
  userWeight: number,
  userReps: number,
  equipment: string,
) {
  const ctx = useAppContext();
  const key = `${exId}_${setIdx}`;
  const weightOverride = usePartnerSession((s) => s.overrides[key]);
  const repsOverride = usePartnerSession((s) => s.repsOverrides[key]);
  const setOverride = usePartnerSession((s) => s.setOverride);
  const setRepsOverride = usePartnerSession((s) => s.setRepsOverride);
  const dumbbell = equipment.toLowerCase().includes('dumbbell');
  const suggested = partnerWeightFor(
    userWeight,
    { sex: ctx.sex, level: ctx.fitnessLevel, bodyweightLbs: ctx.weight },
    partner,
    { equipment, dumbbell },
  );
  return {
    weight: weightOverride ?? suggested,
    reps: repsOverride ?? userReps,
    setWeight: (v: number) => setOverride(key, v),
    setReps: (v: number) => setRepsOverride(key, v),
    dumbbell,
    step: dumbbell ? 2.5 : 5,
  };
}
