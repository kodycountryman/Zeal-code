import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, PanResponder } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle, Rect, Line } from 'react-native-svg';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { Block, EmptyRow, Meter, StatTiles } from '@/components/insights/parts';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { themedSignal } from '@/theme/packs';
import { useRun } from '@/context/RunContext';
import { RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import {
  getWeeklyTrend,
  getPaceByRunType,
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
import { computeAllPRs, prTypeLabel } from '@/services/runPRService';
import { paceRuns } from '@/services/runWalk';
import MileageTracker from '@/components/run/MileageTracker';
import { SEMANTIC } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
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

const TREND_HEIGHT = 72;
const TREND_PAD = 8;

/** Average pace per week; up is faster. */
function PaceTrendChart({ buckets, units, onScrub }: { buckets: WeeklyTrendBucket[]; units: RunUnits; onScrub?: (bucketIndex: number | null) => void }) {
  const { colors, accent } = useZealTheme();
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const live = useRef({ width: 0, count: 0, valid: [] as number[], onScrub });
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => scrubTo(e.nativeEvent.locationX),
      onPanResponderMove: (e) => scrubTo(e.nativeEvent.locationX),
      onPanResponderRelease: () => clearSoon(),
      onPanResponderTerminate: () => clearSoon(),
    }),
  ).current;
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Keep the readout up for a moment after the finger lifts so it can be read.
  function clearSoon() {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => { setSel(null); live.current.onScrub?.(null); }, 2500);
  }
  function scrubTo(x: number) {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    const { width: w, valid, onScrub: cb } = live.current;
    if (w <= 12 || valid.length === 0) return;
    const i = Math.max(0, Math.min(valid.length - 1, Math.round(((x - 6) / (w - 12)) * (valid.length - 1))));
    setSel(i);
    cb?.(valid[i]);
  }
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
  live.current = { width, count: buckets.length, valid: data.valid.map((v) => v.idx), onScrub };
  const points = data.valid.map((v, i) => ({
    x: 6 + (i / Math.max(1, data.valid.length - 1)) * (width - 12),
    y: TREND_PAD + ((v.pace - data.fastest) / (data.slowest - data.fastest)) * (TREND_HEIGHT - TREND_PAD * 2),
  }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x.toFixed(2)} ${TREND_HEIGHT} L ${points[0].x.toFixed(2)} ${TREND_HEIGHT} Z`;

  return (
    <View style={styles.trendWrap}>
      <Text style={[text.chartLabel, styles.trendLabel, { color: colors.textSecondary }]}>{formatPaceUnit(data.fastest, units)}{unit}</Text>
      <View style={{ height: TREND_HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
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
            {sel !== null && points[sel] ? (
              <Line x1={points[sel].x} y1={0} x2={points[sel].x} y2={TREND_HEIGHT} stroke={colors.textMuted} strokeWidth={1} />
            ) : null}
            {points.map((p, i) => (
              <Circle key={i} cx={p.x} cy={p.y} r={sel === i ? 6 : 3} fill={accent} />
            ))}
          </Svg>
        ) : null}
      </View>
      <Text style={[text.chartLabel, styles.trendLabel, { color: colors.textSecondary }]}>{formatPaceUnit(data.slowest, units)}{unit}</Text>
    </View>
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

// ─── Load gauge ─────────────────────────────────────────────────────────

const GAUGE_HEIGHT = 10;
const GAUGE_STOPS: [number, string][] = [[0, SEMANTIC.info], [0.4, SEMANTIC.success], [0.7, SEMANTIC.warning], [1, SEMANTIC.danger]];

/** A gradient track from Easing to Overreaching, with a marker where the 7 day / 28 day ratio sits (0 to 2). */
function LoadGauge({ ratio }: { ratio: number }) {
  const { colors } = useZealTheme();
  const [width, setWidth] = useState(0);
  const at = Math.max(0, Math.min(1, ratio / 2)) * width;
  return (
    <Block>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.gauge}>
        {width > 0 ? (
          <Svg width={width} height={GAUGE_HEIGHT}>
            <Defs>
              <LinearGradient id="loadGauge" x1="0" y1="0" x2="1" y2="0">
                {GAUGE_STOPS.map(([o, c]) => <Stop key={o} offset={o} stopColor={themedSignal(colors, c)} />)}
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={width} height={GAUGE_HEIGHT} rx={GAUGE_HEIGHT / 2} fill="url(#loadGauge)" />
          </Svg>
        ) : null}
        {width > 0 ? <View style={[styles.gaugeMarker, { left: Math.max(0, at - 2), backgroundColor: colors.text }]} /> : null}
      </View>
      <View style={styles.gaugeLabels}>
        {['Easing', 'Optimal', 'Overreaching'].map((l) => (
          <Text key={l} style={[text.chartLabel, { color: colors.textSecondary }]}>{l}</Text>
        ))}
      </View>
    </Block>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────

export default function RunInsights({ onOpenRun }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();

  const history = run.runHistory;
  const units = run.preferences.units;
  const unit = units === 'metric' ? 'km' : 'mi';
  const age = useMemo(() => ageFromDOB(ctx.dateOfBirth ?? ''), [ctx.dateOfBirth]);

  const weeklyTrend = useMemo(() => getWeeklyTrend(history, 12), [history]);
  const stats = useMemo(() => getAggregateStats(history), [history]);
  const byType = useMemo(() => getPaceByRunType(history), [history]);
  const predictions = useMemo(() => getRacePredictions(history), [history]);
  const load = useMemo(() => getTrainingLoad(history), [history]);
  const splits = useMemo(() => getFastestSplits(history, 5), [history]);
  const [scrub, setScrub] = useState<number | null>(null);
  const scrubBucket = scrub !== null ? weeklyTrend[scrub] : null;
  const paceNow = useMemo(() => {
    const valid = weeklyTrend.filter((b) => b.averagePaceSecondsPerMeter !== null && b.averagePaceSecondsPerMeter > 0);
    if (valid.length === 0) return null;
    const perUnit = (v: number) => (units === 'metric' ? paceToSecondsPerKm(v) : paceToSecondsPerMile(v));
    const last = valid[valid.length - 1].averagePaceSecondsPerMeter as number;
    const prev = valid.length > 1 ? (valid[valid.length - 2].averagePaceSecondsPerMeter as number) : null;
    return { pace: last, delta: prev !== null ? perUnit(last) - perUnit(prev) : null };
  }, [weeklyTrend, units]);
  const prs = useMemo(() => computeAllPRs(history), [history]);
  const shownPRs = useMemo(() => prs.filter((p) => p.type !== 'highest_elevation_gain').slice(0, 5), [prs]);
  const month = useMemo(() => {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const key = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    const recent = history.filter((r) => r.date >= key);
    const runs = paceRuns(recent);
    const meters = recent.reduce((t, r) => t + r.distanceMeters, 0);
    const seconds = recent.reduce((t, r) => t + r.durationSeconds, 0);
    const paced = runs.reduce((t, r) => t + r.distanceMeters, 0);
    const pacedSec = runs.reduce((t, r) => t + r.durationSeconds, 0);
    return {
      count: recent.length,
      meters,
      seconds,
      pace: paced > 0 ? pacedSec / paced : null,
      avgMeters: recent.length > 0 ? meters / recent.length : 0,
      prs: prs.filter((p) => p.date >= key).length,
    };
  }, [history, prs]);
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
  const loadColor = themedSignal(colors, LOAD_STATUS_COLOR[load.status] ?? colors.textSecondary);
  const zones = maxHR ? buildZones(maxHR) : [];
  const hasZoneData = timeInZone.some((z) => z.totalSeconds > 0);

  // Flat grouped sections (same look as the other Insights tabs); the drawer owns the scrolling.
  return (
    <>
      <View style={styles.hero}>
        <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>LAST 30 DAYS</Text>
        <View style={styles.heroRow}>
          <Text style={[styles.heroNumber, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{formatDist(month.meters, units, 1)}</Text>
          <Text style={[styles.heroUnit, { color: colors.textSecondary }]}>{unit}</Text>
        </View>
        <Text style={[styles.heroNote, { color: colors.textSecondary }]}>
          {month.count} {month.count === 1 ? 'activity' : 'activities'} · {formatHM(month.seconds)}
        </Text>
      </View>
      <GroupedSection>
        <StatTiles
          items={[
            { label: `avg pace /${unit}`, value: month.pace ? formatPaceUnit(month.pace, units) : '—:—' },
            { label: `avg ${unit}`, value: formatDist(month.avgMeters, units, 1) },
            { label: 'PRs', value: String(month.prs), color: month.prs > 0 ? accent : undefined },
          ]}
        />
      </GroupedSection>

      <MileageTracker
        runHistory={history}
        units={units}
        weeklyGoalMeters={run.preferences.weeklyMileageGoalMeters}
        onUpdateGoal={(meters) => run.updatePreferences({ weeklyMileageGoalMeters: meters })}
      />

      <GroupedSection title="Pace trend" hint="Your average pace for each week. Drag a finger across the chart to see any week. Higher on the chart is faster.">
        {paceNow ? (
          <Block style={styles.paceHead}>
            <Text style={[text.statNumber, { color: colors.text }]}>
              {formatPaceUnit(scrubBucket?.averagePaceSecondsPerMeter ?? paceNow.pace, units)}{' '}
              <Text style={[text.footnote, FONT.regular, { color: colors.textSecondary }]}>avg /{unit}</Text>
            </Text>
            {scrubBucket ? (
              <Text style={[text.subhead, FONT.semibold, { color: colors.textSecondary }]}>
                Week of {scrubBucket.label} · {formatDist(scrubBucket.totalMeters, units, 1)} {unit}
              </Text>
            ) : paceNow.delta !== null ? (
              <Text style={[text.subhead, FONT.semibold, { color: paceNow.delta <= 0 ? colors.status.success : colors.status.danger }]}>
                {paceNow.delta <= 0 ? '−' : '+'}{formatPace(Math.abs(paceNow.delta))}
              </Text>
            ) : null}
          </Block>
        ) : null}
        <PaceTrendChart buckets={weeklyTrend} units={units} onScrub={setScrub} />
      </GroupedSection>

      <GroupedSection
        title="Race predictions"
        hint="Estimated finish times for each distance, worked out from your recent runs. Confidence is higher when you have run near that distance lately.">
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

      {shownPRs.length > 0 ? (
        <GroupedSection title="Personal records">
          {shownPRs.map((p) => (
            <ListRow
              key={p.type}
              label={prTypeLabel(p.type)}
              subtitle={new Date(p.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              badge={Date.now() - new Date(p.date + 'T00:00:00').getTime() < 14 * 86_400_000 ? 'NEW' : undefined}
              value={p.unit === 'meters' ? `${formatDist(p.value, units, 2)} ${unit}` : formatHM(p.value) === '0m' ? '0m' : p.type.startsWith('fastest') ? formatRaceTime(p.value) : formatHM(p.value)}
              onPress={() => onOpenRun?.(p.runId)}
            />
          ))}
        </GroupedSection>
      ) : null}

      <GroupedSection title="Training load" hint="Compares your last 7 days of running to your last 28. Around 1.0 is steady. Well above 1.3 means a sudden jump that raises injury risk; well below means you are easing off.">
        <Block>
          <Text style={[text.statNumber, { color: loadColor }]}>
            {load.status === 'insufficient_data' ? LOAD_STATUS_LABEL[load.status] : load.ratio.toFixed(1)}{' '}
            <Text style={[text.footnote, FONT.regular, { color: colors.textSecondary }]}>
              {load.status === 'insufficient_data' ? '' : `7 day vs 28 day · ${LOAD_STATUS_LABEL[load.status]}`}
            </Text>
          </Text>
        </Block>
        {load.status !== 'insufficient_data' ? <LoadGauge ratio={load.ratio} /> : null}
        {load.weekOverWeekIsRisky ? (
          <Block style={styles.warning}>
            <PlatformIcon name="alert-triangle" size={16} color={colors.status.danger} />
            <Text style={[text.footnote, styles.fill, { color: colors.text }]}>
              Mileage jumped more than 10% week over week, which raises injury risk. Hold steady or pull back.
            </Text>
          </Block>
        ) : null}
      </GroupedSection>

      <GroupedSection title="Pace by run type">
        {byType.length === 0 ? <EmptyRow text="No run-type data yet." /> : null}
        {byType.map((b) => (
          <ListRow key={b.runType} label={b.label} subtitle={`${b.count} ${b.count === 1 ? 'run' : 'runs'}`} value={formatPaceUnit(b.averagePaceSecondsPerMeter, units)} />
        ))}
      </GroupedSection>

      <GroupedSection
        title="Heart rate zones"
        hint="Zones are ranges of your maximum heart rate. Z2 builds endurance and should feel easy; Z4 and Z5 are hard efforts you can only hold briefly."
        footer={
          !maxHR ? undefined
            : hasZoneData ? `Max heart rate estimate: ${maxHR} bpm.`
              : `Max heart rate estimate: ${maxHR} bpm. Time in each zone appears once your runs include heart rate.`
        }
      >
        {!maxHR ? <EmptyRow text="Add your date of birth in your profile to see training zones." /> : null}
        {zones.map((z, i) => hasZoneData ? (
          <Block key={z.zone} style={styles.zone}>
            <View style={styles.zoneHead}>
              <Text style={[text.body, { color: colors.text }]}>
                <Text style={[FONT.bold, { color: z.color }]}>Z{z.zone}</Text>  {z.name}
              </Text>
              <Text style={[text.body, { color: colors.textSecondary }]}>{formatHM(timeInZone[i].totalSeconds)}</Text>
            </View>
            <Meter value={timeInZone[i].pctOfTotal / 100} color={z.color} height={8} />
          </Block>
        ) : (
          <ListRow key={z.zone} icon="heart-pulse" iconColor={z.color} label={`Z${z.zone}  ${z.name}`} subtitle={`${z.bpmLow}–${z.bpmHigh} bpm`} />
        ))}
      </GroupedSection>

      <GroupedSection title="Fastest splits">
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

    </>
  );
}

const styles = StyleSheet.create({
  rootEmpty: { alignItems: 'center', gap: space[3], paddingVertical: space[6] * 2, paddingHorizontal: drawerNative.rowPaddingH },
  centered: { textAlign: 'center' },
  under: { marginTop: space[1] },
  fill: { flex: 1 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  hero: { paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[3] },
  eyebrow: { ...text.chartLabel, ...FONT.semibold, letterSpacing: 0.6 },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], marginTop: 4 },
  heroNumber: { ...text.historyTotal, flexShrink: 1 },
  heroUnit: { ...text.headline, ...FONT.semibold },
  heroNote: { ...text.subhead, marginTop: 4 },
  paceHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 0 },
  gauge: { height: GAUGE_HEIGHT, justifyContent: 'center' },
  gaugeMarker: { position: 'absolute', top: -4, width: 4, height: GAUGE_HEIGHT + 8, borderRadius: radius.bar },
  zone: { gap: space[2], paddingVertical: space[3] },
  zoneHead: { flexDirection: 'row', justifyContent: 'space-between' },
  trendWrap: { paddingVertical: space[3] },
  trendLabel: { paddingHorizontal: drawerNative.rowPaddingH },
  gaugeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[2] },
});
