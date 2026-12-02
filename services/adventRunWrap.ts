import { create } from 'zustand';

/** An armed Advent start stays valid this long (ms) so a stale tap never wraps a later normal run. */
const ARM_WINDOW_MS = 30 * 60 * 1000;

interface WrapState {
  armedAt: number | null;
  /** True from the moment an Advent-started run begins until it is saved or discarded. */
  active: boolean;
  targetMiles: number | null;
  arm: () => void;
  /** Backs out of a start that hasn't happened yet (the user went back to their plan). */
  disarm: () => void;
  isArmed: () => boolean;
  /** Called when a run actually starts; wraps it only if it was started from the Advent card. */
  startIfArmed: (targetMiles: number | null) => void;
  clear: () => void;
}

export const useAdventRunWrap = create<WrapState>((set, get) => ({
  armedAt: null,
  active: false,
  targetMiles: null,
  arm: () => set({ armedAt: Date.now() }),
  disarm: () => set({ armedAt: null }),
  isArmed: () => {
    const t = get().armedAt;
    return t != null && Date.now() - t < ARM_WINDOW_MS;
  },
  startIfArmed: (targetMiles) => {
    if (get().isArmed() && targetMiles != null) set({ active: true, targetMiles, armedAt: null });
    else set({ armedAt: null });
  },
  clear: () => set({ armedAt: null, active: false, targetMiles: null }),
}));
