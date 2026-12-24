// Fun Mode's run in progress: the road you have run, lit behind you through the city, with a beam at every mile and
// one at the finish. A picture only: every number and button around it comes from the run screen.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from 'react-native-reanimated';
import { RoadView } from '@/modules/zeal-fun/src';
import { funFailed } from '@/services/funMode';
import { clock, liveRoad } from '@/services/funScenes';
import { withAlpha } from '@/theme/color';
import { FUN, FUN_LINE, funText } from '@/theme/fun';
import { GUTTER, space } from '@/theme/shape';
import { METERS_PER_KM, METERS_PER_MILE, type RoutePoint, type RunUnits, type Split } from '@/types/run';

/** The road is redrawn this often while running, seconds: smooth to look at, light on the battery. */
const REDRAW = 2;
const FADE = [withAlpha(FUN.night, 0), withAlpha(FUN.night, 0.82), FUN.night] as const;
const FADE_AT = [0, 0.45, 1] as const;

interface RoadProps {
  getRoute: () => RoutePoint[];
  points: number;
  distanceMeters: number;
  elapsedSeconds: number;
  averagePace: number | null;
  goalMeters: number | null;
  splits: Split[];
  units: RunUnits;
  treadmill: boolean;
  paused: boolean;
  /** The app is in front and nothing covers the road. */
  playing: boolean;
  /** Where the numbers start, from the top of the screen. */
  bottom: number;
  clearTop: number;
}

export function FunLiveRoad({ getRoute, points, distanceMeters, elapsedSeconds, averagePace, goalMeters, splits, units, treadmill, paused, playing, bottom, clearTop }: RoadProps) {
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const beat = Math.floor(elapsedSeconds / REDRAW);
  const road = useMemo(() => {
    const left = goalMeters && averagePace ? goalMeters - distanceMeters : 0;
    return liveRoad({
      route: treadmill ? [] : getRoute(), distanceMeters, treadmill, splits, units, goalMeters,
      finish: left > 0 && averagePace && distanceMeters > 150 ? clock(elapsedSeconds + left * averagePace) : null,
    });
    // Redrawn on the beat, not on every new number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, splits.length, goalMeters, units, treadmill, points > 0]);
  if (!RoadView) return null;
  const Scene = RoadView;
  return (
    <View pointerEvents="none" style={styles.fill} testID="fun-live-road" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Scene live lineY={height * FUN_LINE} route={road.route} heat={road.heat} ahead={road.ahead} left={road.left} marks={road.marks} dark={paused}
        clearTop={clearTop} clearBottom={Math.max(0, height - bottom)} playing={playing} still={still} onFail={funFailed} style={styles.fill} />
      <LinearGradient colors={FADE} locations={FADE_AT} style={[styles.fade, { top: Math.max(height * 0.45, bottom - space[6] * 3) }]} />
    </View>
  );
}

const perUnit = (units: RunUnits) => (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);

/** "1.74 of 3 mi", at the top of the screen. */
export function FunRunDistance({ meters, goalMeters, goalSeconds, units, note }: { meters: number; goalMeters: number | null; goalSeconds: number | null; units: RunUnits; note?: string | null }) {
  const unit = units === 'metric' ? 'km' : 'mi';
  const goal = goalMeters ? `of ${Number((goalMeters / perUnit(units)).toFixed(1))} ${unit}` : goalSeconds ? `${unit}, ${Math.round(goalSeconds / 60)} min goal` : unit;
  const reached = goalMeters ? meters >= goalMeters : false;
  return (
    <View style={styles.distance}>
      <Text style={[funText.count, styles.ink]} maxFontSizeMultiplier={1.15} accessibilityLabel={`${(meters / perUnit(units)).toFixed(2)} ${goal}`}>{(meters / perUnit(units)).toFixed(2)}</Text>
      <View style={styles.goal}>
        <Text style={[funText.line, styles.ink]}>{goal}</Text>
        {reached || note ? <Text style={[funText.small, { color: reached ? FUN.ready : FUN.light }]}>{reached ? 'Goal reached' : note}</Text> : null}
      </View>
    </View>
  );
}

interface NumbersProps { currentPace: number | null; averagePace: number | null; targetPace: number | null; elapsedSeconds: number; units: RunUnits; paused: boolean }

/** Pace and time, over the foot of the road. */
export function FunRunNumbers({ currentPace, averagePace, targetPace, elapsedSeconds, units, paused }: NumbersProps) {
  const pace = (p: number | null) => (p ? clock(p * perUnit(units)) : '-:--');
  const unit = units === 'metric' ? 'km' : 'mi';
  const off = currentPace && targetPace ? (currentPace - targetPace) / targetPace : null;
  const plan = targetPace ? ` · Plan ${pace(targetPace)}` : '';
  return (
    <View style={styles.numbers}>
      <View style={styles.pace}>
        <Text style={[funText.small, styles.sub]}>{off === null ? `Pace /${unit}` : off < -0.03 ? `Pace /${unit}, ahead of plan` : off < 0.05 ? `Pace /${unit}, on plan` : `Pace /${unit}, behind plan`}</Text>
        <Text style={[funText.count, { color: paused ? FUN.sub : FUN.ink }]} maxFontSizeMultiplier={1.15}>{pace(currentPace)}</Text>
        <Text style={[funText.small, styles.sub]}>{`Average ${pace(averagePace)}${plan}`}</Text>
      </View>
      <View style={styles.time}>
        <Text style={[funText.small, styles.sub]}>Time</Text>
        <Text style={[funText.big, styles.tabular, { color: paused ? FUN.sub : FUN.ink }]} maxFontSizeMultiplier={1.15}>{clock(Math.floor(elapsedSeconds))}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  ink: { color: FUN.ink },
  sub: { color: FUN.sub },
  tabular: { fontVariant: ['tabular-nums'] },
  distance: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2], paddingHorizontal: GUTTER + space[1] },
  goal: { paddingBottom: space[2] },
  numbers: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: space[1] },
  pace: { flex: 1 },
  time: { alignItems: 'flex-end' },
});
