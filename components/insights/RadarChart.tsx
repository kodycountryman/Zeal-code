import React from 'react';
import Svg, { Polygon, Line, Circle as SvgCircle, Defs, LinearGradient, Stop } from 'react-native-svg';
import type { RadarCategory, RadarPercentileResult, RadarScoreSource } from '@/constants/strengthStandards';

// ─── Radar Chart (SVG) ─────────────────────────────────────

export const RADAR_SIZE = 280;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 105;
const RADAR_AXES: RadarCategory[] = ['upper_push', 'upper_pull', 'lower_body', 'core', 'conditioning', 'cardio'];
export const RADAR_CATEGORY_COLORS: Record<RadarCategory, string> = {
  upper_push: '#ef4444',
  upper_pull: '#8b5cf6',
  lower_body: '#22c55e',
  core: '#3b82f6',
  conditioning: '#f59e0b',
  cardio: '#06b6d4',
};
export const RADAR_SOURCE_LABELS: Record<RadarScoreSource, string> = {
  benchmark: 'Benchmark',
  volume_estimate: 'Volume estimate',
  core_volume: 'Core volume',
  training_mix: 'Training mix',
  recent_runs: 'Recent runs',
  missing: 'Needs data',
};
export const RADAR_SOURCE_COPY: Record<RadarScoreSource, string> = {
  benchmark: 'Compared against bodyweight-normalized compound lift standards.',
  volume_estimate: 'Estimated from recent logged sets because no benchmark lift is available.',
  core_volume: 'Estimated from core exercise volume over the last 4 weeks.',
  training_mix: 'Estimated from conditioning sessions and metcon-style exercises.',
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
  core: 'Log planks, weighted core work, carries, and anti-rotation moves.',
  conditioning: 'Log HIIT, CrossFit, Hyrox, sled, rower, or interval sessions.',
  cardio: 'Log outdoor or treadmill runs; consistent weekly mileage improves this axis.',
};

function polarToCartesian(angleDeg: number, radius: number): { x: number; y: number } {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: RADAR_CENTER + radius * Math.cos(angleRad), y: RADAR_CENTER + radius * Math.sin(angleRad) };
}

export function RadarChart({ data, colors: themeColors, size = 260 }: { data: RadarPercentileResult[]; colors: any; size?: number }) {
  const gridLevels = [0.25, 0.5, 0.75, 1.0];
  const angleStep = 360 / RADAR_AXES.length;

  const axisPoints = data.map((d, i) => {
    const angle = i * angleStep;
    const val = d.percentile !== null ? d.percentile / 100 : 0;
    return {
      ...d,
      angle,
      value: val,
      outer: polarToCartesian(angle, RADAR_RADIUS),
      data: polarToCartesian(angle, RADAR_RADIUS * Math.max(val, 0.02)),
    };
  });

  const segments = axisPoints.flatMap((point, index) => {
    const next = axisPoints[(index + 1) % axisPoints.length];
    if (point.percentile === null || next.percentile === null) return [];
    return [{ point, next, index }];
  });

  const glowPasses = [
    { strokeWidth: 26, opacity: 0.07 },
    { strokeWidth: 16, opacity: 0.13 },
    { strokeWidth: 8,  opacity: 0.22 },
    { strokeWidth: 4,  opacity: 0.32 },
  ];

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${RADAR_SIZE} ${RADAR_SIZE}`}>
      <Defs>
        {/* Edge stroke gradients: point A → point B */}
        {segments.map(({ point, next, index }) => (
          <LinearGradient
            key={`grad-${index}`}
            id={`grad-${index}`}
            x1={point.data.x}
            y1={point.data.y}
            x2={next.data.x}
            y2={next.data.y}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%"   stopColor={RADAR_CATEGORY_COLORS[point.category]} stopOpacity="1" />
            <Stop offset="100%" stopColor={RADAR_CATEGORY_COLORS[next.category]}  stopOpacity="1" />
          </LinearGradient>
        ))}
      </Defs>

      {/* Grid */}
      {gridLevels.map((level) => {
        const pts = Array.from({ length: RADAR_AXES.length }, (_, i) => {
          const p = polarToCartesian(i * angleStep, RADAR_RADIUS * level);
          return `${p.x},${p.y}`;
        }).join(' ');
        return <Polygon key={`grid-${level}`} points={pts} fill="none" stroke={themeColors.border} strokeWidth={0.8} opacity={0.5} />;
      })}

      {/* Axis lines */}
      {axisPoints.map((p) => (
        <Line key={`axis-${p.category}`} x1={RADAR_CENTER} y1={RADAR_CENTER} x2={p.outer.x} y2={p.outer.y} stroke={themeColors.border} strokeWidth={0.6} opacity={0.4} />
      ))}

      {/* Fill triangles — same A→B gradient as stroke so each wedge transitions hue correctly */}
      {segments.map(({ point, next, index }) => (
        <Polygon
          key={`fill-${index}`}
          points={`${RADAR_CENTER},${RADAR_CENTER} ${point.data.x},${point.data.y} ${next.data.x},${next.data.y}`}
          fill={`url(#grad-${index})`}
          fillOpacity={0.28}
        />
      ))}

      {/* Glow passes — wide→narrow, soft→intense, radiate inward from boundary */}
      {glowPasses.map(({ strokeWidth, opacity }, pass) =>
        segments.map(({ point, next, index }) => (
          <Line
            key={`glow-${pass}-${index}`}
            x1={point.data.x}
            y1={point.data.y}
            x2={next.data.x}
            y2={next.data.y}
            stroke={`url(#grad-${index})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={opacity}
          />
        ))
      )}

      {/* Crisp outer stroke */}
      {segments.map(({ point, next, index }) => (
        <Line
          key={`stroke-${index}`}
          x1={point.data.x}
          y1={point.data.y}
          x2={next.data.x}
          y2={next.data.y}
          stroke={`url(#grad-${index})`}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      ))}

      {/* Dot glow rings */}
      {axisPoints.filter((p) => p.percentile !== null).map((p) => (
        <SvgCircle
          key={`glow-${p.category}`}
          cx={p.data.x}
          cy={p.data.y}
          r={9}
          fill={RADAR_CATEGORY_COLORS[p.category]}
          fillOpacity={0.18}
        />
      ))}

      {/* Dots */}
      {axisPoints.map((p) => p.percentile !== null ? (
        <SvgCircle key={`dot-${p.category}`} cx={p.data.x} cy={p.data.y} r={3.8} fill={RADAR_CATEGORY_COLORS[p.category]} />
      ) : (
        <SvgCircle
          key={`dot-${p.category}`}
          cx={polarToCartesian(p.angle, RADAR_RADIUS * 0.2).x}
          cy={polarToCartesian(p.angle, RADAR_RADIUS * 0.2).y}
          r={2.5}
          fill="none"
          stroke={themeColors.textMuted}
          strokeWidth={1}
          opacity={0.35}
        />
      ))}
    </Svg>
  );
}

