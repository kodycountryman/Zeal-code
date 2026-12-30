// SHARED TOKENS: theme packs. A pack is a whole look the user can pick in Settings > Color theme,
// next to System, Dark and Light. It can change colors and the accent, the card look, the drawer
// look, and a background behind Home, Workout and Run. Everything here applies live: the shared
// Card, GlassCard, Drawer, BaseDrawer and GroupedList read the resolved look from `useZealTheme().look`.
//
// The six picture themes are in theme/pictures.ts and the eight one-light concepts in theme/concepts.ts.
// To add a theme: add a ThemePack to PACKS below. Leave out anything that should stay as Dark or Light.
// (Corner rounding and fonts are not part of a pack yet: those tokens are fixed when the app starts.)
import { Colors, SEMANTIC, WHITE, WORKOUT_STYLE_COLORS } from './color';
import { concepts } from './concepts';
import { pictures } from './pictures';
import { card } from './card';
import { drawerNative } from './drawer';

export type ThemeColors = typeof Colors.dark;

/** Backgrounds a pack can put behind Home, Workout and Run. Drawn by components/ThemeBackground.tsx. */
export type ThemeBackgroundId = 'none' | 'glow' | 'gradient' | 'atmosphere' | 'picture';

/** One soft radial light in an 'atmosphere' background. Positions and radius are shares of the screen width/height. */
export interface AtmosphereGlow {
  x: number;
  y: number;
  /** Radius as a share of the screen width. */
  r: number;
  color: string;
  opacity: number;
}

export interface ThemeBackgroundSpec {
  id: ThemeBackgroundId;
  /** Colors the background uses (top to bottom for a gradient; the light for a glow). */
  colors?: string[];
  /** 'atmosphere': the diffused radial lights over the theme background. */
  glows?: AtmosphereGlow[];
  /** 'atmosphere': opacity of the analog film grain on top (0 = none). */
  grain?: number;
  /** 'atmosphere': lights drift very slowly (skipped when Reduce Motion is on). */
  drift?: boolean;
}

export interface Signature {
  action: string;
  onAction: string;
  light: string;
  shade: string;
  edge: string;
  curve: string;
  /** Main buttons with fully rounded ends. */
  pill?: boolean;
}

/** What a picture theme (theme/pictures.ts) sets beyond its colors. No other theme has one, and nothing below applies to them. */
export interface Paint {
  /** The thin edge around every card. */
  rim: string;
  /** The light in the corner of Home's Today card. */
  wash: string;
  /** The tint of Focus mode's dial, and a fill under it. */
  face: string;
  faceFill?: string;
  /** Home's streak. */
  flame: string;
}

export interface ThemePack {
  /** Fixed accent, filled controls and artwork for the workout summary. */
  signature?: Signature;
  id: string;
  label: string;
  /** Which base it starts from: its colors, native controls and status bar. */
  mode: 'dark' | 'light';
  /** Shown only in development builds (for trying a look). */
  devOnly?: boolean;
  /** Overrides on the base palette (background, card, text, border...). */
  colors?: Partial<Omit<ThemeColors, 'surface' | 'glass' | 'status' | 'brand'>> & {
    surface?: Partial<ThemeColors['surface']>;
    glass?: Partial<ThemeColors['glass']>;
    status?: Partial<ThemeColors['status']>;
    brand?: Partial<ThemeColors['brand']>;
  };
  accent?: string;
  card?: {
    /** The look a <Card> gets when no variant is given. */
    variant?: 'shell' | 'glass' | 'solid';
    radius?: number;
    /** Fill of the shell card. */
    fill?: string;
  };
  drawer?: {
    /** Keep the system glass sheet (translucent) instead of painting a solid one. */
    glass?: boolean;
    /** Every drawer is see-through at every height, with no solid page or black sheet of its own. */
    allGlass?: boolean;
    sheet?: string;
    group?: string;
    groupSolid?: string;
    divider?: string;
    pressed?: string;
    groupRadius?: number;
  };
  background?: ThemeBackgroundSpec;
  /** False: buttons and rings that normally take the training style's color use the theme accent. */
  styleColors?: boolean;
  /** Color of the round menu button in the tab bar (default: the accent). */
  plusTint?: string;
  /** Picture themes only. */
  paint?: Paint;
  /** Training style colors that read on this theme's cards (default: WORKOUT_STYLE_COLORS). */
  styleHues?: Record<string, string>;
}

/** The look every shared component reads, resolved from the active theme. */
export interface ResolvedLook {
  signature?: Signature;
  packId: string | null;
  card: { variant: 'shell' | 'glass' | 'solid'; radius: number; fill: string };
  drawer: {
    sheet: string;
    group: string;
    groupSolid: string;
    divider: string;
    pressed: string;
    groupRadius: number;
    /** True when a pack paints the sheet itself (no system glass). */
    custom: boolean;
    /** Every drawer stays glass, even at full height. */
    allGlass: boolean;
  };
  background: ThemeBackgroundSpec;
  styleColors: boolean;
  plusTint: string | null;
  /** Set only by picture themes. */
  paint: Paint | null;
  /** Each training style's color: use this, not WORKOUT_STYLE_COLORS, when drawing on screen. */
  styleHues: Record<string, string>;
}

// Atmosphere palette (SKYLRK-inspired): blue leads; pink, lavender, teal and orange only as light in the air.
const SKY = {
  powder: '#A4BCE4',
  modern: '#89BFFF',
  glacier: '#B9D9FF',
  cloud: '#E4E5E1',
  pink: '#E5A0C2',
  lavender: '#B2A4D5',
  teal: '#00B5A3',
  ocean: '#176C83',
  solar: '#ED8B38',
  obsidian: '#17191D',
  /** The light theme's primary action: a deep navy from the same blue family (keeps contrast on frosted white). */
  navy: '#24476B',
  midnight: '#0E1623',
} as const;

export const PACKS: ThemePack[] = [
  ...pictures,
  {
    id: 'atmosphere-dark',
    label: 'Atmosphere Dark',
    mode: 'dark',
    accent: SKY.modern,
    styleColors: false,
    plusTint: SKY.modern,
    colors: {
      background: SKY.midnight,
      card: '#182334',
      cardSecondary: '#22304A',
      text: '#F3F6FB',
      textSecondary: '#A9B6C8',
      textMuted: '#6E7C91',
      border: '#2A3850',
      score: SKY.modern,
      dock: '#141E2C',
      dockBorder: '#2A3850',
      surface: { background: SKY.midnight, card: '#182334', cardSecondary: '#22304A', modal: '#182334', input: '#22304A' },
      glass: {
        tint: 'rgba(23,35,55,0.45)',
        cardBorder: 'rgba(185,217,255,0.14)',
        borderSubtle: 'rgba(185,217,255,0.10)',
        borderStrong: 'rgba(185,217,255,0.16)',
        chip: 'rgba(185,217,255,0.08)',
        control: 'rgba(185,217,255,0.10)',
        controlStrong: 'rgba(185,217,255,0.14)',
        divider: 'rgba(185,217,255,0.10)',
        verticalDivider: 'rgba(185,217,255,0.12)',
      },
      brand: { primary: SKY.modern },
    },
    card: { variant: 'shell', radius: 28, fill: 'rgba(20,32,50,0.42)' },
    drawer: {
      glass: true,
      sheet: '#121C2B',
      group: 'rgba(185,217,255,0.08)',
      groupSolid: '#1C2A40',
      divider: 'rgba(185,217,255,0.12)',
      pressed: 'rgba(185,217,255,0.10)',
    },
    background: {
      id: 'atmosphere',
      grain: 0.07,
      drift: true,
      glows: [
        { x: 0.0, y: 0.32, r: 0.95, color: SKY.ocean, opacity: 0.4 },
        { x: 0.12, y: 0.62, r: 1.0, color: SKY.teal, opacity: 0.2 },
        { x: 0.92, y: 0.06, r: 0.85, color: SKY.modern, opacity: 0.18 },
        { x: 1.0, y: 0.72, r: 0.7, color: SKY.lavender, opacity: 0.13 },
        { x: 0.6, y: 1.05, r: 0.6, color: SKY.pink, opacity: 0.09 },
      ],
    },
  },
  {
    id: 'atmosphere-light',
    label: 'Atmosphere Light',
    mode: 'light',
    accent: SKY.navy,
    styleColors: false,
    plusTint: SKY.navy,
    colors: {
      background: '#C9DAF2',
      card: '#F1F4F9',
      cardSecondary: '#DFE8F5',
      text: SKY.obsidian,
      textSecondary: '#4A5568',
      textMuted: '#7A8599',
      border: '#C3D1E6',
      score: SKY.navy,
      dock: '#EEF3FA',
      dockBorder: '#C3D1E6',
      surface: { background: '#C9DAF2', card: '#F1F4F9', cardSecondary: '#DFE8F5', modal: '#F1F4F9', input: '#DFE8F5' },
      glass: {
        tint: 'rgba(255,255,255,0.45)',
        cardBorder: 'rgba(255,255,255,0.7)',
        borderSubtle: 'rgba(23,25,29,0.06)',
        borderStrong: 'rgba(23,25,29,0.10)',
        chip: 'rgba(23,25,29,0.05)',
        control: 'rgba(255,255,255,0.55)',
        controlStrong: 'rgba(255,255,255,0.75)',
        divider: 'rgba(23,25,29,0.08)',
        verticalDivider: 'rgba(23,25,29,0.10)',
      },
      brand: { primary: SKY.navy },
    },
    card: { variant: 'shell', radius: 28, fill: 'rgba(255,255,255,0.5)' },
    drawer: {
      // Solid soft-blue sheet: on the white system glass the frosted white groups would vanish.
      sheet: '#E3ECF8',
      group: 'rgba(255,255,255,0.78)',
      groupSolid: '#F4F7FB',
      divider: 'rgba(23,25,29,0.10)',
      pressed: 'rgba(23,25,29,0.06)',
    },
    background: {
      id: 'atmosphere',
      grain: 0.05,
      drift: true,
      glows: [
        { x: 0.15, y: 0.08, r: 0.95, color: SKY.glacier, opacity: 0.95 },
        { x: 0.6, y: 0.36, r: 0.7, color: SKY.cloud, opacity: 0.7 },
        { x: 1.0, y: 0.45, r: 0.6, color: SKY.pink, opacity: 0.32 },
        { x: 0.0, y: 0.86, r: 0.8, color: SKY.lavender, opacity: 0.28 },
        { x: 0.9, y: 1.0, r: 0.9, color: SKY.powder, opacity: 0.6 },
      ],
    },
  },
  // Nocturne: deep, refined, athletic. Obsidian and slate lit by wine and plum, one violet action color.
  {
    id: 'nocturne',
    label: 'Nocturne',
    mode: 'dark',
    accent: '#8B6CF0',
    styleColors: false,
    plusTint: '#8B6CF0',
    colors: {
      background: '#141219',
      card: '#1E1B25',
      cardSecondary: '#2A2632',
      text: '#F1EDF2',
      textSecondary: '#ABA5B3',
      textMuted: '#6F6878',
      border: '#2F2A38',
      score: '#8B6CF0',
      dock: '#18161E',
      dockBorder: '#2F2A38',
      surface: { background: '#141219', card: '#1E1B25', cardSecondary: '#2A2632', modal: '#1E1B25', input: '#2A2632' },
      glass: {
        tint: 'rgba(30,27,37,0.45)',
        cardBorder: 'rgba(217,207,196,0.14)',
        borderSubtle: 'rgba(217,207,196,0.08)',
        borderStrong: 'rgba(217,207,196,0.16)',
        chip: 'rgba(217,207,196,0.08)',
        control: 'rgba(217,207,196,0.10)',
        controlStrong: 'rgba(217,207,196,0.15)',
        divider: 'rgba(217,207,196,0.10)',
        verticalDivider: 'rgba(217,207,196,0.12)',
      },
      brand: { primary: '#8B6CF0' },
    },
    card: { variant: 'shell', radius: 28, fill: 'rgba(30,26,38,0.48)' },
    drawer: {
      glass: true,
      sheet: '#17151C',
      group: 'rgba(217,207,196,0.07)',
      groupSolid: '#221F2A',
      divider: 'rgba(217,207,196,0.11)',
      pressed: 'rgba(217,207,196,0.09)',
    },
    background: {
      id: 'atmosphere',
      grain: 0.08,
      drift: true,
      glows: [
        { x: 0.95, y: 0.12, r: 0.9, color: '#6B2238', opacity: 0.45 },
        { x: 0.0, y: 0.5, r: 0.85, color: '#7A3D6E', opacity: 0.32 },
        { x: 0.1, y: 0.95, r: 0.9, color: '#2A3048', opacity: 0.5 },
        { x: 1.0, y: 0.78, r: 0.7, color: '#5A2333', opacity: 0.3 },
        { x: 0.55, y: 0.4, r: 0.5, color: '#8B6CF0', opacity: 0.07 },
      ],
    },
  },
  // Solaris: solar, warm, refined. Cream and peach air, coral action color, chocolate type.
  {
    id: 'solaris',
    label: 'Solaris',
    mode: 'light',
    accent: '#F06A52',
    styleColors: false,
    plusTint: '#F06A52',
    colors: {
      background: '#F8E6DA',
      card: '#FCF4EE',
      cardSecondary: '#F6E2D5',
      text: '#3A1C12',
      textSecondary: '#6E4A3C',
      textMuted: '#A3857A',
      border: '#EBCFBF',
      score: '#E0603F',
      dock: '#FBEFE6',
      dockBorder: '#EBCFBF',
      surface: { background: '#F8E6DA', card: '#FCF4EE', cardSecondary: '#F6E2D5', modal: '#FCF4EE', input: '#F6E2D5' },
      glass: {
        tint: 'rgba(255,248,242,0.5)',
        cardBorder: 'rgba(255,255,255,0.75)',
        borderSubtle: 'rgba(74,36,24,0.06)',
        borderStrong: 'rgba(74,36,24,0.10)',
        chip: 'rgba(211,103,63,0.10)',
        control: 'rgba(255,250,246,0.6)',
        controlStrong: 'rgba(255,252,249,0.85)',
        divider: 'rgba(74,36,24,0.08)',
        verticalDivider: 'rgba(74,36,24,0.10)',
      },
      brand: { primary: '#F06A52' },
    },
    card: { variant: 'shell', radius: 28, fill: 'rgba(255,248,243,0.55)' },
    drawer: {
      sheet: '#F7E4D7',
      group: 'rgba(255,251,248,0.85)',
      groupSolid: '#FDF6F1',
      divider: 'rgba(74,36,24,0.09)',
      pressed: 'rgba(211,103,63,0.08)',
    },
    background: {
      id: 'atmosphere',
      grain: 0.05,
      drift: true,
      glows: [
        { x: 1.0, y: 0.1, r: 0.85, color: '#F57A62', opacity: 0.55 },
        { x: 0.05, y: 0.92, r: 0.9, color: '#F3A46E', opacity: 0.55 },
        { x: 0.5, y: 0.4, r: 0.7, color: '#FBF1E8', opacity: 0.8 },
        { x: 0.95, y: 0.7, r: 0.6, color: '#F0B53C', opacity: 0.18 },
        { x: 0.0, y: 0.25, r: 0.6, color: '#F9D3BC', opacity: 0.6 },
      ],
    },
  },
  ...concepts,
];

export function availablePacks(): ThemePack[] {
  return PACKS.filter((p) => !p.devOnly || __DEV__);
}

export function findPack(id: string | null | undefined): ThemePack | undefined {
  return id ? availablePacks().find((p) => p.id === id) : undefined;
}

export function resolveColors(isDark: boolean, pack?: ThemePack): ThemeColors {
  const base = (isDark ? Colors.dark : Colors.light) as ThemeColors;
  if (!pack?.colors) return base;
  const c = pack.colors;
  // One level deep, so a pack can change a single glass or surface value.
  return {
    ...base,
    ...c,
    surface: { ...base.surface, ...c.surface },
    glass: { ...base.glass, ...c.glass },
    status: { ...base.status, ...c.status },
    brand: { ...base.brand, ...c.brand },
  };
}

/** `glassDrawers`: the Color Theme switch that makes every drawer see-through, whatever the theme. */
export function resolveLook(isDark: boolean, pack?: ThemePack, glassDrawers = false): ResolvedLook {
  const nativeTone = isDark ? drawerNative.dark : drawerNative.light;
  return {
    signature: pack?.signature,
    packId: pack?.id ?? null,
    card: {
      variant: pack?.card?.variant ?? card.defaultVariant,
      radius: pack?.card?.radius ?? card.radius,
      fill: pack?.card?.fill ?? (isDark ? card.shellFill.dark : card.shellFill.light),
    },
    drawer: {
      sheet: pack?.drawer?.sheet ?? nativeTone.sheet,
      group: pack?.drawer?.group ?? nativeTone.group,
      groupSolid: pack?.drawer?.groupSolid ?? nativeTone.groupSolid,
      divider: pack?.drawer?.divider ?? nativeTone.divider,
      pressed: pack?.drawer?.pressed ?? nativeTone.pressed,
      groupRadius: pack?.drawer?.groupRadius ?? drawerNative.groupRadius,
      custom: !!pack && !pack.drawer?.glass && !glassDrawers,
      allGlass: glassDrawers || !!pack?.drawer?.allGlass,
    },
    background: pack?.background ?? { id: 'none' },
    styleColors: pack?.styleColors ?? true,
    plusTint: pack ? pack.plusTint ?? pack.accent ?? null : null,
    paint: pack?.paint ?? null,
    styleHues: pack?.styleHues ?? WORKOUT_STYLE_COLORS,
  };
}

/** The color for a training style: its own color, or the theme accent when the theme turns style colors off. */
export function styleTint(look: ResolvedLook, accent: string, styleColor: string | undefined): string {
  return look.styleColors ? styleColor ?? accent : accent;
}

/** The fill of a main button that Zeal+ draws itself: a picture theme's button color, or `accent` on every other theme. */
export function actionFill(look: ResolvedLook, accent: string): string {
  return look.paint && look.signature ? look.signature.action : accent;
}

/** Words and icons on that fill, or on the accent. `other` is what every other theme uses there. */
export function onFill(look: ResolvedLook, other: string = WHITE): string {
  return look.paint && look.signature ? look.signature.onAction : other;
}

/** A fixed success, warning, danger, info or recovery color chosen outside a component, as the theme has it. Any other color stays. */
export function themedSignal(colors: ThemeColors, color: string): string {
  const key = (Object.keys(SEMANTIC) as (keyof typeof SEMANTIC)[]).find((k) => SEMANTIC[k] === color);
  return key ? colors.status[key] : color;
}

/** The same for a training style's fixed color. */
export function themedStyle(look: ResolvedLook, color: string): string {
  const style = Object.keys(WORKOUT_STYLE_COLORS).find((k) => WORKOUT_STYLE_COLORS[k] === color);
  return (style && look.styleHues[style]) || color;
}
