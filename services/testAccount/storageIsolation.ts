import AsyncStorage from '@react-native-async-storage/async-storage';
import { TEST_ACCOUNT_STORAGE_PREFIX as PREFIX } from '@/constants/testAccount';

/**
 * Puts the whole app on a separate storage namespace while the test account is
 * on, so real user data is never read, written, or wiped.
 *
 * Every AsyncStorage method is replaced, in place, by a version that prefixes
 * keys on the way in and strips the prefix on the way out. All the app's
 * contexts, and the Supabase client's own auth storage, share this one
 * AsyncStorage object, so they all land in the test namespace. In particular
 * the test account has no Supabase session and therefore can't sync to the
 * cloud, and a real session saved under the unprefixed key is never read.
 *
 * `clear()` only removes the test namespace; it can't wipe real data.
 *
 * Every read and write waits for `ready` (the seeding step) so the app never
 * sees a half-seeded store.
 *
 * Returns the untouched original methods (prefixing done by the caller) so the
 * seeder can write without waiting on itself.
 */
export interface RawStorage {
  getAllKeys: () => Promise<string[]>;
  multiGet: (keys: string[]) => Promise<readonly [string, string | null][]>;
  multiSet: (pairs: [string, string][]) => Promise<void>;
  multiRemove: (keys: string[]) => Promise<void>;
}

/**
 * Keys that must be READ before they may be written. At startup the app can
 * save its in-memory profile before it has finished loading the stored one
 * (WorkoutTrackingContext calls AppContext.saveState() when history loads,
 * racing AppContext's own load). In the real app that race is won by timing;
 * here it would overwrite the seeded profile with defaults. A write issued
 * before the first read can only carry defaults, so it is dropped.
 */
const READ_BEFORE_WRITE_KEYS = new Set(['@zeal_app_state_v4']);

export function installStorageIsolation(ready: Promise<void>): RawStorage {
  const hasBeenRead = new Set<string>();
  const markRead = (key: string) => {
    if (READ_BEFORE_WRITE_KEYS.has(key)) hasBeenRead.add(key);
  };
  const storage = AsyncStorage as unknown as Record<string, (...args: any[]) => any>;
  const original = { ...storage };

  const wrap = (key: string) => PREFIX + key;
  const unwrap = (key: string) => key.slice(PREFIX.length);

  const patched: Record<string, (...args: any[]) => any> = {
    getItem: async (key: string, cb?: any) => {
      await ready;
      const result = await original.getItem(wrap(key), cb);
      markRead(key);
      return result;
    },
    setItem: async (key: string, value: string, cb?: any) => {
      await ready;
      if (READ_BEFORE_WRITE_KEYS.has(key) && !hasBeenRead.has(key)) {
        cb?.(null);
        return; // pre-load write: defaults only, drop it (see READ_BEFORE_WRITE_KEYS)
      }
      return original.setItem(wrap(key), value, cb);
    },
    removeItem: async (key: string, cb?: any) => {
      await ready;
      return original.removeItem(wrap(key), cb);
    },
    mergeItem: async (key: string, value: string, cb?: any) => {
      await ready;
      return original.mergeItem(wrap(key), value, cb);
    },
    multiGet: async (keys: string[], cb?: any) => {
      await ready;
      const result: readonly [string, string | null][] = await original.multiGet(keys.map(wrap));
      keys.forEach(markRead);
      const mapped = result.map(([k, v]) => [unwrap(k), v] as [string, string | null]);
      cb?.(null, mapped);
      return mapped;
    },
    multiSet: async (pairs: [string, string][], cb?: any) => {
      await ready;
      return original.multiSet(pairs.map(([k, v]) => [wrap(k), v]), cb);
    },
    multiRemove: async (keys: string[], cb?: any) => {
      await ready;
      return original.multiRemove(keys.map(wrap), cb);
    },
    multiMerge: async (pairs: [string, string][], cb?: any) => {
      await ready;
      return original.multiMerge(pairs.map(([k, v]) => [wrap(k), v]), cb);
    },
    getAllKeys: async (cb?: any) => {
      await ready;
      const keys: string[] = await original.getAllKeys();
      const mine = keys.filter((k) => k.startsWith(PREFIX)).map(unwrap);
      cb?.(null, mine);
      return mine;
    },
    // Only ever clears the test namespace.
    clear: async (cb?: any) => {
      await ready;
      const keys: string[] = await original.getAllKeys();
      await original.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
      cb?.(null);
    },
  };

  for (const [name, fn] of Object.entries(patched)) {
    if (typeof original[name] === 'function') storage[name] = fn;
  }

  // Raw access for the seeder: keys here are the real (prefixed) keys.
  return {
    getAllKeys: () => original.getAllKeys(),
    multiGet: (keys) => original.multiGet(keys),
    multiSet: (pairs) => original.multiSet(pairs),
    multiRemove: (keys) => original.multiRemove(keys),
  };
}
