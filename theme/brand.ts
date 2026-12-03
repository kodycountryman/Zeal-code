// SHARED TOKENS: the first-run and sales screens (Login, walkthrough, Paywall, onboarding headings).
// Login, walkthrough and Paywall are always dark on purpose: they ignore the app theme.
import { withAlpha, Colors } from './color';
import { FONT } from './type';

/** White ink at a given strength, for text, lines and fills on the always-dark screens. */
export const onDark = (alpha: number) => withAlpha('#ffffff', alpha);

export const brandScreen = {
  bg: '#0e0e0e',
  /** The warm wash behind Login and the walkthrough, top to bottom. */
  wash: ['#1a0a00', '#0e0e0e', '#0e0e0e'] as const,
  washStops: [0, 0.4, 1] as const,
  /** The orange gradient of the big button, left to right. */
  button: ['#ff8c35', Colors.accent, Colors.accentDark] as const,
  buttonHeight: 56,
} as const;

export const paywallLook = {
  bg: '#0c0c0f',
  scrim: withAlpha('#000000', 0.82),
  /** Top corners of the paywall sheet. */
  radius: 26,
} as const;

export const brandType = {
  /** Login and walkthrough headline. */
  headline: { fontSize: 30, lineHeight: 38, letterSpacing: -0.5, ...FONT.bold },
  /** One onboarding question per screen. */
  question: { fontSize: 32, lineHeight: 38, letterSpacing: -0.5, ...FONT.bold },
  paywallHeadline: { fontSize: 38, lineHeight: 44, letterSpacing: -1, fontFamily: 'Outfit_800ExtraBold', fontStyle: 'italic' },
  /** Paywall feature rows and the post-trial price line. */
  paywallRow: { fontSize: 14, lineHeight: 19 },
  /** Apple's required subscription small print. */
  legalSmall: { fontSize: 10, lineHeight: 14 },
} as const;
