import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerAffinityScorer } from '@/services/workoutEngine';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';

/**
 * Quiet preference learning. Finishing an exercise nudges it up; swapping it out of a workout nudges it
 * down. Both are small and capped so the pool stays varied, fade over time, and sit far below an
 * explicit Like (+100) or Dislike. Stored per exercise id.
 */

interface Entry { completed: number; swapped: number; lastAt: number }

const KEY = '@zeal_exercise_affinity_v1';
const DAY = 86_400_000;
const HALF_LIFE_DAYS = 60;

const COMPLETE_STEP = 1.5;
const COMPLETE_CAP = 9;
const SWAP_STEP = 3;
const SWAP_CAP = 12;

type State = {
  data: Record<string, Entry>;
  loaded: boolean;
  recordCompleted: (names: string[]) => void;
  recordSwapped: (name: string) => void;
};

let nameToId: Map<string, string> | null = null;
function resolveId(name: string): string | null {
  if (!nameToId) {
    nameToId = new Map();
    for (const e of getZealExerciseDatabase()) nameToId.set(e.name.trim().toLowerCase(), e.id);
  }
  return nameToId.get(name.trim().toLowerCase()) ?? null;
}

const persist = (data: Record<string, Entry>) => {
  AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
};

export const useAffinityStore = create<State>((set, get) => ({
  data: {},
  loaded: false,
  recordCompleted: (names) => {
    const data = { ...get().data };
    const now = Date.now();
    for (const n of names) {
      const id = resolveId(n);
      if (!id) continue;
      const cur = data[id] ?? { completed: 0, swapped: 0, lastAt: now };
      data[id] = { ...cur, completed: cur.completed + 1, lastAt: now };
    }
    set({ data });
    persist(data);
  },
  recordSwapped: (name) => {
    const id = resolveId(name);
    if (!id) return;
    const data = { ...get().data };
    const now = Date.now();
    const cur = data[id] ?? { completed: 0, swapped: 0, lastAt: now };
    data[id] = { ...cur, swapped: cur.swapped + 1, lastAt: now };
    set({ data });
    persist(data);
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => useAffinityStore.setState({ data: v ? (JSON.parse(v) as Record<string, Entry>) : {}, loaded: true }))
  .catch(() => useAffinityStore.setState({ loaded: true }));

/** Score nudge for an exercise id: about -12 to +9, fading with a 60-day half-life. */
export function affinityScore(id: string): number {
  const e = useAffinityStore.getState().data[id];
  if (!e) return 0;
  const decay = Math.pow(0.5, (Date.now() - e.lastAt) / DAY / HALF_LIFE_DAYS);
  const up = Math.min(COMPLETE_CAP, e.completed * COMPLETE_STEP) * decay;
  const down = Math.min(SWAP_CAP, e.swapped * SWAP_STEP) * decay;
  return up - down;
}

registerAffinityScorer(affinityScore);
