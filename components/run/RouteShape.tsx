import React, { useMemo } from 'react';
import Svg, { Polyline, Circle } from 'react-native-svg';
import { ROUTE_LINE } from '@/theme/color';
import { swatch } from '@/theme/palette';
import type { LatLng } from '@/services/routePlanner';

interface Props {
  points: LatLng[];
  size?: number;
}

/** A small drawing of a route's shape (no map tiles, so it needs no network). */
export default function RouteShape({ points, size = 52 }: Props) {
  const drawn = useMemo(() => {
    if (points.length < 2) return null;
    // Thin long lines so the drawing stays cheap.
    const step = Math.max(1, Math.floor(points.length / 120));
    const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1);
    const lats = pts.map((p) => p.latitude);
    const lons = pts.map((p) => p.longitude);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    // Keep the real shape: one scale for both axes, longitude squeezed by latitude.
    const lonScale = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
    const w = Math.max((maxLon - minLon) * lonScale, 1e-6);
    const h = Math.max(maxLat - minLat, 1e-6);
    const pad = 6;
    const scale = (size - pad * 2) / Math.max(w, h);
    const offX = (size - w * scale) / 2;
    const offY = (size - h * scale) / 2;
    const xy = pts.map((p) => ({
      x: offX + (p.longitude - minLon) * lonScale * scale,
      y: offY + (maxLat - p.latitude) * scale,
    }));
    return { line: xy.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '), start: xy[0] };
  }, [points, size]);

  if (!drawn) return null;
  return (
    <Svg width={size} height={size}>
      <Polyline points={drawn.line} fill="none" stroke={ROUTE_LINE} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={drawn.start.x} cy={drawn.start.y} r={3} fill={swatch.green500} />
    </Svg>
  );
}
