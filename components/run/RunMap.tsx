import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint } from '@/types/run';
import * as Location from 'expo-location';
import { FONT } from '@/constants/typography';

// Lazy-load react-native-maps so the screen doesn't crash in Expo Go
function loadMaps(): any {
  try {
    return require('react-native-maps');
  } catch {
    __DEV__ && console.log('[RunMap] react-native-maps not available (Expo Go)');
    return null;
  }
}

// Dark map style matching the app theme
const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1a1a1a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a1a1a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#888888' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#aaaaaa' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a2a2a' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1a1a1a' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#666666' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3a3a' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a1a2a' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#445566' }] },
];

/** Seconds of no touching before the map snaps back to following the runner. */
const RELOCK_MS = 4000;
/** Follow-mode camera: close in and tilted, like a navigation view. */
/** Street-level camera: about a few blocks around you. */
const FOLLOW_ALTITUDE_M = 800;
const FOLLOW_ZOOM = 17;

function bearingDeg(a: RoutePoint, b: RoutePoint): number {
  const toRad = Math.PI / 180;
  const y = Math.sin((b.longitude - a.longitude) * toRad) * Math.cos(b.latitude * toRad);
  const x =
    Math.cos(a.latitude * toRad) * Math.sin(b.latitude * toRad) -
    Math.sin(a.latitude * toRad) * Math.cos(b.latitude * toRad) * Math.cos((b.longitude - a.longitude) * toRad);
  return (Math.atan2(y, x) / toRad + 360) % 360;
}

function distMeters(a: RoutePoint, b: RoutePoint): number {
  const toRad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * toRad;
  const dLng = (b.longitude - a.longitude) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * toRad) * Math.cos(b.latitude * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Direction of travel from the last stretch of the route (needs ~10 m of movement). */
function courseFromRoute(route: RoutePoint[]): number | null {
  if (route.length < 2) return null;
  const last = route[route.length - 1];
  for (let i = route.length - 2; i >= Math.max(0, route.length - 16); i--) {
    if (distMeters(route[i], last) >= 10) return bearingDeg(route[i], last);
  }
  return null;
}

/** Shortest-way blend between two compass angles. */
function blendAngle(from: number, to: number, t: number): number {
  const diff = ((to - from + 540) % 360) - 180;
  return (from + diff * t + 360) % 360;
}

interface Props {
  route: RoutePoint[];
  /** Show in compact "minimap" mode with smaller height. */
  compact?: boolean;
  /** When true, the map auto-centers on the latest GPS point as the runner moves. */
  followRunner?: boolean;
  /** Tap handler to expand the map to fullscreen. */
  onExpand?: () => void;
  /** Override the container's size and shape (e.g. the idle hero map). */
  style?: StyleProp<ViewStyle>;
  /** Idle hero: show your own location and follow it. */
  idle?: boolean;
  /** Draw the whole route fitted into view (last-run thumbnail). */
  fitRoute?: boolean;
}

export default function RunMap({ route, compact = false, followRunner = true, onExpand, style, idle = false, fitRoute = false }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const Maps = useMemo(() => loadMaps(), []);
  const mapRef = useRef<any>(null);
  const [userOverrodeFollow, setUserOverrodeFollow] = useState(false);
  const relockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingRef = useRef<number | null>(null);
  const compassRef = useRef<number | null>(null);
  const lastAppliedHeading = useRef(-999);

  const lastPoint = route.length > 0 ? route[route.length - 1] : null;
  const firstPoint = route.length > 0 ? route[0] : null;

  // Phone compass: used for the map's direction while you're standing still.
  useEffect(() => {
    if (!followRunner || idle) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    Location.watchHeadingAsync((h) => {
      const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      compassRef.current = deg;
    }).then((s) => { if (cancelled) s.remove(); else sub = s; }).catch(() => {});
    return () => { cancelled = true; sub?.remove(); };
  }, [followRunner, idle]);

  const moveCamera = React.useCallback((duration: number) => {
    if (!mapRef.current || !lastPoint) return;
    const course = courseFromRoute(route);
    const target = course ?? compassRef.current;
    if (target !== null) {
      headingRef.current = headingRef.current === null ? target : blendAngle(headingRef.current, target, 0.6);
    }
    try {
      // One camera move: center on the runner, rotate to the direction of travel, and keep a
      // street-level height (Apple Maps wants `altitude`; Android reads `zoom`).
      mapRef.current.animateCamera(
        {
          center: { latitude: lastPoint.latitude, longitude: lastPoint.longitude },
          altitude: FOLLOW_ALTITUDE_M,
          zoom: FOLLOW_ZOOM,
          ...(headingRef.current !== null ? { heading: headingRef.current } : {}),
        },
        { duration },
      );
    } catch {
      // not supported on every map provider
    }
  }, [route, lastPoint]);

  // Follow the runner: keep them centered, map rotated to the direction they're heading.
  useEffect(() => {
    if (!Maps || !followRunner || userOverrodeFollow || idle || fitRoute || compact) return;
    moveCamera(800);
  }, [route.length, lastPoint, followRunner, userOverrodeFollow, Maps, idle, fitRoute, compact, moveCamera]);

  // Touching the map hands control to the runner; a few quiet seconds later it locks back on.
  const holdThenRelock = () => {
    setUserOverrodeFollow(true);
    if (relockTimer.current) clearTimeout(relockTimer.current);
    relockTimer.current = setTimeout(() => {
      setUserOverrodeFollow(false);
      moveCamera(700);
    }, RELOCK_MS);
  };
  useEffect(() => () => { if (relockTimer.current) clearTimeout(relockTimer.current); }, []);

  // ─── Fallback when react-native-maps isn't available (Expo Go) ─────────
  if (!Maps) {
    return (
      <View style={[
        compact ? styles.compactContainer : styles.container,
        styles.fallback,
        { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)', borderColor: colors.border },
      ]}>
        <PlatformIcon name="compass" size={compact ? 18 : 28} color={colors.textMuted} />
        <Text style={[styles.fallbackText, { color: colors.textMuted, fontSize: compact ? 10 : 12 }]}>
          {compact ? 'Map unavailable' : 'Map preview requires a development build (not Expo Go)'}
        </Text>
        {route.length > 0 && (
          <Text style={[styles.fallbackPointCount, { color: colors.textMuted, fontSize: compact ? 9 : 11 }]}>
            {route.length} GPS points captured
          </Text>
        )}
      </View>
    );
  }

  const { default: MapView, Polyline, Marker, PROVIDER_GOOGLE } = Maps;

  const initialRegion = fitRoute && route.length > 1
    ? (() => {
        const lats = route.map(p => p.latitude);
        const lngs = route.map(p => p.longitude);
        const minLat = Math.min(...lats), maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
        return {
          latitude: (minLat + maxLat) / 2,
          longitude: (minLng + maxLng) / 2,
          latitudeDelta: Math.max((maxLat - minLat) * 1.5, 0.004),
          longitudeDelta: Math.max((maxLng - minLng) * 1.5, 0.004),
        };
      })()
    : firstPoint
    ? {
        latitude: firstPoint.latitude,
        longitude: firstPoint.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }
    : undefined;

  const polylineCoords = route.map(p => ({ latitude: p.latitude, longitude: p.longitude }));

  return (
    <View style={[compact ? styles.compactContainer : styles.container, { borderColor: colors.border }, style]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        // Use Apple Maps on iOS (no API key), Google Maps on Android
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        showsUserLocation={idle || !firstPoint}
        followsUserLocation={idle}
        showsCompass={!compact && !idle}
        showsScale={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        loadingEnabled
        loadingBackgroundColor={isDark ? '#1a1a1a' : '#f5f5f5'}
        customMapStyle={isDark && Platform.OS === 'android' ? DARK_MAP_STYLE : undefined}
        onPanDrag={holdThenRelock}
        onRegionChangeComplete={(_r: unknown, details?: { isGesture?: boolean }) => {
          // Pinch / rotate are gestures too, not just drags.
          if (details?.isGesture && !compact && !idle && followRunner) holdThenRelock();
        }}
        scrollEnabled={!compact && !idle}
        zoomEnabled={!compact && !idle}
        pitchEnabled={!compact && !idle}
        rotateEnabled={!compact && !idle}
      >
        {polylineCoords.length >= 2 && (
          <Polyline
            coordinates={polylineCoords}
            strokeColor={accent}
            strokeWidth={compact ? 3 : 5}
            lineCap="round"
            lineJoin="round"
          />
        )}

        {firstPoint && (
          <Marker
            coordinate={{ latitude: firstPoint.latitude, longitude: firstPoint.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={[styles.startMarker, { backgroundColor: '#22c55e' }]} />
          </Marker>
        )}

        {lastPoint && route.length > 1 && (
          <Marker
            coordinate={{ latitude: lastPoint.latitude, longitude: lastPoint.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={[styles.currentMarkerWrap]}>
              <View style={[styles.currentMarkerPulse, { backgroundColor: accent }]} />
              <View style={[styles.currentMarker, { backgroundColor: accent, borderColor: '#fff' }]} />
            </View>
          </Marker>
        )}
      </MapView>

      {/* Recenter button when user has dragged */}
      {userOverrodeFollow && !compact && lastPoint && (
        <TouchableOpacity
          style={[styles.recenterButton, { backgroundColor: isDark ? 'rgba(20,20,20,0.92)' : 'rgba(255,255,255,0.92)', borderColor: colors.border }]}
          onPress={() => {
            if (relockTimer.current) clearTimeout(relockTimer.current);
            setUserOverrodeFollow(false);
            moveCamera(500);
          }}
          activeOpacity={0.7}
        >
          <PlatformIcon name="target" size={16} color={accent} />
        </TouchableOpacity>
      )}

      {/* Tap-to-expand for compact mode */}
      {compact && onExpand && (
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={onExpand}
          activeOpacity={0.85}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 280,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  compactContainer: {
    height: 110,
    borderRadius: 14,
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
    ...FONT.medium,
    textAlign: 'center',
  },
  fallbackPointCount: {
    ...FONT.regular,
  },
  startMarker: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#fff',
  },
  currentMarkerWrap: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentMarkerPulse: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    opacity: 0.25,
  },
  currentMarker: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  recenterButton: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
