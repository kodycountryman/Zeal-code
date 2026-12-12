import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform, Modal, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint, Split, RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { WHITE, SEMANTIC, white, black, withAlpha, ROUTE_LINE } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep, radius } from '@/theme/shape';
import { space, circle } from '@/theme/shape';

function loadMaps(): any {
  try {
    return require('react-native-maps');
  } catch {
    return null;
  }
}

interface Props {
  route: RoutePoint[];
  splits: Split[];
  units: RunUnits;
  height?: number;
}

/**
 * Convert pace (sec/m) to a color along a green→yellow→red gradient.
 * Faster than median = green, ~median = yellow, slower than median = red.
 */
function paceToColor(paceSecondsPerMeter: number, medianPace: number): string {
  if (paceSecondsPerMeter <= 0 || !isFinite(paceSecondsPerMeter)) return swatch.gray500;
  const ratio = paceSecondsPerMeter / medianPace;
  // ratio < 0.9 → green, 0.9–1.1 → yellow, > 1.1 → red
  if (ratio < 0.9) return SEMANTIC.success;
  if (ratio < 1.05) return swatch.lime500;
  if (ratio < 1.15) return SEMANTIC.warning;
  if (ratio < 1.3) return swatch.orange500;
  return SEMANTIC.danger;
}

/**
 * Calculate the bounding region of the route for initial camera fit.
 */
function computeRegion(route: RoutePoint[]) {
  if (route.length === 0) return null;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of route) {
    if (p.latitude < minLat) minLat = p.latitude;
    if (p.latitude > maxLat) maxLat = p.latitude;
    if (p.longitude < minLon) minLon = p.longitude;
    if (p.longitude > maxLon) maxLon = p.longitude;
  }
  const latPadding = Math.max(0.001, (maxLat - minLat) * 0.25);
  const lonPadding = Math.max(0.001, (maxLon - minLon) * 0.25);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLon + maxLon) / 2,
    latitudeDelta: (maxLat - minLat) + latPadding * 2,
    longitudeDelta: (maxLon - minLon) + lonPadding * 2,
  };
}

/**
 * Find the route point indices closest to each mile/km marker.
 */
function findMileMarkers(route: RoutePoint[], units: RunUnits): { coordinate: { latitude: number; longitude: number }; label: string }[] {
  if (route.length < 2) return [];
  const target = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
  const markers: { coordinate: { latitude: number; longitude: number }; label: string }[] = [];

  let cumDistance = 0;
  let nextMarkerAt = target;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const φ1 = toRad(a.latitude);
    const φ2 = toRad(b.latitude);
    const Δφ = toRad(b.latitude - a.latitude);
    const Δλ = toRad(b.longitude - a.longitude);
    const ha = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(ha), Math.sqrt(1 - ha));
    const segmentDist = 6371000 * c;
    cumDistance += segmentDist;

    while (cumDistance >= nextMarkerAt && segmentDist > 0) {
      // Interpolate the marker position within this segment
      const overshoot = cumDistance - nextMarkerAt;
      const t = 1 - overshoot / segmentDist;
      const lat = a.latitude + (b.latitude - a.latitude) * t;
      const lon = a.longitude + (b.longitude - a.longitude) * t;
      const markerNum = Math.round(nextMarkerAt / target);
      markers.push({
        coordinate: { latitude: lat, longitude: lon },
        label: String(markerNum),
      });
      nextMarkerAt += target;
    }
  }
  return markers;
}

export default function RouteReview({ route, splits, units, height = 240 }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const Maps = useMemo(() => loadMaps(), []);
  const mapRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);
  const [full, setFull] = useState(false);
  const insets = useSafeAreaInsets();

  const region = useMemo(() => computeRegion(route), [route]);

  // Build pace-colored polyline segments. We chunk the route into ~25 segments
  // and color each by its average pace.
  const polylineSegments = useMemo(() => {
    if (route.length < 4) {
      return route.length >= 2
        ? [{ coords: route.map(p => ({ latitude: p.latitude, longitude: p.longitude })), color: ROUTE_LINE }]
        : [];
    }
    const SEGMENT_COUNT = Math.min(25, Math.floor(route.length / 4));
    const chunkSize = Math.floor(route.length / SEGMENT_COUNT);
    if (chunkSize < 2) {
      return [{ coords: route.map(p => ({ latitude: p.latitude, longitude: p.longitude })), color: ROUTE_LINE }];
    }
    // Compute median pace from route segments
    const allPaces: number[] = [];
    for (let i = 1; i < route.length; i++) {
      const p = route[i].pace;
      if (p !== null && p > 0 && isFinite(p)) allPaces.push(p);
    }
    if (allPaces.length === 0) {
      return [{ coords: route.map(p => ({ latitude: p.latitude, longitude: p.longitude })), color: ROUTE_LINE }];
    }
    const sortedPaces = [...allPaces].sort((a, b) => a - b);
    const medianPace = sortedPaces[Math.floor(sortedPaces.length / 2)];

    const segments: { coords: { latitude: number; longitude: number }[]; color: string }[] = [];
    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const start = i * chunkSize;
      const end = i === SEGMENT_COUNT - 1 ? route.length : (i + 1) * chunkSize + 1;
      const chunk = route.slice(start, end);
      if (chunk.length < 2) continue;
      // Average pace within this chunk
      let sum = 0;
      let count = 0;
      for (const p of chunk) {
        if (p.pace !== null && p.pace > 0 && isFinite(p.pace)) {
          sum += p.pace;
          count++;
        }
      }
      const avgPace = count > 0 ? sum / count : medianPace;
      const color = paceToColor(avgPace, medianPace);
      segments.push({
        coords: chunk.map(p => ({ latitude: p.latitude, longitude: p.longitude })),
        color,
      });
    }
    return segments;
  }, [route, accent]);

  const mileMarkers = useMemo(() => findMileMarkers(route, units), [route, units]);

  const firstPoint = route[0] ?? null;
  const lastPoint = route.length > 1 ? route[route.length - 1] : null;

  // Fit map to route bounds when ready
  useEffect(() => {
    if (!Maps || !mapReady || !mapRef.current || route.length < 2) return;
    try {
      const coords = route.map(p => ({ latitude: p.latitude, longitude: p.longitude }));
      mapRef.current.fitToCoordinates(coords, {
        edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
        animated: true,
      });
    } catch {
      // ignore
    }
  }, [Maps, mapReady, route]);

  // ─── Fallback ──────────────────────────────────────────────────────────
  if (!Maps) {
    return (
      <View style={[
        styles.container,
        styles.fallback,
        { height, backgroundColor: isDark ? white(0.04) : black(0.04), borderColor: colors.border },
      ]}>
        <PlatformIcon name="compass" size={28} color={colors.textMuted} />
        <Text style={[styles.fallbackText, { color: colors.textMuted }]}>
          Route map requires a development build
        </Text>
        {route.length > 0 && (
          <Text style={[styles.fallbackSub, { color: colors.textMuted }]}>
            {route.length} GPS points · {splits.length} {splits.length === 1 ? 'split' : 'splits'}
          </Text>
        )}
      </View>
    );
  }

  if (route.length < 2 || !region) {
    return (
      <View style={[styles.container, styles.fallback, { height, borderColor: colors.border }]}>
        <Text style={[styles.fallbackText, { color: colors.textMuted }]}>No route data</Text>
      </View>
    );
  }

  const { default: MapView, Polyline, Marker, PROVIDER_GOOGLE } = Maps;

  // One map, drawn inline and again full screen.
  const renderMap = (big: boolean) => (
    <MapView
      ref={big ? undefined : mapRef}
      style={StyleSheet.absoluteFill}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      initialRegion={region}
      showsCompass={big}
      showsScale={false}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      loadingEnabled
      loadingBackgroundColor={isDark ? swatch.gray875 : swatch.gray25}
      scrollEnabled
      zoomEnabled
      pitchEnabled={false}
      rotateEnabled={false}
      onMapReady={big ? undefined : () => setMapReady(true)}
      onPress={big ? undefined : () => setFull(true)}
    >
      {polylineSegments.map((seg, i) => (
        <Polyline key={i} coordinates={seg.coords} strokeColor={seg.color} strokeWidth={big ? 6 : 5} lineCap="round" lineJoin="round" />
      ))}
      {firstPoint && (
        <Marker coordinate={{ latitude: firstPoint.latitude, longitude: firstPoint.longitude }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.endpointMarker, { backgroundColor: SEMANTIC.success }]} />
        </Marker>
      )}
      {lastPoint && (
        <Marker coordinate={{ latitude: lastPoint.latitude, longitude: lastPoint.longitude }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.endpointMarker, { backgroundColor: SEMANTIC.danger }]} />
        </Marker>
      )}
      {mileMarkers.map((m, i) => (
        <Marker key={`mile-${i}`} coordinate={m.coordinate} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.mileMarker, { backgroundColor: isDark ? swatch.gray875 : WHITE, borderColor: accent }]}>
            <Text style={[styles.mileMarkerText, { color: accent }]}>{m.label}</Text>
          </View>
        </Marker>
      ))}
    </MapView>
  );

  const legend = (top: number) => (
    <View style={[styles.legend, { top, backgroundColor: isDark ? withAlpha(swatch.gray900, 0.85) : white(0.85), borderColor: colors.border }]}>
      <View style={[styles.legendDot, { backgroundColor: SEMANTIC.success }]} />
      <Text style={[styles.legendText, { color: colors.textSecondary }]}>fast</Text>
      <View style={[styles.legendDot, { backgroundColor: SEMANTIC.warning }]} />
      <Text style={[styles.legendText, { color: colors.textSecondary }]}>avg</Text>
      <View style={[styles.legendDot, { backgroundColor: SEMANTIC.danger }]} />
      <Text style={[styles.legendText, { color: colors.textSecondary }]}>slow</Text>
    </View>
  );

  return (
    <View style={[styles.container, { height, borderColor: colors.border }]}>
      {renderMap(false)}
      {legend(8)}
      <TouchableOpacity
        style={[styles.expandBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={() => setFull(true)}
        accessibilityRole="button"
        accessibilityLabel="Open full-screen map"
        testID="route-review-expand"
      >
        <PlatformIcon name="maximize-2" size={16} color={colors.text} />
      </TouchableOpacity>

      <Modal visible={full} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <View style={[styles.fullRoot, { backgroundColor: colors.background }]}>
          {full && renderMap(true)}
          {full && legend(insets.top + space[2] + 4)}
          <TouchableOpacity
            style={[styles.closeBtn, { top: insets.top + space[2], backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => setFull(false)}
            accessibilityRole="button"
            accessibilityLabel="Close map"
            testID="route-review-close"
          >
            <PlatformIcon name="x" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fullRoot: { flex: 1 },
  expandBtn: { position: 'absolute', top: space[2], right: space[2], width: 34, height: 34, borderRadius: radiusStep.r17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  closeBtn: { position: 'absolute', right: space[3], ...circle(40), borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  container: {
    borderRadius: radiusStep.r18,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 14,
  },
  fallbackText: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.medium,
    textAlign: 'center',
  },
  fallbackSub: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.regular,
  },
  endpointMarker: {
    width: 14,
    height: 14,
    borderRadius: radiusStep.r7,
    borderWidth: 2,
    borderColor: WHITE,
  },
  mileMarker: {
    width: 22,
    height: 22,
    borderRadius: radiusStep.r11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mileMarkerText: {
    fontSize: TYPE_SIZE.micro,
    ...FONT.bold,
  },
  legend: {
    position: 'absolute',
    // Top corner: the bottom one holds the map's "Maps / Legal" credit, which must stay visible.
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radius.sub,
    borderWidth: StyleSheet.hairlineWidth,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: radiusStep.r3_5,
  },
  legendText: {
    fontSize: TYPE_SIZE.tiny,
    ...FONT.semibold,
    letterSpacing: 0.3,
    marginRight: 4,
  },
});
