// The workout share cards: a big-number poster and the see-through overlay.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SharePage } from '@/components/share/ShareViewer';
import {
  CARD_H, CARD_PAD_BOTTOM, CARD_PAD_TOP, CARD_PAD_X, CARD_W,
  CardHeader, OverlayHero, OverlayRow, OverlayStack, StatRow, Wordmark, type ShareStat,
} from '@/components/share/shareParts';
import type { WorkoutLog } from '@/context/WorkoutTrackingContext';
import { WHITE, white } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

export function workoutSharePages(log: WorkoutLog, accent: string): SharePage[] {
  const date = new Date(`${log.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const volume = Math.round(log.totalVolume).toLocaleString('en-US');
  // Bodyweight and class workouts lift nothing: the big number is then the time.
  const lifted = log.totalVolume > 0;

  const time: ShareStat = { label: 'Time', value: String(log.duration), unit: 'min' };
  const sets: ShareStat[] = log.totalSets > 0 ? [{ label: 'Sets', value: String(log.totalSets) }] : [];
  const records: ShareStat[] = log.prsHit > 0 ? [{ label: log.prsHit === 1 ? 'Record' : 'Records', value: String(log.prsHit) }] : [];
  const row = lifted ? [time, ...sets, ...records] : [...sets, ...records];

  const overlayStats: ShareStat[] = [
    ...(lifted ? [{ label: 'Lifted', value: volume, unit: 'lbs' }] : []),
    time,
    ...sets,
    ...records,
  ];

  return [
    {
      key: 'number',
      label: 'Big number',
      render: () => (
        <View style={styles.card}>
          <View style={styles.top}><CardHeader eyebrow={date} title={log.workoutName} /></View>
          <View style={styles.middle}>
            <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
              {lifted ? volume : log.duration}
            </Text>
            <Text style={[styles.unit, { color: accent }]}>{lifted ? 'lbs lifted' : 'minutes'}</Text>
          </View>
          <View style={styles.bottom}>
            <View style={styles.rule} />
            <View style={styles.bottomRow}>
              <StatRow stats={row} />
              <Wordmark />
            </View>
          </View>
        </View>
      ),
    },
    {
      key: 'overlay',
      label: 'Overlay · Stack',
      transparent: true,
      render: () => <OverlayStack stats={overlayStats} />,
    },
    {
      key: 'overlay-row',
      label: 'Overlay · Row',
      transparent: true,
      // Four across does not fit: records give way to the three main numbers.
      render: () => <OverlayRow stats={overlayStats.slice(0, 3)} />,
    },
    {
      key: 'overlay-hero',
      label: 'Overlay · Big number',
      transparent: true,
      render: () => (
        <OverlayHero value={lifted ? volume : String(log.duration)} unit={lifted ? 'lbs lifted' : 'minutes'} caption={log.workoutName} />
      ),
    },
  ];
}

const styles = StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, backgroundColor: swatch.gray950, overflow: 'hidden' },
  top: { position: 'absolute', top: CARD_PAD_TOP, left: CARD_PAD_X, right: CARD_PAD_X },
  middle: { position: 'absolute', top: 0, bottom: 0, left: space[4], right: space[4], alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.poster, letterSpacing: -4, color: WHITE, paddingHorizontal: space[3] },
  unit: { ...FONT.semibold, fontSize: TYPE_SIZE.title, marginTop: -space[2] },
  bottom: { position: 'absolute', bottom: CARD_PAD_BOTTOM, left: CARD_PAD_X, right: CARD_PAD_X, gap: space[3] },
  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: white(0.18) },
});
