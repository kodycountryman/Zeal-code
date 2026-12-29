import { useEffect, useMemo } from 'react';
import { useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useSafetyFilter } from '@/hooks/useSafetyFilter';
import { useToday } from '@/hooks/useToday';
import { useRunPick } from '@/services/runPick';
import { resizeRun, suggestRun, type RunAdvice, type RunSize, type SuggestedRun } from '@/services/runSuggestion';

/** The run suggested for today, with the length picked on its sheet. Null when their health notes rule running out. */
export function useSuggestedRun(legDay: boolean): { advice: RunAdvice; size: RunSize; usual: SuggestedRun } | null {
  const { sides, fitnessLevel } = useAppContext();
  const { runHistory, preferences } = useRun();
  const { isSafe } = useSafetyFilter();
  const today = useToday();
  const { date, size, load } = useRunPick();
  useEffect(load, [load]);
  const allowed = isSafe({ name: 'Run' });
  const units = preferences.units;
  const advice = useMemo(
    () => suggestRun({ today, runs: runHistory, level: fitnessLevel, goal: sides.runningGoal, runsNow: sides.runsNow, units, legDay }),
    [today, runHistory, fitnessLevel, sides.runningGoal, sides.runsNow, units, legDay],
  );
  const chosen: RunSize = date === today ? size : 'usual';
  return useMemo(() => {
    if (!allowed) return null;
    return { size: chosen, usual: advice.rest ? advice.next : advice.run, advice: advice.rest ? advice : { ...advice, run: resizeRun(advice.run, chosen, units) } };
  }, [allowed, advice, chosen, units]);
}
