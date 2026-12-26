import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Polygon, Path } from 'react-native-svg';
import type { PlanMedalMode, PlanMedalTier } from '@/services/planMedals';
import { WHITE, BRAND_ORANGE } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { COIN_VIEW } from '@/components/advent/AdventMedal';

const PALETTE: Record<PlanMedalTier, { a: string; b: string; ring: string; glyph: string }> = {
  bronze: { a: swatch.bronze300, b: swatch.bronze600, ring: swatch.bronze800, glyph: swatch.peach50 },
  silver: { a: swatch.silver50, b: swatch.silver500, ring: swatch.slate500, glyph: WHITE },
  gold: { a: swatch.gold200, b: swatch.gold500, ring: swatch.gold700, glyph: swatch.gold50 },
};
export const PLAN_RIBBON: Record<PlanMedalMode, [string, string]> = {
  strength: [BRAND_ORANGE, swatch.orange700],
  run: [swatch.blue500, swatch.blue700],
  hybrid: [swatch.purple500, swatch.purple700],
};

/** Plan medal: same family as the Advent medals (ribbon, rim, face) with a check mark and the plan type's ribbon colour. `coin`: no ribbon, for shelves. */
export default function PlanMedalArt({ tier, mode, size = 84, locked = false, ribbon = true, coin = false }: { tier: PlanMedalTier; mode: PlanMedalMode; size?: number; locked?: boolean; ribbon?: boolean; coin?: boolean }) {
  const p = PALETTE[tier];
  const [r1, r2] = PLAN_RIBBON[mode];
  const id = `pm-${tier}-${mode}`;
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
        {ribbon && !coin ? (
          <>
            <Polygon points="30,0 50,0 58,40 40,40" fill={r1} />
            <Polygon points="70,0 50,0 42,40 60,40" fill={r2} />
          </>
        ) : null}
        <Circle cx={50} cy={72} r={40} fill={p.ring} />
        <Circle cx={50} cy={72} r={36} fill={`url(#${id})`} />
        <Circle cx={50} cy={72} r={30} fill="none" stroke={p.glyph} strokeOpacity={0.55} strokeWidth={1.5} />
        <Path d="M34 73 L45 84 L67 60" fill="none" stroke={p.glyph} strokeOpacity={0.95} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
