// SHARED UI: the look-alike glass layers (soft top wash, fading rim, top sheen) for phones with no real glass.
// The ONLY place they are drawn. Values come from theme/surface.ts. Place inside a rounded `overflow: 'hidden'`
// surface, after its fill and before its content. Pointer-transparent.
import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import GlassEdge from '@/components/GlassEdge';
import { useZealTheme } from '@/context/AppContext';
import { surface, type SurfaceKind } from '@/theme/surface';

function SurfaceLayers({ kind, radius }: { kind: SurfaceKind; radius: number }) {
  const { isDark } = useZealTheme();
  const edge = surface.kinds[kind];
  return (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={[isDark ? surface.wash.dark : surface.wash.light, 'transparent']}
        style={[StyleSheet.absoluteFill, { height: surface.washHeight }]}
      />
      <GlassEdge radius={radius} stroke={edge.stroke} sheen={edge.sheen} />
    </>
  );
}

// Props are two primitives, so a card re-rendering does not redraw its layers.
export default React.memo(SurfaceLayers);
