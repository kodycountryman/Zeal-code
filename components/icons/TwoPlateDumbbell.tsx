// The Train tab's dumbbell: a bar with two plates on each side (a tall inner one, a short outer one).
// Drawn here so it looks the same on every iOS version; the system symbol changes between releases.
import React from 'react';
import Svg, { Rect } from 'react-native-svg';

export default function TwoPlateDumbbell({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Rect x={7} y={10.5} width={10} height={3} rx={1} fill={color} />
      <Rect x={3.9} y={4.5} width={3.2} height={15} rx={1.3} fill={color} />
      <Rect x={16.9} y={4.5} width={3.2} height={15} rx={1.3} fill={color} />
      <Rect x={0.6} y={7.5} width={2.6} height={9} rx={1.1} fill={color} />
      <Rect x={20.8} y={7.5} width={2.6} height={9} rx={1.1} fill={color} />
    </Svg>
  );
}
