import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RunMap from '@/components/run/RunMap';
import MapGlassButton from '@/components/run/MapGlassButton';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/theme/type';
import { space } from '@/theme';
import { circle, radiusStep } from '@/theme/shape';
import { white, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import type { RoutePoint } from '@/types/run';

const MAP_TYPES = ['standard', 'satellite', 'hybrid'] as const;

interface Props {
  visible: boolean;
  onClose: () => void;
  route: RoutePoint[];
  /** Live run: shows the follow toggle and the stats strip. */
  live?: boolean;
  stats?: { label: string; value: string }[];
  /** Idle map: a button to plan a route on this map. */
  onPlanRoute?: () => void;
}

/** The full-screen, fully interactive map. Close X top-left, map style top-right, recenter built in. */
export default function ExpandedMapModal({ visible, onClose, route, live = false, stats, onPlanRoute }: Props) {
  const { colors, isDark } = useZealTheme();
  const insets = useSafeAreaInsets();
  const [mapType, setMapType] = useState<(typeof MAP_TYPES)[number]>('standard');
  const [follow, setFollow] = useState(true);

  const roundBtn = [styles.btn, { backgroundColor: colors.card, borderColor: colors.border }];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {visible && (
          <RunMap
            route={route}
            expanded
            followRunner={live && follow}
            mapType={mapType}
            style={styles.map}
          />
        )}

        <View style={[styles.topRow, { top: insets.top + space[2] }]} pointerEvents="box-none">
          <MapGlassButton symbol="xmark" onPress={onClose} testID="expanded-map-close">
            <TouchableOpacity style={roundBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close map" testID="expanded-map-close">
              <PlatformIcon name="x" size={18} color={colors.text} />
            </TouchableOpacity>
          </MapGlassButton>
          <View style={styles.topRight}>
            {!live && onPlanRoute && (
              <MapGlassButton symbol="point.topleft.down.to.point.bottomright.curvepath" onPress={onPlanRoute} testID="expanded-map-plan">
                <TouchableOpacity style={roundBtn} onPress={onPlanRoute} accessibilityRole="button" accessibilityLabel="Plan a route" testID="expanded-map-plan">
                  <PlatformIcon name="compass" size={18} color={colors.text} />
                </TouchableOpacity>
              </MapGlassButton>
            )}
            {live && (
              <MapGlassButton symbol={follow ? 'location.fill' : 'location'} onPress={() => setFollow((f) => !f)} testID="expanded-map-follow">
                <TouchableOpacity style={roundBtn} onPress={() => setFollow((f) => !f)} accessibilityRole="button" accessibilityLabel={follow ? 'Stop following me' : 'Follow me'} testID="expanded-map-follow">
                  <PlatformIcon name="target" size={18} color={follow ? colors.text : colors.textMuted} />
                </TouchableOpacity>
              </MapGlassButton>
            )}
            <MapGlassButton
              symbol="square.2.layers.3d"
              onPress={() => setMapType((t) => MAP_TYPES[(MAP_TYPES.indexOf(t) + 1) % MAP_TYPES.length])}
              testID="expanded-map-style"
            >
              <TouchableOpacity
                style={roundBtn}
                onPress={() => setMapType((t) => MAP_TYPES[(MAP_TYPES.indexOf(t) + 1) % MAP_TYPES.length])}
                accessibilityRole="button"
                accessibilityLabel={`Map style: ${mapType}`}
                testID="expanded-map-style"
              >
                <PlatformIcon name="layers" size={18} color={colors.text} />
              </TouchableOpacity>
            </MapGlassButton>
          </View>
        </View>

        {live && stats && stats.length > 0 && (
          <View style={[styles.strip, { bottom: insets.bottom + space[3], backgroundColor: isDark ? withAlpha(swatch.iosGray6, 0.88) : white(0.92) }]}>
            {stats.map((s) => (
              <View key={s.label} style={styles.stat}>
                <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{s.value}</Text>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  map: { flex: 1, height: undefined, borderRadius: radiusStep.r0, borderWidth: 0 },
  topRow: { position: 'absolute', left: space[3], right: space[3], flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topRight: { flexDirection: 'row', gap: space[2] },
  btn: { ...circle(34), borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  strip: { position: 'absolute', left: space[3], right: space[3], flexDirection: 'row', borderRadius: radiusStep.r26, paddingVertical: space[3] },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { ...IOS_TEXT.title3, ...FONT.bold, fontVariant: ['tabular-nums'] },
  statLabel: { ...IOS_TEXT.caption1, ...FONT.regular },
});
