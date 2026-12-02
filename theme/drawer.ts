// SHARED TOKENS: drawer and grouped-list look. Edit here to restyle every drawer.
// Used by: components/drawers/GroupedList.tsx, DrawerHeader, BaseDrawer.
import { radius } from './shape';

export const drawer = {
  /** Corner radius of a grouped section. */
  groupRadius: radius.group,
  /** Minimum height of a list row. */
  rowMinHeight: 50,
  /** Horizontal padding inside a row. */
  rowPaddingH: 16,
  /** Side gutter of drawer content. */
  gutter: 16,
  /** Space above the first section and below the last one. */
  contentTop: 4,
  contentBottom: 24,
} as const;

/**
 * The iOS 27 look (opt-in per drawer: `look="native"`). Numbers measured from Apple's own
 * sheet, see docs/design-system-spec.md section 11.
 */
export const drawerNative = {
  groupRadius: 26,
  rowMinHeight: 54,
  rowPaddingH: 20,
  gutter: 20,
  contentTop: 8,
  contentBottom: 32,
  sectionGap: 24,
  /** Diameter of the round glass header buttons. */
  headerButton: 44,
  dark: {
    sheet: '#1C1C1E',
    group: 'rgba(255,255,255,0.07)',
    divider: 'rgba(255,255,255,0.12)',
    pressed: 'rgba(255,255,255,0.08)',
  },
  light: {
    sheet: '#F2F2F7',
    group: '#FFFFFF',
    divider: 'rgba(60,60,67,0.18)',
    pressed: 'rgba(60,60,67,0.08)',
  },
} as const;

export type DrawerLook = 'classic' | 'native';
