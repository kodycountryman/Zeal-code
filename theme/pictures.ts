// SHARED TOKENS: the picture themes (Phase 61). Each one stands on a still picture, one for Home, Workout and Run and
// one for Focus with its light around the dial. The pictures are in assets/themes, listed in components/ThemePicture.tsx.
// Every color here was set on the artboards and checked against its own picture and cards: small words reach 4.5 to 1.
// `npm run audit:themes` checks them again, so run it after changing one.
import { mixHex, withAlpha } from './color';
import type { ThemePack } from './packs';

interface Picture {
  label: string;
  mode: 'light' | 'dark';
  /** The picture's ground color, for screens and drawers with no picture. */
  background: string;
  /** Card where there is no glass. */
  card: string;
  /** Color over the glass of a card, and how much of it. */
  fill: [string, number];
  input: string;
  text: string;
  secondary: string;
  muted: string;
  border: string;
  rim: string;
  /** Small colored things: icons, the open tab, finished sets. */
  accent: string;
  /** Filled buttons and the words on them. */
  action: string;
  onAction: string;
  /** The highlight along the top of a filled button. */
  edge: string;
  /** The light in the corner of the Today card. */
  wash: string;
  /** The tint of Focus mode's dial, when it isn't the accent, and a fill under it. */
  face?: string;
  faceFill?: string;
  run: string;
  success: string;
  warning: string;
  danger: string;
  recovery: string;
  radius: number;
  /** Strength, Bodybuilding, CrossFit, HIIT, Mobility, Pilates, Low-Impact. */
  styles: [string, string, string, string, string, string, string];
}

function picture(p: Picture): ThemePack {
  const dark = p.mode === 'dark';
  const id = p.label.toLowerCase();
  const { background, card, input, border, rim, accent, action } = p;
  const ink = (alpha: number) => withAlpha(p.text, alpha);
  const [strength, bodybuilding, crossfit, hiit, mobility, pilates, lowImpact] = p.styles;
  // On a light theme the faint words need a paler sheet than the picture's own ground.
  const sheet = dark ? background : mixHex(input, card, 0.25);
  return {
    id, label: p.label, mode: p.mode, accent, styleColors: false, plusTint: action,
    // No artwork of its own on the summary card: the picture is the artwork.
    signature: { action, onAction: p.onAction, light: accent, shade: border, edge: p.edge, curve: '', pill: true },
    paint: { rim, wash: p.wash, face: p.face ?? accent, faceFill: p.faceFill, flame: p.warning },
    styleHues: {
      Strength: strength, Hyrox: strength, Hybrid: strength, Bodybuilding: bodybuilding, CrossFit: crossfit,
      HIIT: hiit, Mobility: mobility, Pilates: pilates, 'Low-Impact': lowImpact,
    },
    colors: {
      background, card, cardSecondary: input, text: p.text, textSecondary: p.secondary, textMuted: p.muted, border,
      score: accent, readiness: p.success, dock: card, dockBorder: rim, textInverse: p.onAction,
      surface: { background, card, cardSecondary: input, modal: card, input },
      status: { success: p.success, warning: p.warning, danger: p.danger, info: p.run, recovery: p.recovery },
      glass: {
        // The glass sits over the card's own fill, so it needs only part of the color again.
        tint: withAlpha(p.fill[0], p.fill[1] * 0.6), cardBorder: rim,
        borderSubtle: ink(0.10), borderStrong: ink(0.18), chip: ink(0.10), control: ink(0.10), controlStrong: ink(0.16),
        divider: ink(0.16), verticalDivider: ink(0.16),
      },
      brand: { primary: accent, primaryDark: action },
    },
    card: { variant: 'shell', radius: p.radius, fill: withAlpha(p.fill[0], p.fill[1]) },
    drawer: { sheet, group: card, groupSolid: card, divider: ink(0.13), pressed: ink(0.09) },
    background: { id: 'picture' },
  };
}

export const pictures: ThemePack[] = [
  // Stained glass falling across a dark stone wall.
  picture({
    label: 'Chapel', mode: 'dark', background: '#121017', card: '#1B1822', fill: ['#121017', 0.76], input: '#2A2632',
    text: '#F6F1E7', secondary: '#C9C0B2', muted: '#A0978B', border: '#3A3440', rim: 'rgba(255,236,200,0.18)',
    accent: '#F0B64A', action: '#F0B64A', onAction: '#1E1405', edge: '#FFE6B0', wash: '#F0B64A',
    run: '#7FB0FF', success: '#4FD08A', warning: '#FFD166', danger: '#FF7D78', recovery: '#A98BF8', radius: 22,
    styles: ['#89BFFF', '#FA4F4D', '#06B6D4', '#60A5FA', '#22C55E', '#F04C9C', '#86EFAC'],
  }),
  // A black record under a low light, the dial at its center.
  picture({
    label: 'Vinyl', mode: 'dark', background: '#0A090B', card: '#171519', fill: ['#131115', 0.80], input: '#28252B',
    text: '#F7F4F7', secondary: '#BDB6BF', muted: '#978F9A', border: '#343038', rim: 'rgba(255,255,255,0.12)',
    accent: '#FF6FAF', action: '#FF5FA2', onAction: '#25040F', edge: '#FFB3D4', wash: '#FF5FA2', faceFill: 'rgba(60,14,36,0.62)',
    run: '#7CC4FF', success: '#4FD08A', warning: '#FFD166', danger: '#FF8A7A', recovery: '#A98BF8', radius: 30,
    styles: ['#89BFFF', '#FA4F4D', '#06B6D4', '#60A5FA', '#22C55E', '#F04C9C', '#86EFAC'],
  }),
  // Sunlight on the floor of clear, shallow water.
  picture({
    label: 'Shallows', mode: 'dark', background: '#085862', card: '#0A4A55', fill: ['#042E38', 0.72], input: '#15606B',
    text: '#F2FFFC', secondary: '#BFE3E0', muted: '#9FCAC9', border: '#2A747D', rim: 'rgba(216,255,240,0.28)',
    accent: '#FFE49A', action: '#FFE08A', onAction: '#07333B', edge: '#FFF6D6', wash: '#8FF0E0', face: '#8FF0E0',
    run: '#A6D8FF', success: '#8CF0B8', warning: '#FFD66B', danger: '#FFB4A8', recovery: '#CCB7FB', radius: 34,
    styles: ['#89BFFF', '#FE8980', '#1CBCDB', '#70AFFE', '#22C55E', '#FC87B9', '#86EFAC'],
  }),
  // A track at dusk, its lanes bending through the last corner.
  picture({
    label: 'Homestretch', mode: 'dark', background: '#772819', card: '#5E1D13', fill: ['#4A150D', 0.72], input: '#7B2D20',
    text: '#FFF6EA', secondary: '#F3D2C1', muted: '#DDB09D', border: '#8F4334', rim: 'rgba(255,243,228,0.24)',
    accent: '#FFD7A3', action: '#FFF3E2', onAction: '#6A1D12', edge: '#FFFFFF', wash: '#FFB27A',
    run: '#A9D2FF', success: '#8BE0A4', warning: '#FFD45E', danger: '#FFB3A6', recovery: '#CDB6FC', radius: 18,
    styles: ['#89BFFF', '#FF7068', '#06B6D4', '#60A5FA', '#22C55E', '#FC6CAE', '#86EFAC'],
  }),
  // Celadon porcelain mended with gold.
  picture({
    label: 'Mended', mode: 'light', background: '#C5D5C5', card: '#F6F9F2', fill: ['#F9FBF6', 0.84], input: '#DFE8DC',
    text: '#15231C', secondary: '#394A41', muted: '#4F6057', border: '#B9C9B8', rim: 'rgba(160,116,26,0.60)',
    accent: '#1C5842', action: '#1B4D3B', onAction: '#ffffff', edge: '#D9B24C', wash: '#D9B24C',
    run: '#1D54B8', success: '#1B6B3A', warning: '#7A5200', danger: '#A8281E', recovery: '#5B3AA8', radius: 26,
    styles: ['#3B6EA9', '#D2222B', '#0A778B', '#286DBD', '#037F38', '#CC247E', '#007E45'],
  }),
  // A yellow wall in full sun, with hard blue shadows.
  picture({
    label: 'Noon', mode: 'light', background: '#FFC61A', card: '#FFF2C2', fill: ['#FFF5CE', 0.86], input: '#FFE48C',
    text: '#1B1300', secondary: '#4D3A00', muted: '#614A00', border: '#E3B73A', rim: 'rgba(255,255,255,0.75)',
    accent: '#163FAE', action: '#171208', onAction: '#FFD94F', edge: '#5A4A20', wash: '#FF9E1A', face: '#ffffff',
    run: '#163FAE', success: '#1B6B3A', warning: '#7A4300', danger: '#A8281E', recovery: '#5B3AA8', radius: 24,
    styles: ['#386BA6', '#CB1625', '#0A7184', '#2167B7', '#047934', '#C51A78', '#007841'],
  }),
];
