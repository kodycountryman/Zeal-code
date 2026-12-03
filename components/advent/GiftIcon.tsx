import React from 'react';
import Svg, { Rect, Path } from 'react-native-svg';
import { WHITE } from '@/theme/color';
import { swatch } from '@/theme/palette';

/** A small wrapped present (white box, gold ribbon and bow). */
export default function GiftIcon({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="10" width="18" height="11" rx="2" fill={WHITE} />
      <Rect x="2" y="7" width="20" height="4.5" rx="1.5" fill={WHITE} />
      <Rect x="10.5" y="7" width="3" height="14" fill={swatch.gold300} />
      <Path d="M12 7 C 9 7 6.5 5.5 7.5 3.6 C 8.6 1.8 11.4 4 12 7 Z" fill={swatch.gold300} />
      <Path d="M12 7 C 15 7 17.5 5.5 16.5 3.6 C 15.4 1.8 12.6 4 12 7 Z" fill={swatch.gold300} />
    </Svg>
  );
}
