import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ADVENT_FAKE_DATE } from '@/constants/devFlags';
import { METERS_PER_MILE, type RunLog } from '@/types/run';

/**
 * Advent Run: 100 miles before Christmas. One distance per day, Dec 1 to 24.
 * The card is offered every year from two weeks before December through Dec 24 (the last
 * door); once joined it shows a progress banner through Dec 27.
 *
 * Catching up after a late sign-up: in the launch year (2026) a late joiner can log missed runs
 * by hand or pull them from Apple Health. From 2027 on only Apple Health counts, so hand-logged
 * runs stop counting toward the challenge.
 */

/** The last year hand-logged runs count toward the challenge. After it, Health data only. */
export const ADVENT_MANUAL_BACKFILL_LAST_YEAR = 2026;
export const manualBackfillAllowed = (year: number): boolean => year <= ADVENT_MANUAL_BACKFILL_LAST_YEAR;

export const ADVENT_MILES = [
  3.1, 4, 5, 3.1, 6, 3.1, 3.1, 4, 5, 4, 3.1, 6, 3.1, 3.1, 4, 5, 4, 3.1, 8, 3.1, 3.1, 4, 4, 6.2,
] as const;

export const ADVENT_TOTAL_MILES = ADVENT_MILES.reduce((a, b) => a + b, 0);

/** A run this much short of a day's distance still counts (GPS noise). */
const TOLERANCE_MILES = 0.1;

const STORAGE_KEY = '@zeal_advent_joined_v1';

type JoinState = { joinedYear: number | null; loaded: boolean; join: (year: number) => void; leave: () => void };

export const useAdventStore = create<JoinState>((set) => ({
  joinedYear: null,
  loaded: false,
  join: (year) => {
    set({ joinedYear: year });
    AsyncStorage.setItem(STORAGE_KEY, String(year)).catch(() => {});
  },
  leave: () => {
    set({ joinedYear: null });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));

AsyncStorage.getItem(STORAGE_KEY)
  .then((v) => useAdventStore.setState({ joinedYear: v ? Number(v) : null, loaded: true }))
  .catch(() => useAdventStore.setState({ loaded: true }));

export const todayForAdvent = (): Date => {
  if (__DEV__ && ADVENT_FAKE_DATE) {
    const [y, m, d] = ADVENT_FAKE_DATE.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  }
  return new Date();
};

export type AdventPhase =
  | 'hidden'
  | 'invite' // not joined, inside the join window
  | 'upcoming' // joined, before Dec 1
  | 'active' // joined, Dec 1 to 24
  | 'finale'; // joined, Dec 25 to 27

export interface AdventDay {
  day: number; // 1..24
  miles: number;
  date: string; // YYYY-MM-DD
  done: boolean;
  /** Filled by a later run (make-up). */
  madeUp: boolean;
  /** Date of the run that filled it (YYYY-MM-DD). */
  doneOn?: string;
  status: 'done' | 'today' | 'open' | 'missed' | 'future';
}

export interface AdventState {
  phase: AdventPhase;
  year: number;
  days: AdventDay[];
  totalMiles: number; // all counted miles Dec 1..31
  goalMiles: number;
  daysDone: number;
  today: AdventDay | null;
  /** The day Start Run should target: today's if still open, otherwise null. */
  targetDay: AdventDay | null;
  /** Joined with doors already missed: how they can catch up (null when there is nothing to catch up). */
  catchUp: { manual: boolean; health: boolean; missed: number } | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Which December the card refers to: this year's, unless we're in January or later next to an old one. */
export function adventYear(now: Date): number {
  return now.getFullYear();
}

export function computeAdvent(now: Date, joinedYear: number | null, runs: RunLog[]): AdventState {
  const year = adventYear(now);
  const month = now.getMonth() + 1; // 1..12
  const day = now.getDate();
  const joined = joinedYear === year;

  let phase: AdventPhase = 'hidden';
  const inJoinWindow = (month === 11 && day >= 17) || (month === 12 && day <= 24);
  if (joined) {
    if (month < 12) phase = month === 11 && day >= 17 ? 'upcoming' : 'hidden';
    else phase = day <= 24 ? 'active' : day <= 27 ? 'finale' : 'hidden'; // gone two days after Christmas
  } else if (inJoinWindow) {
    phase = 'invite';
  }

  // Counted miles: every run and walk (GPS, treadmill, manual, imported) dated Dec 1..31 of this year,
  // added up per day, so a 2 mile walk and a 2 mile run on one day count as a 4 mile day.
  const byDate = new Map<string, number>();
  for (const r of runs) {
    // After the launch year only Apple Health data counts, not runs typed in by hand.
    if (!manualBackfillAllowed(year) && r.source === 'manual' && !r.importedFrom) continue;
    if (r.date < dateKey(year, 12, 1) || r.date > dateKey(year, 12, 31)) continue;
    byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.distanceMeters / METERS_PER_MILE);
  }
  const decRuns = [...byDate.entries()]
    .map(([date, miles]) => ({ date, miles }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const days: AdventDay[] = ADVENT_MILES.map((miles, i) => ({
    day: i + 1,
    miles,
    date: dateKey(year, 12, i + 1),
    done: false,
    madeUp: false,
    status: 'future' as AdventDay['status'],
  }));

  // Assign each day's miles to a door, chronologically. A day's total fills its own day when it meets the
  // distance; otherwise (or if that day is taken) it can make up the longest earlier open day it meets.
  for (const r of decRuns) {
    const runDay = Number(r.date.slice(8, 10));
    const meets = (d: AdventDay) => !d.done && d.day <= Math.min(runDay, 24) && r.miles + TOLERANCE_MILES >= d.miles;
    const own = days[runDay - 1];
    let pick: AdventDay | undefined = own && meets(own) ? own : undefined;
    if (!pick) {
      pick = days.filter(meets).sort((a, b) => b.miles - a.miles)[0];
    }
    if (pick) {
      pick.done = true;
      pick.madeUp = pick.date !== r.date;
      pick.doneOn = r.date;
    }
  }

  const todayKey = dateKey(now.getFullYear(), month, day);
  for (const d of days) {
    if (d.done) d.status = 'done';
    else if (d.date === todayKey) d.status = 'today';
    else if (d.date < todayKey) d.status = 'missed';
    else d.status = 'future';
  }

  const today = days.find((d) => d.date === todayKey) ?? null;
  const missed = days.filter((d) => d.status === 'missed').length;
  return {
    phase,
    year,
    days,
    totalMiles: decRuns.reduce((s, r) => s + r.miles, 0),
    goalMiles: ADVENT_TOTAL_MILES,
    daysDone: days.filter((d) => d.done).length,
    today,
    targetDay: today && !today.done ? today : null,
    catchUp: joined && phase === 'active' && missed > 0 ? { manual: manualBackfillAllowed(year), health: true, missed } : null,
  };
}

/** The door this run opens (the one that is only finished once it is counted), if any. */
export function doorFilledBy(now: Date, joinedYear: number | null, runs: RunLog[], log: RunLog): AdventDay | null {
  const others = runs.filter((r) => r.id !== log.id);
  const after = computeAdvent(now, joinedYear, [...others, log]);
  if (after.phase !== 'active' && after.phase !== 'finale') return null;
  const before = computeAdvent(now, joinedYear, others);
  return after.days.find((d, i) => d.done && !before.days[i].done) ?? null;
}

// ─── Yearly medals ────────────────────────────────────────────────────────

export type MedalTier = 'bronze' | 'silver' | 'gold' | 'wreath';

export const MEDAL_TIERS: { tier: MedalTier; label: string; blurb: string }[] = [
  { tier: 'bronze', label: 'Bronze', blurb: '50 miles' },
  { tier: 'silver', label: 'Silver', blurb: '75 miles' },
  { tier: 'gold', label: 'Gold', blurb: '100 miles' },
  { tier: 'wreath', label: 'Gold Wreath', blurb: 'All 24 days' },
];

/** Which medals this progress has earned. */
export function earnedTiers(state: Pick<AdventState, 'totalMiles' | 'daysDone'>): MedalTier[] {
  const out: MedalTier[] = [];
  if (state.totalMiles >= 50) out.push('bronze');
  if (state.totalMiles >= 75) out.push('silver');
  if (state.totalMiles >= 100) out.push('gold');
  if (state.daysDone >= 24) out.push('wreath');
  return out;
}

export interface EarnedMedal {
  year: number;
  tier: MedalTier;
  earnedAt: string; // ISO
}

const MEDALS_KEY = '@zeal_advent_medals_v1';

type MedalState = {
  medals: EarnedMedal[];
  loaded: boolean;
  /** Records newly earned tiers for a year and returns the ones that were new. */
  record: (year: number, tiers: MedalTier[]) => MedalTier[];
};

export const useMedalStore = create<MedalState>((set, get) => ({
  medals: [],
  loaded: false,
  record: (year, tiers) => {
    if (!get().loaded) return []; // wait until stored medals are read, so nothing is re-awarded
    const have = new Set(get().medals.filter((m) => m.year === year).map((m) => m.tier));
    const fresh = tiers.filter((t) => !have.has(t));
    if (fresh.length === 0) return [];
    const next = [...get().medals, ...fresh.map((tier) => ({ year, tier, earnedAt: new Date().toISOString() }))];
    set({ medals: next });
    AsyncStorage.setItem(MEDALS_KEY, JSON.stringify(next)).catch(() => {});
    return fresh;
  },
}));

AsyncStorage.getItem(MEDALS_KEY)
  .then((v) => useMedalStore.setState({ medals: v ? (JSON.parse(v) as EarnedMedal[]) : [], loaded: true }))
  .catch(() => useMedalStore.setState({ loaded: true }));

// ─── Banner dismissal (not persisted: the banner returns on the next app open) ───

type DismissState = { dismissed: boolean; dismiss: () => void };
export const useAdventBannerStore = create<DismissState>((set) => ({
  dismissed: false,
  dismiss: () => set({ dismissed: true }),
}));

/** Days until Christmas (Dec 25), 0 on the day, never negative. */
export function daysToChristmas(now: Date): number {
  const xmas = new Date(now.getFullYear(), 11, 25, 12);
  const cur = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return Math.max(0, Math.round((xmas.getTime() - cur.getTime()) / 86400000));
}
