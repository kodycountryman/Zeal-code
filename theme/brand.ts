// SHARED TOKENS: the first-run and sales screens (Login, walkthrough, Paywall, onboarding headings).
// Login, walkthrough and Paywall are always dark on purpose: they ignore the app theme.
import { withAlpha, Colors } from './color';
import { FONT, TYPE_SIZE } from './type';
import { FUN } from './fun';
import { radius } from './shape';

/** White ink at a given strength, for text, lines and fills on the always-dark screens. */
export const onDark = (alpha: number) => withAlpha('#ffffff', alpha);

export const brandScreen = {
  bg: '#0e0e0e',
  /** The warm wash behind Login and the walkthrough, top to bottom. */
  wash: ['#1a0a00', '#0e0e0e', '#0e0e0e'] as const,
  washStops: [0, 0.4, 1] as const,
  /** The orange gradient of the big button, left to right. */
  button: ['#A8D0FF', Colors.accent, Colors.accentDark] as const,
  buttonHeight: 56,
} as const;

/**
 * Login and sign-up: one line on the horizon before sunrise. Every answer brings the light up. Sky colors run from the
 * top of the screen down to the line; everything under the line stays night, so words are always light on dark.
 */
export const dawn = {
  ground: FUN.night,
  ink: FUN.ink,
  sub: FUN.sub,
  line: FUN.light,
  onLine: FUN.onLight,
  night: ['#03050C', '#080D1F', '#0F1A3A'] as const,
  morning: ['#101B45', '#3B3F8F', '#A85F9A', '#FF9E6B'] as const,
  morningStops: [0, 0.42, 0.78, 1] as const,
  /** The line and the light behind it once the sun is up. */
  lineDay: '#FFF3DC',
  sun: '#FFB27A',
  stroke: 2.6,
  /** A picked answer, and the thin lines between the others. */
  picked: withAlpha(FUN.light, 0.14),
  rule: withAlpha(FUN.ink, 0.12),
  outline: withAlpha(FUN.ink, 0.26),
  /** ms: the line changing shape, the light coming up, a spark crossing, and a glint crossing the card. */
  bend: 750,
  rise: 1400,
  spark: 3600,
  glint: 1100,
} as const;

/** The member card that fills in at sign-up: dark metal, with the dawn picture on it. */
export const memberCard = {
  radius: radius.card,
  ground: ['#10141F', '#10141F', '#171C28'] as const,
  edge: withAlpha(FUN.ink, 0.24),
  grain: withAlpha(FUN.ink, 0.022),
  glint: withAlpha(FUN.ink, 0.13),
  /** The light the card throws on the screen, before and after sunrise. */
  glowNight: `0 0 70px ${withAlpha(FUN.light, 0.24)}`,
  glowDay: `0 0 80px ${withAlpha('#FFB27A', 0.36)}`,
  lift: `0 20px 44px ${withAlpha('#000000', 0.55)}`,
  /** A line still to be filled in. */
  empty: withAlpha(FUN.ink, 0.24),
  /** No photo yet: a plain head and shoulders. */
  face: '#7F8DAB',
  faceGround: '#222B3F',
  faceEdge: withAlpha(FUN.ink, 0.85),
  /** The tall card's own size; it shrinks as one piece on smaller phones. */
  tall: { width: 322, height: 460 },
  /** The back of the tall card: the line sits low so the totals have the sky. ms for one flip. */
  back: { horizon: 368 },
  flip: 520,
  perspective: 1200,
  stat: { fontSize: 40, lineHeight: 44, letterSpacing: -1.2, ...FONT.semibold },
  wide: { height: 218, horizon: 114, photo: 48, unit: 0.8 },
  wideShort: { height: 154, horizon: 82, photo: 38, unit: 0.56 },
  mark: { fontSize: 22, letterSpacing: -0.5, fontFamily: 'Outfit_800ExtraBold' },
  name: { fontSize: 40, letterSpacing: -1.1, ...FONT.semibold },
  nameWide: { fontSize: 26, lineHeight: 32, letterSpacing: -0.6, ...FONT.semibold },
  label: { fontSize: TYPE_SIZE.caption, lineHeight: 16, ...FONT.regular },
  value: { fontSize: TYPE_SIZE.subhead, lineHeight: 19, letterSpacing: -0.2, ...FONT.semibold },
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
  question: { fontSize: 28, lineHeight: 34, letterSpacing: -0.6, ...FONT.bold },
  /** The name being typed at sign-up. */
  nameEntry: { fontSize: 40, letterSpacing: -1, ...FONT.bold },
  /** Under the member card, on Login and the last screen of sign-up. */
  cardHeadline: { fontSize: 32, lineHeight: 38, letterSpacing: -0.9, ...FONT.bold },
  answer: { fontSize: TYPE_SIZE.title3, lineHeight: 26, letterSpacing: -0.3, ...FONT.semibold },
  paywallHeadline: { fontSize: 38, lineHeight: 44, letterSpacing: -1, fontFamily: 'Outfit_800ExtraBold', fontStyle: 'italic' },
  /** Paywall feature rows and the post-trial price line. */
  paywallRow: { fontSize: 14, lineHeight: 19 },
  /** Apple's required subscription small print. */
  legalSmall: { fontSize: 10, lineHeight: 14 },
} as const;
