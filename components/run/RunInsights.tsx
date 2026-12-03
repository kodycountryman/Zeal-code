import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import AwardRow, { toAchievement, type AwardRowItem } from '@/components/insights/AwardRow';
import { Block, EmptyRow, MeterRow, StatTiles } from '@/components/insights/parts';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import {
  getWeeklyTrend,
  getPaceByRunType,
  getPaceHistogram,
  getFastestSplits,
  getTrainingLoad,
  getAggregateStats,
  type WeeklyTrendBucket,
  type LoadStatus,
} from '@/services/runInsightsEngine';
import {
  getRacePredictions,
  describeRaceDistance,
  formatRaceTime,
} from '@/services/runRacePredictor';
import {
  buildZones,
  estimateMaxHR,
  getTimeInZoneAcrossHistory,
} from '@/services/runHRZones';
import { computeAllRunBadges, type RunBadge, type RunBadgeCategory } from '@/services/runBadges';
import AchievementModal, { type Achievement } from '@/components/drawers/AchievementModal';
import MileageTracker from '@/components/run/MileageTracker';
import { SEMANTIC } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

interface Props {
  onOpenRun?: (runId: string) => void;
}

// ─── Helpers ────────────────────────────────────────────────────────────

function metersToUnit(meters: number, units: RunUnits): number {
  return units === 'metric' ? meters / METERS_PER_KM : meters / METERS_PER_MILE;
}

function formatDist(meters: number, units: RunUnits, decimals = 1): string {
  const v = metersToUnit(meters, units);
  return v.toFixed(decimals);
}

function formatPaceUnit(secPerMeter: number, units: RunUnits): string {
  if (!secPerMeter || secPerMeter <= 0) return '—:—';
  const perUnit = units === 'metric' ? paceToSecondsPerKm(secPerMeter) : paceToSecondsPerMile(secPerMeter);
  return formatPace(perUnit);
}

function formatHM(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return '0m';
  const hrs = Math.floor(seconds / 3600);
  const min = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${min}m`;
  return `${min}m`;
}

function ageFromDOB(dob: string): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number);
  if (!y || !m || !d) return null;
  const birth = new Date(y, m - 1, d);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday = now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age--;
  return age > 0 && age < 120 ? age : null;
}

// ─── Pace Trend Line Chart (SVG) ────────────────────────────────────────

const TREND_HEIGHT = 100;
const TREND_PAD = 8;

/** Average pace per week; up is faster. */
function PaceTrendChart({ buckets, units }: { buckets: WeeklyTrendBucket[]; units: RunUnits }) {
  const { colors, accent } = useZealTheme();
  const [width, setWidth] = useState(0);
  const data = useMemo(() => {
    const valid: { idx: number; pace: number }[] = [];
    buckets.forEach((b, i) => {
      if (b.averagePaceSecondsPerMeter !== null && b.averagePaceSecondsPerMeter > 0) {
        valid.push({ idx: i, pace: b.averagePaceSecondsPerMeter });
      }
    });
    if (valid.length < 2) return null;
    const paces = valid.map((v) => v.pace);
    return { valid, slowest: Math.max(...paces) * 1.05, fastest: Math.min(...paces) * 0.95 };
  }, [buckets]);

  if (!data) return <EmptyRow text="Need at least 2 weeks of running to plot pace." />;

  const unit = units === 'metric' ? '/km' : '/mi';
  const points = data.valid.map((v) => ({
    x: TREND_PAD + (v.idx / Math.max(1, buckets.length - 1)) * (width - TREND_PAD * 2),
    y: TREND_PAD + ((v.pace - data.fastest) / (data.slowest - data.fastest)) * (TREND_HEIGHT - TREND_PAD * 2),
  }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x.toFixed(2)} ${TREND_HEIGHT} L ${points[0].x.toFixed(2)} ${TREND_HEIGHT} Z`;

  return (
    <Block>
      <Text style={[text.chartLabel, { color: colors.textSecondary }]}>{formatPaceUnit(data.fastest, units)}{unit}</Text>
      <View style={{ height: TREND_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={TREND_HEIGHT}>
            <Defs>
              <LinearGradient id="paceTrendFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={accent} stopOpacity={0.25} />
                <Stop offset="1" stopColor={accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#paceTrendFill)" />
            <Path d={line} stroke={accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {points.map((p, i) => (
              <Circle key={i} cx={p.x} cy={p.y} r={3} fill={accent} />
            ))}
          </Svg>
        ) : null}
      </View>
      <Text style={[text.chartLabel, { color: colors.textSecondary }]}>{formatPaceUnit(data.slowest, units)}{unit}</Text>
    </Block>
  );
}

// ─── Labels ─────────────────────────────────────────────────────────────

const LOAD_STATUS_COLOR: Record<LoadStatus, string | null> = {
  insufficient_data: null,
  undertraining: SEMANTIC.info,
  optimal: SEMANTIC.success,
  overreaching: SEMANTIC.warning,
  high_risk: SEMANTIC.danger,
};
const LOAD_STATUS_LABEL: Record<LoadStatus, string> = {
  insufficient_data: 'Building data',
  undertraining: 'Light load',
  optimal: 'Optimal',
  overreaching: 'Overreaching',
  high_risk: 'High risk',
};

const BADGE_CATEGORY_LABELS: Record<RunBadgeCategory, string> = {
  distance: 'Distance badges',
  pace: 'Pace badges',
  consistency: 'Consistency badges',
  variety: 'Variety badges',
  special: 'Special badges',
};

const badgeItem = (b: RunBadge): AwardRowItem => ({
  id: b.id,
  icon: b.iconName,
  name: b.label,
  description: b.description,
  current: b.current ?? (b.unlocked ? 1 : 0),
  target: b.target ?? 1,
  earned: b.unlocked,
});

// ─── Main Component ─────────────────────────────────────────────────────

export default function RunInsights({ onOpenRun }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();
  const [badge, setBadge] = useState<Achievement | null>(null);

  const history = run.runHistory;
  const units = run.preferences.units;
  const unit = units === 'metric' ? 'km' : 'mi';
  const age = useMemo(() => ageFromDOB(ctx.dateOfBirth ?? ''), [ctx.dateOfBirth]);

  const weeklyTrend = useMemo(() => getWeeklyTrend(history, 12), [history]);
  const stats = useMemo(() => getAggregateStats(history), [history]);
  const byType = useMemo(() => getPaceByRunType(history), [history]);
  const predictions = useMemo(() => getRacePredictions(history), [history]);
  const load = useMemo(() => getTrainingLoad(history), [history]);
  const histogram = useMemo(() => getPaceHistogram(history), [history]);
  const splits = useMemo(() => getFastestSplits(history, 10), [history]);
  const badges = useMemo(() => computeAllRunBadges(history), [history]);
  const maxHR = useMemo(() => estimateMaxHR(age), [age]);
  const timeInZone = useMemo(() => (maxHR ? getTimeInZoneAcrossHistory(history, maxHR) : []), [history, maxHR]);

  if (history.length === 0) {
    return (
      <View style={styles.rootEmpty}>
        <PlatformIcon name="figure-run" size={36} color={colors.textMuted} />
        <Text style={[text.headline, { color: colors.text }]}>No runs to analyze yet</Text>
        <Text style={[text.footnote, styles.centered, { color: colors.textSecondary }]}>
          Save your first run from the Run tab and your insights will appear here.
        </Text>
      </View>
    );
  }

  // Slower run types fill more of the bar.
  const paces = byType.map((b) => b.averagePaceSecondsPerMeter);
  const paceMin = Math.min(...paces);
  const paceRange = Math.max(Math.max(...paces) - paceMin, 0.0001);
  const histMax = Math.max(1, ...histogram.map((b) => b.count));
  const loadColor = LOAD_STATUS_COLOR[load.status] ?? colors.textSecondary;
  const zones = maxHR ? buildZones(maxHR) : [];
  const hasZoneData = timeInZone.some((z) => z.totalSeconds > 0);
  const badgeGroups = (Object.keys(BADGE_CATEGORY_LABELS) as RunBadgeCategory[])
    .map((key) => ({ key, items: badges.filter((b) => b.category === key) }))
    .filter((g) => g.items.length > 0);

  // Flat grouped sections (same look as the other Insights tabs); the drawer owns the scrolling.
  return (
    <>
      <GroupedSection title="Totals">
        <StatTiles
          items={[
            { label: 'runs', value: String(stats.totalRuns) },
            { label: unit, value: formatDist(stats.totalDistanceMeters, units, 0) },
            { label: 'time', value: formatHM(stats.totalDurationSeconds) },
          ]}
        />
      </GroupedSection>

      <MileageTracker
        runHistory={history}
        units={units}
        weeklyGoalMeters={run.preferences.weeklyMileageGoalMeters}
        onUpdateGoal={(meters) => run.updatePreferences({ weeklyMileageGoalMeters: meters })}
      />

      <GroupedSection title="Pace trend" footer="Average pace per week. Higher is faster.">
        <PaceTrendChart buckets={weeklyTrend} units={units} />
      </GroupedSection>

      <GroupedSection title="Pace by run type" footer="Average pace, with the number of runs.">
        {byType.length === 0 ? <EmptyRow text="No run-type data yet." /> : null}
        {byType.map((b) => (
          <MeterRow
            key={b.runType}
            label={`${b.label} (${b.count})`}
            value={((b.averagePaceSecondsPerMeter - paceMin) / paceRange) * 0.8 + 0.2}
            valueText={formatPaceUnit(b.averagePaceSecondsPerMeter, units)}
          />
        ))}
      </GroupedSection>

      <GroupedSection
        title="Race predictions"
        footer={predictions.length > 0 ? `Estimated finish times, based on: ${predictions[0].sourceDescription}.` : undefined}
      >
        {predictions.length === 0 ? <EmptyRow text="Log a run to see estimated finish times." /> : null}
        {predictions.map((p) => (
          <ListRow
            key={p.distance}
            label={describeRaceDistance(p.distance)}
            subtitle={`${p.confidenceLabel.charAt(0).toUpperCase()}${p.confidenceLabel.slice(1)} confidence`}
            value={formatRaceTime(p.predictedTimeSeconds)}
          />
        ))}
      </GroupedSection>

      <GroupedSection title="Training load" footer="Your last 7 days of running compared with the last 28.">
        <Block>
          <Text style={[text.headline, { color: loadColor }]}>{LOAD_STATUS_LABEL[load.status]}</Text>
          <Text style={[text.subhead, styles.under, { color: colors.textSecondary }]}>{load.message}</Text>
        </Block>
        <StatTiles
          items={[
            { label: `${unit}, 7 days`, value: formatDist(load.acuteMeters, units, 1) },
            { label: `${unit}, 4-wk avg`, value: formatDist(load.chronicMeters / 4, units, 1) },
            ...(load.weekOverWeekChangePct !== null
              ? [{
                  label: 'vs prior week',
                  value: `${load.weekOverWeekChangePct > 0 ? '+' : ''}${load.weekOverWeekChangePct.toFixed(0)}%`,
                  color: load.weekOverWeekIsRisky ? SEMANTIC.danger : undefined,
                }]
              : []),
          ]}
        />
        {load.weekOverWeekIsRisky ? (
          <Block style={styles.warning}>
            <PlatformIcon name="alert-triangle" size={16} color={SEMANTIC.danger} />
            <Text style={[text.footnote, styles.fill, { color: colors.text }]}>
              Mileage jumped more than 10% week over week, which raises injury risk. Hold steady or pull back.
            </Text>
          </Block>
        ) : null}
      </GroupedSection>

      <GroupedSection title="Pace distribution" footer={`Runs by average pace, in 30 second per ${unit} steps.`}>
        {histogram.length === 0 ? <EmptyRow text="Need a few more runs to plot." /> : null}
        {histogram.map((b) => (
          <MeterRow
            key={b.paceLowSecPerMile}
            label={`${Math.floor(b.paceLowSecPerMile / 60)}:${String(b.paceLowSecPerMile % 60).padStart(2, '0')}`}
            value={b.count / histMax}
            valueText={String(b.count)}
          />
        ))}
      </GroupedSection>

      <GroupedSection title="Fastest splits" footer="Your top 10 single mile or kilometer splits.">
        {splits.length === 0 ? <EmptyRow text="No splits recorded yet." /> : null}
        {splits.map((s, i) => (
          <ListRow
            key={`${s.runId}-${s.splitIndex}`}
            label={`${i + 1}.  ${formatPaceUnit(s.paceSecondsPerMeter, s.unit)} /${s.unit === 'metric' ? 'km' : 'mi'}`}
            value={new Date(s.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            chevron
            onPress={() => onOpenRun?.(s.runId)}
          />
        ))}
      </GroupedSection>

      <GroupedSection
        title="Heart rate zones"
        footer={
          !maxHR ? undefined
            : hasZoneData ? `Max heart rate estimate: ${maxHR} bpm.`
              : `Max heart rate estimate: ${maxHR} bpm. Time in each zone appears once your runs include heart rate.`
        }
      >
        {!maxHR ? <EmptyRow text="Add your date of birth in your profile to see training zones." /> : null}
        {zones.map((z, i) => (
          <ListRow
            key={z.zone}
            icon="heart-pulse"
            iconColor={z.color}
            label={`Z${z.zone}  ${z.name}`}
            subtitle={`${z.bpmLow}–${z.bpmHigh} bpm`}
            value={hasZoneData ? `${formatHM(timeInZone[i].totalSeconds)} · ${timeInZone[i].pctOfTotal.toFixed(0)}%` : undefined}
          />
        ))}
      </GroupedSection>

      <GroupedSection title="Run badges">
        <Block style={styles.summary}>
          <Text style={[text.bigNumber, { color: accent }]}>
            {badges.filter((b) => b.unlocked).length} of {badges.length}
          </Text>
          <Text style={[text.subhead, FONT.medium, { color: colors.textSecondary }]}>badges earned</Text>
        </Block>
      </GroupedSection>
      {badgeGroups.map((g) => (
        <GroupedSection key={g.key} title={BADGE_CATEGORY_LABELS[g.key]}>
          {g.items.map((b) => (
            <AwardRow key={b.id} item={badgeItem(b)} onPress={() => setBadge(toAchievement(badgeItem(b)))} />
          ))}
        </GroupedSection>
      ))}

      <AchievementModal visible={!!badge} achievement={badge} onClose={() => setBadge(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  rootEmpty: { alignItems: 'center', gap: space[3], paddingVertical: space[6] * 2, paddingHorizontal: drawerNative.rowPaddingH },
  centered: { textAlign: 'center' },
  under: { marginTop: space[1] },
  fill: { flex: 1 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  summary: { alignItems: 'center' },
});
