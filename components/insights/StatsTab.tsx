import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { Bars, Block, EmptyRow, ProRow, StatTiles, Trend, fmtDuration, fmtNum } from '@/components/insights/parts';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { useZealTheme } from '@/context/AppContext';
import { showProGate } from '@/services/proGate';
import {
  getLifetimeTotals,
  getPatternAnalysis,
  getSelfComparison,
  getGroupedPRs,
  getSplitAdherence,
  getTrainingLoadTrend,
} from '@/services/insightsEngine';
import { FONT, IOS_TEXT, text } from '@/theme/type';
import { circle, radius, space } from '@/theme/shape';
import { SEMANTIC, withAlpha } from '@/theme/color';

const DAY_MS = 86_400_000;

const formatDate = (dateStr: string) => {
  try {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
};

const dayKey = (d: Date) => {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

/** A workout is "new" on the records list for two weeks after it. */
const isRecent = (dateStr: string) => Date.now() - new Date(dateStr + 'T00:00:00').getTime() < 14 * DAY_MS;

/** Strength tab: the last 30 days at a glance, then balance, volume, records and habits. */
export default function StatsTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, hasPro, openPaywall, history, prHistory } = useInsightsSource();

  const month = useMemo(() => {
    const since = Date.now() - 30 * DAY_MS;
    const logs = history.filter((l) => new Date(l.date + 'T00:00:00').getTime() >= since);
    const volume = logs.reduce((s, l) => s + l.totalVolume, 0);
    const minutes = logs.reduce((s, l) => s + l.duration, 0);
    const prs = logs.reduce((s, l) => s + l.prsHit, 0);
    return { count: logs.length, volume, prs, minutesPerWeek: minutes / (30 / 7), fun: getLifetimeTotals(logs).funEquivalent };
  }, [history]);

  const split = useMemo(() => getSplitAdherence(history), [history]);
  const load = useMemo(() => getTrainingLoadTrend(history, hasPro ? 8 : 2), [history, hasPro]);
  const grouped = useMemo(() => getGroupedPRs(prHistory, history), [prHistory, history]);
  const compare = useMemo(() => getSelfComparison(history, prHistory), [history, prHistory]);
  const patterns = useMemo(() => getPatternAnalysis(history, prHistory), [history, prHistory]);

  const styleMix = useMemo(() => {
    const counts: Record<string, number> = {};
    history.forEach((l) => { counts[l.workoutStyle ?? 'Other'] = (counts[l.workoutStyle ?? 'Other'] ?? 0) + 1; });
    return Object.entries(counts)
      .map(([style, count]) => ({ style, count, pct: Math.round((count / Math.max(history.length, 1)) * 100) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [history]);

  // Four weeks, Monday first, a filled square for every day with a workout.
  const grid = useMemo(() => {
    const days = new Set(history.map((l) => l.date));
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 4 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => {
        const day = new Date(monday);
        day.setDate(monday.getDate() - (3 - w) * 7 + d);
        return days.has(dayKey(day));
      }),
    );
  }, [history]);

  if (history.length === 0) {
    return (
      <GroupedSection footer="Volume, records and patterns fill in as you log workouts.">
        <EmptyRow text="No workouts in this range yet." />
        {!hasPro ? <ProRow text="Unlock your full history" onPress={() => showProGate('history', openPaywall)} /> : null}
      </GroupedSection>
    );
  }

  const balance = split.splits.filter((s) => s.name !== 'Core' && s.sets > 0);
  const balanceTotal = balance.reduce((s, b) => s + b.sets, 0);
  const balanceColor: Record<string, string> = { Push: accent, Pull: SEMANTIC.info, Legs: SEMANTIC.success };
  const weakest = balance.length === 3 ? [...balance].sort((a, b) => a.sets - b.sets)[0] : null;
  const records = [...grouped].sort((a, b) => b.e1rm - a.e1rm).slice(0, 4);
  const hasLoad = load.weeks.some((w) => w.totalVolume > 0);

  return (
    <>
      {!hasPro ? (
        <GroupedSection footer="Free accounts see the last 7 days in every stat.">
          <ProRow text="Unlock your full history" onPress={() => showProGate('history', openPaywall)} />
        </GroupedSection>
      ) : null}

      {/* ─── Last 30 days ─── */}
      <View style={styles.hero}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>LAST 30 DAYS</Text>
        <View style={styles.heroRow}>
          <Text style={[styles.heroNumber, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{fmtNum(month.volume)}</Text>
          <Text style={[styles.heroUnit, { color: colors.textSecondary }]}>lb</Text>
        </View>
        <Text style={[styles.heroNote, { color: colors.textSecondary }]}>
          Total volume{month.volume > 0 && month.fun ? ` · ${month.fun}` : ''}
        </Text>
      </View>
      <GroupedSection>
        <StatTiles
          items={[
            { label: 'workouts', value: String(month.count) },
            { label: 'PRs', value: String(month.prs), color: month.prs > 0 ? accent : undefined },
            { label: 'avg per week', value: month.minutesPerWeek > 0 ? fmtDuration(month.minutesPerWeek) : '0m' },
          ]}
        />
      </GroupedSection>

      {/* ─── Strength balance ─── */}
      {balanceTotal > 0 ? (
        <GroupedSection title="Strength balance" hint="Where your sets went this month, split into push, pull and legs. An even split trains the whole body.">
          <Block>
            <View style={styles.balanceBar}>
              {balance.map((b) => (
                <View key={b.name} style={{ flex: b.sets, backgroundColor: balanceColor[b.name] ?? accent }} />
              ))}
            </View>
            <View style={styles.legend}>
              {balance.map((b) => (
                <View key={b.name} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: balanceColor[b.name] ?? accent }]} />
                  <Text style={[styles.legendText, { color: colors.textSecondary }]}>{b.name} {Math.round((b.sets / balanceTotal) * 100)}%</Text>
                </View>
              ))}
            </View>
            {weakest && weakest.sets / balanceTotal < 0.25 ? (
              <Text style={[styles.balanceNote, { color: colors.textSecondary }]}>{weakest.name} is a little low this month. A {weakest.name.toLowerCase()} day this week would even it out.</Text>
            ) : null}
          </Block>
        </GroupedSection>
      ) : null}

      {/* ─── Volume by week ─── */}
      {hasLoad ? (
        <GroupedSection title="Volume by week">
          <Bars values={load.weeks.map((w) => w.totalVolume)} labels={load.weeks.map((_, i) => (i === load.weeks.length - 1 ? 'Now' : ''))} height={96} />
          {!hasPro ? <ProRow text="Full trends with Pro" onPress={() => showProGate('training_load', openPaywall)} /> : null}
        </GroupedSection>
      ) : null}

      {/* ─── Records ─── */}
      {records.length > 0 ? (
        <GroupedSection title="Records" footer="Estimated one-rep max, from your best set.">
          {records.map((pr) => (
            <ListRow
              key={pr.exerciseName}
              label={pr.exerciseName}
              subtitle={formatDate(pr.date)}
              badge={isRecent(pr.date) ? 'NEW' : undefined}
              value={`${fmtNum(pr.e1rm)} lb`}
            />
          ))}
        </GroupedSection>
      ) : null}

      {/* ─── Compare to yourself ─── */}
      {compare.thisWeekVsFirst || compare.thisMonthVsLast ? (
        <GroupedSection title="Compare to yourself" footer="Each comparison uses the same stretch of time, so a week or month that's only just started isn't judged against a full one.">
          {compare.thisWeekVsFirst && compare.thisWeekVsFirst.volumeChange !== null ? (
            <ListRow
              label="This week vs your first week"
              trailing={<Trend dir={compare.thisWeekVsFirst.volumeChange >= 0 ? 'up' : 'down'} text={`${compare.thisWeekVsFirst.volumeChange >= 0 ? '+' : ''}${compare.thisWeekVsFirst.volumeChange}%`} />}
            />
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

      {/* ─── Training patterns ─── */}
      <GroupedSection title="Training patterns" footer="Last 4 weeks, Monday first.">
        <Block>
          <View style={styles.gridDays}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <Text key={i} style={[styles.gridDay, { color: colors.textSecondary }]}>{d}</Text>
            ))}
          </View>
          {grid.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((on, c) => (
                <View key={c} style={[styles.cell, { backgroundColor: on ? accent : withAlpha(colors.text, 0.08) }]} />
              ))}
            </View>
          ))}
          {patterns.bestDay ? (
            <Text style={[styles.balanceNote, { color: colors.textSecondary }]}>
              Your best day is {patterns.bestDay.day}.
            </Text>
          ) : null}
        </Block>
      </GroupedSection>

      {/* ─── Training styles ─── */}
      {styleMix.length > 0 ? (
        <GroupedSection title="Training styles">
          {styleMix.map((s) => (
            <ListRow key={s.style} label={s.style} subtitle={`${s.count} ${s.count === 1 ? 'session' : 'sessions'}`} value={`${s.pct}%`} />
          ))}
        </GroupedSection>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[3] },
  eyebrow: { ...text.chartLabel, ...FONT.semibold, letterSpacing: 0.6 },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], marginTop: 4 },
  heroNumber: { ...text.historyTotal, flexShrink: 1 },
  heroUnit: { ...IOS_TEXT.title3, ...FONT.semibold },
  heroNote: { ...IOS_TEXT.subheadline, ...FONT.regular, marginTop: 4 },
  balanceBar: { height: 14, borderRadius: radius.bar, overflow: 'hidden', flexDirection: 'row' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { ...circle(9) },
  legendText: { ...IOS_TEXT.footnote, ...FONT.regular },
  balanceNote: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: space[3] },
  gridDays: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  gridDay: { flex: 1, textAlign: 'center', ...text.chartLabel },
  gridRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  cell: { flex: 1, height: 26, borderRadius: radius.bar },
});
