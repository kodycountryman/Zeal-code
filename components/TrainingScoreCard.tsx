import React, { memo, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Polyline, Text as SvgText } from 'react-native-svg';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useStreak } from '@/hooks/useStreak';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import GlassCard from '@/components/GlassCard';
import MetricSlot from '@/components/MetricSlot';
import MetricPickerSheet from '@/components/MetricPickerSheet';
import MetricDetailSheet from '@/components/MetricDetailSheet';
import { SWIFT_SPRING } from '@/constants/animation';
import { useMetricSlots } from '@/hooks/useMetricSlots';
import {
  resolveMetricValue,
  getMetricDef,
  type MetricSlotKey,
  type MetricSlotInput,
} from '@/constants/metricSlots';
import { FONT } from '@/constants/typography';

interface LastWorkout {
  split: string;
  duration: number;
}

export interface TrendOption {
  key: string;
  label: string;
  /** Five weekly totals, oldest first. */
  values: number[];
  format: (n: number) => string;
}

interface Props {
  score: number;
  tier: string;
  readiness: number;
  targetDone?: number;
  targetTotal?: number;
  calories?: number | null;
  steps?: number | null;
  heartRate?: number | null;
  weeklyHoursMin?: number;
  lastWorkout?: LastWorkout | null;
  onPress: () => void;
  /** Opens the "what moves it" breakdown from the small info button by the title. */
  onInfoPress?: () => void;
  /** Weekly series the graph can show; tap its title to switch. */
  trendOptions?: TrendOption[];
  variant?: 'solid' | 'glass';
}


function TrainingScoreCard({
  score,
  tier,
  readiness,
  targetDone = 0,
  targetTotal = 12,
  calories = null,
  steps = null,
  heartRate = null,
  weeklyHoursMin = 0,
  lastWorkout = null,
  onPress,
  onInfoPress,
  trendOptions,
  variant = 'solid',
}: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const progressPercent = Math.min((score / 1000) * 100, 100);
  const [trendW, setTrendW] = useState(0);
  const [trendKey, setTrendKey] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem('@zeal_trend_metric_v1').then((v) => { if (v) setTrendKey(v); }).catch(() => {});
  }, []);
  const activeTrend = trendOptions && trendOptions.length > 0
    ? (trendOptions.find((o) => o.key === trendKey) ?? trendOptions[0])
    : null;
  const trend = activeTrend?.values;
  const cycleTrend = useCallback(() => {
    if (!trendOptions || trendOptions.length < 2 || !activeTrend) return;
    const next = trendOptions[(trendOptions.findIndex((o) => o.key === activeTrend.key) + 1) % trendOptions.length];
    setTrendKey(next.key);
    AsyncStorage.setItem('@zeal_trend_metric_v1', next.key).catch(() => {});
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [trendOptions, activeTrend]);

  const ctx = useAppContext();
  const streak = useStreak();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const { slots, updateSlot } = useMetricSlots();
  const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(null);
  const [detailSlotIndex, setDetailSlotIndex] = useState<number | null>(null);

  const [displayScore, setDisplayScore] = useState<number>(score);
  const prevScoreRef = useRef<number>(score);
  const animRef = useRef<number | null>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const prev = prevScoreRef.current;
    prevScoreRef.current = score;
    if (prev === score) return;

    const diff = score - prev;
    const steps = Math.min(Math.abs(diff), 30);
    const stepDuration = Math.max(20, Math.floor(600 / steps));
    let step = 0;

    if (animRef.current) cancelAnimationFrame(animRef.current);

    const tick = () => {
      step++;
      const progress = step / steps;
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayScore(Math.round(prev + diff * eased));
      if (step < steps) {
        setTimeout(() => { animRef.current = requestAnimationFrame(tick); }, stepDuration);
      } else {
        setDisplayScore(score);
        Animated.sequence([
          Animated.spring(scaleAnim, { toValue: 1.08, ...SWIFT_SPRING }),
          Animated.spring(scaleAnim, { toValue: 1, ...SWIFT_SPRING }),
        ]).start();
      }
    };
    animRef.current = requestAnimationFrame(tick);

    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [score, scaleAnim]);

  const cardShadow = !isDark ? {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  } : {};

  const cardBorder = colors.glass.borderSubtle;
  const dividerColor = colors.glass.divider;
  const verticalDivider = colors.glass.verticalDivider;
  const mutedColor = isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.25)';

  const targetCapped = Math.min(targetDone, targetTotal);

  // Build the data bag for the value resolver
  const slotInput = useMemo<MetricSlotInput>(() => {
    const history = tracking.workoutHistory;

    // Longest ever consecutive-day streak
    const allDays = [...new Set(history.map((l) => l.date))].sort();
    let longestStreakDays = allDays.length > 0 ? 1 : 0;
    let curRun = allDays.length > 0 ? 1 : 0;
    for (let i = 1; i < allDays.length; i++) {
      const prev = new Date(allDays[i - 1]);
      const curr = new Date(allDays[i]);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      if (diffDays === 1) {
        curRun++;
        longestStreakDays = Math.max(longestStreakDays, curRun);
      } else if (diffDays > 1) {
        curRun = 1;
      }
    }

    // Unique exercise names logged this calendar week
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);
    const thisWeekFullLogs = history.filter((l) => new Date(l.date) >= weekStart);
    const uniqueNames = new Set<string>();
    for (const log of thisWeekFullLogs) {
      if ((log as any).exercises) {
        for (const ex of (log as any).exercises as Array<{ exerciseName: string }>) {
          if (ex.exerciseName) uniqueNames.add(ex.exerciseName);
        }
      }
    }
    const exercisesThisWeekCount = uniqueNames.size;

    // Consistency % — sessions completed vs (targetTotal × 4) in last 28 days
    const fourWeeksAgo = new Date();
    fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28);
    const sessionsLast4Wks = history.filter((l) => new Date(l.date) >= fourWeeksAgo).length;
    const consistencyPct = targetTotal > 0
      ? Math.min(100, Math.round((sessionsLast4Wks / (targetTotal * 4)) * 100))
      : 0;

    // ── Run-mode aggregates ────────────────────────────────────────────
    // Current run streak — consecutive days ending today (or yesterday) with
    // at least one logged run.
    const runDates = new Set(run.runHistory.map(r => r.date));
    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);
    const todayStr = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;
    let cursorDate = new Date(todayDate);
    if (!runDates.has(todayStr)) cursorDate.setDate(cursorDate.getDate() - 1);
    let runStreakDays = 0;
    while (true) {
      const ds = `${cursorDate.getFullYear()}-${String(cursorDate.getMonth() + 1).padStart(2, '0')}-${String(cursorDate.getDate()).padStart(2, '0')}`;
      if (!runDates.has(ds)) break;
      runStreakDays += 1;
      cursorDate.setDate(cursorDate.getDate() - 1);
    }

    // Runs in current calendar month
    const monthPrefix = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}`;
    const runsThisMonthCount = run.runHistory.filter(r => r.date.startsWith(monthPrefix)).length;

    return {
      workoutHistory: history,
      weeklyHoursMin,
      streak,
      targetDone,
      targetTotal,
      readiness,
      calories: calories ?? null,
      steps: steps ?? null,
      heartRate: heartRate ?? null,
      healthConnected: ctx.healthConnected,
      longestStreakDays,
      exercisesThisWeekCount,
      consistencyPct,
      bodyWeight: ctx.weight ?? null,
      runWeeklyDistanceMeters: run.stats.weeklyDistanceMeters,
      runStreakDays,
      runsThisMonthCount,
      runUnits: run.preferences.units,
    };
  }, [tracking.workoutHistory, weeklyHoursMin, streak, ctx.healthConnected,
      ctx.weight, targetDone, targetTotal, calories, steps, heartRate,
      run.runHistory, run.stats.weeklyDistanceMeters, run.preferences.units]);

  const handleSlotPress = useCallback((index: number) => {
    const key = slots[index];
    if (key === null) {
      setPickerSlotIndex(index);
    } else {
      setDetailSlotIndex(index);
    }
  }, [slots]);

  const handleSlotLongPress = useCallback((index: number) => {
    setPickerSlotIndex(index);
  }, []);

  const handleCardPress = useCallback(() => {
    requestAnimationFrame(() => onPress());
  }, [onPress]);

  return (
    <>
      <View style={styles.cardWithTitle}>
      {/* The title lives above the card, left-aligned (like the Settings group headers). */}
      <View style={styles.titleAbove}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Training Score
        </Text>
        {onInfoPress ? (
          <Pressable onPress={onInfoPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="What moves your Training Score" testID="score-info">
            <PlatformIcon name="info" size={15} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <GlassCard
        shell
        radius={28}
        style={[styles.card, cardShadow]}
        onPress={handleCardPress}
        testID="training-score-card"
        variant={variant}
      >
        <PlatformIcon name="chevron-right" size={14} color={colors.textMuted} strokeWidth={1.8} style={styles.chevron} />
        <View style={styles.tierRow}>
          <Text style={[styles.tierLabel, { color: colors.text, fontSize: 30, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.6, lineHeight: 34 }]}>{tier}</Text>
        </View>

        <View style={styles.ringRow}>
          <View style={styles.ringWrap}>
            <Svg width={84} height={84} viewBox="0 0 84 84">
              <Circle cx={42} cy={42} r={36} fill="none" stroke={colors.glass.controlStrong} strokeWidth={8} />
              {score > 0 ? (
                <Circle
                  cx={42} cy={42} r={36} fill="none" stroke={colors.score} strokeWidth={8} strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 36 * (progressPercent / 100)} ${2 * Math.PI * 36}`}
                  transform="rotate(-90 42 42)"
                />
              ) : null}
            </Svg>
            <Animated.Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.ringNumber, { color: score === 0 ? colors.textSecondary : colors.score, transform: [{ scale: scaleAnim }] }]}>
              {score === 0 ? '—' : displayScore}
            </Animated.Text>
          </View>
          <View style={styles.ringSide}>
            {trend && trend.length > 1 ? (
              <>
                <Pressable onPress={cycleTrend} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Showing ${activeTrend?.label}. Tap to change`} testID="trend-metric" style={styles.trendMetricRow}>
                  <Text style={[styles.trendDelta, { color: mutedColor }]} numberOfLines={1}>{activeTrend?.label}</Text>
                </Pressable>
                <View onLayout={(e) => setTrendW(e.nativeEvent.layout.width)}>
                  {trendW > 0 ? (() => {
                    const H = 52, padL = 6, padR = 56, padT = 8, padB = 10;
                    const lo = Math.min(...trend), hi = Math.max(...trend), span = Math.max(1, hi - lo);
                    const pts = trend.map((v, i) => ({ x: padL + (i / (trend.length - 1)) * (trendW - padL - padR), y: padT + (1 - (v - lo) / span) * (H - padT - padB), v }));
                    const last = pts[pts.length - 1];
                    return (
                      <Svg width={trendW} height={H}>
                        <Polyline fill="none" stroke={colors.score} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" points={pts.map((p) => `${p.x},${p.y}`).join(' ')} />
                        {pts.slice(0, -1).map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={3.5} fill={colors.score} />)}
                        <Circle cx={last.x} cy={last.y} r={5.5} fill={isDark ? '#1c1c1e' : '#ffffff'} stroke={colors.score} strokeWidth={2.5} />
                        <SvgText x={last.x + 11} y={last.y + 4} textAnchor="start" fill={colors.text} fontSize={12} fontWeight="600">{activeTrend ? activeTrend.format(last.v) : String(last.v)}</SvgText>
                      </Svg>
                    );
                  })() : <View style={{ height: 52 }} />}
                  <View style={{ height: 13 }}>
                    {trendW > 0 ? ['4w', '3w', '2w', '1w', 'Now'].slice(5 - trend.length).map((l, i, arr) => (
                      <Text key={l} style={[styles.trendAxisText, { color: mutedColor, position: 'absolute', width: 28, textAlign: 'center', left: 6 + (i / (arr.length - 1)) * (trendW - 6 - 56) - 14 }]}>{l}</Text>
                    )) : null}
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>

        <View style={[styles.metricsDivider, { backgroundColor: dividerColor }]} />

        {/* 4 customisable metric slots */}
        <View style={styles.metricsRow}>
          {slots.map((key, i) => {
            const def = key ? (getMetricDef(key) ?? null) : null;
            const resolved = key ? resolveMetricValue(key, slotInput) : null;
            return (
              <React.Fragment key={i}>
                {i > 0 && (
                  <View style={[styles.verticalDivider, { backgroundColor: verticalDivider }]} />
                )}
                <MetricSlot
                  slotIndex={i}
                  def={def}
                  resolved={resolved}
                  onPress={handleSlotPress}
                  onLongPress={handleSlotLongPress}
                  isDark={isDark}
                  textColor={colors.text}
                  mutedColor={mutedColor}
                  borderColor={isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.15)'}
                  accent={accent}
                />
              </React.Fragment>
            );
          })}
        </View>
      </GlassCard>
      </View>

      <MetricPickerSheet
        visible={pickerSlotIndex !== null}
        slotIndex={pickerSlotIndex}
        currentKey={pickerSlotIndex !== null ? (slots[pickerSlotIndex] ?? null) : null}
        onSelect={updateSlot}
        onClose={() => setPickerSlotIndex(null)}
      />

      <MetricDetailSheet
        visible={detailSlotIndex !== null}
        slotIndex={detailSlotIndex}
        metricKey={detailSlotIndex !== null ? (slots[detailSlotIndex] ?? null) : null}
        slotInput={slotInput}
        onClose={() => setDetailSlotIndex(null)}
        onChangeMetric={(idx) => {
          setDetailSlotIndex(null);
          setPickerSlotIndex(idx);
        }}
      />
    </>
  );
}

export default memo(TrainingScoreCard);

const styles = StyleSheet.create({
  tierRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: -2, marginBottom: 14 },
  ringWrap: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  ringNumber: { position: 'absolute', width: 58, textAlign: 'center', fontSize: 23, fontFamily: 'Outfit_800ExtraBold', letterSpacing: -0.5 },
  ringSide: { flex: 1, height: 84, justifyContent: 'space-between' },
  trendDelta: { fontSize: 12 },
  trendMetricRow: { alignItems: 'flex-end' },
  trendAxis: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: 1 },
  trendAxisText: { fontSize: 10.5 },
  titleWithInfo: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardWithTitle: { gap: 8 },
  chevron: { position: 'absolute', top: 16, right: 16, zIndex: 1 },
  titleAbove: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6 },
  card: {
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 10,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 13,
    ...FONT.medium,
    letterSpacing: 0,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: -6,
  },
  tierLabel: {
    fontSize: 12,
    ...FONT.regular,
    letterSpacing: 0,
  },
  emptyScoreState: {
    gap: 6,
  },
  emptyHint: {
    fontSize: 12,
    ...FONT.regular,
    lineHeight: 17,
    letterSpacing: 0.1,
  },
  scoreNumber: {
    fontSize: 44,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -2,
    lineHeight: 48,
  },
  progressTrack: {
    height: 7,
    borderRadius: 3.5,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3.5,
    minWidth: 8,
  },
  lastWorkoutLine: {
    fontSize: 11,
    ...FONT.regular,
    letterSpacing: 0.1,
    marginTop: -4,
  },
  metricsDivider: {
    height: 1,
    marginHorizontal: -20,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  verticalDivider: {
    width: 1,
    height: 34,
  },
  // reserved for Steps 3 & 4 modal styles
  modalSectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  modalDivider: {
    height: 1,
    marginHorizontal: 20,
  },
  modalTipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 10,
  },
  modalTip: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '400',
  },
});
