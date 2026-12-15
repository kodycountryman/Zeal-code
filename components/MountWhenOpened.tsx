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
import React, { useRef } from 'react';

export default function MountWhenOpened({ open, children }: { open: boolean; children: React.ReactNode }) {
  const opened = useRef(false);
  if (open) opened.current = true;
  return opened.current ? <>{children}</> : null;
}
