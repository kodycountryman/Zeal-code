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
 * The iOS 27 look, used by every drawer (see DEFAULT_DRAWER_LOOK below). Numbers measured from Apple's own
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
    /** Solid version of `group`, for fades drawn over a group (wheel pickers). */
    groupSolid: '#2C2C2E',
    group: 'rgba(255,255,255,0.07)',
    /** A "deep" drawer (Insights): near-black sheet, so the cards on it stand out. */
    deepSheet: '#000000',
    deepGroup: '#1C1C1E',
    divider: 'rgba(255,255,255,0.12)',
    pressed: 'rgba(255,255,255,0.08)',
    /** Segmented control: the track and the raised segment, as iOS draws them. */
    segmentTrack: 'rgba(118,118,128,0.24)',
    segmentThumb: '#636366',
  },
  light: {
    sheet: '#F2F2F7',
    groupSolid: '#FFFFFF',
    group: '#FFFFFF',
    divider: 'rgba(60,60,67,0.18)',
    pressed: 'rgba(60,60,67,0.08)',
    segmentTrack: 'rgba(118,118,128,0.12)',
    segmentThumb: '#FFFFFF',
  },
} as const;

export type DrawerLook = 'classic' | 'native';

/** The look every drawer gets unless it passes `look`. One switch for the whole app. */
export const DEFAULT_DRAWER_LOOK: DrawerLook = 'native';

/**
 * How a row that picks from a list behaves inside a drawer. One switch for every picker row.
 * 'page' = chevron, the options slide in inside the drawer (like iOS Settings).
 * 'menu' = up-and-down arrows, the system pop-up menu.
 */
export type PickerStyle = 'page' | 'menu';
export const DEFAULT_PICKER_STYLE: PickerStyle = 'page';

/** The floating glass action bar pinned over a drawer's content (post-workout, post-run, saved workout and run). */
export const floatingBar = {
  height: 68,
  /** Round icon buttons and the wide primary pill, inside the bar's padding. */
  control: 52,
  padding: 8,
  gap: 8,
  /** Distance from the drawer's side edges and from its bottom. */
  inset: 16,
  bottomGap: 12,
  /** Soft fade of the content under the bar. */
  fadeHeight: 120,
} as const;

/** Space a scrolling drawer leaves at its end so the last row clears the floating bar. */
export const FLOATING_BAR_CLEARANCE = floatingBar.height + floatingBar.bottomGap + 32;
