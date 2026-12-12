// When each award was first seen as earned, so the profile can show the most recent ones.
// Awards are computed from history and carry no date; the date is the first time the app noticed.
// Awards already earned the first time this runs get no date, so they rank below anything new.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const KEY = '@zeal_award_dates_v1';
const INIT = '__init';
const INIT_MARK = 'seen';

type State = {
  loaded: boolean;
  /** award id -> ISO date first seen earned, or '' for awards earned before dates were kept. */
  dates: Record<string, string>;
  /** Stamps newly earned awards. Waits until the stored dates are read. */
  note: (earnedIds: string[]) => void;
};

export const useAwardDates = create<State>((set, get) => ({
  loaded: false,
  dates: {},
  note: (earnedIds) => {
    const { loaded, dates } = get();
    if (!loaded) return;
    const firstRun = dates[INIT] === undefined;
    const fresh = earnedIds.filter((id) => dates[id] === undefined);
    if (fresh.length === 0 && !firstRun) return;
    const stamp = firstRun ? '' : new Date().toISOString();
    const next: Record<string, string> = { ...dates, [INIT]: INIT_MARK };
    fresh.forEach((id) => { next[id] = stamp; });
    set({ dates: next });
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => useAwardDates.setState({ dates: v ? (JSON.parse(v) as Record<string, string>) : {}, loaded: true }))
  .catch(() => useAwardDates.setState({ loaded: true }));
