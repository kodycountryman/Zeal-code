import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Color Theme's "Tab titles": the names under the icons in the bottom bar. On unless switched off. */
const KEY = '@zeal_tab_titles_v1';

type State = { on: boolean; setOn: (on: boolean) => void };

export const useTabTitles = create<State>((set) => ({
  on: true,
  setOn: (on) => {
    set({ on });
    AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === '0') useTabTitles.setState({ on: false }); })
  .catch(() => {});
