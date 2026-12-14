import type { TextStyle } from 'react-native';
import { IS_IOS_27 } from '@/constants/platform';

type FontStyle = Pick<TextStyle, 'fontFamily' | 'fontWeight'>;

function uiFont(outfitFamily: string, systemWeight: TextStyle['fontWeight']): FontStyle {
  // iOS 27+: the system font (SF Pro) at the matching weight, like native UI text.
  // Older iOS and Android: the existing Outfit family, unchanged.
  return IS_IOS_27 ? { fontWeight: systemWeight } : { fontFamily: outfitFamily };
}

/**
 * Fonts for standard UI text: list rows, forms, labels, buttons, body copy.
 * Spread into a style: `{ fontSize: 15, ...FONT.semibold }`.
 *
 * Display type keeps its brand fonts on every OS: large metrics and scores
 * stay `Outfit_800ExtraBold`, and paywall/onboarding headings stay
 * `PlayfairDisplay_*`.
 */
export const FONT = {
  light: uiFont('Outfit_300Light', '300'),
  regular: uiFont('Outfit_400Regular', '400'),
  medium: uiFont('Outfit_500Medium', '500'),
  semibold: uiFont('Outfit_600SemiBold', '600'),
  bold: uiFont('Outfit_700Bold', '700'),
} as const;

/**
 * iOS text styles (Dynamic Type sizes at the default content size), used by
 * the native list, form, sheet, and header surfaces on iOS 27+.
 */
export const IOS_TEXT = {
  largeTitle: { fontSize: 34, lineHeight: 41 },
  title2: { fontSize: 22, lineHeight: 28 },
  title3: { fontSize: 20, lineHeight: 25 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  callout: { fontSize: 16, lineHeight: 21 },
  subheadline: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption1: { fontSize: 12, lineHeight: 16 },
} as const satisfies Record<string, TextStyle>;

/** Bare sizes, for places that set their own weight and line height. Prefer `text` in new screens. */
export const TYPE_SIZE = {
  tiny: 9,
  micro: 10,
  microPlus: 10.5,
  mini: 11,
  miniPlus: 11.5,
  caption: 12,
  footnote: 13,
  small: 14,
  subhead: 15,
  callout: 16,
  body: 17,
  lead: 18,
  leadPlus: 18.5,
  heading: 19,
  title3: 20,
  title: 22,
  titlePlus: 23,
  title1: 24,
  headline: 26,
  stat: 28,
  display: 30,
  big: 32,
  largeTitle: 34,
  hero: 36,
  timer: 44,
  huge: 46,
  heroNumber: 48,
  countdown: 52,
  jumbo: 56,
  giant: 64,
  massive: 72,
  colossal: 80,
  poster: 96,
  mega: 156,
} as const;

/**
 * Named text styles. Use these instead of raw fontSize/fontFamily in screens.
 * `bigNumber` matches the Home card numbers (Outfit 800, brand display font).
 */
export const text = {
  largeTitle: { ...IOS_TEXT.largeTitle, ...FONT.bold },
  title: { ...IOS_TEXT.title2, ...FONT.bold },
  headline: { ...IOS_TEXT.headline, ...FONT.semibold },
  body: { ...IOS_TEXT.body, ...FONT.regular },
  row: { ...IOS_TEXT.body, ...FONT.medium },
  subhead: { ...IOS_TEXT.subheadline, ...FONT.regular },
  footnote: { ...IOS_TEXT.footnote, ...FONT.regular },
  caption: { ...IOS_TEXT.caption1, ...FONT.regular },
  sectionTitle: { ...IOS_TEXT.footnote, ...FONT.medium },
  /** The name beside the profile button at the top of each tab (system font, like the nav bar). */
  tabTitle: { fontSize: 20, lineHeight: 25, fontWeight: '800' },
  bigNumber: { fontSize: 30, lineHeight: 34, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.6 },
  /** The one headline figure at the top of a run or workout log. */
  heroNumber: { fontSize: 48, lineHeight: 56, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1.5 },
  /** Axis labels under bars and on charts. */
  chartLabel: { fontSize: 11, lineHeight: 14, ...FONT.medium },
  /** The total time at the top of the finish and saved-workout drawer. */
  finishTime: { fontSize: 64, lineHeight: 68, fontWeight: '700', letterSpacing: -2 },
  /** The big total at the top of Run History. */
  historyTotal: { fontSize: 56, lineHeight: 58, fontWeight: '700', letterSpacing: -1.8 },
  /** The distance at the top of a finished run. */
  runHero: { fontSize: 72, lineHeight: 72, fontWeight: '700', letterSpacing: -2.4 },
  /** A slim stat tile's number: Insights rows keep their height low. */
  statCompact: { fontSize: 17, lineHeight: 22, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.3 },
  statNumber: { fontSize: 22, lineHeight: 26, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.4 },
} as const;
