// Pace over the run's time as a heat line: up is faster, colour follows speed, fastest marked.
// Walk breaks show as drops. Drag across it to read the pace at any moment.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Line, Circle, Rect } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint, RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace } from '@/services/runTrackingService';
import { paceOverTime, type PacePoint } from '@/services/runPaceSeries';
import TimeAxis, { clockTime } from '@/components/health/TimeAxis';
import { useScrub } from '@/components/health/useScrub';
import { GRAPH_POINTS, mean, slices } from '@/services/graphPoints';
import { SEMANTIC } from '@/theme/color';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

interface Props {
  route: RoutePoint[];
  units: RunUnits;
  /** The run's clock times (ISO). */
  startTime: string;
  endTime: string;
  /** The run's saved distance; the route's own length can differ a little. */
  distanceMeters: number;
  /** Average pace reference line (sec/meter). */
  averagePaceSecondsPerMeter?: number | null;
  height?: number;
}

/** Room above the line for the fastest label. */
const EDGE = 22;
/** The slowest pace sits just off the bottom, so every change in speed reads big. */
const FLOOR_GAP = 6;
const SIDE = 6;

export default function PaceChart({ route, units, startTime, endTime, distanceMeters, averagePaceSecondsPerMeter, height = 180 }: Props) {
  const { colors } = useZealTheme();
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<PacePoint | null>(null);
  const series = useMemo(() => {
    const raw = paceOverTime(route, Date.parse(startTime), Date.parse(endTime));
    if (!raw) return null;
    const stretches = raw.stretches.map((points) => slices(points, (p) => p.at, raw.duration / GRAPH_POINTS).map((group) => ({
      at: mean(group.map((p) => p.at)),
      meters: group[group.length - 1].meters,
      pace: mean(group.map((p) => p.pace)),
    })));
    const all: PacePoint[] = stretches.flat();
    const fastest = all.reduce((best, p) => (p.pace < best.pace ? p : best), all[0]);
    const slowest = all.reduce((n, p) => Math.max(n, p.pace), 0);
    return { ...raw, stretches, fastest, slowest };
  }, [route, startTime, endTime]);

  const unitMeters = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
  const unit = units === 'metric' ? 'km' : 'mi';
  const paceText = (secondsPerMeter: number) => `${formatPace(secondsPerMeter * unitMeters)}/${unit}`;

  const shape = useMemo(() => {
    if (!series || width <= 0) return null;
    const { stretches, fastest, slowest, duration } = series;
    const x = (at: number) => SIDE + (at / duration) * (width - SIDE * 2);
    const range = Math.max(slowest - fastest.pace, fastest.pace * 0.02);
    const y = (pace: number) => EDGE + ((pace - fastest.pace) / range) * (height - EDGE - FLOOR_GAP);
    const paths = stretches.map((points) => {
      const line = points.map((p, i) => `${i ? 'L' : 'M'} ${x(p.at).toFixed(1)} ${y(p.pace).toFixed(1)}`).join(' ');
      return { line, area: `${line} L ${x(points[points.length - 1].at)} ${height} L ${x(points[0].at)} ${height} Z` };
    });
    // Stretches with no GPS points, shaded so a blank reads as missing data, not a standstill.
    const spans = stretches.filter((p) => p.length).map((p) => [p[0].at, p[p.length - 1].at] as const).sort((a, b) => a[0] - b[0]);
    const holes: { from: number; to: number }[] = [];
    let covered = 0;
    for (const [from, to] of spans) {
      if (from - covered > duration * 0.03) holes.push({ from: covered, to: from });
      covered = Math.max(covered, to);
    }
    if (duration - covered > duration * 0.03) holes.push({ from: covered, to: duration });
    return { x, y, paths, holes };
  }, [series, width, height]);

  const move = (touchX: number) => {
    if (!series) return;
    const at = Math.min(1, Math.max(0, (touchX - SIDE) / Math.max(1, width - SIDE * 2))) * series.duration;
    setCursor(series.stretches.flat().reduce((best, p) => (Math.abs(p.at - at) < Math.abs(best.at - at) ? p : best)));
  };
  const drag = useScrub(move, () => setCursor(null));

  if (!series) {
    return (
      <View style={[styles.empty, { height }]}>
        <Text style={[text.footnote, { color: colors.textMuted }]}>Pace data unavailable</Text>
      </View>
    );
  }

  const { fastest, duration, totalMeters } = series;
  const scale = distanceMeters > 0 ? distanceMeters / totalMeters : 1;

  const average = averagePaceSecondsPerMeter ?? null;
  const averageY = shape && average ? shape.y(average) : null;

  return (
    <View>
      <Text style={[styles.readout, { color: cursor ? colors.text : colors.textSecondary }]}>
        {cursor
          ? `${paceText(cursor.pace)} at ${clockTime(cursor.at)} · ${((cursor.meters * scale) / unitMeters).toFixed(2)} ${unit}`
          : average ? `Average ${paceText(average)} · slide to read` : 'Slide to read'}
      </Text>
      <GestureDetector gesture={drag}>
        <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} collapsable={false}>
          {shape ? (
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id="paceLine" x1="0" y1={EDGE} x2="0" y2={height - FLOOR_GAP} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={SEMANTIC.success} />
                  <Stop offset="0.5" stopColor={SEMANTIC.warning} />
                  <Stop offset="1" stopColor={SEMANTIC.danger} />
                </LinearGradient>
                <LinearGradient id="paceFill" x1="0" y1={EDGE} x2="0" y2={height} gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor={SEMANTIC.success} stopOpacity={0.35} />
                  <Stop offset="0.5" stopColor={SEMANTIC.warning} stopOpacity={0.16} />
                  <Stop offset="1" stopColor={SEMANTIC.danger} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {shape.holes.map((h, i) => (
                <Rect key={`h${i}`} x={shape.x(h.from)} y={EDGE} width={Math.max(0, shape.x(h.to) - shape.x(h.from))} height={height - EDGE - FLOOR_GAP} fill={colors.textMuted} fillOpacity={0.12} />
              ))}
              {shape.paths.map((p, i) => <Path key={`a${i}`} d={p.area} fill="url(#paceFill)" />)}
              {averageY !== null && averageY > EDGE && averageY < height - FLOOR_GAP ? (
                <Line x1={SIDE} x2={width - SIDE} y1={averageY} y2={averageY} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 4" />
              ) : null}
              {shape.paths.map((p, i) => (
                <Path key={`l${i}`} d={p.line} stroke="url(#paceLine)" strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              ))}
              <Circle cx={shape.x(fastest.at)} cy={shape.y(fastest.pace)} r={4} fill={SEMANTIC.success} />
              {cursor ? (
                <>
                  <Line x1={shape.x(cursor.at)} x2={shape.x(cursor.at)} y1={0} y2={height} stroke={colors.textSecondary} strokeWidth={1} />
                  <Circle cx={shape.x(cursor.at)} cy={shape.y(cursor.pace)} r={5} fill={colors.text} />
                </>
              ) : null}
            </Svg>
          ) : null}
          {shape ? (
            <Text style={[styles.marker, { color: SEMANTIC.success, left: Math.min(Math.max(0, shape.x(fastest.at) - 52), Math.max(0, width - 104)) }]}>
              {paceText(fastest.pace)}
            </Text>
          ) : null}
        </View>
      </GestureDetector>
      {shape && shape.holes.length > 0 ? (
        <Text style={[styles.gapNote, { color: colors.textMuted }]}>Shaded: no GPS recorded</Text>
      ) : null}
      <TimeAxis duration={duration} />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
  marker: { ...text.caption, fontWeight: '700', position: 'absolute', top: 0, width: 104, textAlign: 'center' },
  gapNote: { ...text.caption, textAlign: 'center' },
  readout: { ...text.footnote, textAlign: 'center', marginBottom: space[1] },
});
