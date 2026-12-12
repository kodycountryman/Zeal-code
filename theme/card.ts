// SHARED TOKENS: THE card theme. Edit here to restyle every card in the app.
// Used by: components/GlassCard.tsx (and through it Home, Run, Train, Insights, drawers).
// Phase A: values equal today's Home glass shell. No visual change.
import { radius } from './shape';

export const card = {
  /** Which look `<Card>` uses when no variant is given: the Home glass shell (flipped from 'glass' in Phase 14C). */
  defaultVariant: 'shell' as 'shell' | 'glass' | 'solid',
  /** Corner radius of a card. */
  radius: radius.card,
  /** Inner padding most cards use. */
  padding: 16,
  /** Translucent fill of the glass shell. */
  shellFill: { dark: 'rgba(255,255,255,0.06)', light: 'rgba(255,255,255,0.62)' },
  /** Fixed wash over the system glass of a shell card, so its tone does not flip lighter after you leave and return to a screen (seen going Home > Train > Run > Home). Light has none yet (not verified). */
  glassTint: { dark: 'rgba(24,24,24,0.45)', light: undefined as string | undefined },
  /** Rim of a shell card: `stroke` = the thin light outline, `sheen` = the faint highlight across the top. */
  edge: { stroke: false, sheen: true },
  /**
   * Look-alike glass for phones with no real glass (every iPhone below iOS 27, and Android): no live blur. A solid card
   * colour, a soft light wash fading down from the top, the fading rim (stroke) and the top sheen. Phase 29.
   */
  faux: {
    wash: { dark: 'rgba(255,255,255,0.05)', light: 'rgba(255,255,255,0.45)' },
    washHeight: '70%' as `${number}%`,
    edge: { stroke: true, sheen: true },
  },
  /** Blur strength behind a glass card. */
  blur: { dark: 70, light: 55 },
  /** Gap between stacked cards. */
  gap: 12,
  /** Title above a card ("Training Score"): gap to the card, side inset, dot size. */
  titleGap: 8,
  titleInset: 6,
  titleDot: 7,
  /** The chevron in the top-right of a tappable card. */
  chevron: { top: 16, right: 16, size: 14, stroke: 2 },
} as const;
