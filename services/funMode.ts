// Fun Mode: the "one line" look for the whole app (Phase 47). A look only: same data, same buttons, same logic.
// Remembered on the phone. Pro; anyone can look around in a preview that ends when the app closes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isFunAvailable } from '@/modules/zeal-fun/src';

const KEY = '@zeal_fun_mode_v1';

interface FunMode {
  /** The switch in Settings. */
  on: boolean;
  /** Not Pro, looking around. */
  preview: boolean;
  /** Pro has been checked and is not active: the switch keeps its place but the look is off. */
  locked: boolean;
  /** A scene could not be made on this phone: the normal screens show until the app restarts. */
  failed: boolean;
  setOn: (on: boolean) => void;
  setPreview: (preview: boolean) => void;
}

export const useFunMode = create<FunMode>((set) => ({
  on: false,
  preview: false,
  locked: false,
  failed: false,
  setOn: (on) => {
    set({ on, preview: false, failed: false });
    AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
  },
  setPreview: (preview) => set({ preview, failed: false }),
}));

AsyncStorage.getItem(KEY)
  .then((raw) => { if (raw === '1') useFunMode.setState({ on: true }); })
  .catch(() => {});

const isOn = (s: FunMode) => isFunAvailable && !s.failed && ((s.on && !s.locked) || s.preview);

/** Is the look showing right now? */
export const useFunOn = () => useFunMode(isOn);

/** For a scene's `onFail`. */
export const funFailed = () => useFunMode.setState({ failed: true });
