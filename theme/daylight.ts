// SHARED TOKENS: the light over the Run screen's map through the day. services/daylight.ts says which look it is and
// how far between two; this says what each one looks like, on the Dark and the Light theme.
import type { LightKey } from '@/services/daylight';

export interface LightLook {
  /** Color washed over the map: top of the screen, middle, and where it meets the page. */
  sky: readonly [string, string, string];
  /** How strong the wash is at each of those. */
  wash: readonly [number, number, number];
  /** The glow on the side the sun is on, and how strong it is. */
  sun: string;
  glow: number;
}

export const daylight: Record<'dark' | 'light', Record<LightKey, LightLook>> = {
  dark: {
    night: { sky: ['#05070F', '#0A1020', '#0B0F1C'], wash: [0.82, 0.3, 0.4], sun: '#3A5C9C', glow: 0.1 },
    firstLight: { sky: ['#0B1433', '#24305F', '#2A2745'], wash: [0.8, 0.34, 0.38], sun: '#7C86D8', glow: 0.34 },
    sunrise: { sky: ['#1E2C5C', '#7C5A86', '#6A4152'], wash: [0.78, 0.34, 0.36], sun: '#FFB184', glow: 0.6 },
    day: { sky: ['#1D4B82', '#2F6CA8', '#1E3F63'], wash: [0.74, 0.28, 0.26], sun: '#CFE6FF', glow: 0.24 },
    sunset: { sky: ['#2A1F55', '#93476B', '#7A3B35'], wash: [0.8, 0.36, 0.38], sun: '#FF8A4C', glow: 0.62 },
    lastLight: { sky: ['#0D0F2E', '#35275C', '#33203F'], wash: [0.82, 0.36, 0.4], sun: '#B0568C', glow: 0.34 },
  },
  light: {
    night: { sky: ['#B4C0DA', '#C3CDE2', '#D9DFEC'], wash: [0.82, 0.36, 0.44], sun: '#93A9DA', glow: 0.2 },
    firstLight: { sky: ['#BECCEC', '#D3D2EC', '#E6E0EC'], wash: [0.82, 0.34, 0.4], sun: '#B7B2F0', glow: 0.45 },
    sunrise: { sky: ['#C9D8F5', '#F6D5CE', '#F8E3D8'], wash: [0.8, 0.36, 0.4], sun: '#FFB78C', glow: 0.6 },
    day: { sky: ['#BFDCFA', '#DCECFB', '#EFF5FB'], wash: [0.78, 0.24, 0.3], sun: '#FFFFFF', glow: 0.5 },
    sunset: { sky: ['#D3CBEF', '#F7C9BC', '#FADCC8'], wash: [0.81, 0.38, 0.4], sun: '#FF9E68', glow: 0.6 },
    lastLight: { sky: ['#C0C0E4', '#D9C8E2', '#E7DBE8'], wash: [0.82, 0.36, 0.4], sun: '#C99AD0', glow: 0.45 },
  },
};

/** Where things sit, as shares of the screen's height (the glow: of its width). */
export const DAYLIGHT_LAYOUT = {
  /** The map's height: where you are sits in its middle, in the open part between the week and the next run. */
  map: 0.76,
  /** How high the sun's glow sits, and how far it spreads. */
  sunAt: 0.3,
  sunReach: 1.05,
  /** Points of scrolling until the map is hidden behind the cards. */
  hideBy: 260,
} as const;

/** The map's height above the street in meters: far enough back to see the neighborhood. */
export const QUIET_MAP_ALTITUDE = 1600;
