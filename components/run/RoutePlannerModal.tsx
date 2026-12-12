import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import MapGlassButton from '@/components/run/MapGlassButton';
import GlassCard from '@/components/GlassCard';
import GlassSegments from '@/components/run/GlassSegments';
import GlassIconButton from '@/components/run/GlassIconButton';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { askText } from '@/services/confirm';
import { toast } from '@/services/toast';
import { isRoutingAvailable, nearbyPlaces, walkingRoute, type NearbyPlace } from '@/modules/zeal-route/src';
import {
  LOOP_PRESETS,
  METERS_PER_KM,
  METERS_PER_MILE,
  buildRoute,
  cachedLegFetcher,
  estimateDurationSec,
  formatRouteDistance,
  formatRouteDuration,
  generateLoop,
  generateOutAndBack,
  legFromNative,
  nextBearing,
  distanceMeters,
  routeMarkers,
  snapToPath,
  type LatLng,
  type PlannedRoute,
  type RouteKind,
} from '@/services/routePlanner';
import { defaultRouteName, saveRoute } from '@/services/savedRoutes';
import { FONT, IOS_TEXT } from '@/theme/type';
import { space } from '@/theme';
import { circle, radiusStep } from '@/theme/shape';
import { ROUTE_LINE, WHITE, black } from '@/theme/color';
import { swatch } from '@/theme/palette';

function loadMaps(): any {
  try {
    return require('react-native-maps');
  } catch {
    return null;
  }
}

type Mode = RouteKind;
const MODES: { key: Mode; label: string }[] = [
  { key: 'tap', label: 'Tap points' },
  { key: 'loop', label: 'Loop' },
  { key: 'out_and_back', label: 'Out and back' },
];
/** Shuffle and the stepper wait this long between Apple requests. */
const MIN_GAP_MS = 1200;

interface Props {
  visible: boolean;
  onClose: () => void;
  units: 'imperial' | 'metric';
  /** The runner's usual pace in seconds per meter, for the time estimate. */
  paceSecPerMeter: number | null;
  hasPro: boolean;
  /** A free user touched a Pro action (loops, save, saved routes). */
  onProGate: () => void;
  onOpenSaved: () => void;
  /** Follow this route on the next run (guided turns). Pro. */
  onRunRoute: (route: PlannedRoute) => void;
  /** Open with this route already drawn (a saved route, or a past run). */
  initialRoute?: PlannedRoute | null;
}

/** Full-screen route planner: tap points that snap to streets, or make a loop / out and back. */
export default function RoutePlannerModal({
  visible,
  onClose,
  units,
  paceSecPerMeter,
  hasPro,
  onProGate,
  onOpenSaved,
  onRunRoute,
  initialRoute,
}: Props) {
  const { colors, isDark } = useZealTheme();
  const insets = useSafeAreaInsets();
  const Maps = useMemo(() => loadMaps(), []);
  const mapRef = useRef<any>(null);
  const fetchLeg = useMemo(
    () =>
      cachedLegFetcher(async (from, to) => {
        const leg = await walkingRoute(from, to);
        return leg ? legFromNative(leg) : null;
      }),
    [],
  );

  const [mode, setMode] = useState<Mode>('tap');
  const [waypoints, setWaypoints] = useState<LatLng[]>([]);
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [here, setHere] = useState<LatLng | null>(null);
  const [targetMeters, setTargetMeters] = useState(5000);
  const [places, setPlaces] = useState<NearbyPlace[]>([]);
  const [place, setPlace] = useState<NearbyPlace | null>(null);
  const placesCenter = useRef<LatLng | null>(null);
  const placesAt = useRef(0);
  const bearing = useRef<number | null>(null);
  const requestId = useRef(0);
  const lastRequestAt = useRef(0);
  const available = useMemo(() => isRoutingAvailable(), []);
  const unitMeters = units === 'imperial' ? METERS_PER_MILE : METERS_PER_KM;

  // Open fresh, or with the route that was handed in.
  useEffect(() => {
    if (!visible) return;
    requestId.current++;
    setError(null);
    setBusy(false);
    bearing.current = null;
    setPlace(null);
    if (initialRoute) {
      setRoute(initialRoute);
      setWaypoints(initialRoute.waypoints);
      setMode('tap');
    } else {
      setRoute(null);
      setWaypoints([]);
      setMode('tap');
    }
  }, [visible, initialRoute]);

  // Where you are, to start loops and to center the map.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) return;
      const last = await Location.getLastKnownPositionAsync();
      if (!cancelled && last) setHere({ latitude: last.coords.latitude, longitude: last.coords.longitude });
      const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!cancelled) setHere({ latitude: now.coords.latitude, longitude: now.coords.longitude });
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible]);

  // Trails and parks around the map, from Apple Maps. Refreshed when the map moves far.
  const loadPlaces = useCallback((center: LatLng) => {
    const last = placesCenter.current;
    if (last && distanceMeters(last, center) < 3000) return;
    if (Date.now() - placesAt.current < 2500) return;
    placesCenter.current = center;
    placesAt.current = Date.now();
    void nearbyPlaces(center, 10000).then((found) => {
      setPlaces((prev) => {
        const seen = new Set(found.map((f) => `${f.name}|${f.latitude.toFixed(3)}`));
        return [...found, ...prev.filter((p) => !seen.has(`${p.name}|${p.latitude.toFixed(3)}`))].slice(0, 40);
      });
    });
  }, []);
  useEffect(() => {
    if (visible && here && available) loadPlaces(here);
  }, [visible, here, available, loadPlaces]);

  const driveTo = useCallback((target: NearbyPlace) => {
    const url = `http://maps.apple.com/?daddr=${target.latitude},${target.longitude}&dirflg=d&q=${encodeURIComponent(target.name)}`;
    void Linking.openURL(url).catch(() => toast.error('Could not open Maps'));
  }, []);

  const fitToRoute = useCallback((points: LatLng[]) => {
    if (points.length < 2) return;
    try {
      mapRef.current?.fitToCoordinates(points, {
        edgePadding: { top: 120, right: 48, bottom: 360, left: 48 },
        animated: true,
      });
    } catch {
      // The map isn't ready yet; the next route change tries again.
    }
  }, []);

  useEffect(() => {
    if (route) fitToRoute(route.points);
  }, [route, fitToRoute]);

  const showHere = useCallback(() => {
    if (!here || route || waypoints.length) return;
    try {
      mapRef.current?.animateToRegion({ ...here, latitudeDelta: 0.012, longitudeDelta: 0.012 }, 400);
    } catch {
      // Not ready.
    }
  }, [here, route, waypoints.length]);
  useEffect(showHere, [showHere]);

  const failMessage = 'No walking route found there. Try a different spot.';

  const runTap = useCallback(
    async (points: LatLng[]) => {
      const id = ++requestId.current;
      if (points.length < 2) {
        setRoute(null);
        setError(null);
        if (points.length === 1) {
          setBusy(true);
          const snapped = await snapToPath(points[0], fetchLeg);
          if (id !== requestId.current) return;
          setBusy(false);
          if (snapped) setWaypoints([snapped]);
        } else {
          setBusy(false);
        }
        return;
      }
      setBusy(true);
      setError(null);
      const built = await buildRoute(points, fetchLeg, 'tap');
      if (id !== requestId.current) return;
      setBusy(false);
      if (built) {
        setRoute(built);
        setWaypoints(built.waypoints); // pins sit on the path
      } else {
        setError(failMessage);
      }
    },
    [fetchLeg],
  );

  const generate = useCallback(
    async (kind: 'loop' | 'out_and_back', meters: number, reshuffle: boolean, startOverride?: LatLng) => {
      const start = startOverride ?? waypoints[0] ?? here;
      if (!start) {
        setError('Allow location, or tap the map to choose a start.');
        return;
      }
      const wait = MIN_GAP_MS - (Date.now() - lastRequestAt.current);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastRequestAt.current = Date.now();
      const id = ++requestId.current;
      setBusy(true);
      setError(null);
      if (reshuffle || bearing.current == null) bearing.current = nextBearing(bearing.current);
      const make = kind === 'loop' ? generateLoop : generateOutAndBack;
      const result = await make(start, meters, fetchLeg, { bearingRad: bearing.current ?? undefined });
      if (id !== requestId.current) return;
      setBusy(false);
      if (!result) {
        setError(failMessage);
        return;
      }
      setRoute(result);
      setWaypoints([result.waypoints[0]]);
      const miss = (result.distanceMeters - meters) / meters;
      if (Math.abs(miss) > 0.1) {
        setError(`Closest fit is ${formatRouteDistance(result.distanceMeters, units)}. Try Shuffle for another shape.`);
      }
    },
    [fetchLeg, here, units, waypoints],
  );

  const moveStart = useCallback(
    async (raw: LatLng) => {
      // Loop modes: the start snaps to a path and a new loop is made from it.
      const id = ++requestId.current;
      setBusy(true);
      setError(null);
      const snapped = (await snapToPath(raw, fetchLeg)) ?? raw;
      if (id !== requestId.current) return;
      setRoute(null);
      setWaypoints([snapped]);
      if (mode !== 'tap') void generate(mode as 'loop' | 'out_and_back', targetMeters, true, snapped);
    },
    [fetchLeg, generate, mode, targetMeters],
  );

  const onMapPress = useCallback(
    async (event: { nativeEvent: { coordinate: LatLng } }) => {
      if (!available) return;
      setPlace(null);
      const raw = event.nativeEvent.coordinate;
      if (mode !== 'tap') {
        void moveStart(raw);
        return;
      }
      // Magnetic: the new point lands on the nearest street or path.
      const point = (await snapToPath(raw, fetchLeg)) ?? raw;
      setWaypoints((prev) => {
        const next = [...prev, point];
        void runTap(next);
        return next;
      });
    },
    [available, fetchLeg, mode, moveStart, runTap],
  );

  const pickMode = useCallback(
    (next: Mode) => {
      if (next !== 'tap' && !hasPro) {
        onProGate();
        return;
      }
      if (next === mode) return;
      requestId.current++;
      setBusy(false);
      setError(null);
      setMode(next);
      setRoute(null);
      // Keep the first point as the start of a loop; tap mode starts over.
      setWaypoints((prev) => (prev.length ? [prev[0]] : []));
      if (next !== 'tap') void generate(next, targetMeters, true);
    },
    // generate changes with waypoints; the mode switch should use the latest start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasPro, mode, onProGate, targetMeters, here, waypoints],
  );

  const pickTarget = useCallback(
    (meters: number) => {
      setTargetMeters(meters);
      if (mode !== 'tap') void generate(mode, meters, false);
    },
    [generate, mode],
  );

  const stepTarget = useCallback(
    (direction: 1 | -1) => {
      const stepped = Math.max(unitMeters * 0.5, targetMeters + direction * unitMeters * 0.5);
      pickTarget(Math.min(stepped, 50 * unitMeters));
    },
    [pickTarget, targetMeters, unitMeters],
  );

  const undo = useCallback(() => {
    setWaypoints((prev) => {
      const next = prev.slice(0, -1);
      void runTap(next);
      return next;
    });
  }, [runTap]);

  const clear = useCallback(() => {
    requestId.current++;
    setWaypoints([]);
    setRoute(null);
    setBusy(false);
    setError(null);
  }, []);

  const save = useCallback(() => {
    if (!route) return;
    if (!hasPro) {
      onProGate();
      return;
    }
    askText({
      title: 'Save route',
      message: 'Name this route',
      defaultValue: route.name || defaultRouteName(route, units),
      confirmLabel: 'Save',
      onSubmit: (value) => {
        const name = value.trim() || defaultRouteName(route, units);
        void saveRoute({ ...route, name }).then(() => toast.success('Route saved'));
      },
    });
  }, [hasPro, onProGate, route, units]);

  const openSaved = useCallback(() => {
    if (!hasPro) {
      onProGate();
      return;
    }
    onOpenSaved();
  }, [hasPro, onOpenSaved, onProGate]);

  const markers = useMemo(() => (route ? routeMarkers(route.points, units) : []), [route, units]);
  const durationSec = route ? estimateDurationSec(route.distanceMeters, paceSecPerMeter) : 0;
  const roundBtn = [styles.btn, { backgroundColor: colors.card, borderColor: colors.border }];
  const loopMode = mode !== 'tap';
  const targetLabel = formatRouteDistance(targetMeters, units);

  if (!Maps) return null;
  const { default: MapView, Polyline, Marker, PROVIDER_GOOGLE } = Maps;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {visible && (
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
            showsUserLocation
            showsMyLocationButton={false}
            showsCompass
            toolbarEnabled={false}
            onPress={onMapPress}
            onMapReady={showHere}
            onRegionChangeComplete={(r: { latitude: number; longitude: number }) => loadPlaces({ latitude: r.latitude, longitude: r.longitude })}
            loadingEnabled
            loadingBackgroundColor={isDark ? swatch.gray875 : swatch.gray25}
          >
            {route && route.points.length >= 2 && (
              <Polyline coordinates={route.points} strokeColor={ROUTE_LINE} strokeWidth={5} lineCap="round" lineJoin="round" />
            )}
            {markers.map((m) => (
              <Marker key={`mile-${m.label}`} coordinate={m} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                <View style={[styles.mile, { backgroundColor: WHITE, borderColor: ROUTE_LINE }]}>
                  <Text style={styles.mileText}>{m.label}</Text>
                </View>
              </Marker>
            ))}
            {places.map((pl) => (
              <Marker
                key={`place-${pl.name}-${pl.latitude.toFixed(4)}`}
                coordinate={pl}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
                onPress={(e: { stopPropagation?: () => void }) => {
                  e.stopPropagation?.();
                  setPlace(pl);
                }}
              >
                <View style={[styles.place, { backgroundColor: swatch.green500, borderColor: WHITE }]}>
                  <PlatformIcon name={pl.kind === 'trail' ? 'footprints' : 'leaf'} size={13} color={WHITE} />
                </View>
              </Marker>
            ))}
            {waypoints.map((w, i) => (mode !== 'tap' && i > 0 ? null : (
              <Marker
                key={`wp-${i}-${w.latitude.toFixed(5)}-${w.longitude.toFixed(5)}`}
                coordinate={w}
                anchor={{ x: 0.5, y: 0.5 }}
                draggable
                tracksViewChanges={false}
                onDragEnd={(e: { nativeEvent: { coordinate: LatLng } }) => {
                  const dropped = e.nativeEvent.coordinate;
                  if (mode !== 'tap') {
                    void moveStart(dropped);
                    return;
                  }
                  const next = waypoints.map((p, j) => (j === i ? dropped : p));
                  setWaypoints(next);
                  void runTap(next);
                }}
              >
                <View style={styles.pinHit}>
                  <View style={[styles.pin, { backgroundColor: i === 0 ? swatch.green500 : ROUTE_LINE, borderColor: WHITE }]} />
                </View>
              </Marker>
            )))}
          </MapView>
        )}

        <View style={[styles.topRow, { top: insets.top + space[2] }]} pointerEvents="box-none">
          <MapGlassButton symbol="xmark" onPress={onClose} testID="planner-close">
            <TouchableOpacity style={roundBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close planner" testID="planner-close">
              <PlatformIcon name="x" size={18} color={colors.text} />
            </TouchableOpacity>
          </MapGlassButton>
          <MapGlassButton symbol="bookmark" onPress={openSaved} testID="planner-saved">
            <TouchableOpacity style={roundBtn} onPress={openSaved} accessibilityRole="button" accessibilityLabel="Saved routes" testID="planner-saved">
              <PlatformIcon name="bookmark" size={18} color={colors.text} />
            </TouchableOpacity>
          </MapGlassButton>
        </View>

        {place && (
          <GlassCard shell radius={radiusStep.r26} style={[styles.placeCard, { top: insets.top + space[2] + 52 }]}>
            <View style={styles.placeText}>
              <Text style={[styles.placeName, { color: colors.text }]} numberOfLines={1}>{place.name}</Text>
              <Text style={[styles.placeMeta, { color: colors.textMuted }]}>
                {`${place.kind === 'trail' ? 'Trail' : 'Park'}  ·  ${formatRouteDistance(here ? distanceMeters(here, place) : place.distanceMeters, units)} away`}
              </Text>
            </View>
            <View style={styles.placeActions}>
              <Button label="Directions" icon="compass" variant="secondary" size="sm" onPress={() => driveTo(place)} testID="planner-place-directions" />
              <Button
                label="Plan here"
                icon="footprints"
                variant="primary"
                size="sm"
                onPress={() => {
                  const target = place;
                  setPlace(null);
                  try {
                    mapRef.current?.animateToRegion({ latitude: target.latitude, longitude: target.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400);
                  } catch {
                    // Map not ready.
                  }
                  void moveStart(target);
                }}
                testID="planner-place-plan"
              />
            </View>
          </GlassCard>
        )}

        <GlassCard shell radius={radiusStep.r30} style={[styles.panel, { bottom: insets.bottom + space[3] }]}>
          <GlassSegments
            options={MODES.map((m) => ({ key: m.key, label: m.label, testID: `planner-mode-${m.key}` }))}
            value={mode}
            onChange={pickMode}
          />

          {loopMode && (
            <GlassSegments
              compact
              options={LOOP_PRESETS.map((p) => ({ key: p.label, label: p.label }))}
              value={LOOP_PRESETS.find((p) => Math.abs(targetMeters - p.meters) < 1)?.label ?? null}
              onChange={(label) => {
                const preset = LOOP_PRESETS.find((p) => p.label === label);
                if (preset) pickTarget(preset.meters);
              }}
            />
          )}

          <View style={styles.infoRow}>
            <View style={styles.infoText}>
              {route ? (
                <Text style={[styles.stats, { color: colors.text }]} testID="planner-stats">
                  {formatRouteDistance(route.distanceMeters, units)}
                  <Text style={[styles.statsTime, { color: colors.textMuted }]}>{`  ${formatRouteDuration(durationSec)}`}</Text>
                </Text>
              ) : (
                <Text style={[styles.hint, { color: colors.textMuted }]}>
                  {!available
                    ? 'Route planning needs the latest version of the app.'
                    : loopMode
                      ? waypoints.length || here
                        ? 'Pick a distance, or tap the map to move the start.'
                        : 'Allow location, or tap the map to choose a start.'
                      : 'Tap the map to add points. The line follows streets and paths.'}
                </Text>
              )}
              {error ? <Text style={[styles.error, { color: colors.textMuted }]}>{error}</Text> : null}
            </View>
            {busy && <ActivityIndicator color={colors.textMuted} />}
            {loopMode && (
              <View style={styles.stepper}>
                <GlassIconButton icon="minus" label="Shorter" onPress={() => stepTarget(-1)} testID="planner-shorter" />
                <Text style={[styles.stepperValue, { color: colors.text }]}>{targetLabel}</Text>
                <GlassIconButton icon="plus" label="Longer" onPress={() => stepTarget(1)} testID="planner-longer" />
              </View>
            )}
          </View>

          <View style={styles.actions}>
            {loopMode ? (
              <GlassIconButton
                icon="shuffle"
                label="Shuffle"
                onPress={() => void generate(mode as 'loop' | 'out_and_back', targetMeters, true)}
                disabled={busy}
                testID="planner-shuffle"
              />
            ) : (
              <GlassIconButton icon="rotate-ccw" label="Undo" onPress={undo} disabled={waypoints.length === 0 || busy} testID="planner-undo" />
            )}
            <GlassIconButton icon="trash" label="Clear" onPress={clear} disabled={!route && waypoints.length === 0} testID="planner-clear" />
            <View style={styles.flex}>
              <Button label="Save route" icon="save" variant="secondary" size="md" fullWidth onPress={save} disabled={!route || busy} testID="planner-save" />
            </View>
          </View>
          <Button
            label="Run this route"
            icon="play"
            variant="primary"
            size="md"
            fullWidth
            onPress={() => {
              if (!route) return;
              if (!hasPro) onProGate();
              else onRunRoute(route);
            }}
            disabled={!route || busy}
            testID="planner-run"
          />
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topRow: { position: 'absolute', left: space[3], right: space[3], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { ...circle(34), borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', left: space[3], right: space[3], padding: space[3], gap: space[3] },
  flex: { flex: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 44 },
  infoText: { flex: 1, gap: 2 },
  stats: { ...IOS_TEXT.title2, ...FONT.bold, fontVariant: ['tabular-nums'] },
  statsTime: { ...IOS_TEXT.callout, ...FONT.medium },
  hint: { ...IOS_TEXT.subheadline, ...FONT.regular },
  error: { ...IOS_TEXT.caption1, ...FONT.regular },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepperValue: { ...IOS_TEXT.subheadline, ...FONT.semibold, minWidth: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  pin: { ...circle(16), borderWidth: 2 },
  pinHit: { ...circle(36), alignItems: 'center', justifyContent: 'center' },
  place: { ...circle(26), borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  placeCard: { position: 'absolute', left: space[3], right: space[3], padding: space[3], gap: space[2] },
  placeText: { gap: 2 },
  placeName: { ...IOS_TEXT.headline, ...FONT.semibold },
  placeMeta: { ...IOS_TEXT.footnote, ...FONT.regular },
  placeActions: { flexDirection: 'row', gap: space[2] },
  mile: { ...circle(20), borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  mileText: { ...IOS_TEXT.caption1, ...FONT.bold, color: black(1) },
});
