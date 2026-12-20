import { createContext, useContext } from 'react';

/**
 * True inside a <NativeHeaderScreen> on iOS 27+, where the screen's title bar
 * is a real UINavigationBar. In-content headers (TabHeader) render nothing
 * there, so the title bar isn't drawn twice.
 */
export const NativeHeaderContext = createContext(false);

export function useHasNativeHeader(): boolean {
  return useContext(NativeHeaderContext);
}

/** How far the screen's content is pushed down by the native bar (0 without one), so a map or backdrop can reach back up behind it. */
export const NativeBarOffsetContext = createContext(0);

export function useNativeBarOffset(): number {
  return useContext(NativeBarOffsetContext);
}
