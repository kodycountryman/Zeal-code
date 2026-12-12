// The run share cards: full-screen map, clean black poster, your photo, see-through overlay.
import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import type { SharePage } from '@/components/share/ShareViewer';
import {
  CARD_H, CARD_PAD_BOTTOM, CARD_PAD_TOP, CARD_PAD_X, CARD_W,
  CardHeader, Fades, OverlayHero, OverlayRow, OverlayStack, RouteLine, StatRow, Wordmark, type ShareStat,
} from '@/components/share/shareParts';
import { formatPace, paceToSecondsPerKm, paceToSecondsPerMile } from '@/services/runTrackingService';
import { METERS_PER_KM, METERS_PER_MILE, type RunLog, type RunType } from '@/types/run';
import { WHITE, black, white, ROUTE_LINE } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

// Lazy so the bundle still loads where the maps module is missing (Expo Go).
function loadMaps(): any {
  try { return require('react-native-maps'); } catch { return null; }
}
const Maps = loadMaps();

// Google Maps (Android) dark style; Apple Maps takes userInterfaceStyle.
const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: swatch.gray925 }] },
  { elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: swatch.gray750 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: swatch.navy850 }] },
];

const TITLES: Record<RunType, string> = {
  easy: 'Easy run', tempo: 'Tempo run', interval: 'Intervals', long_run: 'Long run', race: 'Race',
  fartlek: 'Fartlek', recovery: 'Recovery run', hill_repeats: 'Hill repeats', progression: 'Progression run', walk: 'Walk', free: '',
};

function runTitle(log: RunLog): string {
  if (TITLES[log.runType]) return TITLES[log.runType];
  const hour = new Date(log.startTime).getHours();
  return hour < 12 ? 'Morning run' : hour < 17 ? 'Afternoon run' : 'Evening run';
}

function formatDuration(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = String(Math.floor(totalSeconds % 60)).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Share pages for one run. A run without a route (treadmill, manual) skips the map. */
export function runSharePages(log: RunLog, accent: string): SharePage[] {
  const metric = log.splitUnit === 'metric';
  const distance = (log.distanceMeters / (metric ? METERS_PER_KM : METERS_PER_MILE)).toFixed(2);
  const unit = metric ? 'km' : 'mi';
  const pace = formatPace((metric ? paceToSecondsPerKm : paceToSecondsPerMile)(log.averagePaceSecondsPerMeter));
  const date = new Date(log.startTime).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const title = runTitle(log);
  const stats: ShareStat[] = [
    { label: 'Time', value: formatDuration(log.durationSeconds) },
    { label: 'Pace', value: pace, unit: `/${unit}` },
  ];
  const hasRoute = log.route.length >= 2;

  const bottom = (
    <View style={styles.bottom}>
      <Text style={styles.distance}>
        {distance}
        <Text style={styles.distanceUnit}> {unit}</Text>
      </Text>
      <View style={styles.bottomRow}>
        <StatRow stats={stats} />
        <Wordmark />
      </View>
    </View>
  );

  const pages: SharePage[] = [];

  if (hasRoute && Maps) {
    pages.push({
      key: 'map',
      label: 'Map',
      settleMs: 600,
      render: () => (
        <View style={styles.card}>
          <RouteMap log={log} accent={accent} />
          <Fades />
          <View style={styles.top}><CardHeader eyebrow={date} title={title} /></View>
          {bottom}
        </View>
      ),
    });
  }

  pages.push({
    key: 'clean',
    label: 'Clean',
    render: () => (
      <View style={styles.card}>
        <View style={styles.top}><CardHeader eyebrow={date} title={title} /></View>
        {hasRoute ? (
          <View style={styles.cleanRoute}>
            <RouteLine route={log.route} width={220} height={220} color={accent} />
          </View>
        ) : null}
        <View style={styles.cleanBottom}>
          <Text style={styles.distance}>
            {distance}
            <Text style={styles.distanceUnit}> {unit}</Text>
          </Text>
          <View style={styles.rule} />
          <View style={styles.bottomRow}>
            <StatRow stats={stats} />
            <Wordmark />
          </View>
        </View>
      </View>
    ),
  });

  pages.push({
    key: 'photo',
    label: 'Your photo',
    needsPhoto: true,
    render: (photoUri) => (
      <View style={styles.card}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={styles.noPhoto}><Text style={styles.noPhotoText}>Your photo goes here</Text></View>
        )}
        <Fades />
        <View style={styles.top}><CardHeader eyebrow={date} title={title} /></View>
        {hasRoute ? (
          <View style={styles.photoRoute}>
            <RouteLine route={log.route} width={120} height={120} color={WHITE} stroke={3} />
          </View>
        ) : null}
        {bottom}
      </View>
    ),
  });

  pages.push({
    key: 'overlay',
    label: 'Overlay · Stack',
    transparent: true,
    render: () => (
      <OverlayStack stats={[{ label: 'Distance', value: distance, unit }, ...stats]}>
        {hasRoute ? <RouteLine route={log.route} width={140} height={120} color={accent} stroke={5} /> : null}
      </OverlayStack>
    ),
  });

  pages.push({
    key: 'overlay-row',
    label: 'Overlay · Row',
    transparent: true,
    render: () => (
      <OverlayRow stats={[{ label: 'Distance', value: distance, unit }, ...stats]}>
        {hasRoute ? <RouteLine route={log.route} width={90} height={80} color={accent} stroke={4} /> : null}
      </OverlayRow>
    ),
  });

  pages.push({
    key: 'overlay-hero',
    label: hasRoute ? 'Overlay · Route' : 'Overlay · Distance',
    transparent: true,
    render: () => (
      <OverlayHero value={distance} unit={metric ? 'kilometers' : 'miles'}>
        {hasRoute ? <RouteLine route={log.route} width={260} height={240} color={accent} stroke={6} /> : null}
      </OverlayHero>
    ),
  });

  return pages;
}

/** The real map filling the card, with the route sitting between the header and the numbers. */
function RouteMap({ log, accent }: { log: RunLog; accent: string }) {
  const { default: MapView, Polyline, PROVIDER_GOOGLE } = Maps;
  const lats = log.route.map((p) => p.latitude);
  const lons = log.route.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  // The route takes under half the card's height; the centre is nudged so it sits above the numbers.
  const latitudeDelta = Math.max((maxLat - minLat) * 2.3, 0.004);
  const longitudeDelta = Math.max((maxLon - minLon) * 1.35, 0.002);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <MapView
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{
          latitude: (minLat + maxLat) / 2 - latitudeDelta * 0.04,
          longitude: (minLon + maxLon) / 2,
          latitudeDelta,
          longitudeDelta,
        }}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        showsCompass={false}
        showsScale={false}
        showsMyLocationButton={false}
        showsUserLocation={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        customMapStyle={Platform.OS === 'android' ? DARK_MAP_STYLE : undefined}
        userInterfaceStyle="dark"
      >
        <Polyline coordinates={log.route.map((p) => ({ latitude: p.latitude, longitude: p.longitude }))} strokeColor={ROUTE_LINE} strokeWidth={5} lineCap="round" lineJoin="round" />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, backgroundColor: swatch.gray950, overflow: 'hidden' },
  top: { position: 'absolute', top: CARD_PAD_TOP, left: CARD_PAD_X, right: CARD_PAD_X },
  bottom: { position: 'absolute', bottom: CARD_PAD_BOTTOM, left: CARD_PAD_X, right: CARD_PAD_X, gap: space[2] },
  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  distance: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.massive, letterSpacing: -3, color: WHITE, paddingRight: space[1] },
  distanceUnit: { ...FONT.semibold, fontSize: TYPE_SIZE.title, letterSpacing: 0, color: white(0.65) },
  cleanRoute: { position: 'absolute', top: 160, left: 0, right: 0, alignItems: 'center' },
  cleanBottom: { position: 'absolute', bottom: CARD_PAD_BOTTOM, left: CARD_PAD_X, right: CARD_PAD_X, gap: space[3] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: white(0.18) },
  noPhoto: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: swatch.gray875 },
  noPhotoText: { ...FONT.medium, fontSize: TYPE_SIZE.body, color: white(0.5) },
  photoRoute: { position: 'absolute', right: CARD_PAD_X - space[2], top: 340, shadowColor: black(1), shadowOpacity: 0.5, shadowRadius: 6, shadowOffset: { width: 0, height: 1 } },
});
