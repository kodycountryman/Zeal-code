// Monthly challenge medals: a round coin for running, a shield for workouts, with the month's symbol.
import React from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { MonthlyKind, MonthlyTier } from '@/services/monthlyChallenge';
import { WHITE } from '@/theme/color';
import { swatch } from '@/theme/palette';

const PALETTE: Record<MonthlyTier, { a: string; b: string; rim: string; mark: string }> = {
  bronze: { a: swatch.bronze300, b: swatch.bronze600, rim: swatch.bronze800, mark: swatch.peach50 },
  silver: { a: swatch.silver50, b: swatch.silver500, rim: swatch.slate500, mark: WHITE },
  gold: { a: swatch.gold200, b: swatch.gold500, rim: swatch.gold700, mark: swatch.gold50 },
};

const SHIELD = 'M-52-56H52Q58-56 58-50V6C58 38 32 58 0 70C-32 58-58 38-58 6V-50Q-58-56-52-56Z';

/** January's snowflake. Other months get their own symbol before they start; until then, a star. */
function Symbol({ month, color, dy }: { month: string; color: string; dy: number }) {
  if (month.endsWith('-01')) {
    return (
      <G transform={`translate(0 ${dy})`} stroke={color} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <Path key={a} rotation={a} d="M0 0V-26M-6.5-24L0-17.5L6.5-24M-4.5-13.5L0-9L4.5-13.5" />
        ))}
        <Circle r={3} fill={color} />
      </G>
    );
  }
  return (
    <Path transform={`translate(0 ${dy})`} fill={color} d="M0-26L7-8L26-7L11 5L16 23L0 13L-16 23L-11 5L-26-7L-7-8Z" />
  );
}

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** A band of light that crosses the face as `at` goes 0 to 1, clipped to the medal's shape. */
function Shine({ at, id, kind }: { at: SharedValue<number>; id: string; kind: MonthlyKind }) {
  const props = useAnimatedProps(() => ({ x: -150 + at.value * 260 }));
  return (
    <>
      <Defs>
        <ClipPath id={id}>{kind === 'run' ? <Circle r={62} /> : <Path d={SHIELD} />}</ClipPath>
        <LinearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={WHITE} stopOpacity={0} />
          <Stop offset="0.5" stopColor={WHITE} stopOpacity={0.6} />
          <Stop offset="1" stopColor={WHITE} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <G clipPath={`url(#${id})`}>
        <G rotation={20}>
          <AnimatedRect animatedProps={props} y={-110} width={50} height={220} fill={`url(#${id}-light)`} />
        </G>
      </G>
    </>
  );
}

export default function MonthlyMedalArt({ kind, month, tier, size = 64, locked = false, shine }: {
  kind: MonthlyKind; month: string; tier: MonthlyTier; size?: number; locked?: boolean; shine?: SharedValue<number>;
}) {
  const p = PALETTE[tier];
  const face = `mo-${kind}-${tier}-f`;
  const inner = `mo-${kind}-${tier}-i`;
  const layer = (scale: number, props: { fill: string; stroke?: string; strokeOpacity?: number; strokeWidth?: number }) =>
    kind === 'run'
      ? <Circle r={62 * scale} {...props} />
      : <G scale={scale}><Path d={SHIELD} {...props} /></G>;
  const [year, m] = month.split('-').map(Number);
  const label = `${new Date(year, m - 1, 1).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()} ${year}`;
  return (
    <View style={{ width: size, height: size, opacity: locked ? 0.28 : 1 }}>
      <Svg width={size} height={size} viewBox="-72 -66 144 144">
        <Defs>
          <LinearGradient id={face} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.a} />
            <Stop offset="1" stopColor={p.b} />
          </LinearGradient>
          <LinearGradient id={inner} x1="1" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor={p.a} />
            <Stop offset="1" stopColor={p.b} />
          </LinearGradient>
        </Defs>
        {layer(1, { fill: p.rim })}
        {layer(0.94, { fill: `url(#${face})` })}
        {layer(0.8, { fill: `url(#${inner})` })}
        {layer(0.73, { fill: 'none', stroke: p.mark, strokeOpacity: 0.55, strokeWidth: 1.5 })}
        <Symbol month={month} color={p.rim} dy={-5.4} />
        <Symbol month={month} color={p.mark} dy={-7} />
        <SvgText y={34} fill={p.rim} fontSize={9} fontWeight="bold" textAnchor="middle">{label}</SvgText>
        <SvgText y={33} fill={p.mark} fontSize={9} fontWeight="bold" textAnchor="middle">{label}</SvgText>
        {shine ? <Shine at={shine} id={`mo-${kind}-shine`} kind={kind} /> : null}
      </Svg>
    </View>
  );
}
