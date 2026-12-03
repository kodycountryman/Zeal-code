import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LightString, Snowfall } from '@/components/advent/ChristmasEffects';
import { FONT, IOS_TEXT } from '@/constants/typography';
import AdventDoorway from '@/components/advent/AdventDoorway';
import { TRINKETS } from '@/components/advent/Trinket';
import { useRun } from '@/context/RunContext';
import { METERS_PER_MILE, type RunLog } from '@/types/run';
import { computeAdvent, doorFilledBy, todayForAdvent, useAdventStore } from '@/services/adventChallenge';
import { adventColor } from '@/theme/advent';
import { radius, space, text } from '@/theme';

const GOLD = '#ffd54a';
const fmt = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));

/** Winter night backdrop for Advent runs: deep navy sky with gentle falling snow behind the cards. */
export function AdventRunWrap() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#0d1b36', '#0a1224', '#06080f']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <Snowfall height={1000} count={26} subtle style={{ height: 1000 }} />
    </View>
  );
}

/**
 * Run Complete finish: the door this run opens swings to show its trinket. A run started from
 * the Advent card that falls short says how far is left instead.
 */
export function AdventDoorFinish({ log, targetMiles }: { log: RunLog; targetMiles: number | null }) {
  const run = useRun();
  const joinedYear = useAdventStore((s) => s.joinedYear);
  const now = todayForAdvent();
  const door = doorFilledBy(now, joinedYear, run.runHistory, log);
  const miles = log.distanceMeters / METERS_PER_MILE;
  const short = !door && targetMiles != null && miles < targetMiles;
  if (!door && !short) return null;
  const others = run.runHistory.filter((r) => r.id !== log.id);
  const total = computeAdvent(now, joinedYear, [...others, log]).totalMiles;
  return (
    <View style={styles.finish} testID="advent-door-finish">
      <LinearGradient colors={['#a3141c', '#7d1d2a', '#14532d']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LightString count={14} size={5} style={styles.lights} />
      <Text style={styles.finishEyebrow}>ADVENT RUN{door ? ` · DAY ${door.day}` : ''}</Text>
      {door ? (
        <AdventDoorway
          key={door.day}
          day={door.day}
          trinketSize={96}
          style={styles.door}
          delay={700}
          leaf={
            <View style={styles.leaf}>
              <Text style={styles.leafNumber}>{door.day}</Text>
            </View>
          }
        />
      ) : null}
      <Text style={styles.finishTitle}>
        {door ? TRINKETS[door.day - 1].name : `${(targetMiles! - miles).toFixed(2)} mi to open today's door`}
      </Text>
      <Text style={styles.finishSub}>
        {door ? `Door ${door.day} opened · ` : `${miles.toFixed(2)} of ${fmt(targetMiles!)} mi · `}
        {Math.min(total, 100).toFixed(1)} / 100 mi once saved
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tint: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  lights: { position: 'absolute', top: 0, left: 0, right: 0 },
  progress: { marginHorizontal: 0, marginBottom: 12, padding: 14, borderRadius: 20, borderCurve: 'continuous', backgroundColor: 'rgba(122,16,24,0.55)', borderWidth: 1, borderColor: 'rgba(255,213,74,0.35)' },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  progressLabel: { color: GOLD, ...IOS_TEXT.caption1, ...FONT.bold, letterSpacing: 0.8 },
  progressValue: { color: '#fff', ...IOS_TEXT.subheadline, ...FONT.semibold },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: GOLD },
  finish: { marginBottom: 14, padding: 18, paddingTop: 24, borderRadius: 22, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center' },
  finishEyebrow: { color: GOLD, ...IOS_TEXT.caption1, ...FONT.bold, letterSpacing: 1 },
  finishTitle: { color: '#fff', fontSize: 22, lineHeight: 28, ...FONT.bold, textAlign: 'center', marginTop: 4 },
  door: { width: 124, height: 140, marginTop: space[3], marginBottom: space[1] },
  leaf: { flex: 1, borderRadius: radius.sub, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', backgroundColor: adventColor.redDark, borderWidth: 2, borderColor: adventColor.gold },
  leafNumber: { ...text.heroNumber, color: adventColor.gold },
  finishSub: { color: 'rgba(255,255,255,0.8)', ...IOS_TEXT.footnote, marginTop: 4, textAlign: 'center' },
});
