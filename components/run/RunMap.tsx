import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import MapGlassButton from '@/components/run/MapGlassButton';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint } from '@/types/run';
import * as Location from 'expo-location';
import { FONT } from '@/theme/type';
import { space, TOUCH_MIN } from '@/theme';
import { WHITE, white, black, ROUTE_LINE, withAlpha } from '@/theme/color';
import { useGuidedRoute } from '@/services/guidedRoute';
import { swatch } from '@/theme/palette';
import { radiusStep, radius } from '@/theme/shape';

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
  { elementType: 'geometry', stylers: [{ color: swatch.gray875 }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: swatch.gray875 }] },
  { elementType: 'labels.text.fill', stylers: [{ color: swatch.gray500 }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: swatch.gray350 }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: swatch.gray750 }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: swatch.gray875 }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: swatch.gray550 }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: swatch.gray650 }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: swatch.navy850 }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: swatch.slate700 }] },
];

/** Seconds of no touching before the map snaps back to following the runner. */
const RELOCK_MS = 4000;
/** Follow-mode camera: close in on the street you're running. */
const FOLLOW_ALTITUDE_M = 250;
const FOLLOW_ZOOM = 18.7;
/** How long follow moves keep applying that zoom after it is first set, or after recenter. */
const ZOOM_SETTLE_MS = 1500;
/** Before there is a route: almost all the way in, on where you are now. */
const HERE_ALTITUDE_M = 200;
const HERE_ZOOM = 19;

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
  /** No card edge: the live run fades the map into the screen, so its controls sit at the top. */
  bare?: boolean;
  /** With `bare`: distance from the top of the map to its expand and recenter buttons. */
  controlsTop?: number;
  /** The live run's settings button, top of the right-hand column. */
  onSettings?: () => void;
  /** More buttons for the same column (the live run's voice and sleep), under settings. */
  controls?: React.ReactNode;
  /** Idle hero: show your own location and follow it. */
  idle?: boolean;
  /** Draw the whole route fitted into view (last-run thumbnail). */
  fitRoute?: boolean;
  /** Full-screen overlay: fully interactive even without a route (your location only). */
  expanded?: boolean;
  mapType?: 'standard' | 'satellite' | 'hybrid';
}

export default function RunMap({ bare = false, controlsTop, onSettings, controls, route, compact = false, followRunner = true, onExpand, style, idle = false, fitRoute = false, expanded = false, mapType = 'standard' }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const Maps = useMemo(() => loadMaps(), []);
  const mapRef = useRef<any>(null);
  const [userOverrodeFollow, setUserOverrodeFollow] = useState(false);
  const relockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingRef = useRef<number | null>(null);
  const northUpRef = useRef(false);
  const [mapHeading, setMapHeading] = useState(0);
  const compassRef = useRef<number | null>(null);
  // The close zoom is applied once (and again on recenter). After that, following only moves the
  // centre, so a pinch to zoom in or out sticks.
  const mapReady = useRef(false);
  const zoomUntil = useRef<number | null>(null);

  // A guided run draws its planned line lighter under the live one; the idle map previews the
  // route picked for the next run. Past-run thumbnails (fitRoute) never show it.
  const guided = useGuidedRoute();
  const plannedLine = fitRoute ? null : (guided.line ?? (idle ? guided.route : null))?.points ?? null;

  const lastPoint = route.length > 0 ? route[route.length - 1] : null;
  const firstPoint = route.length > 0 ? route[0] : null;

  // With no route yet the map has nothing to centre on, so look up where you are.
  const [here, setHere] = useState<{ latitude: number; longitude: number } | null>(null);
  const needsHere = !firstPoint && !fitRoute;
  useEffect(() => {
    if (!needsHere) return;
    let cancelled = false;
    (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) return;
      const last = await Location.getLastKnownPositionAsync();
      if (!cancelled && last) setHere(last.coords);
      const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!cancelled) setHere(now.coords);
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [needsHere]);

  const showHere = React.useCallback(() => {
    if (!needsHere || !here) return;
    try {
      mapRef.current?.animateCamera(
        { center: { latitude: here.latitude, longitude: here.longitude }, altitude: HERE_ALTITUDE_M, zoom: HERE_ZOOM },
        { duration: 0 },
      );
    } catch {
      // not supported on every map provider
    }
  }, [needsHere, here]);
  useEffect(() => { showHere(); }, [showHere]);

  // Phone compass: used for the map's direction while you're standing still.
  useEffect(() => {
    if (!followRunner || (idle && !expanded)) return;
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
    if (northUpRef.current) headingRef.current = 0;
    else if (target !== null) {
      headingRef.current = headingRef.current === null ? target : blendAngle(headingRef.current, target, 0.6);
    }
    setMapHeading(headingRef.current ?? 0);
    if (mapReady.current && zoomUntil.current === null) zoomUntil.current = Date.now() + ZOOM_SETTLE_MS;
    const applyZoom = zoomUntil.current === null || Date.now() < zoomUntil.current;
    try {
      // One camera move: center on the runner and rotate to the direction of travel
      // (Apple Maps wants `altitude`; Android reads `zoom`).
      mapRef.current.animateCamera(
        {
          center: { latitude: lastPoint.latitude, longitude: lastPoint.longitude },
          ...(applyZoom ? { altitude: FOLLOW_ALTITUDE_M, zoom: FOLLOW_ZOOM } : {}),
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
    if (!Maps || !followRunner || userOverrodeFollow || (idle && !expanded) || fitRoute || compact) return;
    moveCamera(800);
  }, [route.length, lastPoint, followRunner, userOverrodeFollow, Maps, idle, fitRoute, compact, moveCamera]);

  // Touching the map hands control to the runner; a few quiet seconds later it locks back on.
  const holdThenRelock = () => {
    setUserOverrodeFollow(true);
    if (relockTimer.current) clearTimeout(relockTimer.current);
    relockTimer.current = setTimeout(() => setUserOverrodeFollow(false), RELOCK_MS);
  };

  const faceNorth = () => {
    northUpRef.current = true;
    headingRef.current = 0;
    setMapHeading(0);
    try { mapRef.current?.animateCamera({ heading: 0 }, { duration: 400 }); } catch { /* not supported on every map provider */ }
  };

  const recenter = () => {
    if (relockTimer.current) clearTimeout(relockTimer.current);
    setUserOverrodeFollow(false);
    northUpRef.current = false;
    zoomUntil.current = null;
    if (lastPoint) moveCamera(500);
    else showHere();
  };
  useEffect(() => () => { if (relockTimer.current) clearTimeout(relockTimer.current); }, []);

  // ─── Fallback when react-native-maps isn't available (Expo Go) ─────────
  if (!Maps) {
    return (
      <View style={[
        compact ? styles.compactContainer : styles.container,
        styles.fallback,
        { backgroundColor: isDark ? white(0.04) : black(0.04), borderColor: colors.border },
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

  const interactive = !compact && (!idle || expanded) && !fitRoute;
  const still = compact || (idle && !expanded);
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
        latitudeDelta: 0.003,
        longitudeDelta: 0.003,
      }
    : undefined;

  const polylineCoords = route.map(p => ({ latitude: p.latitude, longitude: p.longitude }));

  return (
    <View style={[compact ? styles.compactContainer : styles.container, bare ? styles.bare : { borderColor: colors.border }, style]}>
      {/* Any touch on the live map pauses following, so a pinch isn't fought mid-gesture. */}
      <View
        style={StyleSheet.absoluteFill}
        onTouchStart={interactive ? holdThenRelock : undefined}
        onTouchEnd={interactive ? holdThenRelock : undefined}
      >
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        // Use Apple Maps on iOS (no API key), Google Maps on Android
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        onMapReady={() => {
          mapReady.current = true;
          showHere();
          if (interactive) moveCamera(0);
        }}
        showsUserLocation={idle || !firstPoint}
        followsUserLocation={idle && !expanded}
        mapType={mapType}
        showsCompass={!still && !bare}
        showsScale={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        loadingEnabled
        loadingBackgroundColor={isDark ? swatch.gray875 : swatch.gray25}
        customMapStyle={isDark && Platform.OS === 'android' ? DARK_MAP_STYLE : undefined}
        onPanDrag={holdThenRelock}
        onRegionChangeComplete={(_r: unknown, details?: { isGesture?: boolean }) => {
          // Pinch / rotate are gestures too, not just drags.
          if (details?.isGesture && !still && followRunner) holdThenRelock();
        }}
        scrollEnabled={!still}
        zoomEnabled={!still}
        pitchEnabled={!still}
        rotateEnabled={!still}
      >
        {plannedLine && plannedLine.length >= 2 && (
          <Polyline
            coordinates={plannedLine}
            strokeColor={withAlpha(ROUTE_LINE, 0.4)}
            strokeWidth={compact ? 4 : 7}
            lineCap="round"
            lineJoin="round"
          />
        )}

        {polylineCoords.length >= 2 && (
          <Polyline
            coordinates={polylineCoords}
            strokeColor={ROUTE_LINE}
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
            <View style={[styles.startMarker, { backgroundColor: swatch.green500 }]} />
          </Marker>
        )}

        {lastPoint && route.length > 1 && (
          <Marker
            coordinate={{ latitude: lastPoint.latitude, longitude: lastPoint.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={[styles.currentMarkerWrap]}>
              <View style={[styles.currentMarkerPulse, { backgroundColor: accent }]} />
              <View style={[styles.currentMarker, { backgroundColor: accent, borderColor: WHITE }]} />
            </View>
          </Marker>
        )}
      </MapView>
      </View>

      {bare && controlsTop != null ? (
        /* The live run: one column of glass buttons, top right. */
        <View style={[styles.controlColumn, { top: controlsTop }]} pointerEvents="box-none">
          {onSettings ? (
            <MapGlassButton symbol="gearshape.fill" onPress={onSettings} testID="run-settings-button" diameter={CONTROL_SIZE}>
              <TouchableOpacity style={[styles.fallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={onSettings} accessibilityRole="button" accessibilityLabel="Run settings" testID="run-settings-button">
                <PlatformIcon name="settings" size={16} color={colors.text} />
              </TouchableOpacity>
            </MapGlassButton>
          ) : null}
          {controls}
          {onExpand && !expanded ? (
            <MapGlassButton symbol="arrow.up.left.and.arrow.down.right" onPress={onExpand} testID="run-map-expand" diameter={CONTROL_SIZE}>
              <TouchableOpacity style={[styles.fallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={onExpand} accessibilityRole="button" accessibilityLabel="Expand map" testID="run-map-expand">
                <PlatformIcon name="maximize-2" size={16} color={colors.text} />
              </TouchableOpacity>
            </MapGlassButton>
          ) : null}
          {interactive ? (
            <MapGlassButton symbol="location.fill" onPress={recenter} testID="run-map-recenter-btn" diameter={CONTROL_SIZE}>
              <TouchableOpacity style={[styles.fallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={recenter} accessibilityRole="button" accessibilityLabel="Center the map on me" testID="run-map-recenter-btn">
                <PlatformIcon name="target" size={16} color={accent} />
              </TouchableOpacity>
            </MapGlassButton>
          ) : null}
          {interactive && Math.abs(((mapHeading + 180) % 360 + 360) % 360 - 180) > 2 ? (
            <View style={{ transform: [{ rotate: `${-mapHeading}deg` }] }}>
              <MapGlassButton symbol="location.north.fill" onPress={faceNorth} testID="run-map-north" diameter={CONTROL_SIZE}>
                <TouchableOpacity style={[styles.fallbackBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={faceNorth} accessibilityRole="button" accessibilityLabel="Face north" testID="run-map-north">
                  <PlatformIcon name="compass" size={16} color={accent} />
                </TouchableOpacity>
              </MapGlassButton>
            </View>
          ) : null}
        </View>
      ) : (
        <>
        {/* Back to where you are, at the close zoom. */}
        {interactive && (
          <TouchableOpacity
            style={[styles.recenterButton, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={recenter}
            activeOpacity={0.7}
            testID="run-map-recenter-btn"
            accessibilityRole="button"
            accessibilityLabel="Center the map on me"
          >
            <PlatformIcon name="target" size={18} color={accent} />
          </TouchableOpacity>
        )}

        {/* Expand to the full-screen map. */}
        {!compact && !expanded && onExpand && (
          <View style={styles.expandSlot} pointerEvents="box-none">
            <MapGlassButton symbol="arrow.up.left.and.arrow.down.right" onPress={onExpand} testID="run-map-expand" label="Expand map">
              <TouchableOpacity
                style={[styles.expandBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={onExpand}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Expand map"
                testID="run-map-expand"
              >
                <PlatformIcon name="maximize-2" size={16} color={colors.text} />
              </TouchableOpacity>
            </MapGlassButton>
          </View>
        )}
        </>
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

/** Diameter of the live run's map buttons. */
export const CONTROL_SIZE = 40;

const styles = StyleSheet.create({
  container: {
    height: 280,
    borderRadius: radiusStep.r18,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  compactContainer: {
    height: 110,
    borderRadius: radiusStep.r14,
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
    borderRadius: radiusStep.r7,
    borderWidth: 2,
    borderColor: WHITE,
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
    borderRadius: radiusStep.r18,
    opacity: 0.25,
  },
  currentMarker: {
    width: 16,
    height: 16,
    borderRadius: radius.meta,
    borderWidth: 2,
  },
  bare: { borderWidth: 0, borderRadius: radiusStep.r0 },
  controlColumn: { position: 'absolute', right: space[3], gap: space[2], alignItems: 'center' },
  fallbackBtn: { width: CONTROL_SIZE, height: CONTROL_SIZE, borderRadius: CONTROL_SIZE / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  expandSlot: { position: 'absolute', top: space[3], right: space[3] },
  expandBtn: { width: 34, height: 34, borderRadius: radiusStep.r17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  recenterButton: {
    position: 'absolute',
    bottom: space[3],
    right: space[3],
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: TOUCH_MIN / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
