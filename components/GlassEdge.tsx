import React, { useState } from 'react';
import { View, StyleSheet, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';

let seq = 0;

/**
 * The two details that make a card read as real glass: a thin edge that is bright at the top-left and fades toward
 * the bottom-right (light catching the rim), and a faint sheen across the top. Pointer-transparent; place it inside
 * any rounded card with `overflow: 'hidden'`, after the card's fill and before its content.
 */
export default function GlassEdge({ radius = 28, stroke = true, sheen = true }: { radius?: number; stroke?: boolean; sheen?: boolean }) {
  const { isDark } = useZealTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [id] = useState(() => `ge${++seq}`);
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const hi = isDark ? '255,255,255' : '255,255,255';
  const lo = isDark ? '255,255,255' : '0,0,0';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {sheen ? <LinearGradient
        colors={isDark ? ['rgba(255,255,255,0.09)', 'rgba(255,255,255,0)'] : ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '46%' }}
      /> : null}
      {stroke && size.w > 0 ? (
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Defs>
            <SvgGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={`rgb(${hi})`} stopOpacity={isDark ? 0.42 : 0.9} />
              <Stop offset="0.5" stopColor={`rgb(${lo})`} stopOpacity={isDark ? 0.06 : 0.05} />
              <Stop offset="1" stopColor={`rgb(${lo})`} stopOpacity={isDark ? 0.16 : 0.12} />
            </SvgGradient>
          </Defs>
          <Rect x={0.5} y={0.5} width={size.w - 1} height={size.h - 1} rx={radius - 0.5} ry={radius - 0.5} fill="none" stroke={`url(#${id})`} strokeWidth={1} />
        </Svg>
      ) : null}
    </View>
  );
}
