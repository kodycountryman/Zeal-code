// The link between a picker row and the drawer around it. The row asks the drawer to slide in a
// page of options; BaseDrawer holds that page. The look is chosen by DEFAULT_PICKER_STYLE in theme/drawer.ts.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Keyboard } from 'react-native';
import { duration } from '@/theme/motion';

export interface PickerSpec {
  /** The row that opened the page. */
  id: string;
  title: string;
  options: { title: string; subtitle?: string }[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

interface PickerHost {
  /** The row whose page is on screen (including while it slides away). */
  shownId: string | null;
  open: (spec: PickerSpec) => void;
  update: (spec: PickerSpec) => void;
  close: () => void;
}

export const DrawerPickerContext = createContext<PickerHost | null>(null);

/** Null outside a drawer. */
export function useDrawerPickerHost() {
  return useContext(DrawerPickerContext);
}

/** The drawer's side: which page is showing and how far it has slid in (0 to 1). */
export function useDrawerPickerState() {
  const [spec, setSpec] = useState<PickerSpec | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  const open = useCallback((next: PickerSpec) => {
    Keyboard.dismiss();
    setSpec(next);
    setIsOpen(true);
  }, []);
  const update = useCallback((next: PickerSpec) => {
    setSpec((prev) => (prev?.id === next.id ? next : prev));
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  /** Drop the page at once (the drawer itself is closing). */
  const reset = useCallback(() => {
    progress.stopAnimation();
    progress.setValue(0);
    setIsOpen(false);
    setSpec(null);
  }, [progress]);

  useEffect(() => {
    Animated.timing(progress, { toValue: isOpen ? 1 : 0, duration: duration.normal, useNativeDriver: true }).start(
      ({ finished }) => { if (finished && !isOpen) setSpec(null); },
    );
  }, [isOpen, progress]);

  const shownId = spec?.id ?? null;
  const host = useMemo<PickerHost>(() => ({ shownId, open, update, close }), [shownId, open, update, close]);

  return { spec, isOpen, progress, host, close, reset };
}
