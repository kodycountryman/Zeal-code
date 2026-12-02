// SHARED TOKENS: THE card theme. Edit here to restyle every card in the app.
// Used by: components/GlassCard.tsx (and through it Home, Run, Train, Insights, drawers).
// Phase A: values equal today's Home glass shell. No visual change.
import { radius } from './shape';

export const card = {
  /** Which look `<Card>` uses when no variant is given. Phase C flips this to 'shell' (the Home glass look). */
  defaultVariant: 'glass' as 'shell' | 'glass' | 'solid',
  /** Corner radius of a card. */
  radius: radius.card,
  /** Inner padding most cards use. */
  padding: 16,
  /** Translucent fill of the glass shell. */
  shellFill: { dark: 'rgba(255,255,255,0.06)', light: 'rgba(255,255,255,0.62)' },
  /** Blur strength behind a glass card. */
  blur: { dark: 70, light: 55 },
  /** Gap between stacked cards. */
  gap: 12,
  /** Title above a card ("Training Score"): gap to the card, side inset, dot size. */
  titleGap: 8,
  titleInset: 6,
  titleDot: 7,
} as const;
