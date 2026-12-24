// SHARED UI: Fun Mode's night backdrops, drawn still behind the moving scenes. Colors live in theme/fun.ts.
import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { FUN } from '@/theme/fun';

/** Behind Train, the workout in progress and the paywall's workout page: navy on one side, plum on the other, a glow on the floor. */
export function FunTrainBackdrop() {
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[styles.fill, { width, height }]}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="base" x1="0" y1="0" x2="0" y2="1">
            {FUN.sky.train.map((c, i, all) => <Stop key={c} offset={i / (all.length - 1)} stopColor={c} />)}
          </LinearGradient>
          <RadialGradient id="navy" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={FUN.road[1]} stopOpacity={0.3} />
            <Stop offset="1" stopColor={FUN.road[1]} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="plum" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={FUN.plum} stopOpacity={0.62} />
            <Stop offset="1" stopColor={FUN.plum} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="floor" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={FUN.floor} stopOpacity={0.34} />
            <Stop offset="1" stopColor={FUN.floor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#base)" />
        <Ellipse cx={0} cy={height * 0.28} rx={width * 0.95} ry={height * 0.42} fill="url(#navy)" />
        <Ellipse cx={width} cy={height * 0.18} rx={width * 0.85} ry={height * 0.4} fill="url(#plum)" />
        <Ellipse cx={width / 2} cy={height * 0.665} rx={width * 0.72} ry={height * 0.085} fill="url(#floor)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
});
