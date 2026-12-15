export function getContrastTextColor(bgColor: string): string {
  const hex = bgColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#111111' : '#ffffff';
}

export const Colors = {
  accent: '#89BFFF',
  accentDark: '#6AA3E8',
  brand: {
    primary: '#89BFFF',
    primaryDark: '#6AA3E8',
    pro: '#d4a93e',
  },
  status: {
    success: '#22c55e',
    warning: '#eab308',
    danger: '#ef4444',
    info: '#3b82f6',
    recovery: '#8b5cf6',
  },

  dark: {
    background: '#141414',
    card: '#262626',
    cardSecondary: '#323232',
    text: '#ffffff',
    textSecondary: '#9a9a9a',
    textMuted: '#555555',
    border: '#333333',
    score: '#3b82f6',
    readiness: '#22c55e',
    dock: '#1e1e1e',
    dockBorder: '#383838',
    textInverse: '#ffffff',
    surface: {
      background: '#141414',
      card: '#262626',
      cardSecondary: '#323232',
      modal: '#262626',
      input: '#323232',
      overlay: 'rgba(0,0,0,0.65)',
    },
    glass: {
      tint: 'rgba(38,38,38,0.45)',
      cardBorder: 'rgba(255,255,255,0.09)',
      borderSubtle: 'rgba(255,255,255,0.08)',
      borderStrong: 'rgba(255,255,255,0.10)',
      chip: 'rgba(255,255,255,0.07)',
      control: 'rgba(255,255,255,0.08)',
      controlStrong: 'rgba(255,255,255,0.10)',
      divider: 'rgba(255,255,255,0.08)',
      verticalDivider: 'rgba(255,255,255,0.10)',
    },
    shadow: '#000000',
    status: {
      success: '#22c55e',
      warning: '#eab308',
      danger: '#ef4444',
      info: '#3b82f6',
      recovery: '#8b5cf6',
    },
    brand: {
      primary: '#89BFFF',
      primaryDark: '#6AA3E8',
      pro: '#d4a93e',
    },
  },

  light: {
    background: '#f5f5f5',
    card: '#ffffff',
    cardSecondary: '#f0f0f0',
    text: '#111111',
    textSecondary: '#666666',
    textMuted: '#aaaaaa',
    border: '#e5e5e5',
    score: '#3b82f6',
    readiness: '#22c55e',
    dock: '#ffffff',
    dockBorder: '#e0e0e0',
    textInverse: '#ffffff',
    surface: {
      background: '#f5f5f5',
      card: '#ffffff',
      cardSecondary: '#f0f0f0',
      modal: '#ffffff',
      input: '#f0f0f0',
      overlay: 'rgba(0,0,0,0.55)',
    },
    glass: {
      tint: 'rgba(255,255,255,0.45)',
      cardBorder: 'rgba(0,0,0,0.07)',
      borderSubtle: 'rgba(0,0,0,0.07)',
      borderStrong: 'rgba(0,0,0,0.09)',
      chip: 'rgba(0,0,0,0.05)',
      control: 'rgba(0,0,0,0.06)',
      controlStrong: 'rgba(0,0,0,0.08)',
      divider: 'rgba(0,0,0,0.07)',
      verticalDivider: 'rgba(0,0,0,0.09)',
    },
    shadow: '#000000',
    status: {
      success: '#22c55e',
      warning: '#eab308',
      danger: '#ef4444',
      info: '#3b82f6',
      recovery: '#8b5cf6',
    },
    brand: {
      primary: '#89BFFF',
      primaryDark: '#6AA3E8',
      pro: '#d4a93e',
    },
  },

  // Earth tones: warm sand surfaces, espresso text, terracotta accent,
  // olive/slate status colors.
  earth: {
    background: '#f2ede3',
    card: '#faf6ee',
    cardSecondary: '#e9e2d3',
    text: '#3b3128',
    textSecondary: '#7d7264',
    textMuted: '#b3a894',
    border: '#ddd4c2',
    score: '#5b7a8c',
    readiness: '#6f8f52',
    dock: '#faf6ee',
    dockBorder: '#ddd4c2',
    textInverse: '#ffffff',
    surface: {
      background: '#f2ede3',
      card: '#faf6ee',
      cardSecondary: '#e9e2d3',
      modal: '#faf6ee',
      input: '#e9e2d3',
      overlay: 'rgba(35,25,15,0.5)',
    },
    glass: {
      tint: 'rgba(250,246,238,0.45)',
      cardBorder: 'rgba(59,49,40,0.10)',
      borderSubtle: 'rgba(59,49,40,0.09)',
      borderStrong: 'rgba(59,49,40,0.12)',
      chip: 'rgba(59,49,40,0.06)',
      control: 'rgba(59,49,40,0.07)',
      controlStrong: 'rgba(59,49,40,0.09)',
      divider: 'rgba(59,49,40,0.09)',
      verticalDivider: 'rgba(59,49,40,0.12)',
    },
    shadow: '#000000',
    status: {
      success: '#6f8f52',
      warning: '#c8952f',
      danger: '#b8503f',
      info: '#5b7a8c',
      recovery: '#8c6f8f',
    },
    brand: {
      primary: '#b0653a',
      primaryDark: '#8f4e2b',
      pro: '#b98f3a',
    },
  },

  // Obsidian-style dark purple: deep violet-tinted darks with a soft
  // periwinkle-purple accent.
  mythril: {
    background: '#16151d',
    card: '#201e2b',
    cardSecondary: '#292638',
    text: '#e8e6f2',
    textSecondary: '#9a94b8',
    textMuted: '#55506b',
    border: '#2e2b40',
    score: '#7aa2f7',
    readiness: '#4ade80',
    dock: '#1b1a26',
    dockBorder: '#322f47',
    textInverse: '#ffffff',
    surface: {
      background: '#16151d',
      card: '#201e2b',
      cardSecondary: '#292638',
      modal: '#201e2b',
      input: '#292638',
      overlay: 'rgba(0,0,0,0.7)',
    },
    glass: {
      tint: 'rgba(32,30,43,0.45)',
      cardBorder: 'rgba(232,230,242,0.10)',
      borderSubtle: 'rgba(232,230,242,0.09)',
      borderStrong: 'rgba(232,230,242,0.12)',
      chip: 'rgba(232,230,242,0.07)',
      control: 'rgba(232,230,242,0.08)',
      controlStrong: 'rgba(232,230,242,0.11)',
      divider: 'rgba(232,230,242,0.09)',
      verticalDivider: 'rgba(232,230,242,0.12)',
    },
    shadow: '#000000',
    status: {
      success: '#4ade80',
      warning: '#eab308',
      danger: '#ef4444',
      info: '#7aa2f7',
      recovery: '#a78bfa',
    },
    brand: {
      primary: '#8b78f0',
      primaryDark: '#6c56d9',
      pro: '#d4a93e',
    },
  },

  neon: {
    background: '#06060f',
    card: '#0d0d1e',
    cardSecondary: '#141428',
    text: '#e8e8ff',
    textSecondary: '#8888cc',
    textMuted: '#444466',
    border: '#1e1e3c',
    score: '#00e5ff',
    readiness: '#00ff88',
    dock: '#0a0a1a',
    dockBorder: '#202040',
    textInverse: '#06060f',
    surface: {
      background: '#06060f',
      card: '#0d0d1e',
      cardSecondary: '#141428',
      modal: '#0d0d1e',
      input: '#141428',
      overlay: 'rgba(0,0,0,0.72)',
    },
    glass: {
      tint: 'rgba(13,13,30,0.45)',
      cardBorder: 'rgba(232,232,255,0.12)',
      borderSubtle: 'rgba(232,232,255,0.10)',
      borderStrong: 'rgba(232,232,255,0.14)',
      chip: 'rgba(232,232,255,0.08)',
      control: 'rgba(232,232,255,0.10)',
      controlStrong: 'rgba(232,232,255,0.14)',
      divider: 'rgba(232,232,255,0.10)',
      verticalDivider: 'rgba(232,232,255,0.14)',
    },
    shadow: '#000000',
    status: {
      success: '#00ff88',
      warning: '#eab308',
      danger: '#ff4d6d',
      info: '#00e5ff',
      recovery: '#a78bfa',
    },
    brand: {
      primary: '#00e5ff',
      primaryDark: '#0891b2',
      pro: '#eab308',
    },
  },
};

export const WORKOUT_STYLE_COLORS: Record<string, string> = {
  Strength: '#89BFFF',
  Bodybuilding: '#ef4444',
  CrossFit: '#06b6d4',
  Hyrox: '#89BFFF',
  HIIT: '#60a5fa',
  Mobility: '#22c55e',
  Pilates: '#ec4899',
  'Low-Impact': '#86efac',
  Hybrid: '#89BFFF',
};

export const ZEAL_ACCENT_COLORS = [
  '#89BFFF',
  '#06b6d4',
  '#ec4899',
  '#22c55e',
  '#8b5cf6',
  '#eab308',
  '#ef4444',
];

export const WORKOUT_STYLE_DESCRIPTIONS: Record<string, string> = {
  Strength:
    'Build raw strength through progressive overload with compound lifts like squat, bench, and deadlift.',
  Bodybuilding:
    'Sculpt your physique with targeted hypertrophy training. High volume, isolation exercises, and mind-muscle connection.',
  CrossFit:
    'High-intensity functional fitness combining weightlifting, gymnastics, and metabolic conditioning. Workouts are varied and time-capped for maximum output.',
  Hyrox:
    'Competitive functional fitness race format. Combines 8km of running with 8 functional workout stations.',
  HIIT: 'High-intensity interval training that alternates between intense bursts and recovery periods for maximum calorie burn.',
  Mobility:
    'Improve flexibility, joint health, and movement quality. Perfect for recovery or as a daily practice.',
  Pilates:
    'Low-impact, high-focus training for core strength, posture, and body awareness.',
  'Low-Impact':
    'Gentle, joint-friendly training. Higher reps, lower loads, and controlled movements for sustainable fitness.',
  Hybrid:
    'The best of both worlds. Heavy compound strength blocks paired with metabolic conditioning finishers for power, endurance, and body composition.',
};

export const MUSCLE_STATUS_COLORS: Record<string, string> = {
  recovering: '#ef4444',
  building: '#eab308',
  ready: '#22c55e',
};

export const TRAINING_SPLITS: Record<string, string[]> = {
  Strength:     ['Auto', 'Push Day', 'Pull Day', 'Leg Day', 'Upper', 'Lower', 'Full Body'],
  Bodybuilding: ['Auto', 'Push Day', 'Pull Day', 'Leg Day', 'Upper', 'Lower', 'Full Body', 'Bro Split', 'Arnold Split'],
  CrossFit:     ['Auto', 'AMRAP', 'EMOM', 'RFT', 'Chipper', 'Ladder'],
  Hyrox:        ['Auto', 'Station Practice', 'Compromised Run', 'Strength Circuit', 'Half Simulation', 'Full Simulation'],
  HIIT:         ['Full Body HIIT', 'Upper HIIT', 'Lower HIIT', 'Core Blast'],
  Mobility:     ['Auto', 'Full-Body Flow', 'Targeted', 'Foam Rolling + Stretch', 'Recovery Day'],
  Pilates:      ['Auto', 'Classical Mat Flow', 'Themed Flow', 'Pilates Circuit', 'Reformer Flow'],
  'Low-Impact': ['Full Body', 'Upper', 'Lower', 'Push Day', 'Pull Day', 'Seated Circuit'],
  Hybrid:       ['Full Body', 'Upper', 'Lower', 'Push', 'Pull', 'Legs'],
};

// ─────────────────────────────────────────────────────────────────
// Phase A additions (design system). Values are unchanged; these are the
// named hooks screens should use instead of raw hex.
// ─────────────────────────────────────────────────────────────────

/** Fixed brand orange: tab bar, Play, FAB, Pro surfaces. Never follows the accent pick. */
export const BRAND_ORANGE = Colors.brand.primary;
/** Award medal fill (earned): light to dark, top-left to bottom-right. */
export const MEDAL = { light: '#ffe08a', dark: '#c79a2c', ink: '#5c4510' } as const;
/** Burnt orange for the path line on run maps. Fixed: never follows the accent pick or the theme. */
export const ROUTE_LINE = '#cc5500';
/** White for text and icons on accent / brand fills (buttons, the Play circle). */
export const ON_ACCENT = '#ffffff';
/** Advent candy cane (seasonal Start Run button). */
export const CANDY_CANE = { stripe: '#d4202c', light: '#ffffff', center: '#b3121e' } as const;
/** Pro gold. */
export const BRAND_PRO = Colors.brand.pro;
/** Semantic colors (same in every theme except neon, which overrides in its own set). */
export const SEMANTIC = Colors.status;
/** Colors the user can pick as their accent. */
export const ACCENT_CHOICES = ZEAL_ACCENT_COLORS;

/** `#rrggbb` + 0..1 alpha -> `rgba(...)`. Use for soft fills of the accent or semantic colors. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export const WHITE = '#ffffff';
/** Marks a disliked exercise (iOS system orange): told apart from the blue like by lightness as well as hue. */
export const DISLIKE = '#FF9F0A';
/** White behind exercise demos: the demo GIFs are drawn on white, so their frame matches. */
export const DEMO_BG = '#ffffff';
export const BLACK = '#000000';
/** Near-black text on light surfaces. */
export const INK_DARK = '#111111';
/** White, black or mid-grey at a given strength: veils, hairlines and quiet text. */
export const white = (alpha: number) => withAlpha(WHITE, alpha);
export const black = (alpha: number) => withAlpha(BLACK, alpha);
export const grey = (alpha: number) => withAlpha('#808080', alpha);

/** `rgba()` / `rgb()` from channels worked out at run time (gradients and glows built from a picked color). */
export const rgbaOf = (r: number, g: number, b: number, alpha: number) => `rgba(${r},${g},${b},${alpha})`;
export const rgbOf = (channels: string) => `rgb(${channels})`;

/** Soft accent fill (selected chips, pills, icon tiles). */
export function accentSoft(accent: string, alpha = 0.14): string {
  return withAlpha(accent, alpha);
}

/** The color for a training style ("Strength", "HIIT", ...). Falls back to brand orange. */
export function trainingStyleColor(style: string | undefined | null): string {
  return (style && WORKOUT_STYLE_COLORS[style]) || BRAND_ORANGE;
}

/** The six areas of the Insights radar (and its info drawer). */
export const RADAR_AREA_COLORS = {
  upper_push: '#ef4444',
  upper_pull: '#8b5cf6',
  lower_body: '#22c55e',
  core: '#3b82f6',
  conditioning: '#f59e0b',
  cardio: '#06b6d4',
} as const;

/** Red -> amber -> green for a 0..100 readiness score. */
export function readinessColor(value: number): string {
  const t = Math.max(0, Math.min(100, value)) / 100;
  const mix = (a: number, b: number, s: number) => Math.round(a + (b - a) * s);
  if (t <= 0.5) {
    const s = t / 0.5;
    return `rgb(${mix(239, 234, s)},${mix(68, 179, s)},${mix(68, 8, s)})`;
  }
  const s = (t - 0.5) / 0.5;
  return `rgb(${mix(234, 34, s)},${mix(179, 197, s)},${mix(8, 94, s)})`;
}

/** The sliding capsule of a segmented control. */
export const SEGMENT_CAPSULE = {
  dark: { fill: 'rgba(255,255,255,0.16)', border: 'rgba(255,255,255,0.12)' },
  light: { fill: '#ffffff', border: 'rgba(0,0,0,0.06)' },
} as const;

/** Medal share cards: the colour wash at the top of the card and the tier colour of the big word. */
export const MEDAL_SHARE: Record<'bronze' | 'silver' | 'gold' | 'advent', { wash: [string, string, string]; word: string }> = {
  bronze: { wash: ['#8a4f2c', '#3a2216', '#0b0b0c'], word: '#e0a070' },
  silver: { wash: ['#66717f', '#2c333d', '#0b0b0c'], word: '#c9d3df' },
  gold: { wash: ['#a87c14', '#43330a', '#0b0b0c'], word: '#ffd54a' },
  advent: { wash: ['#8a1620', '#1d3a2a', '#0b0b0c'], word: '#ffd54a' },
};

/** Body diagram (MuscleMap): opaque on purpose, since anatomy shapes overlap and see-through fills would show the seams. */
export const MUSCLE_MAP = {
  dark: { silhouette: '#38383D', idle: '#46464C', card: '#121214' },
  light: { silhouette: '#DCDCE0', idle: '#C9C9CE', card: '#FFFFFF' },
} as const;
