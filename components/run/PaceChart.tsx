// Pace along the run as a heat line: up is faster, colour follows speed, fastest and slowest marked.
// Drag across it to read the pace at any point.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Line, Circle } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint, RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace } from '@/services/runTrackingService';
import { paceSeries } from '@/services/runPaceSeries';
import { SEMANTIC } from '@/theme/color';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

interface Props {
  route: RoutePoint[];
  units: RunUnits;
  /** The run's saved distance; the route's own length can differ a little. */
  distanceMeters: number;
  /** Average pace reference line (sec/meter). */
  averagePaceSecondsPerMeter?: number | null;
  height?: number;
}

/** Room above and below the line for the fastest and slowest labels. */
const EDGE = 22;
const SIDE = 6;

export default function PaceChart({ route, units, distanceMeters, averagePaceSecondsPerMeter, height = 180 }: Props) {
  const { colors } = useZealTheme();
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const series = useMemo(() => paceSeries(route), [route]);

  const unitMeters = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
  const unit = units === 'metric' ? 'km' : 'mi';
  const paceText = (secondsPerMeter: number) => `${formatPace(secondsPerMeter * unitMeters)}/${unit}`;

  const shape = useMemo(() => {
    if (!series || width <= 0) return null;
    const { points, fastest, slowest } = series;
    // A window at least 8% of the pace wide keeps a very even run from looking like wild swings.
    const middle = (points[fastest].pace + points[slowest].pace) / 2;
    const half = Math.max(points[slowest].pace - points[fastest].pace, middle * 0.08) / 2;
    const top = middle - half;
    const x = (i: number) => SIDE + (i / (points.length - 1)) * (width - SIDE * 2);
    const y = (pace: number) => EDGE + ((pace - top) / (half * 2)) * (height - EDGE * 2);
    const xy = points.map((p, i) => ({ x: x(i), y: y(p.pace) }));
    // Curves through the midpoints, so the line has no corners.
    let line = `M ${xy[0].x} ${xy[0].y}`;
    for (let i = 1; i < xy.length - 1; i++) {
      line += ` Q ${xy[i].x} ${xy[i].y} ${(xy[i].x + xy[i + 1].x) / 2} ${(xy[i].y + xy[i + 1].y) / 2}`;
    }
    const end = xy[xy.length - 1];
    line += ` L ${end.x} ${end.y}`;
    return { xy, line, area: `${line} L ${end.x} ${height} L ${xy[0].x} ${height} Z`, y };
  }, [series, width, height]);

  if (!series) {
    return (
      <View style={[styles.empty, { height }]}>
        <Text style={[text.footnote, { color: colors.textMuted }]}>Pace data unavailable</Text>
      </View>
    );
  }

  const { points, fastest, slowest, totalMeters } = series;
  const scale = distanceMeters > 0 ? distanceMeters / totalMeters : 1;
  const move = (touchX: number) => {
    const share = Math.min(1, Math.max(0, (touchX - SIDE) / Math.max(1, width - SIDE * 2)));
    setCursor(Math.round(share * (points.length - 1)));
  };
  const clear = () => setCursor(null);
  const drag = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart((e) => move(e.x))
    .onUpdate((e) => move(e.x))
    .onFinalize(clear);

  const average = averagePaceSecondsPerMeter ?? null;
  const averageY = shape && average ? shape.y(average) : null;

  // Fastest sits at the top edge, slowest at the bottom edge; each label stays inside the chart.
  const marker = (i: number, color: string, above: boolean) => {
    if (!shape) return null;
    const left = Math.min(Math.max(0, shape.xy[i].x - 52), Math.max(0, width - 104));
    return (
      <Text style={[styles.marker, { left, color, top: above ? shape.xy[i].y - EDGE + 2 : shape.xy[i].y + 6 }]}>
        {paceText(points[i].pace)}
      </Text>
    );
  };

  return (
    <View>
      <GestureDetector gesture={drag}>
        <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} collapsable={false}>
          {shape ? (
            <Svg width={width} height={height}>
              <Defs>
                <LinearGradient id="paceLine" x1="0" y1={EDGE} x2="0" y2={height - EDGE} gradientUnits="userSpaceOnUse">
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
              <Path d={shape.area} fill="url(#paceFill)" />
              {averageY !== null && averageY > EDGE && averageY < height - EDGE ? (
                <Line x1={SIDE} x2={width - SIDE} y1={averageY} y2={averageY} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 4" />
              ) : null}
              <Path d={shape.line} stroke="url(#paceLine)" strokeWidth={3.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              <Circle cx={shape.xy[fastest].x} cy={shape.xy[fastest].y} r={4.5} fill={SEMANTIC.success} />
              <Circle cx={shape.xy[slowest].x} cy={shape.xy[slowest].y} r={4.5} fill={SEMANTIC.danger} />
              {cursor !== null ? (
                <>
                  <Line x1={shape.xy[cursor].x} x2={shape.xy[cursor].x} y1={0} y2={height} stroke={colors.textSecondary} strokeWidth={1} />
                  <Circle cx={shape.xy[cursor].x} cy={shape.xy[cursor].y} r={5} fill={colors.text} />
                </>
              ) : null}
            </Svg>
          ) : null}
          {marker(fastest, SEMANTIC.success, true)}
          {marker(slowest, SEMANTIC.danger, false)}
        </View>
      </GestureDetector>
      <View style={styles.axis}>
        {cursor !== null ? (
          <Text style={[text.footnote, { color: colors.text }]}>
            {`${paceText(points[cursor].pace)} at ${((points[cursor].meters * scale) / unitMeters).toFixed(2)} ${unit}`}
          </Text>
        ) : (
          <>
            <Text style={[text.caption, { color: colors.textMuted }]}>Start</Text>
            {average ? <Text style={[text.caption, { color: colors.textSecondary }]}>{`Average ${paceText(average)}`}</Text> : null}
            <Text style={[text.caption, { color: colors.textMuted }]}>{`${((totalMeters * scale) / unitMeters).toFixed(2)} ${unit}`}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
  marker: { ...text.caption, fontWeight: '700', position: 'absolute', width: 104, textAlign: 'center' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[1], minHeight: space[5] },
});
