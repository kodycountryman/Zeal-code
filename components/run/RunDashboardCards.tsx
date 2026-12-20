import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Card } from '@/components/ui';
import { GlassView } from '@/modules/zeal-glass-view/src';
import RunMap from '@/components/run/RunMap';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, IOS_TEXT, TYPE_SIZE } from '@/theme/type';
import { METERS_PER_MILE, METERS_PER_KM, type RunLog, type RunPR, type RunUnits } from '@/types/run';
import { BRAND_ORANGE, withAlpha } from '@/theme/color';
import { radiusStep, radius } from '@/theme/shape';
import { space } from '@/theme';

const RUN_ORANGE = BRAND_ORANGE;

const fmtDist = (m: number, u: RunUnits, digits = 1) =>
  `${(m / (u === 'metric' ? METERS_PER_KM : METERS_PER_MILE)).toFixed(digits)} ${u === 'metric' ? 'km' : 'mi'}`;

const fmtTime = (sec: number) => {
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const fmtPace = (secPerMeter: number, u: RunUnits) => {
  const perUnit = secPerMeter * (u === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
  if (!isFinite(perUnit) || perUnit <= 0) return '—:—';
  const total = Math.round(perUnit);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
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
    <Card padded={false} style={styles.card}>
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
    </Card>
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
      <Card padded={false} style={[styles.card, { padding: 0 }]}>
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
      </Card>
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

// ─── Weekly trend and PRs ──────────────────────────────────────────────────

export function RunWeekTrend({
  runs,
  units,
  onPress,
}: {
  runs: RunLog[];
  units: RunUnits;
  onPress?: () => void;
}) {
  const { colors } = useZealTheme();

  // Weekly distance for the last 8 weeks (weeks start Monday); the last bar is this week.
  const weeks = useMemo(() => {
    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const unitM = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;
    const out: number[] = [];
    for (let w = 7; w >= 0; w--) {
      const start = new Date(monday);
      start.setDate(monday.getDate() - w * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      const s = ymd(start);
      const e = ymd(end);
      out.push(runs.filter((r) => r.date >= s && r.date < e).reduce((sum, r) => sum + r.distanceMeters, 0) / unitM);
    }
    return out;
  }, [runs, units]);

  const unitLabel = units === 'metric' ? 'km' : 'mi';
  const thisWeek = weeks[weeks.length - 1];
  const lastWeek = weeks[weeks.length - 2];
  const delta = thisWeek - lastWeek;
  const peak = Math.max(...weeks, 0.1);
  const hasAny = weeks.some((w) => w > 0);

  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.trend}>
        <View style={styles.trendHead}>
          <Text style={[styles.trendTitle, { color: colors.text }]} numberOfLines={1}>
            {hasAny ? 'Last 8 weeks' : 'No runs yet'}
          </Text>
          <Text style={[styles.goalSub, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
            {hasAny
              ? (Math.abs(delta) < 0.05 ? 'Same as last week' : `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)} ${unitLabel} vs last wk`)
              : ''}
          </Text>
        </View>
        <View style={styles.barsRow}>
          {weeks.map((w, i) => {
            const isNow = i === weeks.length - 1;
            return (
              <View key={i} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View
                    style={{
                      height: Math.max(w > 0 ? 4 : 3, (w / peak) * 26),
                      borderRadius: radius.bar,
                      backgroundColor: w > 0 ? (isNow ? RUN_ORANGE : withAlpha(BRAND_ORANGE, 0.45)) : colors.glass.controlStrong,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
    </Pressable>
  );
}

/** Three small record tiles side by side; each opens the run that holds the record. */
export function RunPRCards({ prs, units, onPress }: { prs: RunPR[]; units: RunUnits; onPress?: (runId: string) => void }) {
  const { colors, isDark } = useZealTheme();
  const cells: { type: string; label: string }[] = [
    { type: 'fastest_mile', label: 'Fastest mile' },
    { type: 'fastest_5k', label: 'Fastest 5K' },
    { type: 'longest_distance', label: 'Longest run' },
  ];

  return (
    <View style={styles.prRow}>
      {cells.map((c) => {
        const pr = prs.find((p) => p.type === c.type);
        return (
          <GlassView key={c.type} intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={styles.prGlass}>
          <Pressable
            onPress={pr ? () => onPress?.(pr.runId) : undefined}
            disabled={!pr || !onPress}
            accessibilityRole="button"
            testID={`run-record-${c.type}`}
            style={({ pressed }) => [styles.prTile, pressed && styles.prPressed]}
          >
            <Text style={[styles.statLabel, { color: colors.textMuted, textAlign: 'center' }]} numberOfLines={1}>{c.label}</Text>
            <Text style={[styles.prValue, { color: colors.text, textAlign: 'center' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {pr ? (pr.unit === 'seconds' ? fmtTime(pr.value) : fmtDist(pr.value, units, 2)) : '—'}
            </Text>
          </Pressable>
          </GlassView>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, marginBottom: 16 },
  label: { ...IOS_TEXT.footnote, ...FONT.semibold, letterSpacing: 0.4 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 12 },
  ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontSize: TYPE_SIZE.stat, lineHeight: 32, ...FONT.bold },
  ringUnit: { ...IOS_TEXT.footnote, ...FONT.medium },
  ringSide: { flex: 1 },
  goalText: { ...IOS_TEXT.headline },
  goalSub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 2 },
  dayStrip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  dayCol: { alignItems: 'center', gap: 5 },
  dayDot: { width: 16, height: 16, borderRadius: radius.meta },
  dayLabel: { ...IOS_TEXT.caption1, ...FONT.medium },
  thumb: { height: 150, borderRadius: radiusStep.r0, borderWidth: 0 },
  lastBody: { padding: 18 },
  lastHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lastStats: { flexDirection: 'row', gap: 12, marginTop: 10 },
  statLabel: { ...IOS_TEXT.caption1, ...FONT.regular },
  statBig: { fontSize: TYPE_SIZE.title1, lineHeight: 30, ...FONT.bold },
  statValue: { ...IOS_TEXT.body, ...FONT.semibold },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  trendTitle: { ...IOS_TEXT.headline },
  prGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  prCell: { width: '48.5%', borderRadius: radiusStep.r14, borderCurve: 'continuous', padding: 12 },
  trend: { paddingVertical: 12, paddingHorizontal: 16 },
  trendHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 8, height: 26 },
  barCol: { flex: 1 },
  barTrack: { height: 26, justifyContent: 'flex-end' },
  barAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisText: { ...IOS_TEXT.caption1, ...FONT.regular },
  prRow: { flexDirection: 'row', gap: space[2] },
  prGlass: { flex: 1, borderRadius: radiusStep.r25, borderCurve: 'continuous', overflow: 'hidden' },
  prTile: { paddingVertical: space[3], paddingHorizontal: space[2], gap: 4, alignItems: 'center' },
  prPressed: { opacity: 0.7 },
  prValue: { fontSize: TYPE_SIZE.title3, lineHeight: 24, ...FONT.bold },
});
