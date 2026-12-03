import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Ellipse, Rect, Circle, Path } from 'react-native-svg';
import { FONT, TYPE_SIZE } from '@/theme/type';

/**
 * A simple front and back body diagram with the worked muscles highlighted.
 * Primary muscles are solid accent, secondary are a lighter tint, everything else is a quiet silhouette.
 */

type Shape =
  | { t: 'e'; cx: number; cy: number; rx: number; ry: number }
  | { t: 'r'; x: number; y: number; w: number; h: number; r: number }
  | { t: 'p'; d: string };

const E = (cx: number, cy: number, rx: number, ry: number): Shape => ({ t: 'e', cx, cy, rx, ry });
const mirror = (cx: number, cy: number, rx: number, ry: number): Shape[] => [E(cx, cy, rx, ry), E(100 - cx, cy, rx, ry)];

/** Region id → shapes, per view. */
const FRONT: Record<string, Shape[]> = {
  neck: [{ t: 'r', x: 45, y: 21, w: 10, h: 8, r: 3 }],
  chest: mirror(41, 50, 10, 7),
  front_delt: mirror(28, 41, 6, 7),
  side_delt: mirror(22.5, 45, 3.5, 6),
  biceps: mirror(22, 58, 4, 9),
  forearms: mirror(18.5, 88, 3.6, 12),
  core: [{ t: 'r', x: 42, y: 62, w: 16, h: 36, r: 6 }],
  obliques: mirror(36, 82, 4, 13),
  hip_flexors: mirror(42, 106, 4.5, 4),
  abductors: mirror(33, 117, 3.5, 9),
  adductors: mirror(46.5, 129, 3, 16),
  quads: mirror(39.5, 128, 7, 19),
  calves: mirror(40, 173, 5, 15),
};

const BACK: Record<string, Shape[]> = {
  neck: [{ t: 'r', x: 45, y: 21, w: 10, h: 8, r: 3 }],
  traps: [{ t: 'p', d: 'M50 27 L35 37 L43 49 L50 53 L57 49 L65 37 Z' }],
  rear_delt: mirror(28, 41, 6, 7),
  side_delt: mirror(22.5, 45, 3.5, 6),
  upper_back: [E(50, 60, 11, 8)],
  rhomboids: [E(50, 60, 11, 8)],
  lats: mirror(38, 76, 6.5, 14),
  lower_back: [E(50, 93, 8, 7)],
  triceps: mirror(22, 58, 4, 9),
  forearms: mirror(18.5, 88, 3.6, 12),
  glutes: mirror(42, 111, 9, 9),
  hamstrings: mirror(39.5, 136, 7, 17),
  calves: mirror(40, 172, 5.5, 14),
};

/** Muscle enum → region ids (the same region can appear in both views). */
const REGION: Record<string, string> = {
  upper_chest: 'chest',
  lower_chest: 'chest',
  transverse_abdominis: 'core',
  pelvic_floor: 'core',
};
const region = (m: string) => REGION[m] ?? m;

function renderShape(s: Shape, key: string, fill: string, opacity = 1) {
  if (s.t === 'e') return <Ellipse key={key} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={fill} opacity={opacity} />;
  if (s.t === 'r') return <Rect key={key} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill={fill} opacity={opacity} />;
  return <Path key={key} d={s.d} fill={fill} opacity={opacity} />;
}

function Body({
  shapes,
  primary,
  secondary,
  accent,
  base,
  idle,
  width,
}: {
  shapes: Record<string, Shape[]>;
  primary: Set<string>;
  secondary: Set<string>;
  accent: string;
  base: string;
  idle: string;
  width: number;
}) {
  const height = width * 2;
  return (
    <Svg width={width} height={height} viewBox="0 0 100 200">
      {/* silhouette */}
      <Circle cx={50} cy={13} r={9} fill={base} />
      <Rect x={45} y={20} width={10} height={9} rx={3} fill={base} />
      <Rect x={29} y={28} width={42} height={78} rx={15} fill={base} />
      <Rect x={15} y={32} width={14} height={40} rx={7} fill={base} />
      <Rect x={71} y={32} width={14} height={40} rx={7} fill={base} />
      <Rect x={11} y={70} width={13} height={42} rx={6} fill={base} />
      <Rect x={76} y={70} width={13} height={42} rx={6} fill={base} />
      <Rect x={30} y={102} width={19} height={52} rx={9} fill={base} />
      <Rect x={51} y={102} width={19} height={52} rx={9} fill={base} />
      <Rect x={32} y={150} width={15} height={48} rx={7} fill={base} />
      <Rect x={53} y={150} width={15} height={48} rx={7} fill={base} />

      {/* quiet anatomy for muscles that aren't worked */}
      {Object.entries(shapes).map(([id, list]) =>
        primary.has(id) || secondary.has(id) ? null : list.map((s, i) => renderShape(s, `${id}-i${i}`, idle)),
      )}
      {/* secondary, then primary on top */}
      {Object.entries(shapes).map(([id, list]) =>
        secondary.has(id) && !primary.has(id) ? list.map((s, i) => renderShape(s, `${id}-s${i}`, accent, 0.45)) : null,
      )}
      {Object.entries(shapes).map(([id, list]) =>
        primary.has(id) ? list.map((s, i) => renderShape(s, `${id}-p${i}`, accent)) : null,
      )}
    </Svg>
  );
}

interface Props {
  primary: string[];
  secondary: string[];
  accent: string;
  /** Silhouette color. */
  base: string;
  /** Color of un-worked muscle outlines (slightly lighter or darker than base). */
  idle: string;
  labelColor: string;
  /** Width of each of the two figures. */
  figureWidth?: number;
}

export default function MuscleMap({ primary, secondary, accent, base, idle, labelColor, figureWidth = 96 }: Props) {
  const p = new Set(primary.map(region));
  const s = new Set(secondary.map(region));
  return (
    <View style={styles.row}>
      <View style={styles.fig}>
        <Body shapes={FRONT} primary={p} secondary={s} accent={accent} base={base} idle={idle} width={figureWidth} />
        <Text style={[styles.label, { color: labelColor }]}>Front</Text>
      </View>
      <View style={styles.fig}>
        <Body shapes={BACK} primary={p} secondary={s} accent={accent} base={base} idle={idle} width={figureWidth} />
        <Text style={[styles.label, { color: labelColor }]}>Back</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  fig: { alignItems: 'center', gap: 6 },
  label: { fontSize: TYPE_SIZE.caption, ...FONT.medium },
});
