// SHARED UI: used by awards, run badges and the weekly mileage goal. Edit here to change it everywhere.
// Tokens live in theme/.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { circle } from '@/theme/shape';

interface Props {
  /** 0..1 */
  progress: number;
  size?: number;
  strokeWidth?: number;
  /** Full colour when done, softer while still filling. */
  done?: boolean;
  /** Set false to draw only the children (keeps the same footprint, e.g. an earned medal). Default true. */
  ring?: boolean;
  children?: React.ReactNode;
  /** Ring colour; the accent when not given. */
  color?: string;
}

export default function ProgressRing({ progress, size = 40, strokeWidth = 3, done, ring = true, children, color }: Props) {
  const { colors, accent } = useZealTheme();
  const tint = color ?? accent;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, progress));
  const mid = size / 2;
  return (
    <View style={circle(size)}>
      {ring ? <Svg width={size} height={size}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={colors.border} strokeWidth={strokeWidth} />
        {share > 0 ? (
          <Circle
            cx={mid} cy={mid} r={r} fill="none"
            stroke={done || share >= 1 || color ? tint : withAlpha(tint, 0.55)}
            strokeWidth={strokeWidth} strokeLinecap="round"
            strokeDasharray={`${c * share} ${c}`}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        ) : null}
      </Svg> : null}
      <View style={styles.center} pointerEvents="none">{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
