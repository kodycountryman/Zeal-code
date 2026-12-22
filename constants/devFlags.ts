/**
 * DEV FLAGS — every build-time switch lives here.
 *
 * Development overrides require __DEV__. The Community pilot has a separate
 * release flag prepared only in a dedicated EAS worker copy.
 *
 * Live toggles (glass breakers) are in `services/breakers.ts` and are flipped
 * from Settings → Breaker Panel (dev builds only).
 */

/**
 * Force Pro on/off in dev builds to bypass the paywall.
 * `null` = real RevenueCat status. MUST be null for TestFlight / App Store.
 */
export const DEV_FORCE_PRO: boolean | null = null;

/**
 * Run the app as a fully populated test account (months of workouts, PRs,
 * runs, plans) plus the Test Panel in Settings. Real user data is never read
 * or written while on (storage is namespaced, see services/testAccount).
 * Dev builds only. Follows DEV_FORCE_PRO: Force Pro on means the test account is on too.
 */
export const TEST_ACCOUNT_SWITCH = DEV_FORCE_PRO === true;

/** Dev only: show the monthly challenges now instead of from January 2027, to review them. */
export const MONTHLY_PREVIEW = false;

/** Pretend today is this date (YYYY-MM-DD) for the Advent Run card while developing. null = real date. Dev builds only. */
export const ADVENT_FAKE_DATE: string | null = null;

/**
 * Dev only (needs ADVENT_FAKE_DATE): pretend this fraction (0 to 1) of the Advent days already have a run that
 * covers their distance, so progress, medals and the finale can be seen. null = use your real runs only.
 */
export const ADVENT_FAKE_PROGRESS: number | null = null;

/** Dev only: pretend active plans are this percent done (0 to 100) so the Finish plan medal flow can be seen. null = real progress. */
export const PLAN_MEDAL_FAKE_PCT: number | null = null;

/** Keep false in source. Only the community-pilot EAS hook may turn this on. */
export const COMMUNITY_PILOT_BUILD = false;

/** Show the Breaker Panel row in Settings (dev builds only). */
export const BREAKER_PANEL_ENABLED = __DEV__;

/**
 * Starting state of each glass breaker (true = glass ON). The panel overrides
 * these live and remembers the overrides between launches.
 */
export const BREAKER_DEFAULTS = {
  /** Independent of glass and native UI. Development only. */
  community: false,
  /** Master. Off = every glass surface below falls back to a solid fill. */
  allGlass: true,
  /** Cards (GlassCard) across Home, Train and Run. */
  cardGlass: true,
  /** Liquid-glass card style (dark wash, no border). Off = original blur + border card. */
  liquidCards: true,
  /** Floating dock / tab-bar pill (legacy dock glass). */
  tabBarGlass: true,
  /** Floating accessories: resume-workout pill, "+" button. */
  floatingGlass: true,
  /** Toasts and tip banners. */
  toastGlass: true,
  /** Master for native iOS 27 UI. Off = the custom (pre-iOS 27) look everywhere below. */
  allNative: true,
  /** Native tab bar pill (off = custom floating dock). */
  nativeTabBar: true,
  /** Native page sheets (off = gorhom bottom sheets). */
  nativeSheets: true,
  /** Native buttons, chips, switches, sliders and segmented controls. */
  nativeControls: true,
} as const;

/** Breakers that `allGlass` / `allNative` switch off as a group. */
export const NATIVE_BREAKERS = ['nativeTabBar', 'nativeSheets', 'nativeControls'] as const;
export const GLASS_BREAKERS = ['cardGlass', 'liquidCards', 'tabBarGlass', 'floatingGlass', 'toastGlass'] as const;

/** Pro override while developing: 'real' = RevenueCat, otherwise forced. Dev builds only. */
export type ProOverride = 'real' | 'pro' | 'free';
export const PRO_OVERRIDE_DEFAULT: ProOverride = 'real';

/**
 * Test-profile data state. 'full' = months of history; 'empty' = a brand-new
 * account (no workouts, no plans); 'light' = about a week of history.
 */
export type DataVariant = 'full' | 'light' | 'empty';
export const DATA_VARIANT_DEFAULT: DataVariant = 'full';

export type BreakerKey = keyof typeof BREAKER_DEFAULTS;

export const BREAKER_LABELS: Record<BreakerKey, { title: string; sub: string }> = {
  community: { title: 'Community', sub: 'Enable Community in this development build' },
  allGlass: { title: 'All glass', sub: 'Master switch for every glass surface' },
  cardGlass: { title: 'Card glass', sub: 'Home, Train and Run cards' },
  liquidCards: { title: 'Liquid card style', sub: 'Dark wash with no border (iOS 27)' },
  tabBarGlass: { title: 'Tab bar glass', sub: 'Dock pill and its bubble' },
  floatingGlass: { title: 'Floating glass', sub: 'Resume pill and the + button' },
  toastGlass: { title: 'Toast glass', sub: 'Toasts and tip banners' },
  allNative: { title: 'All native UI', sub: 'Master switch for iOS 27 native controls' },
  nativeTabBar: { title: 'Native tab bar', sub: 'Off = custom floating dock' },
  nativeSheets: { title: 'Native sheets', sub: 'Off = bottom-sheet drawers' },
  nativeControls: { title: 'Native controls', sub: 'Buttons, chips, switches, sliders' },
};

/**
 * Dev only: force Home's main card into a state ('ready' | 'progress' | 'done' | 'rest') with sample data so every
 * state can be seen without playing out a day. null = the real state.
 */
export const HOME_FORCE_MODE: 'ready' | 'progress' | 'done' | 'rest' | null = null;
