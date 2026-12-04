import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { useRun } from '@/context/RunContext';
import { useTrain } from '@/context/TrainContext';

/** Opens the Run tab on launch when a run is still waiting for Save or Discard. */
export default function UnsavedRunGate() {
  const router = useRouter();
  const { recoveredRun } = useRun();
  const { loaded, setMode } = useTrain();
  const shown = useRef(new Set<string>());

  useEffect(() => {
    if (!loaded || !recoveredRun || shown.current.has(recoveredRun.id)) return;
    shown.current.add(recoveredRun.id);
    setMode('run');
    router.navigate('/train');
  }, [loaded, recoveredRun, setMode, router]);

  return null;
}
