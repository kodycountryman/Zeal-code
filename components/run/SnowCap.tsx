import React, { useState } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { radius, space } from '@/theme';
import { WHITE } from '@/theme/color';
import { swatch } from '@/theme/palette';

const HEIGHT = 22;
/** How far the snow sits above the card's top edge. */
const RISE = 6;
const BUMP = 46;
// Uneven on purpose; repeats along the width.
const TOPS = [1, 4, 2, 5, 0, 3];
const DRIPS = [15, 10, 18, 11, 13, 9];

function snowPath(w: number): string {
  const r = radius.card;
  const span = w - r * 2;
  const count = Math.max(2, Math.round(span / BUMP));
  const step = span / count;
  let d = `M 2 ${HEIGHT} Q 4 ${RISE} ${r} ${RISE - 2}`;
  for (let i = 0; i < count; i++) {
    d += ` Q ${r + step * (i + 0.5)} ${TOPS[i % TOPS.length] - 1} ${r + step * (i + 1)} ${RISE - 2}`;
  }
  d += ` Q ${w - 4} ${RISE} ${w - 2} ${HEIGHT} Q ${w - 8} 12 ${w - r} 11`;
  for (let i = count - 1; i >= 0; i--) {
    d += ` Q ${r + step * (i + 0.5)} ${DRIPS[i % DRIPS.length]} ${r + step * i} ${10 + (i % 2)}`;
  }
  return `${d} Q 8 12 2 ${HEIGHT} Z`;
}

/** A soft, uneven cap of snow lying on the top edge of a card. */
function SnowCap() {
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.cap} pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > radius.card * 2 ? (
        <Svg width={width} height={HEIGHT}>
          <Path d={snowPath(width)} fill={swatch.blue150} opacity={0.55} transform="translate(0 1.5)" />
          <Path d={snowPath(width)} fill={WHITE} opacity={0.94} />
        </Svg>
      ) : null}
    </View>
  );
}

/** Wraps a card and, during an Advent run, lays snow on it. */
export default function Snowy({ on, style, children }: { on: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <View style={style}>
      {children}
      {on ? <SnowCap /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cap: { position: 'absolute', top: -RISE, left: 0, right: 0, height: HEIGHT + space[1] },
});
