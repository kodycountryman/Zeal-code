// The score over the last weeks, as a filled line. Drag across it to read any week.
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import Card from '@/components/ui/Card';
import { useZealTheme } from '@/context/AppContext';
import type { ScorePoint } from '@/services/trainingScore';
import { withAlpha } from '@/theme/color';
import { haptic } from '@/theme/motion';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

const H = 120;
const PAD = 8;

const dayLabel = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function ScoreTrend({ points }: { points: ScorePoint[] }) {
  const { colors, accent } = useZealTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  if (points.length < 2) return null;

  const last = points.length - 1;
  const index = picked ?? last;
  const low = Math.max(0, Math.min(...points.map((p) => p.score)) - 100);
  const high = Math.min(1000, Math.max(...points.map((p) => p.score)) + 50);
  const x = (i: number) => PAD + (i * (width - PAD * 2)) / last;
  const y = (v: number) => PAD + (H - PAD * 2) * (1 - (v - low) / Math.max(1, high - low));
  const line = points.map((p, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(p.score)}`).join(' ');
  const change = points[index].score - points[0].score;

  const pick = (px: number) => {
    const i = Math.max(0, Math.min(last, Math.round(((px - PAD) / Math.max(1, width - PAD * 2)) * last)));
    if (i !== index) haptic.select();
    setPicked(i);
  };

  return (
    <Card>
      <View style={styles.head}>
        <Text style={[text.headline, { color: colors.text }]}>{picked == null ? 'Your score' : `Week of ${dayLabel(points[index].date)}`}</Text>
        <Text style={[text.headline, { color: accent }]}>{points[index].score}</Text>
      </View>
      <Text style={[text.footnote, FONT.medium, { color: colors.textSecondary }]}>
        {change === 0 ? 'Level' : change > 0 ? `Up ${change}` : `Down ${-change}`} since {dayLabel(points[0].date)}
      </Text>
      <View
        style={styles.chart}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        onResponderRelease={() => setPicked(null)}
        onResponderTerminate={() => setPicked(null)}
        accessible
        accessibilityLabel={`Score over ${points.length} weeks, from ${points[0].score} to ${points[last].score}`}
      >
        {width > 0 ? (
          <Svg width={width} height={H} pointerEvents="none">
            <Defs>
              <LinearGradient id="score-area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={accent} stopOpacity={0.35} />
                <Stop offset="1" stopColor={accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${line} L ${x(last)} ${H} L ${x(0)} ${H} Z`} fill="url(#score-area)" />
            <Path d={line} fill="none" stroke={accent} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            {picked != null ? <Line x1={x(index)} x2={x(index)} y1={0} y2={H} stroke={withAlpha(accent, 0.4)} strokeWidth={1} /> : null}
            <Circle cx={x(index)} cy={y(points[index].score)} r={5} fill={accent} />
          </Svg>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space[1] },
  chart: { height: H, marginTop: space[3] },
});
