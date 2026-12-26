import { useCallback } from 'react';
import { confirm } from '@/components/ui';
import { useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { goalShapesStyle } from '@/services/goalRules';

export interface GoalChange {
  goal?: string;
  focusAreas?: string[];
  /** Save only: today's workout is being rebuilt anyway. */
  quiet?: boolean;
}

/**
 * Sets the goal and focus areas that shape lifting workouts, then offers to rebuild today's. A
 * workout that has started, is already done, or comes from a plan is never offered.
 */
export function useChangeGoal(): (change: GoalChange) => Promise<void> {
  const { workoutGoal, confirmGoal, saveFocusAreas, bumpSettingsSaveVersion } = useAppContext();
  const { currentGeneratedWorkout: today, isWorkoutActive, todayLogs, discardGeneratedWorkout } = useWorkoutTracking();
  return useCallback(async ({ goal, focusAreas, quiet }: GoalChange) => {
    if (goal) confirmGoal(goal);
    if (focusAreas) saveFocusAreas(focusAreas);
    const newGoal = !!goal && goal !== workoutGoal;
    const waiting = !!today && !isWorkoutActive && todayLogs.length === 0;
    if (quiet || (!newGoal && !focusAreas) || !waiting || today.planStamp || today.fixedTitle || !goalShapesStyle(today.style)) return;
    const rebuild = await confirm({
      title: "Rebuild today's workout?",
      message: newGoal
        ? `It was made before you chose ${goal}. Keep it and the goal starts with your next one.`
        : 'It was made before you changed your focus areas. Keep it and they start with your next one.',
      confirmLabel: 'Rebuild',
      cancelLabel: "Keep Today's",
    });
    if (!rebuild) return;
    discardGeneratedWorkout();
    bumpSettingsSaveVersion();
  }, [workoutGoal, confirmGoal, saveFocusAreas, bumpSettingsSaveVersion, today, isWorkoutActive, todayLogs.length, discardGeneratedWorkout]);
}
