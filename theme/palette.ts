// SHARED TOKENS: named swatches for colors that have no role token (art, medals, share cards, map style,
// theme previews). Edit here to change every place that uses a swatch.
// For UI colors prefer the roles in `theme/color.ts` (accent, SEMANTIC, useZealTheme().colors).

export const swatch = {
  // neutrals
  gray950: '#0a0a0a', gray925: '#0f0f0f', gray900: '#141414', gray875: '#1a1a1a', gray850: '#1c1c1c',
  iosGray6: '#1c1c1e', gray825: '#202020', gray800: '#222222', gray775: '#262626', gray750: '#2a2a2a',
  gray700: '#333333', gray650: '#3a3a3a', gray550: '#666666', gray500: '#888888', gray350: '#aaaaaa',
  gray50: '#f0f0f0', gray25: '#f5f5f5',
  // cool grays and silvers
  gray450: '#9aa0a6', gray400: '#9ca3af', coolGray500: '#6b7280', slate700: '#445566', slate500: '#6b7480',
  silver500: '#9aa3ad', silver50: '#f2f4f7',
  // warm neutrals
  earthInk: '#191715', umber: '#1f1715', espresso: '#3b3128', taupe: '#7d7264', sand: '#f2ede3',
  cream: '#faf6ee', peach50: '#fff2e4', gold50: '#fff9dc', terracotta: '#b0653a',
  // blues and cyans
  neonInk: '#06060f', midnight: '#06080f', navy900: '#0a1224', navy850: '#0a1a2a', neonCard: '#0d0d1e',
  navy800: '#0d1b36', blue700: '#1d4ed8', blue500: '#3b82f6', blue400: '#60a5fa', blue200: '#aacdff',
  blue150: '#c8e1ff', neonCyan: '#00e5ff', cyan500: '#06b6d4', teal500: '#14b8a6',
  // purples and pinks
  mythrilBg: '#16151d', mythrilCard: '#201e2b', lavenderGray: '#9a94b8', periwinkle: '#8b78f0',
  lavender200: '#c8c8ff', lavender50: '#e8e6f2', violet500: '#8b5cf6', violet400: '#a78bfa',
  purple500: '#a855f7', purple700: '#7e22ce', pink500: '#ec4899',
  // greens
  forest900: '#0d2a1b', forest800: '#143d27', green900: '#14532d', green700: '#1f8a4c', green500: '#22c55e',
  iosGreen: '#34c759', green300: '#86efac', lime500: '#84cc16',
  // reds
  wine800: '#7d1d2a', crimson900: '#7a1018', crimson700: '#a3141c', crimson600: '#b3262e', red600: '#d6282f',
  red500: '#ef4444', red400: '#ff4d4f', iosRed: '#ff3b30',
  // oranges, golds, bronzes
  orange700: '#c2540a', orange500: '#f97316', amber500: '#f59e0b', yellow500: '#eab308', gold700: '#b07a08',
  gold600: '#d99512', gold500: '#e0a419', gold300: '#ffd54a', gold200: '#ffe27a', bronze300: '#e0a070',
  bronze600: '#9a5a2c', bronze800: '#7a431d',
} as const;
