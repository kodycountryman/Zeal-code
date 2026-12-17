// SHARED TOKENS: the Workout tab and its parts (set logger, rest timer, timer and overview cards,
// section checklists). Values are exactly what the screen used before they got names (Phase 21d).
// The Workout tab keeps its own look on purpose; edit here to change it.
import { Colors, WORKOUT_STYLE_COLORS, RADAR_AREA_COLORS, withAlpha, white, black, WHITE, INK_DARK } from './color';

/** Light / dark pairs. Pick with `themed(pair, isDark)`. */
export const themed = <T>(pair: { dark: T; light: T }, isDark: boolean): T => (isDark ? pair.dark : pair.light);

export const workoutInk = {
  /** Text that is white on dark, near-black on light. */
  strong: { dark: WHITE, light: INK_DARK },
  /** Weight and reps boxes. */
  field: { dark: '#1e1e1e', light: Colors.light.cardSecondary },
  /** Behind an open number wheel inside the set table. */
  wheel: { dark: '#1c1c1c', light: Colors.light.cardSecondary },
  /** The set-logging card. */
  logCard: { dark: withAlpha('#141414', 0.98), light: black(0.04) },
  /** Solid cards floating over the list (core finisher, cardio). */
  floating: { dark: withAlpha('#222222', 0.98), light: withAlpha('#ebebeb', 0.98) },
  /** The add menu's surface. */
  menu: { dark: withAlpha('#141414', 0.7), light: white(0.92) },
  /** The "building your workout" cover. */
  generating: { dark: withAlpha('#08080a', 0.93), light: white(0.94) },
  /** The section tab bar. */
  tabBar: withAlpha('#141414', 0.98),
  /** Art placeholder behind exercise animations. */
  art: ['#1a1a1a', '#0d0d0d'] as const,
  artBase: '#111111',
  artFrame: '#222222',
  /** Rest timer bar. */
  restCard: { dark: withAlpha('#161616', 0.98), light: white(0.98) },
  restChip: { dark: '#2a2a2a', light: '#d8d8d8' },
  restButton: { dark: '#333333', light: '#dddddd' },
  restButtonText: { dark: '#aaaaaa', light: '#555555' },
  restLabel: { dark: '#888888', light: '#777777' },
  restPresetText: { dark: '#cccccc', light: '#444444' },
  switchTrack: { dark: '#3a3a3a', light: '#d1d1d6' },
  switchThumb: { dark: '#888888', light: '#aaaaaa' },
  muted: { dark: '#cccccc', light: '#555555' },
} as const;

export const workoutAccent = {
  /** CrossFit / cool-down cyan. */
  cyan: WORKOUT_STYLE_COLORS.CrossFit,
  /** Save button for timed pieces that are not CrossFit. */
  timed: WORKOUT_STYLE_COLORS.HIIT,
  /** Notices and the Pro plan banner. */
  amber: RADAR_AREA_COLORS.conditioning,
  /** Partner "ready" green. */
  ready: '#34c759',
  /** iOS system actions behind swiped rows. */
  iosBlue: '#0a84ff',
  iosOrange: '#ff9f0a',
  iosRed: '#ff453a',
} as const;

/** Corner sizes used only here, beside the shared `radius` scale. */
export const workoutRadius = {
  hairline: 1,
  dot: 3,
  tag: 5,
  icon: 7,
  field: 10,
  panel: 14,
  block: 16,
  tray: 18,
  ring: 17,
  disc: 23,
  thumb: 22,
  bar: 25,
  card: 26,
  art: 50,
} as const;

/**
 * The List mode rest timer (Phase 38 canvas, 2026-12-16): a glass pill floating
 * above the dock, and the full timer sheet it opens. Used by components/RestTimerPill.tsx.
 */
export const restTimer = {
  /** The pill sits this far above the dock's bottom edge (dock bar 62 + a 10 pt gap). */
  dockClearance: 72,
  pillHeight: 64,
  pillInset: 14,
  pillRing: 40,
  pillRingStroke: 4,
  /** Round −15 / +15 buttons in the pill. */
  nudge: 42,
  sheetRing: 210,
  sheetRingStroke: 10,
  /** Round −15 / +15 buttons beside the sheet's ring. */
  side: 68,
  /** Skip rest and rest-length buttons in the sheet. */
  action: 52,
  /** How long the "Go" pill stays after a rest runs out. */
  goMs: 2500,
} as const;

export const restTimerText = {
  /** The big countdown in the sheet's ring (light, like the Clock app). */
  sheetDigits: { fontSize: 58, lineHeight: 64, fontWeight: '300' },
} as const;
