import { TEST_ACCOUNT_STORAGE_PREFIX as PREFIX, TEST_ACCOUNT_SWITCH } from '@/constants/testAccount';

/**
 * Test-account bootstrap. Import this file first in the app's entry layout
 * (app/_layout.tsx). With the switch off (constants/testAccount.ts) or in a
 * release build, it does nothing.
 *
 * With the switch on it:
 *  1. moves all storage into the test namespace (storageIsolation.ts), and
 *  2. seeds that namespace with realistic data (seedData.ts) once per day,
 *     keeping anything done in the test account for the rest of that day.
 *
 * Every storage read waits for step 2, so the app's contexts never see a
 * half-seeded store.
 *
 * The `__DEV__ &&` guard lets the bundler drop all of this, including the seed
 * data, from release builds.
 */

const MARKER_KEY = `${PREFIX}__seed__`;
const SEED_VERSION = 4;
/** Un-prefixed key the Breaker Panel writes: which data state to seed ('full' | 'light' | 'empty' | 'new'). */
export const DATA_VARIANT_KEY = '@zeal_dev_data_variant';

import AsyncStorage from '@react-native-async-storage/async-storage';

let rawStore: { multiGet: (k: string[]) => Promise<readonly [string, string | null][]>; multiSet: (p: [string, string][]) => Promise<void>; multiRemove: (k: string[]) => Promise<void> } | null = null;

/**
 * Dev-settings storage that bypasses test-account isolation, so Breaker Panel
 * choices (and the data variant) survive the daily test-data reseed.
 */
export const devStorage = {
  async get(key: string): Promise<string | null> {
    if (rawStore) return (await rawStore.multiGet([key]))[0][1];
    return AsyncStorage.getItem(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (rawStore) return rawStore.multiSet([[key, value]]);
    return AsyncStorage.setItem(key, value);
  },
  async remove(key: string): Promise<void> {
    if (rawStore) return rawStore.multiRemove([key]);
    return AsyncStorage.removeItem(key);
  },
};

/** What the last seeding run loaded, shown in the Test Panel. */
export let testAccountSummary = '';

if (__DEV__ && TEST_ACCOUNT_SWITCH) {
  const { installStorageIsolation } = require('./storageIsolation') as typeof import('./storageIsolation');
  const { buildSeedEntries, describeSeed } = require('./seedData') as typeof import('./seedData');

  let release: () => void = () => {};
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const raw = installStorageIsolation(ready);
  rawStore = raw;

  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  (async () => {
    const [[, markerRaw], [, variantRaw]] = await raw.multiGet([MARKER_KEY, DATA_VARIANT_KEY]);
    const variant = variantRaw === 'empty' || variantRaw === 'light' || variantRaw === 'new' ? variantRaw : 'full';
    const marker = markerRaw ? (JSON.parse(markerRaw) as { version: number; date: string; summary: string; variant?: string }) : null;
    if (marker && marker.version === SEED_VERSION && marker.date === todayKey() && (marker.variant ?? 'full') === variant) {
      testAccountSummary = marker.summary;
      return; // Already seeded today: keep the data, including changes made since.
    }

    // Start from a clean test namespace (the real data is untouched: only
    // prefixed keys are listed and removed).
    const existing = (await raw.getAllKeys()).filter((k) => k.startsWith(PREFIX));
    if (existing.length > 0) await raw.multiRemove(existing);

    const entries = buildSeedEntries(new Date(), variant);
    testAccountSummary = describeSeed(entries);
    const pairs: [string, string][] = Object.entries(entries).map(([k, v]) => [PREFIX + k, v]);
    pairs.push([MARKER_KEY, JSON.stringify({ version: SEED_VERSION, date: todayKey(), summary: testAccountSummary, variant })]);
    await raw.multiSet(pairs);
    console.log('[TestAccount] Seeded test namespace:', testAccountSummary);
  })()
    .catch((e) => console.warn('[TestAccount] Seeding failed:', e))
    .finally(release);
}
