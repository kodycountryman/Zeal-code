import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import { useRun } from '@/context/RunContext';

/** Opens the Run tab on launch when a run is still waiting for Save or Discard. */
export default function UnsavedRunGate() {
  const router = useRouter();
  const { recoveredRun } = useRun();
  const shown = useRef(new Set<string>());

  useEffect(() => {
    if (!recoveredRun || shown.current.has(recoveredRun.id)) return;
    shown.current.add(recoveredRun.id);
    router.navigate('/run');
  }, [recoveredRun, router]);

  return null;
}
