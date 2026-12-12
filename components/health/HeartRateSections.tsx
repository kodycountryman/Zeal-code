// A session's heart rate: graph, zones, recovery and VO2 max, each in its own group. Used by the
// run summary and the workout log. `fallback` shows when Health has no readings for it.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import HeartRateTrace from '@/components/health/HeartRateTrace';
import ZoneBars from '@/components/health/ZoneBars';
import { useSessionHeart, useMaxHeartRate } from '@/components/health/useSessionHeart';
import { computeZonesFromSamples } from '@/utils/hrZones';
import { space } from '@/theme/shape';

interface Props {
  startTime?: string;
  durationMin?: number;
  endTime?: string;
  fallback?: React.ReactNode;
  style?: React.ComponentProps<typeof GroupedSection>['style'];
  groupStyle?: React.ComponentProps<typeof GroupedSection>['groupStyle'];
}

export default function HeartRateSections({ startTime, durationMin, endTime, fallback = null, style, groupStyle }: Props) {
  const heart = useSessionHeart(startTime, durationMin, endTime);
  const maxHR = useMaxHeartRate();
  const traced = heart && heart.samples.length > 0 && heart.average !== null && heart.max !== null;
  const zones = traced ? computeZonesFromSamples(heart.samples, heart.end, maxHR) : [];
  const drop = (bpm: number) => `${bpm} bpm · ${bpm - heart!.recovery!.atFinish}`;

  return (
    <>
      {traced ? (
        <GroupedSection title="Heart rate" footer="From your Apple Health readings." style={style} groupStyle={groupStyle}>
          <View style={styles.body}>
            <HeartRateTrace samples={heart.samples} start={heart.start} end={heart.end} average={heart.average!} max={heart.max!} />
          </View>
        </GroupedSection>
      ) : fallback}

      {zones.length > 0 ? (
        <GroupedSection title="Heart rate zones" footer={`Based on a max of ${maxHR} bpm.`} style={style} groupStyle={groupStyle}>
          <View style={styles.body}>
            <ZoneBars zones={zones} maxHR={maxHR} />
          </View>
        </GroupedSection>
      ) : null}

      {traced && heart.recovery ? (
        <GroupedSection title="Recovery heart rate" footer="How far your heart rate fell after you finished." style={style} groupStyle={groupStyle}>
          <ListRow label="At the finish" value={`${heart.recovery.atFinish} bpm`} />
          {heart.recovery.afterOne !== null ? <ListRow label="After 1 minute" value={drop(heart.recovery.afterOne)} /> : null}
          {heart.recovery.afterTwo !== null ? <ListRow label="After 2 minutes" value={drop(heart.recovery.afterTwo)} /> : null}
        </GroupedSection>
      ) : null}

      {heart?.vo2Max ? (
        <GroupedSection style={style} groupStyle={groupStyle}>
          <ListRow label="VO2 max" value={`${heart.vo2Max} ml/kg/min`} />
        </GroupedSection>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: space[3] },
});
