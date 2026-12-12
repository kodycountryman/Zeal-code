import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { todayForAdvent } from '@/services/adventChallenge';

/** Snow on Home for everyone in December and January, unless switched off in Color Theme. */
const KEY = '@zeal_snow_enabled_v1';

type State = { enabled: boolean; setEnabled: (on: boolean) => void };

export const useSnowSetting = create<State>((set) => ({
  enabled: true,
  setEnabled: (on) => {
    set({ enabled: on });
    AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === '0') useSnowSetting.setState({ enabled: false }); })
  .catch(() => {});

/** December (11) and January (0). Follows the Advent fake date in dev builds. */
export const isSnowSeason = (now: Date = todayForAdvent()): boolean => now.getMonth() === 11 || now.getMonth() === 0;
