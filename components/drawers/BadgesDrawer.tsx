// Badges: the Showcase and its pins, the Christmas challenge medals, finished training plan medals, and a way into milestones.
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';
import AdventMedal from '@/components/advent/AdventMedal';
import PlanMedalArt from '@/components/medals/PlanMedalArt';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import ShowcaseRow, { PinMark, useEarnedMedals } from '@/components/medals/ShowcaseRow';
import { notice } from '@/services/confirm';
import { MAX_PINS, adventMedalKey, monthlyMedalKey, planMedalKey, togglePin, useShowcasePins } from '@/services/showcase';
import { medalTitle, monthName, useMonthlyStore } from '@/services/monthlyChallenge';
import { useAdvent } from '@/components/AdventChallengeCard';
import { useZealTheme } from '@/context/AppContext';
import {
  ADVENT_TOTAL_MILES,
  MEDAL_TIERS,
  earnedTiers,
  todayForAdvent,
  useMedalStore,
  type MedalTier,
} from '@/services/adventChallenge';
import { PLAN_MEDAL_TIERS, tierLabel, usePlanMedalStore, type PlanMedal } from '@/services/planMedals';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSharePlan: (medal: PlanMedal) => void;
  onShareAdvent: (tier: MedalTier, year: number) => void;
  onOpenMilestones: () => void;
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

export default function BadgesDrawer({ visible, onClose, onSharePlan, onShareAdvent, onOpenMilestones }: Props) {
  const { colors, accent } = useZealTheme();
  const advent = useAdvent();
  const stored = useMedalStore((s) => s.medals);
  const planMedals = usePlanMedalStore((s) => s.medals);
  const year = todayForAdvent().getFullYear();
  const monthlyStored = useMonthlyStore((s) => s.medals);
  const monthly = [...monthlyStored].sort((a, b) => b.month.localeCompare(a.month) || a.kind.localeCompare(b.kind));

  // Pin mode: tapping an earned medal pins or unpins it for the Showcase instead of sharing it.
  const [pinning, setPinning] = useState(false);
  useEffect(() => { if (!visible) setPinning(false); }, [visible]);
  const earnedKeys = useEarnedMedals().map((m) => m.key);
  const { pins, setPins } = useShowcasePins();
  const pinned = pins.filter((k) => earnedKeys.includes(k));
  const pinTap = (key: string) => {
    const next = togglePin(pins, key, earnedKeys);
    if (next) setPins(next);
    else void notice(`${MAX_PINS} medals pinned`, 'Unpin one to make room.');
  };
  const mark = (key: string) => (pinned.includes(key) ? <PinMark /> : null);
  const pinLabel = (key: string) => (pinned.includes(key) ? ', pinned' : '');

  // This year's tiers: earned in the store, or reached by the progress right now.
  const reached = new Set<MedalTier>([
    ...stored.filter((m) => m.year === year).map((m) => m.tier),
    ...(advent.phase === 'hidden' ? [] : earnedTiers(advent)),
  ]);
  const past = stored.filter((m) => m.year !== year).sort((a, b) => b.year - a.year);
  const plans = [...planMedals].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  const challengeNote = advent.phase === 'active' || advent.phase === 'finale'
    ? `${fmt(advent.totalMiles)} of ${fmt(ADVENT_TOTAL_MILES)} miles · ${advent.daysDone} of 24 days`
    : advent.phase === 'upcoming'
      ? 'You are in. It starts December 1.'
      : advent.phase === 'invite'
        ? 'Join Advent Run from the Run tab to start earning these.'
        : 'Advent Run comes back every December.';

  return (
    <Drawer visible={visible} onClose={onClose} title="Badges" resizable openFraction={0.85} groupedBackground>
      {earnedKeys.length > 0 ? (
        <GroupedSection
          title="Showcase"
          footer={pinning
            ? `Tap a medal to pin or unpin it. ${pinned.length} of ${MAX_PINS} pinned.`
            : `Pin up to ${MAX_PINS}. Your highest, newest medals fill the rest.`}
          accessory={(
            <Pressable onPress={() => setPinning((v) => !v)} hitSlop={12} accessibilityRole="button" testID="showcase-pin">
              <Text style={[styles.pinAction, { color: accent }]}>{pinning ? 'Done' : 'Pin medals'}</Text>
            </Pressable>
          )}
        >
          <View style={styles.showcase}>
            <ShowcaseRow showPins onPress={(key) => (pinning ? pinTap(key) : setPinning(true))} />
          </View>
        </GroupedSection>
      ) : null}

      <GroupedSection title={`Christmas challenge ${year}`} footer={challengeNote}>
        <View style={styles.tiers}>
          {MEDAL_TIERS.map((t) => {
            const got = reached.has(t.tier);
            const key = adventMedalKey({ year, tier: t.tier });
            return (
              <Pressable
                key={t.tier}
                disabled={!got || (pinning && !earnedKeys.includes(key))}
                onPress={() => (pinning ? pinTap(key) : onShareAdvent(t.tier, year))}
                accessibilityRole="button"
                accessibilityLabel={`${t.label} medal, ${t.blurb}${got ? ', earned' : ', locked'}${pinLabel(key)}`}
                style={styles.tier}
              >
                <View><AdventMedal tier={t.tier} size={60} coin locked={!got} />{mark(key)}</View>
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{t.label}</Text>
                <Text style={[styles.tierSub, { color: colors.textSecondary }]} numberOfLines={1}>{t.blurb}</Text>
              </Pressable>
            );
          })}
        </View>
      </GroupedSection>

      {past.length > 0 ? (
        <GroupedSection title="Past Christmas medals" footer="Tap a medal to share it.">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {past.map((m) => (
              <Pressable key={`${m.year}-${m.tier}`} onPress={() => (pinning ? pinTap(adventMedalKey(m)) : onShareAdvent(m.tier, m.year))} style={styles.tier} accessibilityRole="button">
                <View><AdventMedal tier={m.tier} size={60} coin />{mark(adventMedalKey(m))}</View>
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{MEDAL_TIERS.find((t) => t.tier === m.tier)?.label}</Text>
                <Text style={[styles.tierSub, { color: colors.textSecondary }]}>{m.year}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </GroupedSection>
      ) : null}

      <GroupedSection
        title="Monthly challenges"
        footer={monthly.length > 0 ? undefined : 'Run 10 miles or train 8 days in a month to earn a medal. Starts January 2027.'}
      >
        {monthly.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {monthly.map((m) => (
              <Pressable key={`${m.month}-${m.kind}`} disabled={!pinning} onPress={() => pinTap(monthlyMedalKey(m))} style={styles.tier} accessible
                accessibilityRole={pinning ? 'button' : undefined} accessibilityLabel={`${m.tier} ${m.kind} medal, ${medalTitle(m)}${pinLabel(monthlyMedalKey(m))}`}>
                <View><MonthlyMedalArt kind={m.kind} month={m.month} tier={m.tier} size={60} />{mark(monthlyMedalKey(m))}</View>
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{m.kind === 'run' ? 'Running' : 'Workouts'}</Text>
                <Text style={[styles.tierSub, { color: colors.textSecondary }]} numberOfLines={1}>{`${monthName(m.month).slice(0, 3)} ${m.month.slice(0, 4)}`}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.tiers}>
            {(['run', 'workout'] as const).map((kind) => (
              <View key={kind} style={styles.tier}>
                <MonthlyMedalArt kind={kind} month="2027-01" tier="gold" size={60} locked />
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{kind === 'run' ? 'Running' : 'Workouts'}</Text>
              </View>
            ))}
          </View>
        )}
      </GroupedSection>

      <GroupedSection
        title="Training plans"
        footer={plans.length > 0 ? 'Tap a medal to share it.' : 'Finish a training plan to earn bronze, silver or gold.'}
      >
        {plans.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {plans.map((m) => (
              <Pressable key={m.planId} onPress={() => (pinning ? pinTap(planMedalKey(m)) : onSharePlan(m))} style={styles.tier} accessibilityRole="button" accessibilityLabel={`${tierLabel(m.tier)} medal, ${m.planName}${pinLabel(planMedalKey(m))}`}>
                <View><PlanMedalArt tier={m.tier} mode={m.mode} size={60} coin />{mark(planMedalKey(m))}</View>
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{tierLabel(m.tier)}</Text>
                <Text style={[styles.tierSub, { color: colors.textSecondary }]} numberOfLines={1}>{m.planName}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.tiers}>
            {PLAN_MEDAL_TIERS.map((t) => (
              <View key={t.tier} style={styles.tier}>
                <PlanMedalArt tier={t.tier} mode="strength" size={60} coin locked />
                <Text style={[styles.tierLabel, { color: colors.text }]} numberOfLines={1}>{t.label}</Text>
                <Text style={[styles.tierSub, { color: colors.textSecondary }]}>{t.minPct}%+ done</Text>
              </View>
            ))}
          </View>
        )}
      </GroupedSection>

      <GroupedSection>
        <ListRow label="Milestones and awards" icon="trophy" chevron onPress={onOpenMilestones} testID="badges-milestones" />
        <InsightsLinkRow tab="awards" label="See awards in Insights" />
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  showcase: { flexDirection: 'row', paddingVertical: space[4], paddingHorizontal: space[2] },
  pinAction: { ...text.subhead, ...FONT.semibold },
  tiers: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: space[4], paddingHorizontal: space[2] },
  shelf: { paddingHorizontal: space[3], paddingVertical: space[4], gap: space[2] },
  tier: { width: 84, alignItems: 'center' },
  tierLabel: { ...text.footnote, ...FONT.semibold, marginTop: space[1] },
  tierSub: { ...text.caption, marginTop: 1, textAlign: 'center' },
});
