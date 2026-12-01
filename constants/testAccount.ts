/**
 * TEST ACCOUNT — one switch.
 *
 * (The switch now lives in constants/devFlags.ts.) Flip `TEST_ACCOUNT_SWITCH` to `true` to run the app as a fully populated
 * test account (months of workouts, PRs, runs, plans) plus a Test Panel in
 * Settings with a Play button per feature. Set it back to `false` to return
 * to the real app. Nothing else needs to change.
 *
 * Safety:
 *  • It is OFF here. Never commit it as `true`.
 *  • It can only ever be on in development builds: `TEST_ACCOUNT_ENABLED` also
 *    requires `__DEV__`, which is `false` in every release / App Store build,
 *    so even a mistakenly committed `true` cannot ship enabled.
 *  • Real user data is never read or written while it's on: all storage keys
 *    are prefixed (see services/testAccount/storageIsolation.ts), so the test
 *    account lives in its own namespace, and it has no cloud session.
 *
 * Before App Store submission, check this is `false` (like DEV_FORCE_PRO).
 */
export { TEST_ACCOUNT_SWITCH } from '@/constants/devFlags';
import { TEST_ACCOUNT_SWITCH } from '@/constants/devFlags';

/** True only in development builds with the switch on. */
export const TEST_ACCOUNT_ENABLED = __DEV__ && TEST_ACCOUNT_SWITCH;

/** Prefix applied to every storage key while the test account is on. */
export const TEST_ACCOUNT_STORAGE_PREFIX = 'zeal_test_account::';
