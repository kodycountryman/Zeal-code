import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { SCORE_TARGETS, SCORE_TIERS, type ScoreResult } from '@/services/trainingScore';

interface Props {
  visible: boolean;
  onClose: () => void;
  result: ScoreResult;
}

interface Part {
  key: 'consistency' | 'volume' | 'progress';
  title: string;
  max: number;
  value: number;
  detail: string;
  tip: string;
}

/** "23 of 16" reads wrong, so past the target it says the part is full instead. */
const progressText = (value: number, target: number, noun: string) =>
  value >= target ? `${value} ${noun} (full marks)` : `${value} of ${target} ${noun}`;

/** "What moves it": the Training Score broken into its three parts, with the next best thing to do. */
export default function TrainingScoreSheet({ visible, onClose, result }: Props) {
  const { colors, accent } = useZealTheme();
  const { score, tier, toNextTier, breakdown, details } = result;

  const parts: Part[] = [
    {
      key: 'consistency',
      title: 'Consistency',
      max: 400,
      value: breakdown.consistency,
      detail: `${progressText(details.activeDays, SCORE_TARGETS.activeDays, 'active days')} · ${details.streak} day streak`,
      tip:
        details.activeDays < SCORE_TARGETS.activeDays
          ? `Train on ${SCORE_TARGETS.activeDays - details.activeDays} more days over the next 4 weeks. Runs and lifts both count.`
          : details.streak < SCORE_TARGETS.streak
            ? `Keep a ${SCORE_TARGETS.streak}-day streak going for the last bit.`
            : 'Maxed out. Keep showing up.',
    },
    {
      key: 'volume',
      title: 'Volume and effort',
      max: 350,
      value: breakdown.volume,
      detail: progressText(details.weightedMinutes, SCORE_TARGETS.weightedMinutes, 'effort minutes'),
      tip:
        details.weightedMinutes < SCORE_TARGETS.weightedMinutes
          ? `${SCORE_TARGETS.weightedMinutes - details.weightedMinutes} more effort minutes to go. Longer or harder sessions count for more.`
          : 'Maxed out. Plenty of work in the last 4 weeks.',
    },
    {
      key: 'progress',
      title: 'Progress',
      max: 250,
      value: breakdown.progress,
      detail:
        progressText(details.prs, SCORE_TARGETS.prs, 'PRs') +
        (details.momentumPct != null ? ` · last 2 weeks at ${details.momentumPct}% of the 2 before` : ''),
      tip:
        details.prs < SCORE_TARGETS.prs
          ? `${SCORE_TARGETS.prs - details.prs} more PRs would fill this part. Keep your last 2 weeks as busy as the 2 before.`
          : details.momentumPct != null && details.momentumPct < 100
            ? `Your last 2 weeks were at ${details.momentumPct}% of the 2 before. Matching that pace fills the rest.`
            : 'Maxed out. Keep your recent weeks at least as busy as before.',
    },
  ];

  // The part with the most points left is the best place to improve.
  const biggest = [...parts].sort((a, b) => b.max - b.value - (a.max - a.value))[0];
  const room = biggest.max - biggest.value;

  return (
    <BaseDrawer
      visible={visible}
      onClose={onClose}
      expand
      backgroundColor={colors.background}
      header={<DrawerHeader title="Training Score" onClose={onClose} />}
    >
      <View style={styles.content}>
        <View style={styles.hero}>
          <Text style={[styles.score, { color: colors.score ?? accent }]}>{score}</Text>
          <Text style={[styles.tier, { color: colors.text }]}>{tier}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            {toNextTier > 0 ? `${toNextTier} points to the next tier` : 'Top tier. Keep it up.'}
          </Text>
        </View>

        {room > 0 ? (
          <GroupedSection title="Best next step">
            <View style={styles.tipRow}>
              <Text style={[styles.tipTitle, { color: colors.text }]}>{biggest.title}</Text>
              <Text style={[styles.tipBody, { color: colors.textSecondary }]}>{biggest.tip}</Text>
            </View>
          </GroupedSection>
        ) : null}

        <GroupedSection title="What makes up your score" footer="Based on your last 28 days. Runs and lifts both count, and the score eases down if you stop training.">
          {parts.map((p) => (
            <View key={p.key} style={styles.partRow}>
              <View style={styles.partTop}>
                <Text style={[styles.partTitle, { color: colors.text }]}>{p.title}</Text>
                <Text style={[styles.partValue, { color: colors.textSecondary }]}>{p.value} / {p.max}</Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.cardSecondary }]}>
                <View style={[styles.fill, { width: `${Math.round((p.value / p.max) * 100)}%`, backgroundColor: accent }]} />
              </View>
              <Text style={[styles.partDetail, { color: colors.textMuted }]}>{p.detail}</Text>
            </View>
          ))}
        </GroupedSection>

        <GroupedSection title="Tiers">
          {SCORE_TIERS.map((t, i) => {
            const next = SCORE_TIERS[i + 1];
            const current = t.name === tier;
            return (
              <View key={t.name} style={styles.tierRow}>
                <Text style={[styles.tierName, { color: current ? accent : colors.text }, current && FONT.semibold]}>{t.name}</Text>
                <View style={{ flex: 1 }} />
                <Text style={[styles.tierRange, { color: colors.textSecondary }]}>
                  {next ? `${t.min} to ${next.min - 1}` : `${t.min} to 1000`}
                </Text>
              </View>
            );
          })}
        </GroupedSection>
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 28 },
  hero: { alignItems: 'center', paddingTop: 6, paddingBottom: 22 },
  score: { fontSize: 64, lineHeight: 70, ...FONT.bold, letterSpacing: -1 },
  tier: { ...IOS_TEXT.title3, ...FONT.semibold, marginTop: 2 },
  sub: { ...IOS_TEXT.subheadline, ...FONT.regular, marginTop: 4 },
  tipRow: { paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  tipTitle: { ...IOS_TEXT.headline },
  tipBody: { ...IOS_TEXT.subheadline, ...FONT.regular },
  partRow: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  partTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  partTitle: { ...IOS_TEXT.body, ...FONT.semibold },
  partValue: { ...IOS_TEXT.subheadline, ...FONT.medium },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  partDetail: { ...IOS_TEXT.footnote, ...FONT.regular },
  tierRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 46 },
  tierName: { ...IOS_TEXT.body, ...FONT.regular },
  tierRange: { ...IOS_TEXT.body, ...FONT.regular },
});
