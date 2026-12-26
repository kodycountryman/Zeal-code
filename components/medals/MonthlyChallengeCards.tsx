// The Challenges section: one card holding any one-off challenge (Advent) above this month's two.
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Card, CardTitle } from '@/components/ui';
import AdventChallengeCard, { useAdventBannerVisible } from '@/components/AdventChallengeCard';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import MonthlyMedalShowcase from '@/components/medals/MonthlyMedalShowcase';
import MonthlyMedalsDrawer from '@/components/medals/MonthlyMedalsDrawer';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { todayForAdvent } from '@/services/adventChallenge';
import {
  MONTHLY_FIRST_MONTH, MONTHLY_TARGETS, monthBefore, monthKey, monthName, nextTier, runMiles, tierFor, workoutDays, type MonthlyKind, type MonthlyMedal,
} from '@/services/monthlyChallenge';
import { card } from '@/theme';
import { FONT, text } from '@/theme/type';
import { radius, space } from '@/theme/shape';

const TIER_NAME = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' } as const;

export default function ChallengesSection({ kinds }: { kinds: MonthlyKind[] }) {
  const { colors, accent } = useZealTheme();
  const { runHistory } = useRun();
  const { workoutHistory } = useWorkoutTracking();
  const adventVisible = useAdventBannerVisible();
  const [open, setOpen] = useState<MonthlyKind | null>(null);
  const [won, setWon] = useState<Pick<MonthlyMedal, 'kind' | 'month' | 'tier'> | null>(null);
  const today = monthKey(todayForAdvent());
  // The month before they start, the rows show what is coming, with nothing counted yet.
  const soon = today < MONTHLY_FIRST_MONTH && today === monthBefore(MONTHLY_FIRST_MONTH);
  const month = soon ? MONTHLY_FIRST_MONTH : today;
  const monthly = month >= MONTHLY_FIRST_MONTH;
  const title = adventVisible || monthly ? <CardTitle title="Challenges" /> : null;

  // Before the monthly challenges start, Advent stands on its own. It stays mounted when hidden: it awards the medals.
  if (!monthly) {
    return (
      <View style={title ? styles.block : undefined}>
        {title}
        <AdventChallengeCard />
      </View>
    );
  }

  return (
    <View style={styles.block} testID="monthly-challenges">
      {title}
      <Card padded={false}>
        <View style={styles.top}>
          <AdventChallengeCard flush />
        </View>
        <View style={styles.rows}>
          {kinds.map((kind) => {
            const value = kind === 'run' ? runMiles(runHistory, month) : workoutDays(workoutHistory, month);
            const have = tierFor(kind, value);
            const next = nextTier(kind, value);
            const target = MONTHLY_TARGETS[kind][next];
            const unit = kind === 'run' ? 'mi' : 'days';
            const shown = kind === 'run' ? Math.round(value * 10) / 10 : value;
            const line = soon ? `Starts ${monthName(month)} 1` : have === 'gold' ? `${shown} ${unit} · Gold earned` : `${shown} of ${target} ${unit} to ${TIER_NAME[next]}`;
            const got = have ? { kind, month, tier: have } : null;
            return (
              <Pressable key={kind} onPress={() => (got ? setWon(got) : setOpen(kind))} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${kind === 'run' ? 'Running' : 'Workouts'}, ${line}. ${got ? 'Show medal' : 'Show medals'}`} testID={`monthly-row-${kind}`}>
                <MonthlyMedalArt kind={kind} month={month} tier={have ?? 'bronze'} size={52} locked={!have} />
                <View style={styles.info}>
                  <Text style={[text.body, FONT.semibold, { color: colors.text }]}>{kind === 'run' ? 'Running' : 'Workouts'}</Text>
                  <Text style={[text.footnote, { color: colors.textSecondary }]}>{line}</Text>
                  {soon ? null : (
                    <View style={[styles.track, { backgroundColor: colors.border }]}>
                      <View style={[styles.fill, { backgroundColor: accent, width: `${Math.min(100, (value / target) * 100)}%` }]} />
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
      {won ? <MonthlyMedalShowcase medal={won} onClose={() => setWon(null)} /> : null}
      {open ? <MonthlyMedalsDrawer kind={open} month={month} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: card.titleGap },
  // Clips the Advent banner to the card's own top corners.
  top: { borderTopLeftRadius: card.radius, borderTopRightRadius: card.radius, borderCurve: 'continuous', overflow: 'hidden' },
  rows: { gap: space[4], padding: card.padding },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  pressed: { opacity: 0.7 },
  info: { flex: 1, gap: space[1] },
  track: { height: space[1], borderRadius: radius.bar, overflow: 'hidden' },
  fill: { height: space[1], borderRadius: radius.bar },
});
