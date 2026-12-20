import React, { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';
import { BLACK, WHITE } from '@/theme/color';

export default function InviteQR({ link }: { link: string }) {
  const { side, path } = useMemo(() => {
    const bits = toQR(link);
    const side = Math.sqrt(bits.length);
    let path = '';
    bits.forEach((on, i) => {
      if (on) path += 'M' + (i % side) + ' ' + Math.floor(i / side) + 'h1v1h-1z';
    });
    return { side, path };
  }, [link]);
  const size = side + 8;
  return (
    <Svg width={200} height={200} viewBox={`-4 -4 ${size} ${size}`}>
      <Rect x={-4} y={-4} width={size} height={size} fill={WHITE} />
      <Path d={path} fill={BLACK} />
    </Svg>
  );
}
