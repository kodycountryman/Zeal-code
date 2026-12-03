import React, { forwardRef, useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PlatformIcon } from '@/components/PlatformIcon';
import { RunLog, METERS_PER_MILE, METERS_PER_KM, RoutePoint } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { FONT, TYPE_SIZE } from '@/theme/type';

// Phase 9: real-map background. Lazy-load react-native-maps so the bundle
// still loads in Expo Go (where we fall back to the SVG-only renderer).
function loadMaps(): any {
  try { return require('react-native-maps'); }
  catch { return null; }
}

// Dark map style matching the share-card aesthetic. Used for Google Maps
// (Android). Apple Maps on iOS will follow the system dark mode.
const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: swatch.gray925 }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: swatch.gray925 }] },
  { elementType: 'labels.text.fill', stylers: [{ color: swatch.gray450 }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: swatch.gray750 }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: swatch.gray925 }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: swatch.gray650 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: swatch.navy850 }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: swatch.slate700 }] },
];

export type ShareCardFormat = 'square' | 'story';

interface Props {
  log: RunLog;
  format: ShareCardFormat;
  /** Accent color driving the gradient + route line. */
  accent?: string;
  /** Whether to render the SVG route path. Defaults to true. */
  showRoute?: boolean;
  /** Whether to render native map tiles behind the route. */
  showMap?: boolean;
  /** Whether to add split markers and a compact split strip. */
  showSplits?: boolean;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

function formatDistance(meters: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') return `${(meters / METERS_PER_KM).toFixed(2)}`;
  return `${(meters / METERS_PER_MILE).toFixed(2)}`;
}

function formatDuration(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = Math.floor(totalSeconds % 60);
  if (hrs > 0) return `${hrs}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatPaceForUnit(secondsPerMeter: number, units: 'imperial' | 'metric'): string {
  const perUnit = units === 'metric' ? paceToSecondsPerKm(secondsPerMeter) : paceToSecondsPerMile(secondsPerMeter);
  return formatPace(perUnit);
}

/**
 * Build a normalized SVG path for the route polyline scaled to fit into the
 * card's route-preview area. Returns the path data plus the bounding box used
 * for sizing, or null if the route is too short.
 */
function distanceBetween(a: RoutePoint, b: RoutePoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(a.latitude);
  const phi2 = toRad(b.latitude);
  const dPhi = toRad(b.latitude - a.latitude);
  const dLambda = toRad(b.longitude - a.longitude);
  const ha = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(ha), Math.sqrt(1 - ha));
}

function findRouteSplitMarkers(log: RunLog): { latitude: number; longitude: number; label: string }[] {
  if (log.route.length < 2 || log.splits.length === 0) return [];
  const unitDistance = log.splitUnit === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
  const markers: { latitude: number; longitude: number; label: string }[] = [];
  let cumulative = 0;
  let nextMarkerAt = unitDistance;
  let nextIndex = 1;

  for (let i = 1; i < log.route.length && nextIndex <= log.splits.length; i++) {
    const a = log.route[i - 1];
    const b = log.route[i];
    const segmentDistance = distanceBetween(a, b);
    cumulative += segmentDistance;

    while (cumulative >= nextMarkerAt && segmentDistance > 0 && nextIndex <= log.splits.length) {
      const overshoot = cumulative - nextMarkerAt;
      const t = 1 - overshoot / segmentDistance;
      markers.push({
        latitude: a.latitude + (b.latitude - a.latitude) * t,
        longitude: a.longitude + (b.longitude - a.longitude) * t,
        label: String(nextIndex),
      });
      nextIndex += 1;
      nextMarkerAt += unitDistance;
    }
  }
  return markers;
}

function buildNormalizedRouteArtwork(
  log: RunLog,
  targetW: number,
  targetH: number,
): { path: string; splitMarkers: { x: number; y: number; label: string }[] } | null {
  if (log.route.length < 2) return null;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of log.route) {
    if (p.latitude < minLat) minLat = p.latitude;
    if (p.latitude > maxLat) maxLat = p.latitude;
    if (p.longitude < minLon) minLon = p.longitude;
    if (p.longitude > maxLon) maxLon = p.longitude;
  }
  const latRange = maxLat - minLat;
  const lonRange = maxLon - minLon;
  if (latRange === 0 && lonRange === 0) return null;

  // Preserve aspect ratio via the larger of the two dimensions
  const scale = Math.min(
    targetW / Math.max(lonRange, 0.0001),
    targetH / Math.max(latRange, 0.0001),
  ) * 0.85;

  const offsetX = (targetW - lonRange * scale) / 2;
  const offsetY = (targetH - latRange * scale) / 2;

  const toPoint = (latitude: number, longitude: number) => {
    const x = offsetX + (longitude - minLon) * scale;
    const y = offsetY + (maxLat - latitude) * scale;
    return { x, y };
  };

  const path = log.route
    .map((p, i) => {
      // Longitude → X, Latitude → Y (flipped because screen Y grows downward)
      const { x, y } = toPoint(p.latitude, p.longitude);
      const cmd = i === 0 ? 'M' : 'L';
      return `${cmd} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');

  const splitMarkers = findRouteSplitMarkers(log).map((marker) => {
    const point = toPoint(marker.latitude, marker.longitude);
    return { ...point, label: marker.label };
  });

  return { path, splitMarkers };
}

/**
 * Shareable run summary card. The ref is used by react-native-view-shot to
 * capture the rendered JSX as a PNG for the native share sheet.
 */
const ShareCard = forwardRef<View, Props>(({ log, format, accent = BRAND_ORANGE, showRoute = true, showMap = true, showSplits = false }, ref) => {
  const baseWidth = format === 'story' ? 360 : 360;
  const baseHeight = format === 'story' ? 640 : 360;

  const distance = useMemo(() => formatDistance(log.distanceMeters, log.splitUnit), [log]);
  const distanceUnit = log.splitUnit === 'metric' ? 'km' : 'mi';
  const time = useMemo(() => formatDuration(log.durationSeconds), [log]);
  const pace = useMemo(() => formatPaceForUnit(log.averagePaceSecondsPerMeter, log.splitUnit), [log]);
  const paceUnit = log.splitUnit === 'metric' ? '/km' : '/mi';

  const dateLabel = useMemo(() => {
    const d = new Date(log.startTime);
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }, [log]);

  // Route path sized for the card
  const routeAreaW = baseWidth - 48;
  const routeAreaH = format === 'story'
    ? (showSplits ? 210 : 240)
    : (showSplits ? 112 : 140);
  const routeArtwork = useMemo(() => buildNormalizedRouteArtwork(log, routeAreaW, routeAreaH), [log, routeAreaW, routeAreaH]);
  const shouldShowFallbackRoute = !showMap || !hasMapsModule();

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[
        styles.card,
        {
          width: baseWidth,
          height: baseHeight,
        },
      ]}
    >
      <LinearGradient
        colors={[swatch.gray925, swatch.gray875, swatch.gray950]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Accent glow */}
      <View
        style={[
          styles.glow,
          {
            backgroundColor: accent,
            width: baseWidth * 1.2,
            height: baseWidth * 1.2,
            top: -baseWidth * 0.55,
            left: -baseWidth * 0.1,
            borderRadius: baseWidth * 0.6,
          },
        ]}
      />

      <View style={[styles.cardInner, format === 'story' && styles.cardInnerStory]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerBadge}>
            <PlatformIcon name="figure-run" size={14} color={accent} />
            <Text style={[styles.headerBadgeText, { color: accent }]}>RUN</Text>
          </View>
          <Text style={styles.dateLabel}>{dateLabel}</Text>
        </View>

        {/* Hero distance */}
        <View style={[styles.hero, format === 'story' && { marginTop: 12 }]}>
          <Text style={styles.heroValue}>{distance}</Text>
          <Text style={styles.heroUnit}>{distanceUnit}</Text>
        </View>

        {/* Route — Phase 9: real map tiles when available, SVG fallback otherwise */}
        {showRoute && log.route.length >= 2 && routeArtwork && (
          <View style={[styles.routeWrap, { width: routeAreaW, height: routeAreaH, backgroundColor: showMap ? 'transparent' : white(0.06) }]}>
            {showMap && (
              <RouteMapBackground
                route={log.route}
                width={routeAreaW}
                height={routeAreaH}
                accent={accent}
                showSplits={showSplits}
                splitMarkers={findRouteSplitMarkers(log)}
              />
            )}
            {shouldShowFallbackRoute && (
              <RoutePathRenderer
                path={routeArtwork.path}
                width={routeAreaW}
                height={routeAreaH}
                color={accent}
                splitMarkers={showSplits ? routeArtwork.splitMarkers : []}
              />
            )}
          </View>
        )}

        {showSplits && log.splits.length > 0 && (
          <SplitSummaryStrip log={log} accent={accent} compact={format !== 'story'} />
        )}

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: accent }]}>{time}</Text>
            <Text style={styles.statLabel}>TIME</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: accent }]}>{pace}<Text style={styles.statValueSuffix}>{paceUnit}</Text></Text>
            <Text style={styles.statLabel}>PACE</Text>
          </View>
          {(log.calories ?? 0) > 0 && (
            <>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={[styles.statValue, { color: accent }]}>{log.calories}</Text>
                <Text style={styles.statLabel}>CAL</Text>
              </View>
            </>
          )}
        </View>

        {/* Branding footer */}
        <View style={styles.footer}>
          <Text style={styles.wordmark}>zeal</Text>
          <Text style={[styles.wordmarkPlus, { color: accent }]}>+</Text>
        </View>
      </View>
    </View>
  );
});

ShareCard.displayName = 'ShareCard';

export default ShareCard;

// ─── Route renderers ────────────────────────────────────────────────────
// SVG fallback (Expo Go / no native maps): just the polyline on the gradient.
// MapView (dev build): real map tiles with the route overlaid as a Polyline.
// Both kept in the same file so view-shot captures them as part of the card.

import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { WHITE, BRAND_ORANGE, white, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep, radius } from '@/theme/shape';

function RoutePathRenderer({
  path,
  width,
  height,
  color,
  splitMarkers = [],
}: {
  path: string;
  width: number;
  height: number;
  color: string;
  splitMarkers?: { x: number; y: number; label: string }[];
}) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path
        d={path}
        stroke={color}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {splitMarkers.map(marker => (
        <React.Fragment key={marker.label}>
          <Circle cx={marker.x} cy={marker.y} r={10} fill={swatch.gray925} stroke={color} strokeWidth={2} />
          <SvgText
            x={marker.x}
            y={marker.y + 3.5}
            fill={color}
            fontSize={10}
            fontWeight="800"
            textAnchor="middle"
          >
            {marker.label}
          </SvgText>
        </React.Fragment>
      ))}
    </Svg>
  );
}

function SplitSummaryStrip({ log, accent, compact }: { log: RunLog; accent: string; compact: boolean }) {
  const visibleSplits = log.splits.slice(0, compact ? 4 : 6);
  const remaining = log.splits.length - visibleSplits.length;
  const unitLabel = log.splitUnit === 'metric' ? 'K' : 'M';

  return (
    <View style={styles.splitStrip}>
      {visibleSplits.map(split => (
        <View key={split.index} style={styles.splitPill}>
          <Text style={[styles.splitPillIndex, { color: accent }]}>{unitLabel}{split.index}</Text>
          <Text style={styles.splitPillPace}>{formatPaceForUnit(split.paceSecondsPerMeter, log.splitUnit)}</Text>
        </View>
      ))}
      {remaining > 0 && (
        <View style={styles.splitPill}>
          <Text style={[styles.splitPillIndex, { color: accent }]}>+{remaining}</Text>
          <Text style={styles.splitPillPace}>more</Text>
        </View>
      )}
    </View>
  );
}

// Module-level cached load — avoids re-requiring on every render.
let _cachedMaps: any = undefined;
function getMapsModule(): any {
  if (_cachedMaps === undefined) _cachedMaps = loadMaps();
  return _cachedMaps;
}
function hasMapsModule(): boolean {
  return getMapsModule() !== null;
}

/**
 * Real-map background for the share card. Renders a MapView framed to the
 * route's bounding box with the route as a Polyline overlay. The map is
 * mounted alongside the rest of the card so view-shot captures it; the
 * off-screen ShareCard render in RunSummary keeps the map mounted from the
 * moment the summary opens, giving tiles plenty of time to load before
 * the user taps Share.
 */
function RouteMapBackground({
  route,
  width,
  height,
  accent,
  showSplits,
  splitMarkers,
}: {
  route: RoutePoint[];
  width: number;
  height: number;
  accent: string;
  showSplits: boolean;
  splitMarkers: { latitude: number; longitude: number; label: string }[];
}) {
  const Maps = getMapsModule();
  if (!Maps || route.length < 2) return null;
  const { default: MapView, Marker, Polyline, PROVIDER_GOOGLE } = Maps;

  // Region computed to fit the entire route with a little padding
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of route) {
    if (p.latitude < minLat) minLat = p.latitude;
    if (p.latitude > maxLat) maxLat = p.latitude;
    if (p.longitude < minLon) minLon = p.longitude;
    if (p.longitude > maxLon) maxLon = p.longitude;
  }
  const latDelta = Math.max((maxLat - minLat) * 1.4, 0.002);
  const lonDelta = Math.max((maxLon - minLon) * 1.4, 0.002);
  const region = {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLon + maxLon) / 2,
    latitudeDelta: latDelta,
    longitudeDelta: lonDelta,
  };

  const polylineCoords = route.map(p => ({ latitude: p.latitude, longitude: p.longitude }));

  return (
    <View style={[StyleSheet.absoluteFill, { width, height, overflow: 'hidden', borderRadius: radius.sub }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={region}
        // Snapshot-friendly: disable any UI chrome
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsMyLocationButton={false}
        showsUserLocation={false}
        showsTraffic={false}
        showsBuildings
        toolbarEnabled={false}
        loadingEnabled
        loadingBackgroundColor={swatch.gray925}
        customMapStyle={Platform.OS === 'android' ? DARK_MAP_STYLE : undefined}
        userInterfaceStyle="dark"
      >
        <Polyline
          coordinates={polylineCoords}
          strokeColor={accent}
          strokeWidth={4}
          lineCap="round"
          lineJoin="round"
        />
        {showSplits && splitMarkers.map(marker => (
          <Marker
            key={marker.label}
            coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={[styles.mapSplitMarker, { borderColor: accent }]}>
              <Text style={[styles.mapSplitMarkerText, { color: accent }]}>{marker.label}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      {/* Subtle overlay tint so the stats overlay stays legible */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: withAlpha(swatch.gray925, 0.1) },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: swatch.gray950,
    position: 'relative',
  },
  glow: {
    position: 'absolute',
    opacity: 0.25,
  },
  cardInner: {
    flex: 1,
    padding: 24,
    gap: 16,
  },
  cardInnerStory: {
    paddingVertical: 40,
    gap: 24,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radiusStep.r14,
    backgroundColor: white(0.08),
    borderWidth: 1,
    borderColor: white(0.12),
  },
  headerBadgeText: {
    fontSize: TYPE_SIZE.micro,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: 1.2,
  },
  dateLabel: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.medium,
    letterSpacing: 0.3,
    color: white(0.55),
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  heroValue: {
    fontSize: TYPE_SIZE.massive,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -3,
    color: WHITE,
    lineHeight: 74,
  },
  heroUnit: {
    fontSize: TYPE_SIZE.title,
    ...FONT.semibold,
    color: white(0.55),
    letterSpacing: -0.3,
  },
  routeWrap: {
    alignSelf: 'center',
    marginVertical: 4,
    borderRadius: radius.sub,
    overflow: 'hidden',
  },
  splitStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    marginTop: -4,
  },
  splitPill: {
    minWidth: 46,
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radiusStep.r10,
    backgroundColor: white(0.08),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: white(0.12),
  },
  splitPillIndex: {
    fontSize: TYPE_SIZE.tiny,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: 0.4,
  },
  splitPillPace: {
    fontSize: TYPE_SIZE.micro,
    ...FONT.bold,
    color: WHITE,
    letterSpacing: -0.1,
  },
  mapSplitMarker: {
    width: 22,
    height: 22,
    borderRadius: radiusStep.r11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: swatch.gray925,
  },
  mapSplitMarkerText: {
    fontSize: TYPE_SIZE.micro,
    fontFamily: 'Outfit_800ExtraBold',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: white(0.1),
    paddingVertical: 14,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: TYPE_SIZE.title,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -0.5,
  },
  statValueSuffix: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.medium,
    color: white(0.55),
  },
  statLabel: {
    fontSize: TYPE_SIZE.tiny,
    ...FONT.bold,
    letterSpacing: 0.8,
    color: white(0.5),
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: white(0.1),
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 'auto',
  },
  wordmark: {
    fontSize: TYPE_SIZE.stat,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1,
    color: WHITE,
  },
  wordmarkPlus: {
    fontSize: TYPE_SIZE.stat,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1,
  },
});
