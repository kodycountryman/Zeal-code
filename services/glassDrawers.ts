import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Color Theme's "Glass drawers": every drawer see-through at any height, as in Fun Mode. Off unless switched on. */
const KEY = '@zeal_glass_drawers_v1';

type State = { on: boolean; setOn: (on: boolean) => void };

export const useGlassDrawers = create<State>((set) => ({
  on: false,
  setOn: (on) => {
    set({ on });
    AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === '1') useGlassDrawers.setState({ on: true }); })
  .catch(() => {});
