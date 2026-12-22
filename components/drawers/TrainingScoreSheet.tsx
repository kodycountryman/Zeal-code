import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { drawerNative } from '@/theme/drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import Card from '@/components/ui/Card';
import ProgressRing from '@/components/ui/ProgressRing';
import ToastView from '@/components/ui/ToastView';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { toast as toastTheme } from '@/theme/toast';
import { STREAK_FLAME } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { PlatformIcon } from '@/components/PlatformIcon';
import ScoreDial from '@/components/score/ScoreDial';
import ScoreTrend from '@/components/score/ScoreTrend';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { SCORE_TARGETS, SCORE_TIERS, scoreHistory, type ScoreResult } from '@/services/trainingScore';
import { TOUCH_MIN, radius, space } from '@/theme/shape';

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
  /** Ring label and the one-line way to earn more. */
  short: string;
  advice: string;
}

/** One colour per part, fixed so the three never blend with the accent pick. */
const PART_COLORS = { consistency: swatch.blue400, volume: STREAK_FLAME, progress: swatch.iosGreen } as const;

/** "23 of 16" reads wrong, so past the target it says the part is full instead. */
const progressText = (value: number, target: number, noun: string) =>
  value >= target ? `${value} ${noun} (full marks)` : `${value} of ${target} ${noun}`;

/** Names whatever is still short in the Progress part; "Maxed out" only at full marks. */
function progressTip(value: number, details: ScoreResult['details']) {
  if (value >= 250) return 'Maxed out. Keep your recent weeks as strong as this.';
  const steps: string[] = [];
  if (details.prs < SCORE_TARGETS.prs) steps.push(`${SCORE_TARGETS.prs - details.prs} more PRs would help fill this part.`);
  if (details.activeDays < SCORE_TARGETS.momentumDays) {
    steps.push(`Train on ${SCORE_TARGETS.momentumDays - details.activeDays} more days so your recent weeks count in full.`);
  }
  if (details.momentumPct == null) steps.push('Keep training: the last 2 weeks are compared with the 2 before.');
  else if (details.momentumPct < SCORE_TARGETS.momentumPct) {
    steps.push(`Your last 2 weeks were at ${details.momentumPct}% of the 2 before. ${SCORE_TARGETS.momentumPct}% fills the rest.`);
  }
  return steps.join(' ') || 'Almost there. Keep your recent weeks this busy.';
}

/** "What moves it": the Training Score broken into its three parts, with the next best thing to do. */
export default function TrainingScoreSheet({ visible, onClose, result }: Props) {
  const { colors, accent } = useZealTheme();
  const { score, tier, toNextTier, breakdown, details } = result;
  const { runHistory, runPRs } = useRun();
  const { workoutHistory } = useWorkoutTracking();
  const [info, setInfo] = useState(false);
  const [open, setOpen] = useState<Part['key'] | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(null), toastTheme.askMs);
    return () => clearTimeout(t);
  }, [open]);
  const points = useMemo(() => scoreHistory(workoutHistory, runHistory, runPRs, score), [workoutHistory, runHistory, runPRs, score]);
  const nextName = SCORE_TIERS.find((t) => t.min > score)?.name;

  const parts: Part[] = [
    {
      key: 'consistency',
      title: 'Consistency',
      short: 'Consistency',
      advice: 'train on a few more days.',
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
      short: 'Effort',
      advice: 'go a bit longer or harder.',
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
      short: 'Progress',
      advice: details.prs < SCORE_TARGETS.prs ? 'chase a new personal record.' : 'train a bit more than you did the 2 weeks before.',
      max: 250,
      value: breakdown.progress,
      detail:
        progressText(details.prs, SCORE_TARGETS.prs, 'PRs') +
        (details.momentumPct != null ? ` · last 2 weeks at ${details.momentumPct}% of the 2 before` : ''),
      tip: progressTip(breakdown.progress, details),
    },
  ];

  // The part with the most points left is the best place to improve.
  const biggest = [...parts].sort((a, b) => b.max - b.value - (a.max - a.value))[0];
  const room = biggest.max - biggest.value;

  const picked = parts.find((p) => p.key === open);
  // Under full marks, Progress's tip already says the 2-week figure.
  const pickedDetail = picked?.key === 'progress' && picked.value < picked.max ? picked.detail.split(' · ')[0] : picked?.detail;

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Training Score"
      expand
      groupedBackground
      rightContent={
        <Pressable onPress={() => setInfo(true)} style={styles.info} accessibilityRole="button" accessibilityLabel="How your score works" testID="score-info">
          <PlatformIcon name="info" size={space[5]} color={colors.text} />
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <View style={styles.hero}>
          <ScoreDial score={score} tier={tier} />
          <Text style={[styles.line, { color: colors.text }]}>
            {nextName ? `${toNextTier} points to ${nextName}` : 'Top tier. Keep it up.'}
          </Text>
          {room > 0 ? (
            <Text style={[styles.advice, { color: colors.textSecondary }]}>
              +{room} available: {biggest.advice}
            </Text>
          ) : null}
        </View>

        <View style={styles.ringsWrap}>
          <Card>
            <View style={styles.rings}>
              {parts.map((p) => (
                <Pressable
                  key={p.key}
                  style={styles.ring}
                  onPress={() => setOpen((cur) => (cur === p.key ? null : p.key))}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.title}, ${p.value} of ${p.max}. Details`}
                  testID={`score-ring-${p.key}`}
                >
                  <ProgressRing progress={p.value / p.max} size={76} strokeWidth={7} color={PART_COLORS[p.key]}>
                    <Text style={[styles.ringValue, { color: colors.text }]}>{p.value}</Text>
                  </ProgressRing>
                  <Text style={[styles.ringName, { color: PART_COLORS[p.key] }]}>{p.short}</Text>
                  <Text style={[styles.ringMax, { color: colors.textSecondary }]}>of {p.max}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
          {picked ? (
            <Animated.View
              key={picked.key}
              entering={FadeInDown.duration(toastTheme.fadeInMs)}
              exiting={FadeOutDown.duration(toastTheme.fadeOutMs)}
              style={[styles.toast, { backgroundColor: colors.background }]}
            >
              <Pressable onPress={() => setOpen(null)} testID="score-ring-toast">
                <ToastView kind="info" title={`${picked.title}: ${picked.value} of ${picked.max}`} message={`${pickedDetail}\n${picked.tip}`} messageLines={6} />
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        <ScoreTrend points={points} />
      </View>

      {info ? (
        <Drawer visible onClose={() => setInfo(false)} title="How it works" expand groupedBackground stackBehavior="push">
          <GroupedSection title="What makes up your score" footer="Based on your last 28 days. Runs and lifts both count, and the score eases down if you stop training.">
            {parts.map((p) => (
              <View key={p.key} style={styles.partRow}>
                <View style={styles.partTop}>
                  <Text style={[styles.partTitle, { color: colors.text }]}>{p.title}</Text>
                  <Text style={[styles.partValue, { color: colors.textSecondary }]}>{p.value} / {p.max}</Text>
                </View>
                <Text style={[styles.partDetail, { color: colors.textSecondary }]}>{p.detail}</Text>
                <Text style={[styles.partDetail, { color: colors.textSecondary }]}>{p.tip}</Text>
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
        </Drawer>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  info: { width: TOUCH_MIN, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' },
  // One gap between blocks, one inside them.
  stack: { gap: space[4] },
  hero: { alignItems: 'center', gap: space[2], paddingBottom: space[2] },
  line: { ...IOS_TEXT.headline },
  advice: { ...IOS_TEXT.subheadline, ...FONT.regular, textAlign: 'center' },
  ringsWrap: { zIndex: 1 },
  toast: { position: 'absolute', left: 0, right: 0, top: '100%', marginTop: space[2], borderRadius: radius.toast },
  rings: { flexDirection: 'row', justifyContent: 'space-between' },
  ring: { flex: 1, alignItems: 'center', gap: space[1] },
  ringValue: { ...IOS_TEXT.headline },
  ringName: { ...IOS_TEXT.subheadline, ...FONT.semibold, marginTop: space[1] },
  ringMax: { ...IOS_TEXT.footnote, ...FONT.regular },
  partRow: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 14, gap: 8 },
  partTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  partTitle: { ...IOS_TEXT.body, ...FONT.semibold },
  partValue: { ...IOS_TEXT.subheadline, ...FONT.medium },
  partDetail: { ...IOS_TEXT.footnote, ...FONT.regular },
  tierRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: drawerNative.rowPaddingH, minHeight: 46 },
  tierName: { ...IOS_TEXT.body, ...FONT.regular },
  tierRange: { ...IOS_TEXT.body, ...FONT.regular },
});
