import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Platform, StyleSheet } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import MuscleReadinessDrawer from '@/components/drawers/MuscleReadinessDrawer';
import StyleTrackerDrawer from '@/components/drawers/StyleTrackerDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Block, Bars, EmptyRow, MeterRow, ProRow, Spark, StatTiles, Trend, fmtDuration, fmtNum } from '@/components/insights/parts';
import { RadarChart } from '@/components/insights/RadarChart';
import AxisDrawer from '@/components/insights/AxisDrawer';
import { useInsightsSource } from '@/components/insights/useInsightsSource';
import { useZealTheme, getAgeFromDateOfBirth } from '@/context/AppContext';
import { showProGate } from '@/services/proGate';
import { healthService } from '@/services/healthService';
import { calcCurrentStreak } from '@/services/milestonesData';
import {
  getRadarPercentiles,
  type RadarCategory,
} from '@/constants/strengthStandards';
import {
  getTrainingLoadTrend,
  getWeekDayBars,
  getStyleInsights,
  getDurationTrend,
  getPeakPerformanceWindow,
  getSplitAdherence,
  getCalorieTrend,
} from '@/services/insightsEngine';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { space } from '@/theme/shape';

// Red -> amber -> green for readiness.
function readinessColor(value: number): string {
  const t = Math.max(0, Math.min(100, value)) / 100;
  const mix = (a: number, b: number, s: number) => Math.round(a + (b - a) * s);
  if (t <= 0.5) {
    const s = t / 0.5;
    return `rgb(${mix(239, 234, s)},${mix(68, 179, s)},${mix(68, 8, s)})`;
  }
  const s = (t - 0.5) / 0.5;
  return `rgb(${mix(234, 34, s)},${mix(179, 197, s)},${mix(8, 94, s)})`;
}

const SPLIT_COLORS: Record<string, string> = { Push: '#f87116', Pull: '#3b82f6', Legs: '#22c55e' };

function mondayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export default function OverviewTab() {
  const { colors, accent } = useZealTheme();
  const { ctx, hasPro, openPaywall, history, prHistory, runHistory } = useInsightsSource();
  const [axis, setAxis] = useState<RadarCategory | null>(null);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);

  // ─── Health (today) ───────────────────────────────────────
  const healthOn = ctx.healthConnected && ctx.healthSyncEnabled && Platform.OS !== 'web';
  const [health, setHealth] = useState<{ steps: number; calories: number; resting: number | null } | null>(null);
  const [healthState, setHealthState] = useState<'idle' | 'loading' | 'done'>('idle');
  useEffect(() => {
    if (!healthOn) return;
    let live = true;
    setHealthState('loading');
    healthService.getAllHealthData()
      .then((d) => { if (live) setHealth({ steps: d.steps, calories: d.activeCalories, resting: d.restingHeartRate }); })
      .catch(() => { if (live) setHealth(null); })
      .finally(() => { if (live) setHealthState('done'); });
    return () => { live = false; };
  }, [healthOn]);

  // ─── Data ─────────────────────────────────────────────────
  const sex = ctx.sex === 'female' ? 'female' : 'male';
  const bodyweight = ctx.weight || 160;

  const radar = useMemo(
    () => getRadarPercentiles(sex, bodyweight, prHistory, history, runHistory, getAgeFromDateOfBirth(ctx.dateOfBirth)),
    [sex, bodyweight, prHistory, history, runHistory, ctx.dateOfBirth],
  );
  const scored = radar.filter((d) => d.percentile !== null).length;

  const week = useMemo(() => {
    const start = mondayStart();
    const logs = history.filter((l) => new Date(l.date + 'T00:00:00') >= start);
    const minutes = logs.reduce((s, l) => s + l.duration, 0);
    const prs = logs.reduce((s, l) => s + l.prsHit, 0);
    return { count: logs.length, minutes, prs };
  }, [history]);
  const streak = useMemo(() => calcCurrentStreak(history.map((l) => l.date)), [history]);
  const dayBars = useMemo(() => getWeekDayBars(history), [history]);
  const load = useMemo(() => getTrainingLoadTrend(history, hasPro ? 8 : 2), [history, hasPro]);
  const styleInsight = useMemo(
    () => getStyleInsights(ctx.workoutStyle, history, prHistory, { sex: ctx.sex, weight: bodyweight }),
    [ctx.workoutStyle, history, prHistory, ctx.sex, bodyweight],
  );
  const duration = useMemo(() => getDurationTrend(history), [history]);
  const peak = useMemo(() => getPeakPerformanceWindow(history), [history]);
  const split = useMemo(() => getSplitAdherence(history), [history]);
  const calories = useMemo(() => getCalorieTrend(history), [history]);

  const muscles = ctx.muscleReadiness ?? [];
  const readiness = useMemo(() => {
    if (muscles.length === 0) return null;
    const avg = (names: string[]) => {
      const vals = names.map((n) => muscles.find((m) => m.name === n)?.value ?? 100);
      return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    };
    return {
      overall: Math.round(muscles.reduce((s, m) => s + m.value, 0) / muscles.length),
      groups: [
        { label: 'Chest', value: avg(['Chest']) },
        { label: 'Back', value: avg(['Back']) },
        { label: 'Legs', value: avg(['Quads', 'Hamstrings', 'Glutes', 'Calves']) },
        { label: 'Core', value: avg(['Core']) },
      ],
    };
  }, [muscles]);

  const hasLoad = load.weeks.some((w) => w.totalVolume > 0);

  return (
    <>
      {!hasPro ? (
        <GroupedSection footer="Free accounts see the last 7 days in every chart.">
          <ProRow text="Unlock your full history" onPress={() => showProGate('history', openPaywall)} />
        </GroupedSection>
      ) : null}

      {/* ─── Fitness profile ─── */}
      <GroupedSection
        title="Fitness profile"
        footer={`Your strength and cardio across six areas, scored against standards for your bodyweight.${hasPro ? " Tap a name for how it's calculated." : ''}`}
      >
        <Block style={styles.radarBlock}>
          <View style={[styles.radarWrap, !hasPro && styles.locked]}>
            <RadarChart data={radar} selected={axis} onSelect={hasPro ? setAxis : undefined} />
          </View>
        </Block>
        {!hasPro ? <ProRow text="See your fitness profile with Pro" onPress={() => showProGate('insights', openPaywall)} /> : null}
        {hasPro && scored < 3 ? <EmptyRow text="Log a few lifts and runs to see your profile take shape." /> : null}
      </GroupedSection>

      {/* ─── Muscle readiness ─── */}
      {readiness ? (
        <GroupedSection
          title="Muscle readiness"
          footer="How recovered each area is from recent volume and difficulty. Green is ready, amber is building, red is still recovering."
        >
          <MeterRow label="Overall" value={readiness.overall / 100} valueText={`${readiness.overall}%`} color={readinessColor(readiness.overall)} />
          {readiness.groups.map((g) => (
            <MeterRow key={g.label} label={g.label} value={g.value / 100} valueText={`${g.value}%`} color={readinessColor(g.value)} />
          ))}
          <ListRow label="All muscles" chevron onPress={() => setReadinessOpen(true)} />
        </GroupedSection>
      ) : null}

      {/* ─── This week ─── */}
      <GroupedSection title="This week" footer="Workouts, time, streak and new PRs since Monday.">
        <StatTiles
          items={[
            { label: 'Workouts', value: String(week.count) },
            { label: 'Time', value: week.minutes > 0 ? fmtDuration(week.minutes) : '0m' },
            { label: 'Streak', value: `${streak}d` },
            { label: 'PRs', value: week.prs > 0 ? `+${week.prs}` : '0' },
          ]}
        />
        {dayBars.some((b) => b.duration > 0) ? (
          <Bars values={dayBars.map((b) => b.duration)} labels={dayBars.map((b) => b.dayLabel.slice(0, 1))} highlight={dayBars.findIndex((b) => b.isToday)} height={48} />
        ) : null}
      </GroupedSection>

      {/* ─── Training load ─── */}
      <GroupedSection
        title="Training load"
        footer="Weekly volume. Rising bars mean more load; a sudden spike can mean overreaching and a flat run can mean time for a lighter week."
      >
        {hasLoad ? (
          <>
            <Bars values={load.weeks.map((w) => w.totalVolume)} labels={load.weeks.map((w) => `${Number(w.weekStart.slice(5, 7))}/${Number(w.weekStart.slice(8, 10))}`)} height={56} />
            <ListRow
              label="Status"
              trailing={
                <Text style={[styles.statusText, { color: colors.text }]}>
                  {load.statusLabel}{load.basedOnLastWeek ? ' · last week' : ''}
                </Text>
              }
            />
          </>
        ) : (
          <EmptyRow text="Complete a few workouts to track your weekly load." />
        )}
        {!hasPro ? <ProRow text="Full trends with Pro" onPress={() => showProGate('training_load', openPaywall)} /> : null}
      </GroupedSection>

      {/* ─── Style insights ─── */}
      <GroupedSection title={`${ctx.workoutStyle} insights`} footer="Numbers tailored to your current training style. They update as you log.">
        {styleInsight.type === 'strength' && styleInsight.topLifts.length > 0 ? (
          styleInsight.topLifts.map((lift) => (
            <ListRow
              key={lift.name}
              label={lift.name}
              trailing={
                <View style={styles.liftRight}>
                  <Text style={[styles.liftValue, { color: accent }]}>{fmtNum(lift.e1rm)} lb</Text>
                  <PlatformIcon name={lift.trend === 'up' ? 'trending-up' : lift.trend === 'down' ? 'trending-down' : 'minus'} size={14} color={lift.trend === 'up' ? '#34c759' : lift.trend === 'down' ? '#ff453a' : colors.textMuted} />
                </View>
              }
            />
          ))
        ) : null}
        {styleInsight.type === 'bodybuilding' && styleInsight.muscleVolume.some((m) => m.sets > 0)
          ? styleInsight.muscleVolume.filter((m) => m.sets > 0 || m.recommended[0] > 0).slice(0, 8).map((m) => (
              <MeterRow
                key={m.muscle}
                label={m.muscle}
                value={Math.min(m.sets / Math.max(m.recommended[1], 1), 1)}
                valueText={`${m.sets}/${m.recommended[0]}-${m.recommended[1]}`}
                color={m.sets < m.recommended[0] ? '#ff453a' : accent}
              />
            ))
          : null}
        {styleInsight.type === 'conditioning' && styleInsight.sessionsThisWeek > 0 ? (
          <StatTiles
            items={[
              { label: 'Sessions', value: String(styleInsight.sessionsThisWeek) },
              { label: 'Avg RPE', value: styleInsight.avgRPE != null ? String(styleInsight.avgRPE) : '–' },
              { label: 'Avg time', value: `${styleInsight.avgDuration}m` },
            ]}
          />
        ) : null}
        {styleInsight.type === 'recovery' && styleInsight.sessionsThisWeek > 0 ? (
          <>
            <StatTiles
              items={[
                { label: 'Sessions', value: String(styleInsight.sessionsThisWeek) },
                { label: 'Coverage', value: `${styleInsight.coveragePercent}%` },
              ]}
            />
            {styleInsight.areasTargeted.length > 0 ? <ListRow label="Areas" value={styleInsight.areasTargeted.join(', ')} /> : null}
          </>
        ) : null}
        {(styleInsight.type === 'strength' && styleInsight.topLifts.length === 0) ||
        (styleInsight.type === 'bodybuilding' && !styleInsight.muscleVolume.some((m) => m.sets > 0)) ||
        ((styleInsight.type === 'conditioning' || styleInsight.type === 'recovery') && styleInsight.sessionsThisWeek === 0) ? (
          <EmptyRow text="Complete a workout to see your real numbers here." />
        ) : null}
        <ListRow label={`${ctx.workoutStyle} tracker`} chevron onPress={() => setTrackerOpen(true)} />
      </GroupedSection>

      {/* ─── Health today ─── */}
      {healthOn ? (
        <GroupedSection
          title={Platform.OS === 'ios' ? 'Apple Health today' : 'Health Connect today'}
          footer="Pulled live from your health data when you open this screen."
        >
          <StatTiles
            items={[
              { label: 'Steps', value: healthState === 'loading' ? '…' : health && health.steps > 0 ? fmtNum(health.steps) : '–' },
              { label: 'Active cal', value: healthState === 'loading' ? '…' : health && health.calories > 0 ? fmtNum(health.calories) : '–' },
              { label: 'Resting HR', value: healthState === 'loading' ? '…' : health?.resting ? String(health.resting) : '–' },
            ]}
          />
        </GroupedSection>
      ) : null}

      {/* ─── Session length + peak window ─── */}
      {duration.dataPoints.length >= 3 ? (
        <GroupedSection title="Session length" footer="Your last sessions. Trending up means you're spending more time per workout.">
          <Spark values={duration.dataPoints} height={48} />
          <ListRow
            label="Average"
            trailing={
              <View style={styles.liftRight}>
                <Text style={[styles.liftValue, { color: colors.text }]}>{duration.avgRecent}m</Text>
                <Trend dir={duration.trend} text="" />
              </View>
            }
          />
          {peak.bestWindow ? <ListRow label="Best time of day" value={peak.bestWindow} /> : null}
        </GroupedSection>
      ) : peak.bestWindow ? (
        <GroupedSection title="Best time of day">
          <ListRow label="Your best sessions" value={peak.bestWindow} />
        </GroupedSection>
      ) : null}

      {/* ─── Split this month ─── */}
      {split.splits.some((s) => s.sets > 0) ? (
        <GroupedSection title="Training split this month" footer="Where your sets went, so you can spot an imbalance early.">
          {split.splits.filter((s) => s.sets > 0).map((s) => (
            <MeterRow key={s.name} label={s.name} value={s.pct / 100} valueText={`${s.pct}%`} color={SPLIT_COLORS[s.name] ?? '#a855f7'} />
          ))}
        </GroupedSection>
      ) : null}

      {/* ─── Calories ─── */}
      {healthOn && calories.weeklyTotals.some((w) => w.calories > 0) ? (
        <GroupedSection title="Weekly calories burned" footer="Estimated from your logged workouts, week by week.">
          <Spark values={calories.weeklyTotals.map((w) => w.calories)} color="#f87116" height={48} />
        </GroupedSection>
      ) : null}

      <AxisDrawer category={axis} data={radar} sex={sex} bodyweight={bodyweight} onClose={() => setAxis(null)} />
      <MuscleReadinessDrawer visible={readinessOpen} onClose={() => setReadinessOpen(false)} />
      <StyleTrackerDrawer visible={trackerOpen} onClose={() => setTrackerOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  radarBlock: { alignItems: 'center', paddingVertical: space[2] },
  radarWrap: { alignSelf: 'stretch' },
  locked: { opacity: 0.3 },
  liftRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liftValue: { ...IOS_TEXT.body, ...FONT.semibold },
  statusText: { ...IOS_TEXT.body, ...FONT.semibold },
});

