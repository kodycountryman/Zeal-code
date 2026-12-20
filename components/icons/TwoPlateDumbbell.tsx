// The Train tab's dumbbell: a bar with two plates on each side (a tall inner one, a short outer one).
// Drawn here so it looks the same on every iOS version; the system symbol changes between releases.
import React from 'react';
import Svg, { Rect } from 'react-native-svg';

export default function TwoPlateDumbbell({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Rect x={6} y={10.75} width={12} height={2.5} rx={1} fill={color} />
      <Rect x={3.6} y={5.5} width={2.6} height={13} rx={1.1} fill={color} />
      <Rect x={17.8} y={5.5} width={2.6} height={13} rx={1.1} fill={color} />
      <Rect x={0.6} y={8} width={2.4} height={8} rx={1} fill={color} />
      <Rect x={21} y={8} width={2.4} height={8} rx={1} fill={color} />
    </Svg>
  );
}
