import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TEST_ACCOUNT_SWITCH } from '@/constants/devFlags';
import { effectiveBodyweight, roundLoad, minLoadFor } from '@/services/loadSuggestion';

/** A workout partner saved on this phone (in-person partner workouts). No account, nothing leaves the device. */
export interface Partner {
  id: string;
  name: string;
  sex: 'male' | 'female';
  level: 'beginner' | 'intermediate' | 'advanced';
  /** Bodyweight in lb; 0 when unknown. */
  bodyweightLbs: number;
}

const PARTNERS_KEY = '@zeal_partners_v1';
const ACTIVE_KEY = '@zeal_active_partner_v1';

type State = {
  partners: Partner[];
  /** The partner training with you right now (null = just me). Remembered until changed. */
  activeId: string | null;
  loaded: boolean;
  save: (p: Omit<Partner, 'id'> & { id?: string }) => string;
  remove: (id: string) => void;
  setActive: (id: string | null) => void;
};

export const usePartnerStore = create<State>((set, get) => ({
  partners: [],
  activeId: null,
  loaded: false,
  save: (p) => {
    const id = p.id ?? `partner_${Date.now().toString(36)}`;
    const next: Partner = { ...p, id };
    const rest = get().partners.filter((x) => x.id !== id);
    const partners = [...rest, next];
    set({ partners, activeId: id });
    AsyncStorage.setItem(PARTNERS_KEY, JSON.stringify(partners)).catch(() => {});
    AsyncStorage.setItem(ACTIVE_KEY, id).catch(() => {});
    return id;
  },
  remove: (id) => {
    const partners = get().partners.filter((x) => x.id !== id);
    const activeId = get().activeId === id ? null : get().activeId;
    set({ partners, activeId });
    AsyncStorage.setItem(PARTNERS_KEY, JSON.stringify(partners)).catch(() => {});
    if (activeId) AsyncStorage.setItem(ACTIVE_KEY, activeId).catch(() => {});
    else AsyncStorage.removeItem(ACTIVE_KEY).catch(() => {});
  },
  setActive: (id) => {
    set({ activeId: id });
    if (id) AsyncStorage.setItem(ACTIVE_KEY, id).catch(() => {});
    else AsyncStorage.removeItem(ACTIVE_KEY).catch(() => {});
  },
}));

Promise.all([AsyncStorage.getItem(PARTNERS_KEY), AsyncStorage.getItem(ACTIVE_KEY)])
  .then(([p, a0]) => {
    let a = a0;
    const partners = p ? (JSON.parse(p) as Partner[]) : [];
    // Dev only (test-account switch): make sure a partner exists so the partner screens can be seen.
    if (__DEV__ && TEST_ACCOUNT_SWITCH && !(a && partners.some((x) => x.id === a))) {
      if (!partners.some((x) => x.id === 'partner_dev_sarah')) {
        partners.push({ id: 'partner_dev_sarah', name: 'Sarah', sex: 'female', level: 'beginner', bodyweightLbs: 135 });
      }
      a = 'partner_dev_sarah';
    }
    usePartnerStore.setState({
      partners,
      activeId: a && partners.some((x) => x.id === a) ? a : null,
      loaded: true,
    });
  })
  .catch(() => usePartnerStore.setState({ loaded: true }));

/** The partner training with you now, or null. */
export function useActivePartner(): Partner | null {
  return usePartnerStore((s) => s.partners.find((p) => p.id === s.activeId) ?? null);
}

const LEVEL_FACTOR = { beginner: 0.6, intermediate: 1, advanced: 1.4 } as const;

/** How strong a person is on paper: strength curve of bodyweight, scaled by sex and level (same numbers the generator uses). */
function strengthOnPaper(sex: string, level: string, bodyweightLbs: number): number {
  const bw = bodyweightLbs > 0 ? bodyweightLbs : sex === 'female' ? 135 : 160;
  const sexFactor = sex === 'female' ? 0.6 : 1;
  const lf = LEVEL_FACTOR[(level as keyof typeof LEVEL_FACTOR)] ?? 1;
  return effectiveBodyweight(bw, sex) * sexFactor * lf;
}

/**
 * Partner's suggested weight for a lift, from the user's own suggested weight for it:
 * scaled by the ratio of the two people's strength on paper, then rounded to a real weight.
 * Returns 0 for bodyweight moves (reps only).
 */
export function partnerWeightFor(
  userWeight: number,
  user: { sex: string; level: string; bodyweightLbs: number },
  partner: Partner,
  opts: { equipment?: string; dumbbell?: boolean },
): number {
  if (!(userWeight > 0)) return 0;
  const ratio = strengthOnPaper(partner.sex, partner.level, partner.bodyweightLbs) /
    strengthOnPaper(user.sex, user.level, user.bodyweightLbs);
  const step = opts.dumbbell ? 2.5 : 5;
  const raw = roundLoad(userWeight * ratio, step, opts.dumbbell);
  return Math.max(minLoadFor(opts.equipment ?? '', step), raw);
}

/** Live state of the current partner session: their rest timer and any weights they changed by hand. */
type SessionState = {
  rest: { endsAt: number; total: number } | null;
  /** Weight the partner chose for a set, keyed `${exerciseId}_${setIndex}`. */
  overrides: Record<string, number>;
  /** Reps the partner chose for a set, same keys. */
  repsOverrides: Record<string, number>;
  startRest: (seconds: number) => void;
  addRest: (seconds: number) => void;
  clearRest: () => void;
  setOverride: (key: string, weight: number) => void;
  setRepsOverride: (key: string, reps: number) => void;
  reset: () => void;
};

export const usePartnerSession = create<SessionState>((set, get) => ({
  rest: null,
  overrides: {},
  repsOverrides: {},
  startRest: (seconds) => set({ rest: { endsAt: Date.now() + seconds * 1000, total: seconds } }),
  addRest: (seconds) => {
    const r = get().rest;
    if (r) set({ rest: { endsAt: Math.max(Date.now(), r.endsAt) + seconds * 1000, total: r.total + seconds } });
  },
  clearRest: () => set({ rest: null }),
  setOverride: (key, weight) => set({ overrides: { ...get().overrides, [key]: weight } }),
  setRepsOverride: (key, reps) => set({ repsOverrides: { ...get().repsOverrides, [key]: reps } }),
  reset: () => set({ rest: null, overrides: {}, repsOverrides: {} }),
}));
