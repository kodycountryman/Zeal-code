import React, { useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Share, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle } from 'react-native-svg';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import AdventMedal from '@/components/advent/AdventMedal';
import { LightString, Snowfall } from '@/components/advent/ChristmasEffects';
import { PlatformIcon } from '@/components/PlatformIcon';
import MedalShareCard from '@/components/medals/MedalShareCard';
import { captureAndShareCard } from '@/services/medalShare';
import { FONT, IOS_TEXT } from '@/constants/typography';
import {
  MEDAL_TIERS,
  daysToChristmas,
  earnedTiers,
  todayForAdvent,
  useAdventStore,
  type AdventDay,
  type AdventState,
} from '@/services/adventChallenge';

const RED = '#d6282f';
const GREEN = '#1f8a4c';
const GOLD = '#ffd54a';
const fmtMiles = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));

interface Props {
  visible: boolean;
  onClose: () => void;
  advent: AdventState;
  /** Opens the Run start screen with today's distance preset. */
  onStartRun?: () => void;
}

/** The full Christmas card: countdown, sleigh trail, 24 doors, medals. */
export default function AdventSheet({ visible, onClose, advent, onStartRun }: Props) {
  const { width } = useWindowDimensions();
  const join = useAdventStore((s) => s.join);
  const leave = useAdventStore((s) => s.leave);
  const joined = advent.phase !== 'invite';
  const earned = earnedTiers(advent);
  const left = daysToChristmas(todayForAdvent());

  const cardRef = useRef<View>(null);
  const bestTier = earned.length > 0 ? earned[earned.length - 1] : null;
  const share = async () => {
    // With a medal earned, share it as a poster image; otherwise (or if capture fails) share text.
    if (bestTier && (await captureAndShareCard(cardRef, `zeal-advent-${advent.year}.png`, 'Share your Advent medal'))) return;
    Share.share({
      message: `Advent Run ${advent.year}: ${advent.totalMiles.toFixed(1)} of 100 miles, ${advent.daysDone} of 24 days done. Run with me on Zeal+!`,
    }).catch(() => {});
  };

  const header = (
    <View style={styles.header}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.closeBtn}>
        <PlatformIcon name="x" size={18} color="#fff" />
      </Pressable>
      <Text style={styles.headerTitle}>Advent Run</Text>
      <Pressable onPress={share} accessibilityRole="button" accessibilityLabel="Share progress" style={styles.shareBtn}>
        <Text style={styles.shareText}>Share</Text>
      </Pressable>
    </View>
  );

  const tierName = MEDAL_TIERS.find((t) => t.tier === bestTier)?.label ?? '';
  return (
    <BaseDrawer visible={visible} onClose={onClose} expand header={header} backgroundColor="#7a1018">
      {bestTier ? (
        <View style={{ position: 'absolute', left: -2000, top: 0 }} pointerEvents="none">
          <MedalShareCard
            ref={cardRef}
            art={<AdventMedal tier={bestTier} size={170} />}
            gradient={['#5a0f16', '#1d3a2a', '#0a1a12']}
            glow="#ffd54a"
            eyebrow={`ADVENT RUN ${advent.year}`}
            title={`${tierName} Medal`}
            name="Christmas run challenge"
            stat={`${advent.totalMiles.toFixed(1)} of 100 mi · ${advent.daysDone} of 24 days`}
          />
        </View>
      ) : null}
      <View style={styles.root}>
        <LinearGradient colors={['#7a1018', '#143d27', '#0d2a1b', '#7a1018']} locations={[0, 0.4, 0.88, 1]} style={StyleSheet.absoluteFill} />
        <Snowfall height={900} count={26} />

        <View style={styles.content}>
          {/* Hero */}
          <View style={styles.hero}>
            <LightString count={16} size={7} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
            <Text style={styles.eyebrow}>ADVENT RUN {advent.year}</Text>
            <Text style={styles.bigNumber}>
              {advent.totalMiles.toFixed(1)}
              <Text style={styles.bigUnit}> / 100 mi</Text>
            </Text>
            <Text style={styles.countdown}>
              {left === 0 ? 'Merry Christmas!' : `${left} ${left === 1 ? 'day' : 'days'} until Christmas`}
            </Text>
          </View>

          <SleighTrail width={width - 40} fraction={Math.min(1, advent.totalMiles / advent.goalMiles)} />

          {/* Today */}
          {advent.today && advent.phase === 'active' ? (
            <View style={styles.todayCard}>
              <Text style={styles.todayLabel}>TODAY · DAY {advent.today.day}</Text>
              <Text style={styles.todayMiles}>
                {fmtMiles(advent.today.miles)} mi
                {advent.today.done ? '  ✓' : ''}
              </Text>
              <Text style={styles.todaySub}>
                {advent.today.done ? 'Done. Rest up, Santa.' : 'Start a run and it counts automatically.'}
              </Text>
              {!advent.today.done && onStartRun ? (
                <Pressable onPress={onStartRun} style={styles.startBtn} accessibilityRole="button" testID="advent-start-run">
                  <PlatformIcon name="play" size={18} color="#fff" />
                  <Text style={styles.startText}>Start Run · {fmtMiles(advent.today.miles)} mi</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Doors */}
          <Text style={styles.sectionTitle}>THE 24 DOORS</Text>
          <View style={styles.doors}>
            {advent.days.map((d) => (
              <Door key={d.day} day={d} />
            ))}
          </View>
          <Text style={styles.footnote}>
            Missed a day? Any later run that covers its distance makes it up. GPS, treadmill, manual and Health runs count.
          </Text>

          {/* Medals */}
          <Text style={styles.sectionTitle}>YOUR {advent.year} MEDALS</Text>
          <View style={styles.medalRow}>
            {MEDAL_TIERS.map((m) => {
              const got = earned.includes(m.tier);
              return (
                <View key={m.tier} style={styles.medalCell}>
                  <AdventMedal tier={m.tier} size={64} locked={!got} />
                  <Text style={styles.medalLabel}>{m.label}</Text>
                  <Text style={styles.medalBlurb}>{m.blurb}</Text>
                </View>
              );
            })}
          </View>

          {/* Join / leave */}
          {joined ? (
            <Pressable onPress={() => { leave(); onClose(); }} style={styles.leaveBtn} accessibilityRole="button">
              <Text style={styles.leaveText}>Leave challenge</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => join(advent.year)} style={styles.joinBtn} accessibilityRole="button" testID="advent-join">
              <Text style={styles.joinText}>Join the challenge</Text>
            </Pressable>
          )}
        </View>
      </View>
    </BaseDrawer>
  );
}

function Door({ day }: { day: AdventDay }) {
  const done = day.status === 'done';
  const today = day.status === 'today';
  const missed = day.status === 'missed';
  const colors: [string, string] = done ? ['#ffe27a', '#e0a419'] : day.day % 2 ? ['#b3262e', '#7a1018'] : ['#1f8a4c', '#14532d'];
  return (
    <View style={[styles.doorWrap, !done && !today && !missed && { opacity: 0.6 }]}>
      <LinearGradient
        colors={colors}
        style={[styles.door, today && { borderColor: GOLD, borderWidth: 2 }, missed && { borderColor: '#eab308', borderWidth: 1.5 }]}
      >
        <Text style={[styles.doorNum, done && { color: '#5b3a00' }]}>{day.day}</Text>
        <Text style={[styles.doorMiles, done && { color: '#5b3a00' }]}>{done ? '✓' : `${fmtMiles(day.miles)} mi`}</Text>
      </LinearGradient>
      {done ? <Text style={styles.doorSub}>{fmtMiles(day.miles)} mi{day.madeUp ? ' · made up' : ''}</Text> : missed ? <Text style={[styles.doorSub, { color: '#eab308' }]}>open</Text> : <View style={{ height: 14 }} />}
    </View>
  );
}

/** A winding trail from start to Christmas with the sleigh at your progress. */
function SleighTrail({ width, fraction }: { width: number; fraction: number }) {
  const H = 84;
  const pts = useMemo(() => {
    const n = 80;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      return { x: 14 + t * (width - 28), y: H / 2 + Math.sin(t * Math.PI * 3) * 20 };
    });
  }, [width]);
  const idx = Math.round(fraction * (pts.length - 1));
  const full = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const done = pts.slice(0, Math.max(1, idx + 1)).map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const at = pts[idx];
  const mark = (f: number) => pts[Math.round(f * (pts.length - 1))];
  return (
    <View style={{ width, height: H + 10, marginTop: 6 }}>
      <Svg width={width} height={H + 10}>
        <Path d={full} stroke="rgba(255,255,255,0.25)" strokeWidth={4} strokeDasharray="2 7" strokeLinecap="round" fill="none" />
        <Path d={done} stroke={GOLD} strokeWidth={4} strokeLinecap="round" fill="none" />
        {[0.5, 0.75].map((f) => (
          <Circle key={f} cx={mark(f).x} cy={mark(f).y} r={4} fill={fraction >= f ? GOLD : 'rgba(255,255,255,0.4)'} />
        ))}
      </Svg>
      <Text style={[styles.sleigh, { left: at.x - 14, top: at.y - 18 }]}>🛷</Text>
      <Text style={[styles.star, { left: pts[pts.length - 1].x - 10, top: pts[pts.length - 1].y - 24 }]}>⭐</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 700 },
  content: { paddingHorizontal: 20, paddingBottom: 90 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: '#7a1018' },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  shareBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  shareText: { color: '#fff', ...IOS_TEXT.subheadline, ...FONT.semibold },
  headerTitle: { color: '#fff', ...IOS_TEXT.headline },
  hero: { alignItems: 'center', paddingTop: 22, paddingBottom: 6 },
  eyebrow: { color: GOLD, ...IOS_TEXT.footnote, ...FONT.bold, letterSpacing: 1.4, marginTop: 6 },
  bigNumber: { color: '#fff', fontSize: 52, lineHeight: 60, ...FONT.bold, marginTop: 4 },
  bigUnit: { fontSize: 20, ...FONT.medium, color: 'rgba(255,255,255,0.75)' },
  countdown: { color: 'rgba(255,255,255,0.85)', ...IOS_TEXT.subheadline, ...FONT.medium, marginTop: 2 },
  sleigh: { position: 'absolute', fontSize: 26 },
  star: { position: 'absolute', fontSize: 20 },
  todayCard: { marginTop: 14, padding: 16, borderRadius: 22, borderCurve: 'continuous', backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  todayLabel: { color: GOLD, ...IOS_TEXT.caption1, ...FONT.bold, letterSpacing: 0.8 },
  todayMiles: { color: '#fff', fontSize: 30, lineHeight: 36, ...FONT.bold, marginTop: 2 },
  todaySub: { color: 'rgba(255,255,255,0.75)', ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 2 },
  sectionTitle: { color: 'rgba(255,255,255,0.7)', ...IOS_TEXT.footnote, ...FONT.semibold, letterSpacing: 0.6, marginTop: 24, marginBottom: 10 },
  doors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  doorWrap: { width: '23.5%' },
  door: { height: 64, borderRadius: 14, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  doorNum: { color: '#fff', fontSize: 22, lineHeight: 26, ...FONT.bold },
  doorMiles: { color: 'rgba(255,255,255,0.85)', fontSize: 11, ...FONT.semibold },
  doorSub: { color: 'rgba(255,255,255,0.7)', fontSize: 10, textAlign: 'center', marginTop: 3, height: 11 },
  footnote: { color: 'rgba(255,255,255,0.6)', ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 10 },
  medalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  medalCell: { alignItems: 'center', width: '24%' },
  medalLabel: { color: '#fff', ...IOS_TEXT.footnote, ...FONT.semibold, marginTop: 4 },
  medalBlurb: { color: 'rgba(255,255,255,0.6)', fontSize: 11, textAlign: 'center' },
  startBtn: { marginTop: 14, height: 50, borderRadius: 25, backgroundColor: RED, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  startText: { color: '#fff', ...IOS_TEXT.headline },
  joinBtn: { marginTop: 28, height: 52, borderRadius: 26, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  joinText: { color: '#fff', ...IOS_TEXT.headline },
  leaveBtn: { marginTop: 28, alignItems: 'center', paddingVertical: 10 },
  leaveText: { color: 'rgba(255,255,255,0.55)', ...IOS_TEXT.subheadline },
});
