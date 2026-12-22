// The medal share cards (plan and Advent): the medal hanging from the top, and a colour wash.
// Nothing is drawn behind the medal itself.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Polygon } from 'react-native-svg';
import type { SharePage } from '@/components/share/ShareViewer';
import { CARD_H, CARD_PAD_BOTTOM, CARD_PAD_TOP, CARD_PAD_X, CARD_W, CardHeader, Wordmark } from '@/components/share/shareParts';
import PlanMedalArt, { PLAN_RIBBON } from '@/components/medals/PlanMedalArt';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import { medalTitle, type MonthlyKind, type MonthlyTier } from '@/services/monthlyChallenge';
import AdventMedal, { ADVENT_RIBBON } from '@/components/advent/AdventMedal';
import { MEDAL_TIERS, type MedalTier } from '@/services/adventChallenge';
import { tierLabel, type PlanMedalMode, type PlanMedalTier } from '@/services/planMedals';
import { MEDAL_SHARE, WHITE, white } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { space } from '@/theme/shape';
import { FONT, TYPE_SIZE } from '@/theme/type';

export type ShareMedal =
  | { kind: 'plan'; tier: PlanMedalTier; mode: PlanMedalMode; planName: string; daysDone: number; daysTotal: number; pct: number }
  | { kind: 'monthly'; challenge: MonthlyKind; month: string; tier: MonthlyTier; total: string }
  | { kind: 'advent'; tier: MedalTier; year: number; progress?: string };

const HANG_SIZE = 220;
const HANG_TOP = 150;

function describe(m: ShareMedal) {
  if (m.kind === 'monthly') {
    return {
      word: m.tier.charAt(0).toUpperCase() + m.tier.slice(1),
      eyebrow: medalTitle(m),
      name: m.challenge === 'run' ? 'Running challenge' : 'Workout challenge',
      stat: m.total,
      look: MEDAL_SHARE[m.tier],
      ribbon: PLAN_RIBBON[m.challenge === 'run' ? 'run' : 'strength'],
    };
  }
  if (m.kind === 'plan') {
    return {
      word: tierLabel(m.tier),
      eyebrow: 'Plan finished',
      name: m.planName,
      stat: `${m.daysDone} of ${m.daysTotal} days · ${m.pct}%`,
      look: MEDAL_SHARE[m.tier],
      ribbon: PLAN_RIBBON[m.mode],
    };
  }
  return {
    word: MEDAL_TIERS.find((t) => t.tier === m.tier)?.label ?? '',
    eyebrow: `Advent Run ${m.year}`,
    name: 'Christmas run challenge',
    // Without live progress, say what the medal took ("100 miles").
    stat: m.progress ?? MEDAL_TIERS.find((t) => t.tier === m.tier)?.blurb ?? '',
    look: MEDAL_SHARE.advent,
    ribbon: ADVENT_RIBBON,
  };
}

function Art({ medal, size, ribbon }: { medal: ShareMedal; size: number; ribbon: boolean }) {
  if (medal.kind === 'monthly') return <MonthlyMedalArt kind={medal.challenge} month={medal.month} tier={medal.tier} size={size} />;
  return medal.kind === 'plan'
    ? <PlanMedalArt tier={medal.tier} mode={medal.mode} size={size} ribbon={ribbon} />
    : <AdventMedal tier={medal.tier} size={size} ribbon={ribbon} />;
}

export function medalShareText(m: ShareMedal): string {
  const d = describe(m);
  return `I earned a ${d.word} medal on Zeal+! ${d.name}: ${d.stat}.`;
}

export function medalSharePages(medal: ShareMedal): SharePage[] {
  const d = describe(medal);
  return [
    {
      key: 'hanging',
      label: 'Hanging',
      render: () => (
        <View style={styles.card}>
          {/* The ribbon runs off the top edge down to the medal. */}
          <Svg width={CARD_W} height={CARD_H} style={StyleSheet.absoluteFill}>
            <Polygon points="116,0 172,0 196,236 152,236" fill={d.ribbon[0]} />
            <Polygon points="244,0 188,0 164,236 208,236" fill={d.ribbon[1]} />
          </Svg>
          <View style={styles.hung}><Art medal={medal} size={HANG_SIZE} ribbon={false} /></View>
          <View style={styles.leftText}>
            <Text style={[styles.word, { color: d.look.word }]}>{d.word}</Text>
            <Text style={styles.name} numberOfLines={2}>{d.name}</Text>
            <Text style={styles.stat}>{d.eyebrow} · {d.stat}</Text>
          </View>
          <View style={styles.markRight}><Wordmark /></View>
        </View>
      ),
    },
    {
      key: 'wash',
      label: 'Color wash',
      render: () => (
        <View style={styles.card}>
          <LinearGradient colors={d.look.wash} locations={[0, 0.4, 0.85]} style={StyleSheet.absoluteFill} />
          <View style={styles.top}><CardHeader eyebrow={d.eyebrow} title={d.name} /></View>
          <View style={styles.washArt}><Art medal={medal} size={230} ribbon /></View>
          <View style={styles.washText}>
            <Text style={styles.washTitle}>{medal.kind === 'monthly' ? d.stat : `${d.word} medal`}</Text>
            <Text style={styles.stat}>{medal.kind === 'monthly' ? `${d.word} medal` : d.stat}</Text>
          </View>
          <View style={styles.markCenter}><Wordmark /></View>
        </View>
      ),
    },
  ];
}

const styles = StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, backgroundColor: swatch.gray950, overflow: 'hidden' },
  hung: { position: 'absolute', top: HANG_TOP, left: (CARD_W - HANG_SIZE) / 2 },
  leftText: { position: 'absolute', bottom: CARD_PAD_BOTTOM + space[6] + space[4], left: CARD_PAD_X, right: CARD_PAD_X, gap: space[1] },
  word: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.giant, letterSpacing: -2 },
  name: { ...FONT.semibold, fontSize: TYPE_SIZE.title3, color: WHITE },
  stat: { ...FONT.medium, fontSize: TYPE_SIZE.subhead, color: white(0.65) },
  markRight: { position: 'absolute', bottom: CARD_PAD_BOTTOM - space[4], right: CARD_PAD_X },
  top: { position: 'absolute', top: CARD_PAD_TOP, left: CARD_PAD_X, right: CARD_PAD_X },
  washArt: { position: 'absolute', top: 150, left: 0, right: 0, alignItems: 'center' },
  washText: { position: 'absolute', top: 460, left: CARD_PAD_X, right: CARD_PAD_X, alignItems: 'center', gap: space[1] },
  washTitle: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.hero, letterSpacing: -1, color: WHITE },
  markCenter: { position: 'absolute', bottom: CARD_PAD_BOTTOM - space[4], left: 0, right: 0, alignItems: 'center' },
});
