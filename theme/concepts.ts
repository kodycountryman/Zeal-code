import { withAlpha, WHITE } from './color';
import type { ThemePack } from './packs';

interface Palette {
  label: string;
  mode: 'light' | 'dark';
  background: string;
  card: string;
  input: string;
  text: string;
  secondary: string;
  muted: string;
  border: string;
  accent: string;
  action: string;
  light: string;
  shade: string;
  edge: string;
  curve: string;
  onAction?: string;
  menu?: string;
}

function concept(p: Palette): ThemePack {
  const { label, mode, background, card, input, text, secondary, muted, border, accent, action, light, shade } = p;
  const dark = mode === 'dark';
  const ink = (opacity: number) => withAlpha(text, opacity);
  const fill = withAlpha(card, dark ? 0.62 : 0.65);
  return {
    id: label.toLowerCase(), label, mode, accent, styleColors: false,
    plusTint: p.menu ?? action,
    signature: { action, onAction: p.onAction ?? WHITE, light, shade, edge: p.edge, curve: p.curve },
    colors: {
      background, card, cardSecondary: input, text, textSecondary: secondary, textMuted: muted,
      border, score: accent, dock: card, dockBorder: border,
      surface: { background, card, cardSecondary: input, modal: card, input },
      glass: {
        tint: fill, cardBorder: dark ? ink(0.22) : withAlpha(WHITE, 0.78),
        borderSubtle: ink(0.09), borderStrong: ink(0.18), chip: withAlpha(accent, 0.12),
        control: dark ? ink(0.10) : withAlpha(WHITE, 0.52),
        controlStrong: dark ? ink(0.18) : withAlpha(WHITE, 0.8),
        divider: ink(0.13), verticalDivider: ink(0.16),
      },
      brand: { primary: accent, primaryDark: action },
    },
    card: { fill },
    drawer: {
      sheet: background, group: withAlpha(card, 0.92), groupSolid: card,
      divider: ink(0.12), pressed: ink(0.09),
    },
    background: {
      id: 'atmosphere', grain: 0.055,
      glows: [
        { x: 0, y: 0.04, r: 0.8, color: light, opacity: dark ? 0.27 : 0.68 },
        { x: 1, y: 0.29, r: 0.76, color: shade, opacity: dark ? 0.56 : 0.32 },
        { x: 0, y: 0.75, r: 0.74, color: shade, opacity: 0.20 },
        { x: 0.68, y: 1.05, r: 0.66, color: light, opacity: dark ? 0.22 : 0.54 },
      ],
    },
  };
}

export const concepts = [
  concept({
    edge: '#DCFF43', curve: 'M38 106 L105 18', onAction: '#121608', menu: '#51565C',
    label: 'Obsidian', mode: 'dark', background: '#0C0E10', card: '#1C1F21', input: '#2D3032',
    text: '#FAFAFA', secondary: '#D1D2D3', muted: '#A6AAAC', border: '#404448',
    accent: '#D1FC24', action: '#C8F51B', light: '#B8C2CB', shade: '#56661B',
  }),
  concept({
    edge: '#C25A29', curve: 'M-4 53 C23 69 29 30 55 53 S85 29 105 40',
    label: 'Terra', mode: 'light', background: '#EED6BC', card: '#F9E8D5', input: '#EAD1B6',
    text: '#381C10', secondary: '#62432F', muted: '#78573E', border: '#CFAE90',
    accent: '#97370F', action: '#AE4019', light: '#FFF3DD', shade: '#C75C2F',
  }),
  concept({
    edge: '#F6FFFF', curve: 'M27 76 C61 44 49 42 76 -5',
    label: 'Glacial', mode: 'light', background: '#CCE5F4', card: '#ECF7FF', input: '#D2E8F5',
    text: '#081D3A', secondary: '#244566', muted: '#42627D', border: '#A4C7DE',
    accent: '#005D80', action: '#007595', light: '#FFFFFF', shade: '#39CDEB',
  }),
  concept({
    edge: '#FF7A29', curve: 'M45 111 C82 82 69 55 107 34',
    label: 'Ember', mode: 'dark', background: '#180E0D', card: '#301B17', input: '#47261E',
    text: '#FFF3E5', secondary: '#F1CDB1', muted: '#CA9E83', border: '#63362A',
    accent: '#FF8F49', action: '#C43D09', light: '#EA9061', shade: '#BB340D',
  }),
  concept({
    edge: '#E4F7A6', curve: 'M43 108 Q69 18 107 31',
    label: 'Verdant', mode: 'dark', background: '#18352B', card: '#294739', input: '#385747',
    text: '#FCF7E9', secondary: '#E1EAD9', muted: '#B9CDBA', border: '#557261',
    accent: '#D1EAB9', action: '#385729', light: '#D9E9B4', shade: '#739B66',
  }),
  concept({
    edge: '#1BCFFF', curve: 'M37 48 Q68 39 79 -7',
    label: 'Cobalt', mode: 'dark', background: '#020D24', card: '#0A2046', input: '#123260',
    text: '#F7FAFF', secondary: '#C4D9F9', muted: '#9AB8E3', border: '#254A7D',
    accent: '#5BC9FF', action: '#064FE9', light: '#459BFF', shade: '#0046EE',
  }),
  concept({
    edge: '#FFFFFF', curve: 'M21 109 C43 50 74 51 106 4',
    label: 'Ivory', mode: 'light', background: '#F2E6DD', card: '#FFF8F1', input: '#F1E3D8',
    text: '#391F14', secondary: '#674936', muted: '#805F49', border: '#DCC6B6',
    accent: '#824C28', action: '#956039', light: '#FFFEFB', shade: '#CFA582',
  }),
  concept({
    edge: '#BDE4FF', curve: 'M41 108 Q74 53 108 30',
    label: 'Alloy', mode: 'dark', background: '#181F27', card: '#2A333E', input: '#374453',
    text: '#F8FAFF', secondary: '#D4DEE9', muted: '#ABBBCD', border: '#526174',
    accent: '#87CDFF', action: '#2266A1', light: '#D5E5FA', shade: '#597A9F',
  }),
];
