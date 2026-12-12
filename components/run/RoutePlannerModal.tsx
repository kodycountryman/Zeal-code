import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import MapGlassButton from '@/components/run/MapGlassButton';
import Chip from '@/components/Chip';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { askText } from '@/services/confirm';
import { toast } from '@/services/toast';
import { isRoutingAvailable, walkingRoute } from '@/modules/zeal-route/src';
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
  routeMarkers,
  type LatLng,
  type PlannedRoute,
  type RouteKind,
} from '@/services/routePlanner';
import { defaultRouteName, saveRoute } from '@/services/savedRoutes';
import { FONT, IOS_TEXT } from '@/theme/type';
import { space } from '@/theme';
import { circle, radiusStep } from '@/theme/shape';
import { ROUTE_LINE, WHITE, black, white, withAlpha } from '@/theme/color';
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
        setBusy(false);
        setError(null);
        return;
      }
      setBusy(true);
      setError(null);
      const built = await buildRoute(points, fetchLeg, 'tap');
      if (id !== requestId.current) return;
      setBusy(false);
      if (built) setRoute(built);
      else setError(failMessage);
    },
    [fetchLeg],
  );

  const generate = useCallback(
    async (kind: 'loop' | 'out_and_back', meters: number, reshuffle: boolean) => {
      const start = waypoints[0] ?? here;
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
      setWaypoints(result.waypoints);
      const miss = (result.distanceMeters - meters) / meters;
      if (Math.abs(miss) > 0.1) {
        setError(`Closest fit is ${formatRouteDistance(result.distanceMeters, units)}. Try Shuffle for another shape.`);
      }
    },
    [fetchLeg, here, units, waypoints],
  );

  const onMapPress = useCallback(
    (event: { nativeEvent: { coordinate: LatLng } }) => {
      if (!available) return;
      const point = event.nativeEvent.coordinate;
      if (mode !== 'tap') {
        // In loop modes a tap sets the start and makes a new loop from there.
        setRoute(null);
        setWaypoints([point]);
        return;
      }
      setWaypoints((prev) => {
        const next = [...prev, point];
        void runTap(next);
        return next;
      });
    },
    [available, mode, runTap],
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
  const panelBg = isDark ? withAlpha(swatch.iosGray6, 0.92) : white(0.94);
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
            {waypoints.map((w, i) => (mode !== 'tap' && i > 0 ? null : (
              <Marker
                key={`wp-${i}-${w.latitude.toFixed(5)}-${w.longitude.toFixed(5)}`}
                coordinate={w}
                anchor={{ x: 0.5, y: 0.5 }}
                draggable={mode === 'tap'}
                tracksViewChanges={false}
                onDragEnd={(e: { nativeEvent: { coordinate: LatLng } }) => {
                  const next = waypoints.map((p, j) => (j === i ? e.nativeEvent.coordinate : p));
                  setWaypoints(next);
                  void runTap(next);
                }}
              >
                <View style={[styles.pin, { backgroundColor: i === 0 ? swatch.green500 : ROUTE_LINE, borderColor: WHITE }]} />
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

        <View style={[styles.panel, { bottom: insets.bottom + space[3], backgroundColor: panelBg }]}>
          <View style={styles.row}>
            {MODES.map((m) => (
              <Chip
                key={m.key}
                label={m.label}
                variant="selectable"
                selected={mode === m.key}
                onPress={() => pickMode(m.key)}
                style={styles.flex}
                testID={`planner-mode-${m.key}`}
              />
            ))}
          </View>

          {loopMode && (
            <>
              <View style={styles.row}>
                {LOOP_PRESETS.map((p) => (
                  <Chip
                    key={p.label}
                    label={p.label}
                    variant="selectable"
                    selected={Math.abs(targetMeters - p.meters) < 1}
                    onPress={() => pickTarget(p.meters)}
                    style={styles.flex}
                  />
                ))}
              </View>
              <View style={styles.stepper}>
                <TouchableOpacity style={roundBtn} onPress={() => stepTarget(-1)} accessibilityRole="button" accessibilityLabel="Shorter" testID="planner-shorter">
                  <PlatformIcon name="minus" size={18} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.stepperValue, { color: colors.text }]}>{targetLabel}</Text>
                <TouchableOpacity style={roundBtn} onPress={() => stepTarget(1)} accessibilityRole="button" accessibilityLabel="Longer" testID="planner-longer">
                  <PlatformIcon name="plus" size={18} color={colors.text} />
                </TouchableOpacity>
              </View>
            </>
          )}

          <View style={styles.statsRow}>
            {route ? (
              <Text style={[styles.stats, { color: colors.text }]} testID="planner-stats">
                {formatRouteDistance(route.distanceMeters, units)}
                <Text style={{ color: colors.textMuted }}>{`  ·  ${formatRouteDuration(durationSec)}`}</Text>
              </Text>
            ) : (
              <Text style={[styles.hint, { color: colors.textMuted }]}>
                {!available
                  ? 'Route planning needs the latest version of the app.'
                  : loopMode
                    ? waypoints.length || here
                      ? 'Pick a distance. Tap the map to move the start.'
                      : 'Allow location, or tap the map to choose a start.'
                    : 'Tap the map to add points. The line follows streets and paths.'}
              </Text>
            )}
            {busy && <ActivityIndicator color={colors.textMuted} />}
          </View>
          {error && <Text style={[styles.error, { color: colors.textMuted }]}>{error}</Text>}

          <View style={styles.row}>
            {loopMode ? (
              <Button
                label="Shuffle"
                icon="shuffle"
                variant="secondary"
                size="md"
                onPress={() => void generate(mode as 'loop' | 'out_and_back', targetMeters, true)}
                disabled={busy}
                testID="planner-shuffle"
              />
            ) : (
              <Button label="Undo" icon="rotate-ccw" variant="secondary" size="md" onPress={undo} disabled={waypoints.length === 0 || busy} testID="planner-undo" />
            )}
            <Button label="Clear" variant="secondary" size="md" onPress={clear} disabled={!route && waypoints.length === 0} testID="planner-clear" />
            <Button label="Save" icon="save" variant="primary" size="md" onPress={save} disabled={!route || busy} testID="planner-save" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topRow: { position: 'absolute', left: space[3], right: space[3], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { ...circle(34), borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', left: space[3], right: space[3], borderRadius: radiusStep.r26, padding: space[3], gap: space[3] },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  flex: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[4] },
  stepperValue: { ...IOS_TEXT.title3, ...FONT.bold, minWidth: 96, textAlign: 'center', fontVariant: ['tabular-nums'] },
  statsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  stats: { ...IOS_TEXT.title2, ...FONT.bold, fontVariant: ['tabular-nums'] },
  hint: { ...IOS_TEXT.subheadline, ...FONT.regular, flex: 1 },
  error: { ...IOS_TEXT.footnote, ...FONT.regular },
  pin: { ...circle(16), borderWidth: 2 },
  mile: { ...circle(20), borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  mileText: { ...IOS_TEXT.caption1, ...FONT.bold, color: black(1) },
});
