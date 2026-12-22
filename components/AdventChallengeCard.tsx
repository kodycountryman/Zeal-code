import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { View, Text, StyleSheet, Pressable, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import GlassEdge from '@/components/GlassEdge';
import PopupCard from '@/components/ui/PopupCard';
import AdventSheet from '@/components/advent/AdventSheet';
import AdventMedal from '@/components/advent/AdventMedal';
import GiftIcon from '@/components/advent/GiftIcon';
import { LightString, Snowfall } from '@/components/advent/ChristmasEffects';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAdventRunWrap } from '@/services/adventRunWrap';
import { useRun } from '@/context/RunContext';
import { METERS_PER_MILE } from '@/types/run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { ADVENT_FAKE_DATE, ADVENT_FAKE_PROGRESS } from '@/constants/devFlags';
import {
  ADVENT_MILES,
  MEDAL_TIERS,
  computeAdvent,
  earnedTiers,
  todayForAdvent,
  useAdventBannerStore,
  useAdventStore,
  useMedalStore,
  type MedalTier,
} from '@/services/adventChallenge';
import { WHITE, white } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radius as shapeRadius } from '@/theme/shape';

const fmtMiles = (m: number) => (Number.isInteger(m) ? String(m) : m.toFixed(1));

/** Hook shared by the banner and Start Run: the live challenge state. */
export function useAdvent() {
  const run = useRun();
  const joinedYear = useAdventStore((s) => s.joinedYear);
  return useMemo(() => {
    let runs = run.runHistory;
    // Dev only: synthetic runs so progress, medals and the finale can be seen (see ADVENT_FAKE_PROGRESS).
    if (__DEV__ && ADVENT_FAKE_DATE && ADVENT_FAKE_PROGRESS != null) {
      const year = Number(ADVENT_FAKE_DATE.slice(0, 4));
      const days = Math.floor(Math.max(0, Math.min(1, ADVENT_FAKE_PROGRESS)) * ADVENT_MILES.length);
      const fake = ADVENT_MILES.slice(0, days).map((miles, i) => ({
        date: `${year}-12-${String(i + 1).padStart(2, '0')}`,
        distanceMeters: miles * METERS_PER_MILE,
      }));
      runs = [...fake, ...runs] as typeof run.runHistory;
    }
    return computeAdvent(todayForAdvent(), joinedYear, runs);
  }, [joinedYear, run.runHistory]);
}

/** Whether the banner draws anything, so a screen can drop its section title with it. */
export function useAdventBannerVisible() {
  const advent = useAdvent();
  const dismissed = useAdventBannerStore((s) => s.dismissed);
  return advent.phase !== 'hidden' && (!dismissed || advent.phase !== 'invite');
}

/**
 * The Advent Run banner for Home and the Run tab: a slim festive strip that opens
 * the full Christmas card. The X hides it until the next app open. Also awards medals.
 */
/** `flush`: the banner is the top of a card around it, so it has no corners or edge of its own. */
export default function AdventChallengeCard({ flush = false }: { flush?: boolean }) {
  const advent = useAdvent();
  const router = useRouter();
  const dismissed = useAdventBannerStore((s) => s.dismissed);
  const dismiss = useAdventBannerStore((s) => s.dismiss);
  const record = useMedalStore((s) => s.record);
  const medalsLoaded = useMedalStore((s) => s.loaded);
  const [sheet, setSheet] = useState(false);
  const [celebrate, setCelebrate] = useState<MedalTier | null>(null);

  // Award medals as progress crosses each threshold (runs even while the banner is hidden).
  const joined = advent.phase === 'active' || advent.phase === 'finale';
  useEffect(() => {
    if (!joined || !medalsLoaded) return;
    const fresh = record(advent.year, earnedTiers(advent));
    if (fresh.length > 0) setCelebrate(fresh[fresh.length - 1]);
  }, [joined, medalsLoaded, advent, record]);

  if (advent.phase === 'hidden') return null;

  const earned = earnedTiers(advent);
  const bestTier = (['wreath', 'gold', 'silver', 'bronze'] as MedalTier[]).find((t) => earned.includes(t)) ?? null;
  const progressing = advent.phase === 'active';
  const finale = advent.phase === 'finale';
  const frac = Math.min(1, advent.totalMiles / advent.goalMiles);

  // Right-hand text (always one line, before the arrow).
  let sub = '';
  if (advent.phase === 'invite') sub = 'Join the challenge';
  else if (advent.phase === 'upcoming') sub = 'Starts Dec 1';
  else if (progressing) sub = `${Math.floor(advent.totalMiles)} / 100 mi`;
  else if (finale) {
    const label = bestTier ? MEDAL_TIERS.find((m) => m.tier === bestTier)!.label : 'Done';
    sub = `${label} · ${advent.totalMiles.toFixed(1)} mi`;
  }

  return (
    <>
      {(!dismissed || advent.phase !== 'invite') && (
        <View style={styles.wrap}>
          <Pressable
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={`Advent Run. ${sub}. Open details`}
            testID="advent-banner"
            style={({ pressed }) => [styles.banner, !flush && styles.rounded, pressed && { opacity: 0.92 }]}
          >
            <LinearGradient colors={[swatch.crimson700, swatch.wine800, swatch.green900]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
            {flush ? null : <GlassEdge radius={20} />}
            <Snowfall height={64} count={14} subtle />
            <LightString count={20} size={5} style={styles.lights} />
            <View style={[styles.row, advent.phase !== 'invite' && { paddingLeft: 16 }]}>
              {finale && bestTier ? <AdventMedal tier={bestTier} size={26} /> : <GiftIcon size={22} />}
              <Text style={[styles.title, progressing && styles.titleSmall]} numberOfLines={1}>Advent Run</Text>
              {progressing ? <MiniSleighTrail fraction={frac} /> : <View style={{ flex: 1 }} />}
              <Text style={[styles.sub, progressing && styles.subSmall]} numberOfLines={1}>{sub}</Text>
              <PlatformIcon name="chevron-right" size={16} color={WHITE} strokeWidth={2.8} />
            </View>
          </Pressable>
          {/* No dismiss once you've joined: the banner is your progress bar. */}
          {advent.phase === 'invite' ? (
          <Pressable onPress={dismiss} hitSlop={12} accessibilityRole="button" accessibilityLabel="Dismiss banner" style={styles.x} testID="advent-dismiss">
              <PlatformIcon name="x" size={15} color={WHITE} strokeWidth={3} />
            </Pressable>
          ) : null}
        </View>
      )}

      <AdventSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        advent={advent}
        onStartRun={() => {
          setSheet(false);
          useAdventRunWrap.getState().arm();
          setTimeout(() => router.push('/run' as any), 350);
        }}
      />
      <MedalCelebration tier={celebrate} year={advent.year} onClose={() => setCelebrate(null)} />
    </>
  );
}

function MedalCelebration({ tier, year, onClose }: { tier: MedalTier | null; year: number; onClose: () => void }) {
  if (!tier) return null;
  const meta = MEDAL_TIERS.find((m) => m.tier === tier)!;
  return (
    <PopupCard
      visible
      onClose={onClose}
      art={<AdventMedal tier={tier} size={150} />}
      title={tier === 'wreath' ? 'All 24 doors opened!' : `${meta.label} medal earned`}
      message={`Advent Run ${year}\n${meta.blurb}. It's saved in your profile.`}
      actions={[{ label: 'Merry Christmas', onPress: onClose, testID: 'advent-celebrate-close' }]}
      backdrop={<Snowfall height={900} count={30} />}
      dismissOnBackdrop={false}
    />
  );
}

function MiniSleighTrail({ fraction }: { fraction: number }) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const H = 26;
  const pad = 10;
  const pts = useMemo(() => {
    if (w <= 0) return [] as { x: number; y: number }[];
    const n = 48;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      return { x: pad + t * (w - pad * 2 - 6), y: H / 2 + Math.sin(t * Math.PI * 2) * 3.5 };
    });
  }, [w]);
  const idx = pts.length ? Math.round(fraction * (pts.length - 1)) : 0;
  const line = (arr: { x: number; y: number }[]) => arr.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const at = pts[idx];
  return (
    <View style={{ flex: 1, height: H, marginTop: 4 }} onLayout={onLayout}>
      {pts.length > 0 && at ? (
        <>
          <Svg width={w} height={H}>
            <Path d={line(pts)} stroke={white(0.35)} strokeWidth={2} strokeDasharray="1.5 5" strokeLinecap="round" fill="none" />
            <Path d={line(pts.slice(0, Math.max(2, idx + 1)))} stroke={swatch.gold300} strokeWidth={2.5} strokeLinecap="round" fill="none" />
          </Svg>
          <Text style={[styles.sleighMini, { left: at.x - 9, top: at.y - 12 }]}>🛷</Text>
          <Text style={[styles.starMini, { left: pts[pts.length - 1].x - 4, top: pts[pts.length - 1].y - 12 }]}>⭐</Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleSmall: { fontSize: TYPE_SIZE.callout, lineHeight: 22 },
  subSmall: { fontSize: TYPE_SIZE.miniPlus },
  sleighMini: { position: 'absolute', fontSize: TYPE_SIZE.small },
  starMini: { position: 'absolute', fontSize: TYPE_SIZE.mini },
  wrap: {},
  banner: { minHeight: 64, overflow: 'hidden', justifyContent: 'center' },
  rounded: { borderRadius: shapeRadius.group, borderCurve: 'continuous' },
  lights: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8, paddingLeft: 44, paddingRight: 14 },
  title: { color: WHITE, fontSize: TYPE_SIZE.leadPlus, lineHeight: 24, ...FONT.bold },
  sub: { color: white(0.92), fontSize: TYPE_SIZE.caption, ...FONT.semibold, marginRight: -2 },
  x: { position: 'absolute', left: 14, top: 0, bottom: 0, justifyContent: 'center', paddingTop: 8 },
});
