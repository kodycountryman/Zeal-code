// The Training Score dial: a 0 to 1000 arc with a soft glow that sweeps and counts up when it appears.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { duration } from '@/theme/motion';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE, text } from '@/theme/type';

const SIZE = 260;
const STROKE = 16;
const R = SIZE / 2 - STROKE * 1.5;
const C = SIZE / 2;
/** The arc runs 270 degrees, open at the bottom. */
const LENGTH = 2 * Math.PI * R * 0.75;
const at = (deg: number) => `${C + R * Math.cos((deg * Math.PI) / 180)} ${C + R * Math.sin((deg * Math.PI) / 180)}`;
const ARC = `M ${at(135)} A ${R} ${R} 0 1 1 ${at(45)}`;
/** Wider, fainter strokes under the arc read as a glow. */
const GLOW = [{ extra: 20, alpha: 0.06 }, { extra: 12, alpha: 0.1 }, { extra: 5, alpha: 0.18 }];

export default function ScoreDial({ score, tier }: { score: number; tier: string }) {
  const { colors, accent } = useZealTheme();
  const [shown, setShown] = useState(0);
  const deep = colors.score ?? accent;

  useEffect(() => {
    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      start = start || now;
      const t = Math.min(1, (now - start) / duration.countUp);
      setShown(score * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score]);

  const filled = LENGTH * Math.max(0, Math.min(1, shown / 1000));

  return (
    <View style={styles.dial} accessible accessibilityLabel={`Training score ${score} of 1000, ${tier}`}>
      <Svg width={SIZE} height={SIZE}>
        <Defs>
          <LinearGradient id="score-arc" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={deep} />
            <Stop offset="1" stopColor={accent} />
          </LinearGradient>
        </Defs>
        <Path d={ARC} fill="none" stroke={colors.border} strokeWidth={STROKE} strokeLinecap="round" />
        {filled > 0 ? GLOW.map((g) => (
          <Path key={g.extra} d={ARC} fill="none" stroke={withAlpha(accent, g.alpha)} strokeWidth={STROKE + g.extra} strokeLinecap="round" strokeDasharray={`${filled} ${LENGTH * 2}`} />
        )) : null}
        {filled > 0 ? <Path d={ARC} fill="none" stroke="url(#score-arc)" strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={`${filled} ${LENGTH * 2}`} /> : null}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={[styles.score, { color: colors.text }]}>{Math.round(shown)}</Text>
        <Text style={[styles.tier, { color: accent }]}>{tier}</Text>
        <Text style={[text.footnote, { color: colors.textSecondary }]}>of 1000</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dial: { width: SIZE, height: SIZE, alignSelf: 'center' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: space[1] },
  score: { fontSize: TYPE_SIZE.giant, fontFamily: 'Outfit_800ExtraBold', fontVariant: ['tabular-nums'], letterSpacing: -2 },
  tier: { ...text.headline, ...FONT.semibold },
});
