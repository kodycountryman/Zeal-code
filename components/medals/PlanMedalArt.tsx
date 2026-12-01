import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Circle, Polygon, Path } from 'react-native-svg';
import type { PlanMedalMode, PlanMedalTier } from '@/services/planMedals';

const PALETTE: Record<PlanMedalTier, { a: string; b: string; ring: string; glyph: string }> = {
  bronze: { a: '#e0a070', b: '#9a5a2c', ring: '#7a431d', glyph: '#fff2e4' },
  silver: { a: '#f2f4f7', b: '#9aa3ad', ring: '#6b7480', glyph: '#ffffff' },
  gold: { a: '#ffe27a', b: '#e0a419', ring: '#b07a08', glyph: '#fff9dc' },
};
const RIBBON: Record<PlanMedalMode, [string, string]> = {
  strength: ['#f87116', '#c2540a'],
  run: ['#3b82f6', '#1d4ed8'],
  hybrid: ['#a855f7', '#7e22ce'],
};

/** Plan medal: same family as the Advent medals (ribbon, rim, face) with a check mark and the plan type's ribbon colour. */
export default function PlanMedalArt({ tier, mode, size = 84, locked = false }: { tier: PlanMedalTier; mode: PlanMedalMode; size?: number; locked?: boolean }) {
  const p = PALETTE[tier];
  const [r1, r2] = RIBBON[mode];
  const id = `pm-${tier}-${mode}`;
  return (
    <View style={{ width: size, height: size * 1.2, opacity: locked ? 0.28 : 1 }}>
      <Svg width={size} height={size * 1.2} viewBox="0 0 100 120">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.a} />
            <Stop offset="1" stopColor={p.b} />
          </LinearGradient>
        </Defs>
        <Polygon points="30,0 50,0 58,40 40,40" fill={r1} />
        <Polygon points="70,0 50,0 42,40 60,40" fill={r2} />
        <Circle cx={50} cy={72} r={40} fill={p.ring} />
        <Circle cx={50} cy={72} r={36} fill={`url(#${id})`} />
        <Circle cx={50} cy={72} r={30} fill="none" stroke={p.glyph} strokeOpacity={0.55} strokeWidth={1.5} />
        <Path d="M34 73 L45 84 L67 60" fill="none" stroke={p.glyph} strokeOpacity={0.95} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
