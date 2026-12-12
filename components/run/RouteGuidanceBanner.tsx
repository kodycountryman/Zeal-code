// The next turn on a guided run (Phase 28 wave 3): a glass banner at the top of the live
// screen. Turns amber when the runner is off the planned line, with Rejoin / Ignore.
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import GlassCard from '@/components/GlassCard';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { ignoreOffRoute, rejoinRoute, useGuidedRoute } from '@/services/guidedRoute';
import { turnDistanceLabel, turnLabel, type TurnKind } from '@/services/routeGuidance';
import { METERS_PER_KM, METERS_PER_MILE } from '@/services/routePlanner';
import { toast } from '@/services/toast';
import { space } from '@/theme';
import { circle } from '@/theme/shape';
import { SEMANTIC, withAlpha } from '@/theme/color';
import { FONT, IOS_TEXT } from '@/theme/type';

const ICONS: Record<TurnKind, AppIconName> = {
  left: 'arrow-left',
  right: 'arrow-right',
  slight_left: 'arrow-left',
  slight_right: 'arrow-right',
  sharp_left: 'arrow-left',
  sharp_right: 'arrow-right',
  u_turn: 'rotate-ccw',
  arrive: 'flag',
};

function distanceLeft(meters: number, units: 'imperial' | 'metric'): string {
  return units === 'metric'
    ? `${(meters / METERS_PER_KM).toFixed(1)} km`
    : `${(meters / METERS_PER_MILE).toFixed(1)} mi`;
}

export default function RouteGuidanceBanner({ units, style }: { units: 'imperial' | 'metric'; style?: object }) {
  const { colors } = useZealTheme();
  const { update, rejoining, live } = useGuidedRoute();
  if (!live) return null;

  const status = update?.status ?? 'approach';
  const off = status === 'off';
  const tint = off ? SEMANTIC.warning : colors.text;

  let icon: AppIconName = 'compass';
  let big = '';
  let line = '';
  let then = '';
  if (!update) {
    big = 'Route';
    line = 'Waiting for GPS';
  } else if (status === 'finished') {
    icon = 'flag';
    big = 'Done';
    line = 'You reached the end of the route';
  } else if (status === 'approach') {
    big = `${Math.round(update.offRouteMeters)} m`;
    if (units === 'imperial') big = `${Math.round(update.offRouteMeters * 3.28084 / 50) * 50} ft`;
    line = 'Head to the start of the route';
  } else if (off) {
    icon = 'alert-triangle';
    big = 'Off route';
    line = units === 'metric' ? `${Math.round(update.offRouteMeters)} m away` : `${Math.round(update.offRouteMeters * 3.28084 / 10) * 10} ft away`;
  } else if (update.next) {
    icon = ICONS[update.next.turn.kind];
    big = turnDistanceLabel(update.next.distanceMeters, units);
    line = turnLabel(update.next.turn);
    if (update.next.then) {
      const t = turnLabel(update.next.then);
      then = `then ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
    }
  } else {
    icon = 'arrow-up';
    big = distanceLeft(update.remainingMeters, units);
    line = 'Straight on to the finish';
  }

  const onRejoin = async () => {
    const ok = await rejoinRoute();
    if (!ok) toast.error('No route back found. Try again when you have signal.');
  };

  return (
    <GlassCard style={[styles.card, style]} testID="route-guidance-banner">
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: withAlpha(tint, 0.14) }]}>
          <PlatformIcon name={icon} size={24} color={tint} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.big, { color: tint }]} numberOfLines={1} testID="route-guidance-distance">{big}</Text>
          <Text style={[styles.line, { color: colors.text }]} numberOfLines={1} testID="route-guidance-line">{line}</Text>
          {then ? <Text style={[styles.then, { color: colors.textSecondary }]} numberOfLines={1}>{then}</Text> : null}
        </View>
      </View>
      {off ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button label={rejoining ? 'Finding a way back' : 'Rejoin route'} size="md" fullWidth onPress={() => { void onRejoin(); }} disabled={rejoining} testID="route-rejoin" />
          </View>
          {rejoining ? <ActivityIndicator color={colors.text} /> : (
            <TouchableOpacity onPress={ignoreOffRoute} style={styles.ignore} accessibilityRole="button" testID="route-ignore">
              <Text style={[styles.ignoreText, { color: colors.textSecondary }]}>Ignore</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[3], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  badge: { ...circle(48), alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 1 },
  big: { ...IOS_TEXT.title2, ...FONT.bold, fontVariant: ['tabular-nums'] },
  line: { ...IOS_TEXT.callout, ...FONT.semibold },
  then: { ...IOS_TEXT.footnote, ...FONT.regular },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  ignore: { paddingHorizontal: space[3], paddingVertical: space[2] },
  ignoreText: { ...IOS_TEXT.callout, ...FONT.medium },
});
