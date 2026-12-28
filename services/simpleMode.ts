import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTabTitles } from '@/services/tabTitles';

/**
 * Settings' "App style". Simple names the buttons and adds short tips; Advanced is icons only.
 * Everyone starts on Simple.
 */
const KEY = '@zeal_simple_mode_v1';

type State = { simple: boolean; setSimple: (simple: boolean) => void };

export const useSimpleMode = create<State>((set) => ({
  simple: true,
  setSimple: (simple) => {
    set({ simple });
    AsyncStorage.setItem(KEY, simple ? '1' : '0').catch(() => {});
    // The tab names go with it. Color Theme can still change just those.
    useTabTitles.getState().setOn(simple);
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === '0') useSimpleMode.setState({ simple: false }); })
  .catch(() => {});
