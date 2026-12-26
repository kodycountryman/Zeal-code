import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Polygon, Path } from 'react-native-svg';
import type { MedalTier } from '@/services/adventChallenge';
import { WHITE } from '@/theme/color';
import { swatch } from '@/theme/palette';

const PALETTE: Record<MedalTier, { a: string; b: string; ring: string; glyph: string }> = {
  bronze: { a: swatch.bronze300, b: swatch.bronze600, ring: swatch.bronze800, glyph: swatch.peach50 },
  silver: { a: swatch.silver50, b: swatch.silver500, ring: swatch.slate500, glyph: WHITE },
  gold: { a: swatch.gold200, b: swatch.gold500, ring: swatch.gold700, glyph: swatch.gold50 },
  wreath: { a: swatch.gold200, b: swatch.gold600, ring: swatch.green900, glyph: swatch.gold50 },
};

export const ADVENT_RIBBON: [string, string] = [swatch.red600, swatch.green700];

/** Just the medal, the same size and in the same place in its square as a monthly challenge medal. */
export const COIN_VIEW = '3.5 29.4 93 93';

/** A Christmas medal: ribbon, rim, face with a star (wreath tier gets a holly ring). Locked = dimmed. `coin`: no ribbon, for shelves. */
export default function AdventMedal({ tier, size = 84, locked = false, ribbon = true, coin = false }: { tier: MedalTier; size?: number; locked?: boolean; ribbon?: boolean; coin?: boolean }) {
  const p = PALETTE[tier];
  const id = `m-${tier}`;
  const W = 100;
  const height = coin ? size : size * 1.2;
  return (
    <View style={{ width: size, height, opacity: locked ? 0.28 : 1 }}>
      <Svg width={size} height={height} viewBox={coin ? COIN_VIEW : '0 0 100 120'}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.a} />
            <Stop offset="1" stopColor={p.b} />
          </LinearGradient>
        </Defs>
        {/* ribbon */}
        {ribbon && !coin ? (
          <>
            <Polygon points="30,0 50,0 58,40 40,40" fill={ADVENT_RIBBON[0]} />
            <Polygon points="70,0 50,0 42,40 60,40" fill={ADVENT_RIBBON[1]} />
          </>
        ) : null}
        {/* medal */}
        <Circle cx={W / 2} cy={72} r={40} fill={p.ring} />
        <Circle cx={W / 2} cy={72} r={36} fill={`url(#${id})`} />
        {tier === 'wreath' ? (
          <>
            <Circle cx={W / 2} cy={72} r={31} fill="none" stroke={swatch.green700} strokeWidth={5} strokeDasharray="9 4" strokeLinecap="round" />
            <Circle cx={W / 2} cy={72} r={31} fill="none" stroke={swatch.red600} strokeWidth={2} strokeDasharray="1 24" strokeLinecap="round" />
          </>
        ) : (
          <Circle cx={W / 2} cy={72} r={30} fill="none" stroke={p.glyph} strokeOpacity={0.55} strokeWidth={1.5} />
        )}
        {/* star */}
        <Path
          d="M50 52 L55.6 65.2 L69.8 66.4 L59 75.7 L62.3 89.6 L50 82.2 L37.7 89.6 L41 75.7 L30.2 66.4 L44.4 65.2 Z"
          fill={p.glyph}
          fillOpacity={0.95}
        />
      </Svg>
    </View>
  );
}
