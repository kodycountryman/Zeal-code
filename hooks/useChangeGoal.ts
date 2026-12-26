import { useCallback } from 'react';
import { confirm } from '@/components/ui';
import { useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { goalShapesStyle } from '@/services/goalRules';

/**
 * Sets the goal that shapes lifting workouts, then offers to rebuild today's. A workout that has
 * started, is already done, or comes from a plan is never offered.
 */
export function useChangeGoal(): (goal: string) => Promise<void> {
  const { workoutGoal, confirmGoal, bumpSettingsSaveVersion } = useAppContext();
  const { currentGeneratedWorkout: today, isWorkoutActive, todayLogs, discardGeneratedWorkout } = useWorkoutTracking();
  return useCallback(async (goal: string) => {
    confirmGoal(goal);
    const waiting = !!today && !isWorkoutActive && todayLogs.length === 0;
    if (goal === workoutGoal || !waiting || today.planStamp || today.fixedTitle || !goalShapesStyle(today.style)) return;
    const rebuild = await confirm({
      title: "Rebuild today's workout?",
      message: `It was made before you chose ${goal}. Keep it and the goal starts with your next one.`,
      confirmLabel: 'Rebuild',
      cancelLabel: "Keep Today's",
    });
    if (!rebuild) return;
    discardGeneratedWorkout();
    bumpSettingsSaveVersion();
  }, [workoutGoal, confirmGoal, bumpSettingsSaveVersion, today, isWorkoutActive, todayLogs.length, discardGeneratedWorkout]);
}
