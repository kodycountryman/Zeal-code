// The Train tab's dumbbell: a long thin handle with a big plate and a small cap on each end, clear gaps between.
// Drawn here so it looks the same on every iOS version; the system symbol changes between releases.
import React from 'react';
import Svg, { Rect } from 'react-native-svg';

export default function TwoPlateDumbbell({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Rect x={6} y={11} width={12} height={2} rx={0.5} fill={color} />
      <Rect x={4} y={5} width={2.6} height={14} rx={0.9} fill={color} />
      <Rect x={17.4} y={5} width={2.6} height={14} rx={0.9} fill={color} />
      <Rect x={0.9} y={8} width={1.9} height={8} rx={0.7} fill={color} />
      <Rect x={21.2} y={8} width={1.9} height={8} rx={0.7} fill={color} />
    </Svg>
  );
}
