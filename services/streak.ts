import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export * from '@/services/streakMath';

// ── Persisted start date ─────────────────────────────────────────────

const START_KEY = '@zeal_streak_start_v1';

type StartState = {
  start: string | null;
  loaded: boolean;
  setStart: (d: string) => void;
};

export const useStreakStartStore = create<StartState>((set) => ({
  start: null,
  loaded: false,
  setStart: (d) => {
    set({ start: d });
    AsyncStorage.setItem(START_KEY, d).catch(() => {});
  },
}));

AsyncStorage.getItem(START_KEY)
  .then((v) => useStreakStartStore.setState({ start: v, loaded: true }))
  .catch(() => useStreakStartStore.setState({ loaded: true }));
