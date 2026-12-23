// The Train tab's dumbbell: chunky, with a big plate and a small cap on each end and a short thick handle.
// Drawn here so it looks the same on every iOS version; the system symbol changes between releases.
// ZealTabBarView.swift draws the same shape for the native bar.
import React from 'react';
import Svg, { Rect } from 'react-native-svg';

export default function TwoPlateDumbbell({ size = 22, color }: { size?: number; color: string }) {
  const width = size * 1.07;
  return (
    <Svg width={width} height={(width * 90) / 158} viewBox="0 0 158 90" accessibilityElementsHidden importantForAccessibility="no">
      <Rect x={0} y={13} width={20} height={64} rx={10} fill={color} />
      <Rect x={26} y={0} width={30} height={90} rx={15} fill={color} />
      <Rect x={62} y={32} width={34} height={26} rx={2} fill={color} />
      <Rect x={102} y={0} width={30} height={90} rx={15} fill={color} />
      <Rect x={138} y={13} width={20} height={64} rx={10} fill={color} />
    </Svg>
  );
}
