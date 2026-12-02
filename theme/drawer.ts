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
