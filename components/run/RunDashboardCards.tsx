import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import GlassCard from '@/components/GlassCard';
import RunMap from '@/components/run/RunMap';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { METERS_PER_MILE, METERS_PER_KM, type RunLog, type RunPR, type RunUnits } from '@/types/run';
import { prTypeLabel } from '@/services/runPRService';

const RUN_ORANGE = '#f87116';

const fmtDist = (m: number, u: RunUnits, digits = 1) =>
  `${(m / (u === 'metric' ? METERS_PER_KM : METERS_PER_MILE)).toFixed(digits)} ${u === 'metric' ? 'km' : 'mi'}`;

const fmtTime = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const fmtPace = (secPerMeter: number, u: RunUnits) => {
  const perUnit = secPerMeter * (u === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
  if (!isFinite(perUnit) || perUnit <= 0) return '—:—';
  return `${Math.floor(perUnit / 60)}:${String(Math.round(perUnit % 60)).padStart(2, '0')}`;
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ─── Weekly mileage ring ─────────────────────────────────────────────────

export function WeeklyMileageCard({
  runs,
  units,
  goalMeters,
}: {
  runs: RunLog[];
  units: RunUnits;
  goalMeters: number | null;
}) {
  const { colors } = useZealTheme();

  const { weekMeters, days, goal } = useMemo(() => {
    const now = new Date();
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const perDay = labels.map((label, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = ymd(d);
      const meters = runs.filter((r) => r.date === key).reduce((s, r) => s + r.distanceMeters, 0);
      return { label, meters, isToday: key === ymd(now), isFuture: d > now };
    });
    const total = perDay.reduce((s, d) => s + d.meters, 0);
    const fallbackGoal = units === 'metric' ? 25 * METERS_PER_KM : 15 * METERS_PER_MILE;
    return { weekMeters: total, days: perDay, goal: goalMeters ?? fallbackGoal };
  }, [runs, units, goalMeters]);

  const SIZE = 112;
  const STROKE = 12;
  const r = (SIZE - STROKE) / 2;
  const C = 2 * Math.PI * r;
  const frac = Math.min(1, weekMeters / Math.max(goal, 1));

  return (
    <GlassCard style={styles.card}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>THIS WEEK</Text>
      <View style={styles.ringRow}>
        <View style={{ width: SIZE, height: SIZE }}>
          <Svg width={SIZE} height={SIZE}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={colors.border} strokeWidth={STROKE} fill="none" />
            {frac > 0 && (
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={r}
              stroke={RUN_ORANGE}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${C * frac} ${C}`}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
            )}
          </Svg>
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={[styles.ringValue, { color: colors.text }]}>
              {(weekMeters / (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE)).toFixed(1)}
            </Text>
            <Text style={[styles.ringUnit, { color: colors.textMuted }]}>{units === 'metric' ? 'km' : 'mi'}</Text>
          </View>
        </View>

        <View style={styles.ringSide}>
          <Text style={[styles.goalText, { color: colors.text }]}>
            {Math.round(frac * 100)}% of {fmtDist(goal, units, 0)}
          </Text>
          <Text style={[styles.goalSub, { color: colors.textMuted }]}>
            {goalMeters ? 'Weekly goal' : 'Suggested goal. Set yours in Run Settings.'}
          </Text>
          <View style={styles.dayStrip}>
            {days.map((d, i) => (
              <View key={i} style={styles.dayCol}>
                <View
                  style={[
                    styles.dayDot,
                    { backgroundColor: d.meters > 0 ? RUN_ORANGE : colors.cardSecondary },
                    d.isToday && { borderWidth: 2, borderColor: colors.text },
                  ]}
                />
                <Text style={[styles.dayLabel, { color: d.isToday ? colors.text : colors.textMuted }]}>{d.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </GlassCard>
  );
}

// ─── Last run with map thumbnail ─────────────────────────────────────────

export function LastRunCard({
  run,
  units,
  dateLabel,
  onPress,
}: {
  run: RunLog;
  units: RunUnits;
  dateLabel: string;
  onPress: () => void;
}) {
  const { colors } = useZealTheme();
  const hasRoute = (run.route?.length ?? 0) > 1;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Open last run">
      <GlassCard style={[styles.card, { padding: 0 }]}>
        {hasRoute ? (
          <View pointerEvents="none">
            <RunMap route={run.route} compact fitRoute followRunner={false} style={styles.thumb} />
          </View>
        ) : null}
        <View style={styles.lastBody}>
          <View style={styles.lastHeader}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>LAST RUN · {dateLabel.toUpperCase()}</Text>
            <PlatformIcon name="chevron-right" size={14} color={colors.textMuted} />
          </View>
          <View style={styles.lastStats}>
            <Stat label="Distance" value={fmtDist(run.distanceMeters, units, 2)} big />
            <Stat label="Time" value={fmtTime(run.durationSeconds)} />
            <Stat label="Pace" value={`${fmtPace(run.averagePaceSecondsPerMeter, units)} /${units === 'metric' ? 'km' : 'mi'}`} />
          </View>
        </View>
      </GlassCard>
    </Pressable>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const { colors } = useZealTheme();
  return (
    <View style={{ flex: big ? 1.3 : 1 }}>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[big ? styles.statBig : styles.statValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

// ─── PRs and pace trend ──────────────────────────────────────────────────

export function RunTrendsCard({
  runs,
  prs,
  units,
  onPressPRs,
}: {
  runs: RunLog[];
  prs: RunPR[];
  units: RunUnits;
  onPressPRs?: () => void;
}) {
  const { colors } = useZealTheme();

  const trend = useMemo(() => {
    const recent = runs
      .filter((r) => r.distanceMeters > 400 && r.averagePaceSecondsPerMeter > 0)
      .slice(0, 8)
      .reverse();
    if (recent.length < 3) return null;
    const paces = recent.map((r) => r.averagePaceSecondsPerMeter);
    const half = Math.floor(paces.length / 2);
    const early = paces.slice(0, half).reduce((a, b) => a + b, 0) / half;
    const late = paces.slice(half).reduce((a, b) => a + b, 0) / (paces.length - half);
    const diffSecPerUnit = (late - early) * (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
    return { paces, diffSecPerUnit };
  }, [runs, units]);

  const shown = prs
    .filter((p) => ['fastest_mile', 'fastest_5k', 'fastest_10k', 'longest_distance'].includes(p.type))
    .slice(0, 4);

  if (!trend && shown.length === 0) return null;

  const W = 120;
  const H = 40;
  let points = '';
  if (trend) {
    const min = Math.min(...trend.paces);
    const max = Math.max(...trend.paces);
    points = trend.paces
      .map((p, i) => {
        const x = (i / (trend.paces.length - 1)) * W;
        // faster pace (lower number) plots higher
        const y = max === min ? H / 2 : ((p - min) / (max - min)) * (H - 6) + 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const faster = trend ? trend.diffSecPerUnit < 0 : false;

  return (
    <Pressable onPress={onPressPRs} disabled={!onPressPRs}>
      <GlassCard style={styles.card}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>PRS AND TRENDS</Text>

        {trend ? (
          <View style={styles.trendRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.trendTitle, { color: colors.text }]}>
                {Math.abs(Math.round(trend.diffSecPerUnit)) < 2
                  ? 'Pace is steady'
                  : `${Math.abs(Math.round(trend.diffSecPerUnit))}s/${units === 'metric' ? 'km' : 'mi'} ${faster ? 'faster' : 'slower'}`}
              </Text>
              <Text style={[styles.goalSub, { color: colors.textMuted }]}>Last {trend.paces.length} runs</Text>
            </View>
            <Svg width={W} height={H}>
              <Polyline points={points} fill="none" stroke={faster ? '#22c55e' : RUN_ORANGE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
        ) : null}

        {shown.length > 0 ? (
          <View style={styles.prGrid}>
            {shown.map((p) => (
              <View key={p.type} style={[styles.prCell, { backgroundColor: colors.cardSecondary }]}>
                <Text style={[styles.statLabel, { color: colors.textMuted }]}>{prTypeLabel(p.type)}</Text>
                <Text style={[styles.statValue, { color: colors.text }]}>
                  {p.unit === 'seconds' ? fmtTime(p.value) : fmtDist(p.value, units, 2)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, marginBottom: 16 },
  label: { ...IOS_TEXT.footnote, ...FONT.semibold, letterSpacing: 0.4 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 12 },
  ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontSize: 28, lineHeight: 32, ...FONT.bold },
  ringUnit: { ...IOS_TEXT.footnote, ...FONT.medium },
  ringSide: { flex: 1 },
  goalText: { ...IOS_TEXT.headline },
  goalSub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 2 },
  dayStrip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  dayCol: { alignItems: 'center', gap: 5 },
  dayDot: { width: 16, height: 16, borderRadius: 8 },
  dayLabel: { ...IOS_TEXT.caption1, ...FONT.medium },
  thumb: { height: 150, borderRadius: 0, borderWidth: 0 },
  lastBody: { padding: 18 },
  lastHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lastStats: { flexDirection: 'row', gap: 12, marginTop: 10 },
  statLabel: { ...IOS_TEXT.caption1, ...FONT.regular },
  statBig: { fontSize: 24, lineHeight: 30, ...FONT.bold },
  statValue: { ...IOS_TEXT.body, ...FONT.semibold },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  trendTitle: { ...IOS_TEXT.headline },
  prGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  prCell: { width: '48.5%', borderRadius: 14, borderCurve: 'continuous', padding: 12 },
});
