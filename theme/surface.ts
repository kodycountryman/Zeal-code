// SHARED TOKENS: the look-alike glass for phones with no real glass (every iPhone below iOS 27, and Android).
// ONE place. `components/ui/SurfaceLayers.tsx` is the only code that draws it; GlassCard, drawers, menus,
// pop-ups, toasts, the dock and every GlassView read these values. Change a number here and they all change.
// iOS 27 uses real system glass and ignores this file. Phase 29.

/** What a surface is. Each kind can have its own rim and sheen; the wash is shared. */
export type SurfaceKind = 'card' | 'sheet' | 'menu' | 'popup' | 'control' | 'bar';

export const surface = {
  /** Soft light wash fading down from the top (no live blur). */
  wash: { dark: 'rgba(255,255,255,0.05)', light: 'rgba(255,255,255,0.45)' },
  washHeight: '70%' as `${number}%`,
  /** Rim (fading outline) and top sheen per kind. */
  kinds: {
    card: { stroke: true, sheen: true },
    sheet: { stroke: true, sheen: true },
    menu: { stroke: true, sheen: true },
    popup: { stroke: true, sheen: true },
    control: { stroke: true, sheen: false },
    bar: { stroke: true, sheen: false },
  } as Record<SurfaceKind, { stroke: boolean; sheen: boolean }>,
} as const;
