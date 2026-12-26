import { createContext, useCallback, useContext, useEffect, useState, type RefObject } from 'react';
import type { View } from 'react-native';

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

/** The view that fills the screen from its very top, inside the native bar's stack (null without one). */
export const NativeScreenRootContext = createContext<RefObject<View | null> | null>(null);

/**
 * How far below the top of the screen a view sits when the page is at rest. Call `measure` from its onLayout; `top` is null
 * until then. Pass `page` something that changes when the whole page moves (its scroll view's own top, say): the status
 * bar's space arrives after the first layout, and the view itself is not told. Inside a native bar, asking the window is
 * unreliable, since the answer has the bar's height in it only if the bar was drawn first; measuring from the screen's own
 * root is right either way, and leaves out how far the page has scrolled.
 */
export function useTopOnScreen(ref: RefObject<View | null>, page?: number): { top: number | null; measure: () => void } {
  const screen = useContext(NativeScreenRootContext);
  const bar = useNativeBarOffset();
  const [top, setTop] = useState<number | null>(null);
  const measure = useCallback(() => {
    if (screen?.current) ref.current?.measureLayout(screen.current, (_x, y) => setTop(y));
    else ref.current?.measureInWindow((_x, y) => setTop((was) => was ?? y));
  }, [ref, screen]);
  // The bar reports its real height late as well.
  useEffect(() => { measure(); }, [measure, page, bar]);
  return { top, measure };
}
