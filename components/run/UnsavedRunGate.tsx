import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { useRun } from '@/context/RunContext';
import { useRunDock } from '@/services/runDock';
import { askChoice } from '@/services/confirm';

/** Run the Run tab's own Finish, once that tab is there to do it. */
function finishRun() {
  const end = useRunDock.getState().end;
  if (end) { end(); return; }
  const stop = useRunDock.subscribe((s) => { if (s.end) { stop(); s.end(); } });
}

/**
 * On launch, wherever the app opens: a run the app closed on asks Resume, Finish or Discard, and a
 * finished run still waiting for Save or Discard opens its summary. Both are on the Run tab.
 */
export default function UnsavedRunGate() {
  const router = useRouter();
  const { recoveredRun, closedRun, resumeRun, discardRun } = useRun();
  const shown = useRef(new Set<string>());
  const actions = useRef({ resumeRun, discardRun });
  actions.current = { resumeRun, discardRun };

  useEffect(() => {
    if (!recoveredRun || shown.current.has(recoveredRun.id)) return;
    shown.current.add(recoveredRun.id);
    router.navigate('/run');
  }, [recoveredRun, router]);

  useEffect(() => {
    if (!closedRun || shown.current.has(closedRun.id)) return;
    shown.current.add(closedRun.id);
    // The Run tab is hidden during a lifting workout unless a run is live.
    useRunDock.getState().setLive(true);
    router.navigate('/run');
    const what = closedRun.isWalk ? 'walk' : 'run';
    askChoice(`Pick up your ${what}?`, `${closedRun.summary} so far. The app closed before you finished.`, [
      { label: 'Resume', onPress: () => void actions.current.resumeRun() },
      { label: 'Finish', onPress: finishRun },
      { label: 'Discard', destructive: true, onPress: () => void actions.current.discardRun() },
    ], undefined, 'Not Now');
  }, [closedRun, router]);

  return null;
}
