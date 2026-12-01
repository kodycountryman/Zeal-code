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
