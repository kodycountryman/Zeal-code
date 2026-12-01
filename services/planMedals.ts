import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Plan medals (Phase 10): earned when a user finishes a workout or run plan. */
export type PlanMedalTier = 'bronze' | 'silver' | 'gold';
export type PlanMedalMode = 'strength' | 'run' | 'hybrid';

export const PLAN_MEDAL_TIERS: { tier: PlanMedalTier; label: string; minPct: number }[] = [
  { tier: 'bronze', label: 'Bronze', minPct: 70 },
  { tier: 'silver', label: 'Silver', minPct: 85 },
  { tier: 'gold', label: 'Gold', minPct: 100 },
];

/** Tier for a completion percentage at the moment the plan is finished; null below 70%. */
export function tierForPct(pct: number): PlanMedalTier | null {
  let found: PlanMedalTier | null = null;
  for (const t of PLAN_MEDAL_TIERS) if (pct >= t.minPct) found = t.tier;
  return found;
}

export const tierLabel = (tier: PlanMedalTier) => PLAN_MEDAL_TIERS.find((t) => t.tier === tier)!.label;

export interface PlanMedal {
  planId: string;
  planName: string;
  mode: PlanMedalMode;
  tier: PlanMedalTier;
  daysDone: number;
  daysTotal: number;
  pct: number;
  finishedAt: string; // ISO
}

const MEDALS_KEY = '@zeal_plan_medals_v1';
const PROMPTED_KEY = '@zeal_plan_finish_prompted_v1';

type State = {
  medals: PlanMedal[];
  loaded: boolean;
  /** The medal to celebrate right now (full-screen). */
  celebrate: PlanMedal | null;
  /** Plan ids already asked "Finish plan?" after their last day, so it prompts once. */
  prompted: string[];
  award: (m: PlanMedal) => void;
  clearCelebrate: () => void;
  markPrompted: (planId: string) => void;
};

export const usePlanMedalStore = create<State>((set, get) => ({
  medals: [],
  loaded: false,
  celebrate: null,
  prompted: [],
  award: (m) => {
    const next = [...get().medals.filter((x) => x.planId !== m.planId), m];
    set({ medals: next, celebrate: m });
    AsyncStorage.setItem(MEDALS_KEY, JSON.stringify(next)).catch(() => {});
  },
  clearCelebrate: () => set({ celebrate: null }),
  markPrompted: (planId) => {
    if (get().prompted.includes(planId)) return;
    const next = [...get().prompted, planId];
    set({ prompted: next });
    AsyncStorage.setItem(PROMPTED_KEY, JSON.stringify(next)).catch(() => {});
  },
}));

Promise.all([AsyncStorage.getItem(MEDALS_KEY), AsyncStorage.getItem(PROMPTED_KEY)])
  .then(([m, p]) =>
    usePlanMedalStore.setState({
      medals: m ? (JSON.parse(m) as PlanMedal[]) : [],
      prompted: p ? (JSON.parse(p) as string[]) : [],
      loaded: true,
    }),
  )
  .catch(() => usePlanMedalStore.setState({ loaded: true }));

interface ScheduleLike {
  weeks: { days: { date: string; is_rest: boolean; activity_type?: string }[] }[];
}

/** Planned training days done vs total. Run plans count a day done when a run was logged on it. */
export function planProgress(
  mode: PlanMedalMode,
  schedule: ScheduleLike | null | undefined,
  completedDays: string[] | undefined,
  runDates: Set<string>,
): { done: number; total: number } {
  if (!schedule) return { done: 0, total: 0 };
  const days = schedule.weeks.flatMap((w) => w.days);
  if (mode === 'run') {
    const runDays = days.filter((d) => d.activity_type === 'run' && !d.is_rest);
    return { done: runDays.filter((d) => runDates.has(d.date)).length, total: runDays.length };
  }
  const training = days.filter((d) => !d.is_rest);
  const done = new Set(completedDays ?? []);
  return { done: training.filter((d) => done.has(d.date)).length, total: training.length };
}
