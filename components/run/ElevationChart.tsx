// Height along the route, with the climb and drop totals. Altitude is smoothed in services/runElevation.
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useZealTheme } from '@/context/AppContext';
import { RoutePoint, RunUnits } from '@/types/run';
import { elevationProfile } from '@/services/runElevation';
import { SEMANTIC } from '@/theme/color';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

interface Props {
  route: RoutePoint[];
  units: RunUnits;
  /** The run's saved totals, in meters. */
  gain: number;
  loss: number;
  height?: number;
}

/** A chart shorter than this many meters of height would turn a flat road into mountains. */
const MIN_SPAN_M = 20;
const EDGE = 4;

export default function ElevationChart({ route, units, gain, loss, height = 90 }: Props) {
  const { colors, accent } = useZealTheme();
  const [width, setWidth] = useState(0);
  const profile = useMemo(() => elevationProfile(route), [route]);

  const paths = useMemo(() => {
    const total = profile[profile.length - 1]?.distance ?? 0;
    if (profile.length < 2 || total <= 0 || width <= 0) return null;
    const heights = profile.map((p) => p.altitude);
    const low = Math.min(...heights);
    const high = Math.max(...heights);
    const span = Math.max(high - low, MIN_SPAN_M);
    const bottom = (low + high) / 2 - span / 2;
    const line = profile
      .map((p, i) => {
        const x = (p.distance / total) * width;
        const y = EDGE + (1 - (p.altitude - bottom) / span) * (height - EDGE * 2);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    return { line, area: `${line} L ${width} ${height} L 0 ${height} Z` };
  }, [profile, width, height]);

  const shown = (meters: number) => (units === 'metric' ? `${Math.round(meters)} m` : `${Math.round(meters * 3.28084)} ft`);

  return (
    <View style={styles.container}>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {paths ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="elevationFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={accent} stopOpacity={0.4} />
                <Stop offset="1" stopColor={accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={paths.area} fill="url(#elevationFill)" />
            <Path d={paths.line} stroke={accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
        ) : null}
      </View>
      <View style={styles.totals}>
        <Text style={[text.footnote, { color: colors.textSecondary }]}>
          Gain <Text style={{ color: SEMANTIC.success }}>{shown(gain)}</Text>
        </Text>
        <Text style={[text.footnote, { color: colors.textSecondary }]}>
          Loss <Text style={{ color: SEMANTIC.danger }}>{shown(loss)}</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space[2] },
  totals: { flexDirection: 'row', justifyContent: 'space-between' },
});
