import { useAppContext } from '@/context/AppContext';

/**
 * Today's workout length in minutes, shown on Home and on the Train tab so the two always agree.
 * Order: a change you made today, then the planned workout or plan day, then your usual length.
 */
export function useTodayDuration(): number {
  const ctx = useAppContext();
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prescription = ctx.activePlan ? ctx.getTodayPrescription() : null;
  return ctx.workoutOverride?.duration
    ?? ctx.lastModifyState?.duration
    ?? ctx.getPlannedWorkoutForDate(today)?.duration
    ?? (prescription && !prescription.is_rest ? prescription.target_duration : undefined)
    ?? ctx.targetDuration;
}
