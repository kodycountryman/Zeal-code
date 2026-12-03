// SHARED TOKENS: radius, spacing, sizes. Edit here to change them everywhere.
// Values mirror what the app uses today (Phase A changes no visuals).
// Rule: screens use these names; no raw borderRadius/padding numbers outside theme/.

export const radius = {
  /** Home/Run/Insights cards (the glass shell). Same value as `card.radius`. */
  card: 28,
  /** Toasts. */
  toast: 26,
  /** Drawer grouped sections, settings cards. */
  group: 20,
  /** Primary CTA buttons, drawer selection chips. */
  button: 20,
  /** Drawer sub-cards and inputs. */
  sub: 12,
  /** Meta chips, small pills on cards. */
  meta: 8,
  /** Small badges and dots. */
  badge: 6,
  /** Bar caps. */
  bar: 4,
  /** Fully rounded ends. */
  pill: 999,
} as const;

/**
 * One-off corner sizes that screens use outside the named roles above, kept at their exact values.
 * New UI uses `radius`; use `circle(n)` for round views.
 */
export const radiusStep = {
  r0: 0, r1: 1, r1_5: 1.5, r2: 2, r2_5: 2.5, r3: 3, r3_5: 3.5, r4_5: 4.5,
  r5: 5, r5_5: 5.5, r7: 7, r9: 9, r10: 10, r11: 11, r13: 13, r14: 14,
  r16: 16, r17: 17, r18: 18, r19: 19, r22: 22, r25: 25, r26: 26, r30: 30,
  r32: 32, r34: 34, r38: 38, r40: 40, r50: 50, r60: 60, r107: 107,
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
} as const;

/** A round view of the given diameter. */
export const circle = (size: number) => ({ width: size, height: size, borderRadius: size / 2 }) as const;

/** Side gutter for screens and drawers. */
export const GUTTER = 16;
/** Minimum touch target. */
export const TOUCH_MIN = 44;

export const iconSize = { sm: 16, md: 20, lg: 24 } as const;
