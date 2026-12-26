import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MONTHLY_PREVIEW } from '@/constants/devFlags';

/** Monthly challenges: running miles and training days, a medal per month for each. Starts January 2027. */
export type MonthlyKind = 'run' | 'workout';
export type MonthlyTier = 'bronze' | 'silver' | 'gold';

export const MONTHLY_FIRST_MONTH = typeof __DEV__ !== 'undefined' && __DEV__ && MONTHLY_PREVIEW ? '2026-12' : '2027-01';
export const MONTHLY_TARGETS: Record<MonthlyKind, Record<MonthlyTier, number>> = {
  run: { bronze: 10, silver: 25, gold: 40 },
  workout: { bronze: 8, silver: 12, gold: 16 },
};
const ORDER: MonthlyTier[] = ['bronze', 'silver', 'gold'];
const METERS_PER_MILE = 1609.344;
const TOLERANCE_MILES = 0.1;

export interface MonthlyMedal {
  kind: MonthlyKind;
  month: string; // YYYY-MM
  tier: MonthlyTier;
}

export interface MonthlyRun {
  date: string;
  distanceMeters: number;
  source?: string;
  importedFrom?: string;
}

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** "2027-01" -> "2026-12". */
export function monthBefore(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return monthKey(new Date(y, m - 2, 1));
}

export function monthName(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long' });
}

export const medalTitle = (m: { month: string }) => `${monthName(m.month)} ${m.month.slice(0, 4)}`;

/** Miles this month. Like Advent, runs and walks count; miles typed in by hand don't. */
export function runMiles(runs: MonthlyRun[], month: string): number {
  return runs
    .filter((r) => r.date.startsWith(month) && !(r.source === 'manual' && !r.importedFrom))
    .reduce((sum, r) => sum + r.distanceMeters / METERS_PER_MILE, 0);
}

/** Days this month with at least one workout. Two on one day count once. */
export function workoutDays(history: { date: string }[], month: string): number {
  return new Set(history.filter((w) => w.date.startsWith(month)).map((w) => w.date.slice(0, 10))).size;
}

export function tierFor(kind: MonthlyKind, value: number): MonthlyTier | null {
  const slack = kind === 'run' ? TOLERANCE_MILES : 0;
  return [...ORDER].reverse().find((t) => value + slack >= MONTHLY_TARGETS[kind][t]) ?? null;
}

/** The next tier to reach (gold once you have gold). */
export function nextTier(kind: MonthlyKind, value: number): MonthlyTier {
  const have = tierFor(kind, value);
  return have ? ORDER[Math.min(ORDER.indexOf(have) + 1, 2)] : 'bronze';
}

/** Medals that history has earned and the shelf does not have yet, or now has a better tier of. */
export function newMedals(have: MonthlyMedal[], runs: MonthlyRun[], history: { date: string }[]): MonthlyMedal[] {
  const out: MonthlyMedal[] = [];
  const check = (kind: MonthlyKind, month: string, value: number) => {
    const tier = tierFor(kind, value);
    if (!tier) return;
    const old = have.find((m) => m.kind === kind && m.month === month);
    if (!old || ORDER.indexOf(tier) > ORDER.indexOf(old.tier)) out.push({ kind, month, tier });
  };
  const months = new Set([...runs, ...history].map((x) => x.date.slice(0, 7)).filter((m) => m >= MONTHLY_FIRST_MONTH));
  for (const month of [...months].sort()) {
    check('run', month, runMiles(runs, month));
    check('workout', month, workoutDays(history, month));
  }
  return out;
}

const KEY = '@zeal_monthly_medals_v1';

type State = {
  medals: MonthlyMedal[];
  loaded: boolean;
  /** Medals waiting for their celebration. Kept in memory: a missed pop-up is not replayed. */
  queue: MonthlyMedal[];
  award: (earned: MonthlyMedal[]) => void;
  next: () => void;
};

export const useMonthlyStore = create<State>((set, get) => ({
  medals: [],
  loaded: false,
  queue: [],
  award: (earned) => {
    if (!earned.length) return;
    const same = (a: MonthlyMedal, b: MonthlyMedal) => a.kind === b.kind && a.month === b.month;
    const keep = (list: MonthlyMedal[]) => list.filter((m) => !earned.some((e) => same(e, m)));
    const medals = [...keep(get().medals), ...earned];
    set({ medals, queue: [...keep(get().queue), ...earned] });
    AsyncStorage.setItem(KEY, JSON.stringify(medals)).catch(() => {});
  },
  next: () => set({ queue: get().queue.slice(1) }),
}));

AsyncStorage.getItem(KEY)
  .then((raw) => useMonthlyStore.setState({ medals: raw ? (JSON.parse(raw) as MonthlyMedal[]) : [], loaded: true }))
  .catch(() => useMonthlyStore.setState({ loaded: true }));
