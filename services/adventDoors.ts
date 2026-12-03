import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Which finished Advent doors have already played their opening, so each one swings once. */
const KEY = '@zeal_advent_doors_v1';

type DoorState = {
  year: number | null;
  days: number[];
  loaded: boolean;
  markOpened: (year: number, days: number[]) => void;
};

export const useAdventDoors = create<DoorState>((set, get) => ({
  year: null,
  days: [],
  loaded: false,
  markOpened: (year, opened) => {
    const have = get().year === year ? get().days : [];
    const days = [...new Set([...have, ...opened])];
    if (days.length === have.length) return;
    set({ year, days });
    AsyncStorage.setItem(KEY, JSON.stringify({ year, days })).catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => {
    const saved = v ? (JSON.parse(v) as { year: number; days: number[] }) : null;
    useAdventDoors.setState({ year: saved?.year ?? null, days: saved?.days ?? [], loaded: true });
  })
  .catch(() => useAdventDoors.setState({ loaded: true }));
