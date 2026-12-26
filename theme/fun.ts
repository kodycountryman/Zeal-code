// SHARED TOKENS: Fun Mode, the "one line" look. One glowing line runs through every screen: a heartbeat on Home,
// the barbell on Train, the road on Run. The native scenes (modules/zeal-fun) carry the same colors in Swift.
import type { TextStyle } from 'react-native';
import { withAlpha } from './color';
import { FONT } from './type';
import type { ThemePack } from './packs';

const LIGHT = '#89BFFF';
const NIGHT = '#05070F';
const INK = '#F4F7FF';
const SUB = '#A9B4CC';

export const FUN = {
  light: LIGHT,
  night: NIGHT,
  ink: INK,
  sub: SUB,
  onLight: '#070A14',
  /** Low to high: a muscle warming up, a road's pace, a heartbeat's effort. */
  heat: ['#89BFFF', '#8F7BFF', '#E458C8', '#FF8A3D', '#FFD54A'],
  /** The road of light, slow to fast. */
  road: ['#89BFFF', '#6F7CFF', '#B04CFF', '#FF4D9A', '#FF8A3D', '#FFD54A'],
  /** Past weeks on Home, nearest first. */
  ridges: ['#6FB0FF', '#6B8CFF', '#6F6BF5', '#7A55E0', '#8449C4', '#853C98'],
  /** Skies, top to bottom. */
  sky: {
    home: ['#080B1A', '#14153A', '#2C2466', '#070A16', '#04050B'],
    run: ['#080B1A', '#14153A', '#3A2466', '#8F3F86', '#D8617C'],
    train: ['#0B1430', '#0A0D20', '#05060F'],
  },
  /** Train's warm side light and the glow on the floor. */
  plum: '#5A1E5C',
  floor: '#C2388F',
  ready: '#2FD158',
} as const;

/** Where the line crosses the screen, as a share of its height: the same on every tab, so a swipe never breaks it. */
export const FUN_LINE = 0.355;

/** Sizes the scenes and the controls over them share. */
export const FUN_SIZE = {
  /** Round weight buttons on Train. */
  plate: 58,
  /** Space the floating dock needs under the last button. */
  dock: 108,
  /** One row of a number you roll in Focus. */
  wheel: 44,
  /** Height of the screen the scenes were drawn on: their distances grow with the phone. */
  board: 844,
} as const;

export const funText = {
  title: { fontSize: 46, lineHeight: 50, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1.6 },
  big: { fontSize: 40, lineHeight: 44, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1.4 },
  /** A number you roll in Focus: must fit its row (FUN_SIZE.wheel) or the digits are cut off. */
  roll: { fontSize: 36, lineHeight: 43, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1.2 },
  /** Focus: the lift's name. */
  focus: { fontSize: 32, lineHeight: 37, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -1 },
  /** The rest countdown. The hair of padding stops tight spacing from shaving the last digit; the margin gives it back. */
  count: { fontSize: 60, lineHeight: 64, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -2, fontVariant: ['tabular-nums'], paddingRight: 2, marginRight: -2 },
  name: { fontSize: 20, lineHeight: 25, fontFamily: 'Outfit_700Bold', letterSpacing: -0.4 },
  line: { fontSize: 16, lineHeight: 21, letterSpacing: 0, ...FONT.medium },
  small: { fontSize: 13, lineHeight: 17, letterSpacing: 0, ...FONT.medium },
  plate: { fontSize: 17, lineHeight: 21, fontFamily: 'Outfit_700Bold', letterSpacing: -0.4 },
} as const satisfies Record<string, TextStyle>;

/** The colors every shared component uses while Fun Mode is on. Not in the Color theme list: the switch picks it. */
export const FUN_PACK: ThemePack = {
  id: 'fun',
  label: 'Fun Mode',
  mode: 'dark',
  accent: LIGHT,
  styleColors: false,
  plusTint: LIGHT,
  signature: { action: LIGHT, onAction: FUN.onLight, light: LIGHT, shade: '#3A2466', edge: LIGHT, curve: 'M-4 60 H34 L43 38 L51 74 L58 60 H105', pill: true },
  colors: {
    background: NIGHT,
    card: '#12172A',
    cardSecondary: '#1B2138',
    text: INK,
    textSecondary: SUB,
    textMuted: '#7C88A6',
    border: '#28304A',
    score: LIGHT,
    dock: '#0E1222',
    dockBorder: '#28304A',
    surface: { background: NIGHT, card: '#12172A', cardSecondary: '#1B2138', modal: '#12172A', input: '#1B2138' },
    glass: {
      tint: 'rgba(14,18,34,0.55)',
      cardBorder: withAlpha('#B9D0FF', 0.13),
      borderSubtle: withAlpha('#B9D0FF', 0.09),
      borderStrong: withAlpha('#B9D0FF', 0.18),
      chip: withAlpha('#B9D0FF', 0.08),
      control: withAlpha('#B9D0FF', 0.1),
      controlStrong: withAlpha('#B9D0FF', 0.16),
      divider: withAlpha('#B9D0FF', 0.1),
      verticalDivider: withAlpha('#B9D0FF', 0.12),
    },
    brand: { primary: LIGHT },
  },
  card: { variant: 'shell', radius: 28, fill: 'rgba(12,16,32,0.6)' },
  drawer: {
    glass: true,
    allGlass: true,
    sheet: '#0C1020',
    group: withAlpha('#B9D0FF', 0.07),
    groupSolid: '#161C30',
    divider: withAlpha('#B9D0FF', 0.11),
    pressed: withAlpha('#B9D0FF', 0.09),
  },
};
