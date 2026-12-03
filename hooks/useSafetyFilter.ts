import { useMemo } from 'react';
import { useAppContext } from '@/context/AppContext';
import { isExerciseSafe, isMoveNameSafe, safetyCaution, type SafetyExercise, type SafetyProfile } from '@/services/safety';

/** The signed-in profile's safety rules, for swap suggestions and search results. */
export function useSafetyFilter() {
  const { specialLifeCase, specialLifeCaseDetail, fitnessLevel } = useAppContext();
  return useMemo(() => {
    const profile: SafetyProfile = { specialLifeCase, specialLifeCaseDetail, fitnessLevel };
    return {
      profile,
      isSafe: (ex: SafetyExercise) => isExerciseSafe(ex, profile),
      isNameSafe: (name: string, database: readonly SafetyExercise[]) => isMoveNameSafe(name, database, profile),
      caution: (ex: SafetyExercise) => safetyCaution(ex, profile),
    };
  }, [specialLifeCase, specialLifeCaseDetail, fitnessLevel]);
}
