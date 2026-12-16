/**
 * MountWhenOpened — renders its child only once `open` has been true, then keeps it mounted.
 *
 * Screens keep many drawers mounted but hidden. Each hidden drawer still re-renders whenever
 * the app's shared state changes (it reads the same contexts), which made every Home update
 * about twice as expensive as the visible cards alone, most of all during start-up while
 * data loads. Wrapping a drawer here skips that work until it is first opened; after that it
 * stays mounted so its close animation and state behave as before.
 *
 * Don't wrap a drawer whose hidden effects matter (e.g. one that records something while closed).
 */
import React, { useEffect, useRef, useState } from 'react';
import { InteractionManager } from 'react-native';

/**
 * `warmAfterMs`: for a drawer people open often, also mount it that long after the screen has
 * settled (once animations and touches are idle), so the first tap does not pay for building it.
 */
export default function MountWhenOpened({ open, warmAfterMs, children }: { open: boolean; warmAfterMs?: number; children: React.ReactNode }) {
  const opened = useRef(false);
  const [, setWarm] = useState(false);
  if (open) opened.current = true;

  useEffect(() => {
    if (warmAfterMs == null || opened.current) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      InteractionManager.runAfterInteractions(() => {
        if (cancelled) return;
        opened.current = true;
        setWarm(true);
      });
    }, warmAfterMs);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [warmAfterMs]);

  return opened.current ? <>{children}</> : null;
}
