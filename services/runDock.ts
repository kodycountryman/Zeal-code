import { create } from 'zustand';

// While a run is live the bottom bar swaps "+" for Pause/Resume and a hold-to-end button.
// The Run screen owns the logic: it says when a run is live and registers the End handler.

interface RunDockState {
  end: (() => void) | null;
  live: boolean;
  setLive: (live: boolean) => void;
  register: (handlers: { end: () => void }) => void;
  clear: () => void;
}

export const useRunDock = create<RunDockState>((set) => ({
  end: null,
  live: false,
  setLive: (live) => set({ live }),
  register: ({ end }) => set({ end }),
  clear: () => set({ end: null }),
}));
