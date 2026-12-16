// How many drawers are open right now. First-time tours wait until nothing covers the screen.
import { create } from 'zustand';

interface OpenSheets {
  count: number;
  opened: () => void;
  closed: () => void;
}

export const useOpenSheets = create<OpenSheets>((set) => ({
  count: 0,
  opened: () => set((s) => ({ count: s.count + 1 })),
  closed: () => set((s) => ({ count: Math.max(0, s.count - 1) })),
}));
