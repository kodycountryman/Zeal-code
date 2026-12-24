// SHARED UI: a row of heartbeats on the line, one per set. Done sets are lit, the current one glows, the rest wait.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { FUN } from '@/theme/fun';
import { space } from '@/theme/shape';

export interface Beat { done: boolean; current: boolean; warm?: boolean }

const HEIGHT = 44;

/** One beat centred on (c, m): `a` points tall. `way` is -1 where the line runs right to left. */
export const beatPath = (c: number, m: number, a: number, way = 1) => `L${c - way * a * 0.5} ${m} L${c - way * a * 0.16} ${m - a} L${c + way * a * 0.18} ${m + a * 0.5} L${c + way * a * 0.44} ${m}`;

/** Blue through gold, by how far along the workout or exercise a beat is. */
export const beatColor = (i: number, n: number) => FUN.heat[Math.min(FUN.heat.length - 1, Math.round((i / Math.max(1, n - 1)) * (FUN.heat.length - 1)))];

export const FunBeats = React.memo(function FunBeats({ beats }: { beats: Beat[] }) {
  const [width, setWidth] = useState(0);
  const n = beats.length, seg = width / Math.max(1, n), mid = HEIGHT * 0.62;
  const tall = Math.min(24, seg * 0.8);
  return (
    <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none">
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {beats.map((b, i) => {
            const lit = b.done || b.current;
            const d = `M${i * seg} ${mid} ${beatPath((i + 0.5) * seg, mid, tall * (b.warm ? 0.55 : b.current ? 1 : 0.8))} L${(i + 1) * seg} ${mid}`;
            const color = lit ? beatColor(i, n) : FUN.sub;
            return (
              <React.Fragment key={i}>
                {b.current ? <Path d={d} stroke={color} strokeWidth={9} strokeOpacity={0.28} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
                <Path d={d} stroke={color} strokeWidth={b.current ? 3 : 2.4} strokeOpacity={lit ? 1 : 0.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              </React.Fragment>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flex: 1, height: HEIGHT, marginRight: space[2] },
});
