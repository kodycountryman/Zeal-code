import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import MuscleReadinessDrawer from '@/components/drawers/MuscleReadinessDrawer';
import StyleTrackerDrawer from '@/components/drawers/StyleTrackerDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Block, Bars, EmptyRow, MeterRow, ProRow, Spark, StatTiles, fmtDuration, fmtNum } from '@/components/insights/parts';
import MuscleMap from '@/components/exercise/MuscleMap';
import { useTourTarget } from '@/context/AppTourContext';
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
  getCalorieTrend,
} from '@/services/insightsEngine';
import { FONT, IOS_TEXT, text } from '@/theme/type';
import { radius, space } from '@/theme/shape';
import { BRAND_ORANGE, MUSCLE_MAP, readinessColor } from '@/theme/color';

function mondayStart(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** A small List / Map switch for a section header. */
function ViewToggle({ value, onChange }: { value: 'list' | 'map'; onChange: (v: 'list' | 'map') => void }) {
  const { colors } = useZealTheme();
  return (
    <View style={[styles.toggle, { backgroundColor: colors.cardSecondary }]} accessibilityRole="tablist">
      {(['list', 'map'] as const).map((v) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={6}
            style={[styles.toggleItem, on && { backgroundColor: colors.card }]}
          >
            <Text style={[styles.toggleText, { color: on ? colors.text : colors.textSecondary }]}>{v === 'list' ? 'List' : 'Map'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function OverviewTab() {
  const { colors, accent, isDark } = useZealTheme();
  const { ctx, hasPro, openPaywall, history, prHistory, runHistory } = useInsightsSource();
  const [axis, setAxis] = useState<RadarCategory | null>(null);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [readinessView, setReadinessView] = useState<'list' | 'map'>('list');
  const [trackerOpen, setTrackerOpen] = useState(false);
  const profileRef = useTourTarget('insights-profile');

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

  // Each worked area on the figure, tinted by how recovered it is.
  const mapColors = useMemo(() => {
    const out: Record<string, string> = {};
    const paint = (names: string[], keys: string[]) => {
      const vals = names.map((n) => muscles.find((m) => m.name === n)?.value).filter((v): v is number => v != null);
      if (vals.length === 0) return;
      const color = readinessColor(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length));
      keys.forEach((k) => { out[k] = color; });
    };
    paint(['Chest'], ['chest']);
    paint(['Back'], ['upper_back', 'lower_back', 'traps']);
    paint(['Shoulders'], ['shoulders']);
    paint(['Biceps'], ['biceps']);
    paint(['Triceps'], ['triceps']);
    paint(['Core'], ['abs', 'obliques']);
    paint(['Quads'], ['quads']);
    paint(['Hamstrings'], ['hamstrings']);
    paint(['Glutes'], ['glutes']);
    paint(['Calves'], ['calves']);
    return out;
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
      <View ref={profileRef} collapsable={false}>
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
      </View>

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

      {/* ─── Muscle readiness ─── */}
      {readiness ? (
        <GroupedSection
          title="Muscle readiness"
          accessory={<ViewToggle value={readinessView} onChange={setReadinessView} />}
          footer="How recovered each area is from recent volume and difficulty. Green is ready, amber is building, red is still recovering."
        >
          {readinessView === 'map' ? (
            <Block style={styles.mapBlock}>
              <MuscleMap colors={mapColors} accent={accent} base={MUSCLE_MAP[isDark ? 'dark' : 'light'].silhouette} idle={MUSCLE_MAP[isDark ? 'dark' : 'light'].idle} labelColor={colors.textMuted} figureWidth={132} />
            </Block>
          ) : (
            <>
              <MeterRow label="Overall" value={readiness.overall / 100} valueText={`${readiness.overall}%`} color={readinessColor(readiness.overall)} />
              {readiness.groups.map((g) => (
                <MeterRow key={g.label} label={g.label} value={g.value / 100} valueText={`${g.value}%`} color={readinessColor(g.value)} />
              ))}
            </>
          )}
          <ListRow label="All muscles" chevron onPress={() => setReadinessOpen(true)} />
        </GroupedSection>
      ) : null}

      {/* ─── Training load ─── */}
      <GroupedSection
        title="Training load"
        hint="Total weight you lifted each week. Rising bars mean more load. A sudden spike can mean overreaching; a flat run can mean time for a lighter week."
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
                  <PlatformIcon name={lift.trend === 'up' ? 'trending-up' : lift.trend === 'down' ? 'trending-down' : 'minus'} size={14} color={lift.trend === 'up' ? colors.status.success : lift.trend === 'down' ? colors.status.danger : colors.textMuted} />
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
                color={m.sets < m.recommended[0] ? colors.status.danger : accent}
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

      {/* ─── Calories ─── */}
      {healthOn && calories.weeklyTotals.some((w) => w.calories > 0) ? (
        <GroupedSection title="Weekly calories burned" footer="Estimated from your logged workouts, week by week.">
          <Spark values={calories.weeklyTotals.map((w) => w.calories)} color={BRAND_ORANGE} height={48} />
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
  mapBlock: { alignItems: 'center', paddingVertical: space[3] },
  toggle: { flexDirection: 'row', borderRadius: radius.meta, padding: 2 },
  toggleItem: { paddingHorizontal: space[3], paddingVertical: 4, borderRadius: radius.meta },
  toggleText: { ...text.chartLabel, ...FONT.semibold },
  liftRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liftValue: { ...IOS_TEXT.body, ...FONT.semibold },
  statusText: { ...IOS_TEXT.body, ...FONT.semibold },
});

