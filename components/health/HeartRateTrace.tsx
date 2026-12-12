// Every heart rate reading of a session over time. Drag across it to read any moment.
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Line, Circle } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import { useZealTheme } from '@/context/AppContext';
import type { HeartSample } from '@/services/healthMerge';
import TimeAxis, { clockTime } from '@/components/health/TimeAxis';
import { useScrub } from '@/components/health/useScrub';
import { GRAPH_POINTS, mean, slices } from '@/services/graphPoints';
import { SEMANTIC } from '@/theme/color';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

const HEIGHT = 180;
const EDGE = 10;
const SIDE = 6;
/** A hole in the readings longer than this breaks the line. */
const GAP_MS = 120_000;
export default function HeartRateTrace({ samples, start, end, average, max }: {
  samples: HeartSample[];
  start: number;
  end: number;
  average: number;
  max: number;
}) {
  const { colors } = useZealTheme();
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<HeartSample | null>(null);

  const duration = Math.max(1, end - start);
  const low = Math.floor(Math.min(...samples.map((s) => s.bpm)) / 10) * 10;
  const high = Math.max(low + 20, Math.ceil(max / 10) * 10);
  const x = (t: number) => SIDE + ((t - start) / duration) * (width - SIDE * 2);
  const y = (bpm: number) => EDGE + (1 - (bpm - low) / (high - low)) * (HEIGHT - EDGE * 2);

  const stretches: HeartSample[][] = [];
  samples.forEach((s, i) => {
    if (i === 0 || s.t - samples[i - 1].t > GAP_MS) stretches.push([]);
    stretches[stretches.length - 1].push(s);
  });
  const drawn = stretches.map((stretch) => slices(stretch, (s) => s.t - start, duration / GRAPH_POINTS).map((group) => ({
    t: mean(group.map((s) => s.t)),
    bpm: mean(group.map((s) => s.bpm)),
  })));
  const paths = width > 0 ? drawn.map((points) => {
    const line = points.map((p, i) => `${i ? 'L' : 'M'} ${x(p.t).toFixed(1)} ${y(p.bpm).toFixed(1)}`).join(' ');
    return { line, area: `${line} L ${x(points[points.length - 1].t)} ${HEIGHT} L ${x(points[0].t)} ${HEIGHT} Z` };
  }) : [];

  const move = (touchX: number) => {
    const at = start + Math.min(1, Math.max(0, (touchX - SIDE) / Math.max(1, width - SIDE * 2))) * duration;
    setCursor(drawn.flat().reduce((best, s) => (Math.abs(s.t - at) < Math.abs(best.t - at) ? s : best)));
  };
  const drag = useScrub(move, () => setCursor(null));

  return (
    <View>
      <View style={styles.figures}>
        {[{ label: 'Average', value: average }, { label: 'Max', value: max }].map((f) => (
          <View key={f.label} style={styles.figure}>
            <Text style={[text.headline, { color: colors.text }]}>{f.value}</Text>
            <Text style={[text.caption, { color: colors.textMuted }]}>{f.label}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.readout, { color: cursor ? colors.text : colors.textMuted }]}>
        {cursor ? `${Math.round(cursor.bpm)} bpm at ${clockTime(cursor.t - start)}` : 'Slide to read any moment'}
      </Text>
      <GestureDetector gesture={drag}>
        <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} collapsable={false}>
          {width > 0 ? (
            <Svg width={width} height={HEIGHT}>
              <Defs>
                <LinearGradient id="heartFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={SEMANTIC.danger} stopOpacity={0.4} />
                  <Stop offset="1" stopColor={SEMANTIC.danger} stopOpacity={0.02} />
                </LinearGradient>
              </Defs>
              {paths.map((p, i) => <Path key={`a${i}`} d={p.area} fill="url(#heartFill)" />)}
              <Line x1={SIDE} x2={width - SIDE} y1={y(average)} y2={y(average)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 4" />
              {paths.map((p, i) => (
                <Path key={`l${i}`} d={p.line} stroke={SEMANTIC.danger} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              {cursor ? (
                <>
                  <Line x1={x(cursor.t)} x2={x(cursor.t)} y1={0} y2={HEIGHT} stroke={colors.textSecondary} strokeWidth={1} />
                  <Circle cx={x(cursor.t)} cy={y(cursor.bpm)} r={5} fill={colors.text} />
                </>
              ) : null}
            </Svg>
          ) : null}
          <Text style={[styles.bound, styles.top, { color: colors.textMuted }]}>{high}</Text>
          <Text style={[styles.bound, styles.bottom, { color: colors.textMuted }]}>{low}</Text>
        </View>
      </GestureDetector>
      <TimeAxis duration={duration} />
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', marginBottom: space[2] },
  figure: { flex: 1, alignItems: 'center' },
  chart: { height: HEIGHT },
  bound: { ...text.caption, position: 'absolute', left: SIDE },
  top: { top: 0 },
  bottom: { bottom: 0 },
  readout: { ...text.footnote, textAlign: 'center', marginBottom: space[1] },
});
