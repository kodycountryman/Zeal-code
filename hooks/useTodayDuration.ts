import { useAppContext } from '@/context/AppContext';
import { isTrainDay, nextTrainSession } from '@/services/workoutSession';

/**
 * Today's workout length in minutes, shown on Home and on the Train tab so the two always agree.
 * Order: a change you made today, then the planned workout or plan day, then your usual length.
 * On a rest or run day the Train tab offers the next lifting session, so it is that session's length.
 */
export function useTodayDuration(): number {
  const ctx = useAppContext();
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const prescription = ctx.activePlan ? ctx.getTodayPrescription() : null;
  const session = prescription && !isTrainDay(prescription) ? nextTrainSession(ctx.planSchedule, today) : prescription;
  return ctx.workoutOverride?.duration
    ?? ctx.lastModifyState?.duration
    ?? ctx.getPlannedWorkoutForDate(today)?.duration
    ?? session?.target_duration
    ?? ctx.targetDuration;
}
