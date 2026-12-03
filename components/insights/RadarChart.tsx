import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { G, Path, Line, Polygon, Circle as SvgCircle } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';
import { text } from '@/theme/type';
import type { RadarCategory, RadarPercentileResult, RadarScoreSource } from '@/constants/strengthStandards';
import { RADAR_AREA_COLORS } from '@/theme/color';

// Fitness profile: a straight-edged hexagon through the six scores, its colour flowing from one area to the next.

const RADAR_AXES: RadarCategory[] = ['upper_push', 'upper_pull', 'lower_body', 'core', 'conditioning', 'cardio'];
export const RADAR_CATEGORY_COLORS: Record<RadarCategory, string> = {
  upper_push: RADAR_AREA_COLORS.upper_push,
  upper_pull: RADAR_AREA_COLORS.upper_pull,
  lower_body: RADAR_AREA_COLORS.lower_body,
  core: RADAR_AREA_COLORS.core,
  conditioning: RADAR_AREA_COLORS.conditioning,
  cardio: RADAR_AREA_COLORS.cardio,
};
export const RADAR_SOURCE_LABELS: Record<RadarScoreSource, string> = {
  benchmark: 'Benchmark',
  volume_estimate: 'Volume estimate',
  core_volume: 'Core volume',
  training_mix: 'Hard minutes',
  recent_runs: 'Recent runs',
  missing: 'Needs data',
};
export const RADAR_SOURCE_COPY: Record<RadarScoreSource, string> = {
  benchmark: 'Compared against bodyweight-normalized compound lift standards.',
  volume_estimate: 'Estimated from recent logged sets because no benchmark lift is available.',
  core_volume: 'Estimated from core exercise volume over the last 4 weeks.',
  training_mix: 'Hard minutes a week over the last 4 weeks: HIIT, CrossFit, Hyrox, hard runs and anything at a high heart rate.',
  recent_runs: 'Built from recent runs: volume, frequency, and pace.',
  missing: 'Not enough logged data yet.',
};
export const RADAR_MISSING_PROMPTS: Record<RadarCategory, string> = {
  upper_push: 'Log bench or press',
  upper_pull: 'Log rows or pull-ups',
  lower_body: 'Log squats or deadlifts',
  core: 'Log core work',
  conditioning: 'Log conditioning',
  cardio: 'Log runs',
};
export const RADAR_IMPROVE_COPY: Record<RadarCategory, string> = {
  upper_push: 'Log bench press or overhead press for the cleanest score.',
  upper_pull: 'Log rows or pull-ups; weighted pull-ups improve precision.',
  lower_body: 'Log squats or deadlifts for the best lower-body benchmark.',
  core: 'Log planks, weighted core work and anti-rotation moves.',
  conditioning: 'Add HIIT, CrossFit, Hyrox, interval or tempo runs. About 75 hard minutes a week scores around 60.',
  cardio: 'Log outdoor or treadmill runs; consistent weekly mileage improves this axis.',
};

/** Short enough to sit beside the chart. */
export const RADAR_POINT_TITLES: Record<RadarCategory, string> = {
  upper_push: 'Upper Push',
  upper_pull: 'Upper Pull',
  lower_body: 'Lower Body',
  core: 'Core',
  conditioning: 'Conditioning',
  cardio: 'Cardio',
};

const HEIGHT = 288;
const RADIUS = 96;
const LABEL_WIDTH = 108;
/** Where an area with no data sits, as a share of the radius. */
const EMPTY_VALUE = 0.14;
/** Slices along each edge. Enough that the colour reads as continuous. */
const SLICES = 30;

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
function mix(from: string, to: string, share: number): string {
  const part = (i: number) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * share).toString(16).padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}

export function RadarChart({
  data,
  selected = null,
  onSelect,
}: {
  data: RadarPercentileResult[];
  selected?: RadarCategory | null;
  onSelect?: (category: RadarCategory) => void;
}) {
  const { colors } = useZealTheme();
  const [width, setWidth] = useState(0);
  const cx = width / 2;
  const cy = HEIGHT / 2;
  const step = (Math.PI * 2) / RADAR_AXES.length;
  const at = (angle: number, radius: number) => ({
    x: cx + radius * Math.sin(angle),
    y: cy - radius * Math.cos(angle),
  });

  const areas = RADAR_AXES.map((category, i) => {
    const result = data.find((d) => d.category === category);
    const scored = result != null && result.percentile !== null;
    const value = scored ? Math.max(result.percentile! / 100, EMPTY_VALUE) : EMPTY_VALUE;
    return { category, scored, value, angle: i * step, color: scored ? RADAR_CATEGORY_COLORS[category] : null };
  });

  // The outline: straight edges from one score to the next, cut into slices so the colour can blend.
  const outline = areas.flatMap((area, i) => {
    const next = areas[(i + 1) % areas.length];
    const from = at(area.angle, RADIUS * area.value);
    const to = at(next.angle, RADIUS * next.value);
    return Array.from({ length: SLICES }, (_, k) => {
      const t = k / SLICES;
      return {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        color: mix(RADAR_CATEGORY_COLORS[area.category], RADAR_CATEGORY_COLORS[next.category], t),
      };
    });
  });
  const wrap = (i: number) => outline[i % outline.length];

  return (
    <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {[0.25, 0.5, 0.75, 1].map((level) => (
            <Polygon
              key={level}
              points={areas.map((a) => { const p = at(a.angle, RADIUS * level); return `${p.x},${p.y}`; }).join(' ')}
              fill="none"
              stroke={colors.border}
              strokeWidth={0.8}
              opacity={0.6}
            />
          ))}
          {areas.map((a) => {
            const end = at(a.angle, RADIUS);
            return <Line key={a.category} x1={cx} y1={cy} x2={end.x} y2={end.y} stroke={colors.border} strokeWidth={0.6} opacity={0.5} />;
          })}

          {/* Fill: solid slices that overlap, faded as one layer so no seams show. */}
          <G opacity={0.34}>
            {outline.map((p, i) => (
              <Path key={i} d={`M ${cx} ${cy} L ${p.x} ${p.y} L ${wrap(i + 1).x} ${wrap(i + 1).y} L ${wrap(i + 2).x} ${wrap(i + 2).y} Z`} fill={p.color} />
            ))}
          </G>
          <G opacity={0.22}>
            {outline.map((p, i) => (
              <Line key={i} x1={p.x} y1={p.y} x2={wrap(i + 1).x} y2={wrap(i + 1).y} stroke={p.color} strokeWidth={11} strokeLinecap="round" />
            ))}
          </G>
          {outline.map((p, i) => (
            <Line key={i} x1={p.x} y1={p.y} x2={wrap(i + 1).x} y2={wrap(i + 1).y} stroke={p.color} strokeWidth={3} strokeLinecap="round" />
          ))}

          {areas.map((a) => {
            const p = at(a.angle, RADIUS * a.value);
            const color = a.color ?? colors.textMuted;
            const on = selected === a.category;
            return (
              <G key={a.category}>
                {on ? <SvgCircle cx={p.x} cy={p.y} r={13} fill={color} fillOpacity={0.3} /> : null}
                <SvgCircle cx={p.x} cy={p.y} r={on ? 6.5 : 4} fill={color} stroke={on ? colors.text : undefined} strokeWidth={on ? 2 : 0} />
              </G>
            );
          })}
        </Svg>
      ) : null}

      {/* Each point's name, outside its own end of the chart. */}
      {width > 0
        ? areas.map((a) => {
            const p = at(a.angle, RADIUS + 10);
            const side = Math.sin(a.angle);
            const middle = Math.abs(side) < 0.1;
            // Side names take the room between their point and the card edge, so they never sit on the chart.
            const room = middle ? LABEL_WIDTH : Math.min(LABEL_WIDTH, side > 0 ? width - p.x : p.x);
            const left = middle ? p.x - room / 2 : side > 0 ? p.x : p.x - room;
            const top = middle ? (a.angle === 0 ? p.y - 20 : p.y - 4) : p.y - 12;
            return (
              <Pressable
                key={a.category}
                onPress={onSelect ? () => onSelect(a.category) : undefined}
                hitSlop={14}
                testID={`radar-title-${a.category}`}
                accessibilityRole="button"
                style={[styles.label, { left, width: room, top }]}
              >
                <Text
                  style={[
                    styles.labelText,
                    { color: a.color ?? colors.textMuted, textAlign: middle ? 'center' : side > 0 ? 'left' : 'right' },
                    selected === a.category && styles.labelOn,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {RADAR_POINT_TITLES[a.category]}
                </Text>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: HEIGHT, alignSelf: 'stretch' },
  label: { position: 'absolute' },
  labelText: { ...text.footnote, fontWeight: '600' },
  // Underline, not a heavier weight: the selected name must not get wider.
  labelOn: { textDecorationLine: 'underline' },
});
