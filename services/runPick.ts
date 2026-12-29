// Today's suggested run, as changed on its sheet, and the one Go to Run hands to the Run screen.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RunSize, SuggestedRun } from '@/services/runSuggestion';

const KEY = '@zeal_run_pick_v1';

interface RunPickState {
  /** The day the choice below was made for. An older one means nothing. */
  date: string | null;
  size: RunSize;
  /** Waiting for the Run screen to set itself up with it. */
  armed: SuggestedRun | null;
  load: () => void;
  choose: (date: string, size: RunSize) => void;
  arm: (run: SuggestedRun) => void;
  /** Hands it over once. */
  take: () => SuggestedRun | null;
}

export const useRunPick = create<RunPickState>((set, get) => ({
  date: null,
  size: 'usual',
  armed: null,
  load: () => {
    AsyncStorage.getItem(KEY).then((raw) => {
      const saved = raw ? JSON.parse(raw) : null;
      if (!get().date && typeof saved?.date === 'string') set({ date: saved.date, size: saved.size ?? 'usual' });
    }).catch(() => {});
  },
  choose: (date, size) => {
    set({ date, size });
    AsyncStorage.setItem(KEY, JSON.stringify({ date, size })).catch(() => {});
  },
  arm: (armed) => set({ armed }),
  take: () => {
    const { armed } = get();
    if (armed) set({ armed: null });
    return armed;
  },
}));
