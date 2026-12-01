import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LightString, Snowfall } from '@/components/advent/ChristmasEffects';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { METERS_PER_MILE } from '@/types/run';
import type { AdventState } from '@/services/adventChallenge';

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

/** Run Complete finish: did this run open today's door, and how close is the 100 mi goal. */
export function AdventDoorFinish({ meters, targetMiles, advent }: { meters: number; targetMiles: number; advent: AdventState }) {
  const miles = meters / METERS_PER_MILE;
  const opened = miles >= targetMiles;
  const total = advent.totalMiles + miles;
  const day = advent.targetDay?.day;
  return (
    <View style={styles.finish} testID="advent-door-finish">
      <LinearGradient colors={['#a3141c', '#7d1d2a', '#14532d']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LightString count={14} size={5} style={styles.lights} />
      <Text style={styles.finishEyebrow}>ADVENT RUN{day ? ` · DAY ${day}` : ''}</Text>
      <Text style={styles.finishTitle}>{opened ? `Door ${day ?? ''} opened! 🎁` : `${(targetMiles - miles).toFixed(2)} mi to open today's door`}</Text>
      <Text style={styles.finishSub}>
        {miles.toFixed(2)} of {fmt(targetMiles)} mi · {Math.min(total, 100).toFixed(1)} / 100 mi once saved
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
  finishSub: { color: 'rgba(255,255,255,0.8)', ...IOS_TEXT.footnote, marginTop: 4, textAlign: 'center' },
});
