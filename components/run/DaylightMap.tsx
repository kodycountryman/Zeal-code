// Run tab, Dark and Light: your map behind the page, in the light of the hour. Night, first light, sunrise, day, sunset
// and last light run into each other, with the glow on the side the sun is really on. Colors: theme/daylight.ts.
import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import RunMap from '@/components/run/RunMap';
import { useNativeBarOffset } from '@/components/nativeHeaderContext';
import { useZealTheme } from '@/context/AppContext';
import { daylightAt, type Daylight, type Place } from '@/services/daylight';
import { mixHex, withAlpha } from '@/theme/color';
import { DAYLIGHT_LAYOUT, QUIET_MAP_ALTITUDE, daylight, type LightLook } from '@/theme/daylight';

/** The light moves this often: too slow to notice, never out of date. */
const TICK_MS = 60000;

function mixLook(looks: Record<Daylight['from'], LightLook>, { from, to, mix }: Daylight): LightLook {
  const a = looks[from], b = looks[to];
  const n = (x: number, y: number) => x + (y - x) * mix;
  return {
    sky: [mixHex(a.sky[0], b.sky[0], mix), mixHex(a.sky[1], b.sky[1], mix), mixHex(a.sky[2], b.sky[2], mix)],
    wash: [n(a.wash[0], b.wash[0]), n(a.wash[1], b.wash[1]), n(a.wash[2], b.wash[2])],
    sun: mixHex(a.sun, b.sun, mix),
    glow: n(a.glow, b.glow),
  };
}

/** The light for right now, kept up to date while the tab is showing. */
function useDaylight(playing: boolean): Daylight {
  const [now, setNow] = useState(() => new Date());
  const [place, setPlace] = useState<Place | null>(null);
  useEffect(() => {
    if (!playing) return;
    let gone = false;
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, TICK_MS);
    const back = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    // Only a place the phone already knows, and only with permission already given: this never asks.
    (async () => {
      if (!(await Location.getForegroundPermissionsAsync()).granted) return;
      const last = await Location.getLastKnownPositionAsync();
      if (last && !gone) setPlace({ latitude: last.coords.latitude, longitude: last.coords.longitude });
    })().catch(() => {});
    return () => { gone = true; clearInterval(timer); back.remove(); };
  }, [playing]);
  return daylightAt(now, place);
}

interface Props {
  /** How far the page has scrolled: the map fades out behind the cards. */
  scroll: SharedValue<number>;
  /** The tab is showing. */
  playing: boolean;
  /** Off on a treadmill: only the light. */
  map: boolean;
}

export default function DaylightMap({ scroll, playing, map }: Props) {
  const { colors, isDark } = useZealTheme();
  const { width, height } = useWindowDimensions();
  const bar = useNativeBarOffset();
  const light = useDaylight(playing);
  const { sky, wash, sun, glow } = mixLook(isDark ? daylight.dark : daylight.light, light);
  const tall = Math.round(height * DAYLIGHT_LAYOUT.map);
  const reach = width * DAYLIGHT_LAYOUT.sunReach;
  const cover = useAnimatedStyle(() => ({ opacity: interpolate(scroll.value, [0, DAYLIGHT_LAYOUT.hideBy], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View pointerEvents="none" style={[styles.scene, { top: -bar, height: tall }]} testID="run-daylight-map">
      {map ? <RunMap bare idle quiet={QUIET_MAP_ALTITUDE} route={[]} style={styles.fill} /> : null}
      <LinearGradient colors={[withAlpha(sky[0], wash[0]), withAlpha(sky[1], wash[1]), withAlpha(sky[2], wash[2])]} style={StyleSheet.absoluteFill} />
      <Svg width={width} height={tall} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="sun" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={sun} stopOpacity={glow} />
            <Stop offset="0.5" stopColor={sun} stopOpacity={glow * 0.36} />
            <Stop offset="1" stopColor={sun} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={light.side * width} cy={DAYLIGHT_LAYOUT.sunAt * height} rx={reach} ry={reach * 0.62} fill="url(#sun)" />
      </Svg>
      <LinearGradient
        colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.82), colors.background]}
        locations={[0.52, 0.84, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, cover]} />
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  fill: { flex: 1, height: undefined },
});
