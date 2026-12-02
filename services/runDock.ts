import { create } from 'zustand';

// The Run tab's primary actions live in the bottom bar (where "+" is elsewhere):
// Play before a run, Pause/Resume and a hold-to-end button during one. The screen
// that owns the logic registers its handlers here and the bar just calls them.

interface RunDockState {
  start: (() => void) | null;
  end: (() => void) | null;
  /** Starting the Advent run: the Play button gets a candy-cane look so you know which run you're starting. */
  candy: boolean;
  setCandy: (candy: boolean) => void;
  /** Run-type menu pill shown left of Play before a run (null = hidden). */
  typePill: { label: string; color: string; onPress: () => void } | null;
  setTypePill: (pill: { label: string; color: string; onPress: () => void } | null) => void;
  register: (handlers: { start: () => void; end: () => void }) => void;
  clear: () => void;
}

export const useRunDock = create<RunDockState>((set) => ({
  start: null,
  end: null,
  candy: false,
  setCandy: (candy) => set({ candy }),
  typePill: null,
  setTypePill: (typePill) => set({ typePill }),
  register: ({ start, end }) => set({ start, end }),
  clear: () => set({ start: null, end: null }),
}));
