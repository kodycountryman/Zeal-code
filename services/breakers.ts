import { create } from 'zustand';
import { devStorage } from '@/services/testAccount/boot';
import {
  BREAKER_DEFAULTS,
  PRO_OVERRIDE_DEFAULT,
  NATIVE_BREAKERS,
  type BreakerKey,
  type ProOverride,
} from '@/constants/devFlags';
import { IS_IOS_27 } from '@/constants/platform';

/**
 * Live dev breakers (glass, native UI) and the Pro override. In release builds
 * this is inert: every breaker reads as its default (on) and nothing persists.
 */

const STORAGE_KEY = '@zeal_dev_breakers_v2';

type Persisted = { values: Record<BreakerKey, boolean>; pro: ProOverride };

type State = Persisted & {
  set: (key: BreakerKey, on: boolean) => void;
  setPro: (pro: ProOverride) => void;
  reset: () => void;
};

const defaults = (): Persisted => ({ values: { ...BREAKER_DEFAULTS }, pro: PRO_OVERRIDE_DEFAULT });

const save = (s: Persisted) => {
  devStorage.set(STORAGE_KEY, JSON.stringify({ values: s.values, pro: s.pro })).catch(() => {});
};

export const useBreakerStore = create<State>((set, get) => ({
  ...defaults(),
  set: (key, on) => {
    if (!__DEV__) return;
    const values = { ...get().values, [key]: on };
    set({ values });
    save({ values, pro: get().pro });
  },
  setPro: (pro) => {
    if (!__DEV__) return;
    set({ pro });
    save({ values: get().values, pro });
  },
  reset: () => {
    set(defaults());
    devStorage.remove(STORAGE_KEY).catch(() => {});
  },
}));

if (__DEV__) {
  devStorage.get(STORAGE_KEY)
    .then((raw) => {
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<Persisted>;
      useBreakerStore.setState({
        values: { ...BREAKER_DEFAULTS, ...(saved.values ?? {}) },
        pro: saved.pro ?? PRO_OVERRIDE_DEFAULT,
      });
    })
    .catch(() => {});
}

type Master = 'allGlass' | 'allNative';
type GlassKey = Exclude<BreakerKey, Master | (typeof NATIVE_BREAKERS)[number]>;
type NativeKey = (typeof NATIVE_BREAKERS)[number];

/** Is this glass breaker on? `allGlass` off turns every glass breaker off. */
export function useBreaker(key: GlassKey): boolean {
  const values = useBreakerStore((s) => s.values);
  if (!__DEV__) return true;
  return values.allGlass && values[key];
}

/** Should this area use the native iOS 27 treatment? Needs iOS 27 and its breakers on. */
export function useNativeUI(area: 'tabBar' | 'sheets' | 'controls'): boolean {
  const values = useBreakerStore((s) => s.values);
  if (!IS_IOS_27) return false;
  if (!__DEV__) return true;
  const key: NativeKey = area === 'tabBar' ? 'nativeTabBar' : area === 'sheets' ? 'nativeSheets' : 'nativeControls';
  return values.allNative && values[key];
}

/** Dev Pro override: null = use the real subscription status. */
export function useProOverride(): boolean | null {
  const pro = useBreakerStore((s) => s.pro);
  if (!__DEV__ || pro === 'real') return null;
  return pro === 'pro';
}
