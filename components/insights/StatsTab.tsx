import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { Bars, EmptyRow, MeterRow, Pill, ProRow, Spark, Trend, fmtDuration, fmtNum, Block } from '@/components/insights/parts';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { useZealTheme } from '@/context/AppContext';
import { showProGate } from '@/services/proGate';
import {
  getLifetimeTotals,
  getStrengthRatios,
  getProgressiveOverload,
  getPatternAnalysis,
  getProjections,
  getSelfComparison,
  getRecordsBoard,
  getGroupedPRs,
  getPRTimeline,
  getExerciseFrequency,
  getEquipmentUsage,
  getMuscleBalanceScore,
  getSessionQualityTrend,
  getFavoriteExercises,
  getRestDayPatterns,
  getWarmupCompliance,
  type PRCategory,
} from '@/services/insightsEngine';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { BRAND_ORANGE, SEMANTIC } from '@/theme/color';

const formatDate = (dateStr: string) => {
  try {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

const DIFFICULTY: { key: 'easy' | 'moderate' | 'hard' | 'brutal'; label: string; color: string }[] = [
  { key: 'easy', label: 'Easy', color: SEMANTIC.success },
  { key: 'moderate', label: 'Moderate', color: SEMANTIC.warning },
  { key: 'hard', label: 'Hard', color: BRAND_ORANGE },
  { key: 'brutal', label: 'Brutal', color: SEMANTIC.danger },
];

export default function StatsTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, hasPro, openPaywall, history, prHistory } = useInsightsSource();
  const [showAllPRs, setShowAllPRs] = useState(false);
  const bodyweight = ctx.weight || 160;
  const sex = ctx.sex === 'female' ? 'female' : 'male';

  const totals = useMemo(() => getLifetimeTotals(history), [history]);
  const records = useMemo(() => getRecordsBoard(history), [history]);
  const ratios = useMemo(() => getStrengthRatios(history, prHistory, sex, bodyweight), [history, prHistory, sex, bodyweight]);
  const overload = useMemo(() => getProgressiveOverload(history), [history]);
  const patterns = useMemo(() => getPatternAnalysis(history, prHistory), [history, prHistory]);
  const projections = useMemo(() => getProjections(history, prHistory, bodyweight), [history, prHistory, bodyweight]);
  const compare = useMemo(() => getSelfComparison(history, prHistory), [history, prHistory]);
  const grouped = useMemo(() => getGroupedPRs(prHistory, history), [prHistory, history]);
  const timeline = useMemo(() => getPRTimeline(prHistory), [prHistory]);
  const freq = useMemo(() => getExerciseFrequency(history), [history]);
  const equipment = useMemo(() => getEquipmentUsage(history), [history]);
  const balance = useMemo(() => getMuscleBalanceScore(history), [history]);
  const quality = useMemo(() => getSessionQualityTrend(history), [history]);
  const favs = useMemo(() => getFavoriteExercises(ctx.exercisePreferences || {}), [ctx.exercisePreferences]);
  const rest = useMemo(() => getRestDayPatterns(history), [history]);
  const warmup = useMemo(() => getWarmupCompliance(history), [history]);

  const styleMix = useMemo(() => {
    if (history.length === 0) return [];
    const counts: Record<string, number> = {};
    history.forEach((l) => { counts[l.workoutStyle ?? 'Other'] = (counts[l.workoutStyle ?? 'Other'] ?? 0) + 1; });
    return Object.entries(counts)
      .map(([style, count]) => ({ style, count, pct: Math.round((count / history.length) * 100) }))
      .sort((a, b) => b.count - a.count);
  }, [history]);

  const timeOfDay = useMemo(() => {
    const withTime = history.filter((l) => l.startTime);
    const buckets = [0, 0, 0, 0];
    withTime.forEach((l) => {
      const h = new Date(l.startTime as string).getHours();
      buckets[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 21 ? 2 : 3]++;
    });
    return { total: withTime.length, buckets };
  }, [history]);

  if (history.length === 0) {
    return (
      <GroupedSection footer="Totals, records and patterns fill in as you log workouts.">
        <EmptyRow text="No workouts in this range yet." />
        {!hasPro ? <ProRow text="Unlock your full history" onPress={() => showProGate('history', openPaywall)} /> : null}
      </GroupedSection>
    );
  }

  const prCategories: PRCategory[] = ['Upper Push', 'Upper Pull', 'Lower', 'Core', 'Other'];
  const prList = prCategories.flatMap((cat) => grouped.filter((p) => p.category === cat));
  const shownPRs = showAllPRs ? prList : prList.slice(0, 6);

  const diffTotal = DIFFICULTY.reduce((s, d) => s + (patterns.difficultyDistribution[d.key] ?? 0), 0);

  return (
    <>
      {!hasPro ? (
        <GroupedSection footer="Free accounts see the last 7 days in every stat.">
          <ProRow text="Unlock your full history" onPress={() => showProGate('history', openPaywall)} />
        </GroupedSection>
      ) : null}

      {/* ─── Lifetime ─── */}
      <GroupedSection title="Totals" footer={totals.totalVolumeLbs > 0 ? `That's ${totals.funEquivalent}.` : undefined}>
        <ListRow label="Workouts" value={fmtNum(totals.totalWorkouts)} />
        <ListRow label="Weight moved" value={`${fmtNum(totals.totalVolumeLbs)} lb`} />
        <ListRow label="Training time" value={`${totals.totalHours} h`} />
        <ListRow label="Sets" value={fmtNum(totals.totalSets)} />
        <ListRow label="Training age" value={`${fmtNum(totals.trainingAgeDays)} days`} />
      </GroupedSection>

      {/* ─── Records ─── */}
      <GroupedSection title="Records" footer="Your personal bests across every session.">
        {records.bestSession ? <ListRow label="Best session" value={`${records.bestSession.score} pts`} /> : null}
        {records.longestSession ? <ListRow label="Longest session" value={fmtDuration(records.longestSession.duration)} /> : null}
        {records.heaviestLift ? <ListRow label="Heaviest lift" value={`${fmtNum(records.heaviestLift.weight)} lb`} /> : null}
        {records.mostVolume ? <ListRow label="Most volume" value={`${fmtNum(records.mostVolume.volume)} lb`} /> : null}
        {records.mostPRs ? <ListRow label="Most PRs in a day" value={String(records.mostPRs.count)} /> : null}
        {records.mostExercises ? <ListRow label="Most exercises" value={String(records.mostExercises.count)} /> : null}
      </GroupedSection>

      {/* ─── Personal records ─── */}
      {prList.length > 0 ? (
        <GroupedSection title={`Personal records (${prList.length})`} footer="Estimated one-rep max for each lift, from your best set.">
          {shownPRs.map((pr, i) => (
            <View key={`${pr.exerciseName}-${i}`} style={styles.prRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prName, { color: colors.text }]} numberOfLines={2}>{pr.exerciseName}</Text>
                <Text style={[styles.rightSub, { color: colors.textMuted }]}>{pr.reps} × {fmtNum(pr.weight)} lb · {formatDate(pr.date)}</Text>
              </View>
              <Text style={[styles.rightValue, { color: accent }]}>~{fmtNum(pr.e1rm)} lb</Text>
            </View>
          ))}
          {prList.length > 6 ? (
            <ListRow label={showAllPRs ? 'Show fewer' : `Show all ${prList.length}`} chevron={showAllPRs ? 'up' : 'down'} onPress={() => setShowAllPRs((v) => !v)} />
          ) : null}
        </GroupedSection>
      ) : null}

      {/* ─── Strength ─── */}
      {ratios.lifts.length > 0 || overload.weeklyVolumeChange !== null || projections.monthPace || projections.strengthProjection ? (
        <GroupedSection title="Strength" footer="How your big lifts compare with each other and where they're heading.">
          {ratios.lifts.map((l) => (
            <ListRow key={l.name} label={l.name} value={`${fmtNum(l.e1rm)} lb · ${l.bwMultiplier.toFixed(2)}× BW`} />
          ))}
          {ratios.dotsScore !== null ? <ListRow label="DOTS score" value={String(ratios.dotsScore)} /> : null}
          {overload.weeklyVolumeChange !== null ? (
            <ListRow
              label="Volume vs 4 weeks ago"
              trailing={<Trend dir={overload.isProgressing ? 'up' : 'down'} text={`${overload.weeklyVolumeChange > 0 ? '+' : ''}${overload.weeklyVolumeChange}%`} />}
            />
          ) : null}
          {projections.monthPace ? (
            <ListRow label="On pace this month" value={`${projections.monthPace.projected} workouts`} />
          ) : null}
          {projections.strengthProjection ? (
            <ListRow
              label={projections.strengthProjection.exercise}
              value={`${projections.strengthProjection.target}${projections.strengthProjection.weeksAway ? ` in ~${projections.strengthProjection.weeksAway} wk` : ''}`}
            />
          ) : null}
        </GroupedSection>
      ) : null}

      {/* ─── Compare to yourself ─── */}
      {compare.thisWeekVsFirst || compare.thisMonthVsLast ? (
        <GroupedSection title="Compare to yourself" footer="Each comparison uses the same stretch of time, so a week or month that's only just started isn't judged against a full one.">
          {compare.thisWeekVsFirst ? (
            <>
              <ListRow label="Volume this week so far" value={`${fmtNum(compare.thisWeekVsFirst.thisWeekVolume)} lb`} />
              <ListRow label="Same days in your first week" value={`${fmtNum(compare.thisWeekVsFirst.firstWeekVolume)} lb`} />
              {compare.thisWeekVsFirst.volumeChange !== null ? (
                <ListRow
                  label="Change"
                  trailing={<Trend dir={compare.thisWeekVsFirst.volumeChange >= 0 ? 'up' : 'down'} text={`${compare.thisWeekVsFirst.volumeChange >= 0 ? '+' : ''}${compare.thisWeekVsFirst.volumeChange}%`} />}
                />
              ) : null}
            </>
          ) : null}
          {compare.thisMonthVsLast ? (
            <>
              <ListRow label="Workouts this month" value={`${compare.thisMonthVsLast.thisMonthWorkouts} vs ${compare.thisMonthVsLast.lastMonthWorkouts}`} />
              <ListRow label="Volume this month" value={`${fmtNum(compare.thisMonthVsLast.thisMonthVolume)} vs ${fmtNum(compare.thisMonthVsLast.lastMonthVolume)} lb`} />
              <ListRow label="PRs this month" value={`${compare.thisMonthVsLast.thisMonthPRs} vs ${compare.thisMonthVsLast.lastMonthPRs}`} />
            </>
          ) : null}
        </GroupedSection>
      ) : null}

      {/* ─── Patterns ─── */}
      <GroupedSection title="Training patterns" footer="Your habits over the last four weeks.">
        {patterns.bestDay ? <ListRow label="Best day" value={`${patterns.bestDay.day} · avg ${patterns.bestDay.avgScore}`} /> : null}
        {patterns.preferredTime ? (
          <ListRow label="Preferred time" value={patterns.preferredTime.filter((t) => t.pct > 0).map((t) => `${t.label} ${t.pct}%`).join(' · ')} />
        ) : null}
        <ListRow label="Exercise variety" value={`${patterns.exerciseVariety} unique`} />
        {patterns.mostTrainedExercise ? <ListRow label="Most trained" value={`${patterns.mostTrainedExercise.name} (${patterns.mostTrainedExercise.count}×)`} /> : null}
        {patterns.mostTrainedMuscle ? <ListRow label="Top muscle" value={`${patterns.mostTrainedMuscle.name} (${patterns.mostTrainedMuscle.sets} sets)`} /> : null}
        {patterns.leastTrainedMuscle ? <ListRow label="Least trained" value={`${patterns.leastTrainedMuscle.name} (${patterns.leastTrainedMuscle.sets} sets)`} /> : null}
        {patterns.mostImprovedExercise ? <ListRow label="Most improved" value={`${patterns.mostImprovedExercise.name} (+${patterns.mostImprovedExercise.pctGain}%)`} /> : null}
        {patterns.avgRPETrend ? (
          <ListRow
            label="Average effort (RPE)"
            trailing={
              <Text style={[styles.rightValue, { color: colors.text }]}>
                {patterns.avgRPETrend.current}
                <Text style={{ color: colors.textMuted }}> (was {patterns.avgRPETrend.previous})</Text>
              </Text>
            }
          />
        ) : null}
        {diffTotal > 0 ? (
          <Block style={styles.chips}>
            {DIFFICULTY.filter((d) => (patterns.difficultyDistribution[d.key] ?? 0) > 0).map((d) => (
              <Pill key={d.key} text={`${d.label} ${patterns.difficultyDistribution[d.key]}`} color={d.color} />
            ))}
          </Block>
        ) : null}
        {patterns.topWentWellTags.length > 0 ? (
          <Block style={styles.chips}>
            {patterns.topWentWellTags.map((t) => (
              <Pill key={t.tag} text={`${t.tag} (${t.count})`} color={accent} />
            ))}
          </Block>
        ) : null}
      </GroupedSection>

      {/* ─── Time of day ─── */}
      {timeOfDay.total > 0 ? (
        <GroupedSection title="Workout time of day" footer="Based on when you actually started each workout.">
          <Bars values={timeOfDay.buckets} labels={['Morning', 'Afternoon', 'Evening', 'Night']} highlight={timeOfDay.buckets.indexOf(Math.max(...timeOfDay.buckets))} height={56} />
        </GroupedSection>
      ) : null}

      {/* ─── Style mix ─── */}
      {styleMix.length > 0 ? (
        <GroupedSection title="Training styles">
          {styleMix.map((s) => (
            <MeterRow key={s.style} label={s.style} value={s.pct / 100} valueText={`${s.pct}%`} />
          ))}
        </GroupedSection>
      ) : null}

      {/* ─── Exercises ─── */}
      {freq.top.length > 0 ? (
        <GroupedSection title="Most popular exercises" footer="The exercises you do most often.">
          {freq.top.slice(0, 7).map((e, i) => (
            <ListRow key={e.name} label={`${i + 1}. ${e.name}`} value={`${e.count}×`} />
          ))}
        </GroupedSection>
      ) : null}

      {timeline.entries.length > 0 ? (
        <GroupedSection title="Recent PRs">
          {timeline.entries.slice(0, 8).map((e, i) => (
            <ListRow key={`${e.exerciseName}-${e.date}-${i}`} label={e.exerciseName} value={`${fmtNum(e.value)} lb · ${formatDate(e.date)}`} />
          ))}
        </GroupedSection>
      ) : null}

      {equipment.items.length > 0 ? (
        <GroupedSection title="Equipment you use">
          {equipment.items.slice(0, 6).map((e) => (
            <MeterRow key={e.name} label={e.name} value={e.count / Math.max(equipment.items[0].count, 1)} valueText={`${e.count}`} />
          ))}
        </GroupedSection>
      ) : null}

      {/* ─── Habits ─── */}
      <GroupedSection title="Habits" footer="Rest days, warm-ups and how evenly you train.">
        {warmup.totalSessions > 0 ? <ListRow label="Warm-up this month" value={`${warmup.pct}% of sessions`} /> : null}
        <ListRow label="Average rest between sessions" value={`${rest.avgRestDays} days`} />
        {rest.longestGap > 0 ? <ListRow label="Longest break" value={`${rest.longestGap} days`} /> : null}
        <ListRow label="Muscle balance" value={`${balance.score} / 100`} />
        {balance.worstMuscle ? <ListRow label="Needs more work" value={balance.worstMuscle} /> : null}
      </GroupedSection>

      {quality.dataPoints.length >= 3 ? (
        <GroupedSection title="Session quality" footer="Your own post-workout ratings over time.">
          <Spark values={quality.dataPoints.map((d) => d.score)} height={48} />
          <ListRow label="Trend" trailing={<Trend dir={quality.trend} text={quality.trend === 'up' ? 'Improving' : quality.trend === 'down' ? 'Slipping' : 'Steady'} />} />
        </GroupedSection>
      ) : null}

      {favs.likedCount > 0 || favs.dislikedCount > 0 ? (
        <GroupedSection title="Exercise preferences" footer="Liked and disliked exercises shape what Zeal suggests.">
          <ListRow label="Liked" value={String(favs.likedCount)} />
          <ListRow label="Disliked" value={String(favs.dislikedCount)} />
        </GroupedSection>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rightValue: { ...IOS_TEXT.body, ...FONT.semibold },
  rightSub: { ...IOS_TEXT.footnote, ...FONT.regular },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  prRow: { minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  prName: { ...IOS_TEXT.body, ...FONT.regular },
});
