// Saving how often a move shows up, the same way from every screen: More and Favorite are Pro,
// and Never asks first, naming what will be used instead.
import { useCallback } from 'react';
import { useAppContext } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useGearFilter } from '@/hooks/useGearFilter';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { confirm } from '@/services/confirm';
import { needsPro, type ExercisePreference } from '@/services/exercisePrefs';
import { showProGate } from '@/services/proGate';
import { safeStandIn } from '@/services/workoutEngine';
import { haptic } from '@/theme/motion';

/** Resolves true when the choice was saved. */
export function useExercisePreference() {
  const { exercisePreferences, saveExercisePreferences } = useAppContext();
  const { hasPro, openPaywall } = useSubscription();
  const safety = useSafetyFilter();
  const gear = useGearFilter();

  return useCallback(async (id: string, name: string, next: ExercisePreference): Promise<boolean> => {
    if ((exercisePreferences[id] ?? 'neutral') === next) return false;
    if (needsPro(next) && !hasPro) {
      showProGate('exercisePrefs', openPaywall);
      return false;
    }
    if (next === 'disliked') {
      const ex = getZealExerciseDatabase().find((e) => e.id === id);
      const standIn = ex ? safeStandIn(ex, new Set([id]), safety.profile, gear.gear) : null;
      const ok = await confirm({
        title: `Never show ${name}?`,
        message: `You won't see it in workouts, plans, swaps or warm-ups. You can bring it back any time.${standIn ? `\n\nWe'll use ${standIn.name} instead.` : ''}`,
        confirmLabel: 'Never Show',
        destructive: true,
      });
      if (!ok) return false;
    }
    haptic.select();
    saveExercisePreferences({ ...exercisePreferences, [id]: next });
    return true;
  }, [exercisePreferences, saveExercisePreferences, hasPro, openPaywall, safety, gear]);
}
