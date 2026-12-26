import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** The profile's Showcase: four medals. Up to three you pin; your best, newest medals fill the rest. */
export const SHOWCASE_SLOTS = 4;
export const MAX_PINS = 3;

export interface ShowcaseMedal {
  key: string;
  tier: 'wreath' | 'gold' | 'silver' | 'bronze';
  date: string; // sorts by text: ISO, or YYYY-MM-DD
}

export const planMedalKey = (m: { planId: string }) => `plan-${m.planId}`;
export const adventMedalKey = (m: { year: number; tier: string }) => `adv-${m.year}-${m.tier}`;
export const monthlyMedalKey = (m: { month: string; kind: string }) => `month-${m.month}-${m.kind}`;

const RANK = { wreath: 0, gold: 0, silver: 1, bronze: 2 } as const; // the Gold Wreath counts as a gold

/** Pinned medals first, in the order you pinned them, then the highest tier, newest first. */
export function pickShowcase<T extends ShowcaseMedal>(medals: T[], pins: string[]): T[] {
  const pinned = pins.map((k) => medals.find((m) => m.key === k)).filter((m): m is T => !!m).slice(0, MAX_PINS);
  const rest = medals
    .filter((m) => !pinned.includes(m))
    .sort((a, b) => RANK[a.tier] - RANK[b.tier] || b.date.localeCompare(a.date));
  return [...pinned, ...rest].slice(0, SHOWCASE_SLOTS);
}

/** The pins after tapping `key`, or null when three are pinned already. Pins of medals you no longer have don't count. */
export function togglePin(pins: string[], key: string, earned: string[]): string[] | null {
  if (pins.includes(key)) return pins.filter((k) => k !== key);
  const live = pins.filter((k) => earned.includes(k));
  return live.length >= MAX_PINS ? null : [...live, key];
}

const KEY = '@zeal_showcase_pins_v1';

type State = { pins: string[]; setPins: (pins: string[]) => void };

export const useShowcasePins = create<State>((set) => ({
  pins: [],
  setPins: (pins) => {
    set({ pins });
    AsyncStorage.setItem(KEY, JSON.stringify(pins)).catch(() => {});
  },
}));

AsyncStorage.getItem(KEY)
  .then((v) => { if (v) useShowcasePins.setState({ pins: JSON.parse(v) as string[] }); })
  .catch(() => {});
