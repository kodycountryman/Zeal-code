import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Training with a partner: one switch that gives them a rest timer of their own.
// No profile and no weights of theirs; nothing about them is saved.

const ON_KEY = '@zeal_partner_timer_v1';
/** Before the switch, having a partner picked meant it was on. */
const OLD_ACTIVE_KEY = '@zeal_active_partner_v1';

type State = {
  on: boolean;
  setOn: (on: boolean) => void;
};

export const usePartnerStore = create<State>((set) => ({
  on: false,
  setOn: (on) => {
    set({ on });
    if (!on) usePartnerSession.getState().clearRest();
    AsyncStorage.setItem(ON_KEY, on ? '1' : '0').catch(() => {});
  },
}));

Promise.all([AsyncStorage.getItem(ON_KEY), AsyncStorage.getItem(OLD_ACTIVE_KEY)])
  .then(([saved, oldActive]) => usePartnerStore.setState({ on: saved ? saved === '1' : !!oldActive }))
  .catch(() => {});

/** The partner's running rest timer. */
type SessionState = {
  rest: { endsAt: number; total: number } | null;
  startRest: (seconds: number) => void;
  addRest: (seconds: number) => void;
  clearRest: () => void;
};

export const usePartnerSession = create<SessionState>((set, get) => ({
  rest: null,
  startRest: (seconds) => set({ rest: { endsAt: Date.now() + seconds * 1000, total: seconds } }),
  addRest: (seconds) => {
    const r = get().rest;
    if (r) set({ rest: { endsAt: Math.max(Date.now(), r.endsAt) + seconds * 1000, total: r.total + seconds } });
  },
  clearRest: () => set({ rest: null }),
}));

/** They go after you, so their timer runs a little longer than yours. */
export function startPartnerRest(yourRestSeconds: number): void {
  if (!usePartnerStore.getState().on || yourRestSeconds <= 0) return;
  usePartnerSession.getState().startRest(yourRestSeconds + (yourRestSeconds < 90 ? 15 : 30));
}
