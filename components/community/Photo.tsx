import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
export function Photo({ id, size, square = false }: { id: number; size?: number; square?: boolean }) {
  return (
    <View
      style={
        size
          ? { width: size, height: size, overflow: 'hidden', borderRadius: size / 2 }
          : [s.photo, square && { aspectRatio: 1 }]
      }
    >
      <Image
        source={__DEV__ ? require('./athletes.png') : undefined}
        style={[
          s.tile,
          {
            height: size || square ? '300%' : '354%',
            left: `${(id % 3) * -100}%`,
            top: size || square ? `${Math.floor(id / 3) * -100}%` : `${Math.floor(id / 3) * -118 - 9}%`,
          },
        ]}
      />
    </View>
  );
}
const s = StyleSheet.create({
  photo: { overflow: 'hidden', width: '100%', aspectRatio: 1.18 },
  tile: { position: 'absolute', width: '300%' },
});
