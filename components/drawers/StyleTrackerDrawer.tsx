import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { BRAND_ORANGE, SEMANTIC } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';
import Svg, { Polyline, Line, Circle as SvgCircle } from 'react-native-svg';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import {
  getStyleTrackerData,
  type StyleTrackerData,
  type StrengthTrackerData,
  type BodybuildingTrackerData,
  type CrossFitTrackerData,
  type HIITTrackerData,
  type HyroxTrackerData,
  type MobilityTrackerData,
  type LowImpactTrackerData,
} from '@/services/insightsEngine';

interface Props {
  visible: boolean;
  onClose: () => void;
}

// ─── Mini Sparkline ─────────────────────────────────────────

function Sparkline({ data, width = 120, height = 32, color }: { data: number[]; width?: number; height?: number; color: string }) {
  if (data.length < 2) return null;
  const maxVal = Math.max(...data, 1);
  const minVal = Math.min(...data, 0);
  const range = maxVal - minVal || 1;
  const padding = 4;
  const w = width - padding * 2;
  const h = height - padding * 2;

  const points = data.map((v, i) => {
    const x = padding + (i / (data.length - 1)) * w;
    const y = padding + h - ((v - minVal) / range) * h;
    return `${x},${y}`;
  }).join(' ');

  return (
    <Svg width={width} height={height}>
      <Polyline points={points} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {data.length > 0 && (() => {
        const lastX = padding + ((data.length - 1) / (data.length - 1)) * w;
        const lastY = padding + h - ((data[data.length - 1] - minVal) / range) * h;
        return <SvgCircle cx={lastX} cy={lastY} r={3} fill={color} />;
      })()}
    </Svg>
  );
}

// ─── Section helpers ────────────────────────────────────────

function StatRow({ label, value, valueColor, labelColor }: { label: string; value: string; valueColor: string; labelColor: string }) {
  return (
    <View style={styles.statRow}>
      <Text style={[styles.statLabel, { color: labelColor }]}>{label}</Text>
      <Text style={[styles.statValue, { color: valueColor }]}>{value}</Text>
    </View>
  );
}

function HorizontalBar({ label, value, maxValue, color, labelColor, valueLabel }: {
  label: string; value: number; maxValue: number; color: string; labelColor: string; valueLabel: string;
}) {
  const pct = maxValue > 0 ? Math.min((value / maxValue) * 100, 100) : 0;
  return (
    <View style={styles.hBarRow}>
      <Text style={[styles.hBarLabel, { color: labelColor }]}>{label}</Text>
      <View style={styles.hBarArea}>
        <View style={[styles.hBarTrack, { backgroundColor: `${color}15` }]}>
          <View style={[styles.hBarFill, { width: `${Math.max(pct, 2)}%` as any, backgroundColor: color }]} />
        </View>
        <Text style={[styles.hBarValue, { color: labelColor }]}>{valueLabel}</Text>
      </View>
    </View>
  );
}

function WeekChart({ data, accent, colors: themeColors }: { data: { week: string; count: number }[]; accent: string; colors: any }) {
  const maxCount = Math.max(...data.map(d => d.count), 1);
  return (
    <View style={styles.weekChart}>
      {data.map((d, i) => {
        const h = d.count > 0 ? Math.max((d.count / maxCount) * 36, 4) : 2;
        const isLast = i === data.length - 1;
        return (
          <View key={d.week} style={styles.weekCol}>
            <View style={[styles.weekBar, { height: h, backgroundColor: isLast ? accent : `${accent}55` }]} />
            <Text style={[styles.weekLabel, { color: isLast ? accent : themeColors.textMuted }]} numberOfLines={1}>{d.week}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ─── Style Renderers ────────────────────────────────────────

function StrengthContent({ data, accent, colors: c }: { data: StrengthTrackerData; accent: string; colors: any }) {
  return (
    <View>
      {/* Lift sparklines */}
      {data.liftHistory.length > 0 && (
        <GroupedSection title="1RM progression">
          <View style={styles.cardInner}>
            {data.liftHistory.map((lift) => (
              <View key={lift.name} style={styles.sparklineRow}>
                <View style={styles.sparklineInfo}>
                  <Text style={[styles.sparklineName, { color: c.text }]}>{lift.name}</Text>
                  <Text style={[styles.sparklineValue, { color: accent }]}>
                    {lift.dataPoints[lift.dataPoints.length - 1]?.e1rm ?? 0} lb
                  </Text>
                </View>
                <Sparkline data={lift.dataPoints.map(d => d.e1rm)} color={accent} />
              </View>
            ))}
          </View>
        </GroupedSection>
      )}

      {/* DOTS */}
      {data.dotsScore !== null && (
        <GroupedSection title="DOTS score">
          <View style={styles.cardInner}>
            <View style={styles.dotsRow}>
              <Text style={[styles.dotsValue, { color: accent }]}>{data.dotsScore}</Text>
              <Text style={[styles.dotsDesc, { color: c.textSecondary }]}>Normalized powerlifting total</Text>
            </View>
          </View>
        </GroupedSection>
      )}

      {/* Rep range */}
      {data.repRangeDistribution.length > 0 && (
        <GroupedSection title="Rep range distribution">
          <View style={styles.cardInner}>
            {data.repRangeDistribution.map((r) => (
              <HorizontalBar key={r.range} label={r.range} value={r.pct} maxValue={100} color={accent} labelColor={c.textSecondary} valueLabel={`${r.pct}%`} />
            ))}
          </View>
        </GroupedSection>
      )}

      {/* Split frequency */}
      {data.splitFrequency.length > 0 && (
        <GroupedSection title="Split frequency">
          <View style={styles.cardInner}>
            {data.splitFrequency.slice(0, 5).map((s) => (
              <StatRow key={s.split} label={s.split} value={`${s.count}x`} valueColor={c.text} labelColor={c.textSecondary} />
            ))}
          </View>
        </GroupedSection>
      )}

      {/* Volume per session */}
      {data.volumePerSession.length > 0 && (
        <GroupedSection title="Session volume trend">
          <View style={styles.cardInner}>
            <Sparkline data={data.volumePerSession.map(v => v.volume)} width={280} height={48} color={accent} />
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

function BodybuildingContent({ data, accent, colors: c }: { data: BodybuildingTrackerData; accent: string; colors: any }) {
  const maxSets = Math.max(...data.muscleVolumeWeekly.map(m => m.recommended[1]), 1);
  return (
    <View>
      <GroupedSection title="Weekly sets per muscle">
        <View style={styles.cardInner}>
          {data.muscleVolumeWeekly.filter(m => m.sets > 0 || m.recommended[0] > 0).map((m) => (
            <HorizontalBar
              key={m.muscle}
              label={m.muscle}
              value={m.sets}
              maxValue={maxSets}
              color={m.sets < m.recommended[0] ? SEMANTIC.danger : accent}
              labelColor={c.textSecondary}
              valueLabel={`${m.sets}/${m.recommended[0]}-${m.recommended[1]}`}
            />
          ))}
        </View>
      </GroupedSection>

      <GroupedSection title="Hypertrophy metrics">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: accent }]}>{data.pumpScore}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Pump Sets (8-12 reps)</Text>
            </View>
          </View>
          {data.weakPoints.length > 0 && (
            <View style={{ marginTop: 4 }}>
              <Text style={[styles.weakPointsLabel, { color: SEMANTIC.danger }]}>Weak points: {data.weakPoints.join(', ')}</Text>
            </View>
          )}
        </View>
      </GroupedSection>

      {data.volumeTrend.some(v => v.volume > 0) && (
        <GroupedSection title="Volume trend">
          <View style={styles.cardInner}>
            <Sparkline data={data.volumeTrend.map(v => v.volume)} width={280} height={48} color={accent} />
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

function CrossFitContent({ data, accent, colors: c }: { data: CrossFitTrackerData; accent: string; colors: any }) {
  return (
    <View>
      <GroupedSection title="Overview">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.totalSessions}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Sessions (4 wk)</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgRPE ?? '-'}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg RPE</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgDuration}m</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Duration</Text>
            </View>
          </View>
        </View>
      </GroupedSection>

      <GroupedSection title="Sessions per week">
        <View style={styles.cardInner}>
          <WeekChart data={data.sessionsPerWeek} accent={accent} colors={c} />
        </View>
      </GroupedSection>

      {data.movementCoverage.length > 0 && (
        <GroupedSection title="Movement coverage">
          <View style={styles.cardInner}>
            {data.movementCoverage.map((m) => (
              <HorizontalBar key={m.pattern} label={m.pattern} value={m.count} maxValue={Math.max(...data.movementCoverage.map(x => x.count), 1)} color={accent} labelColor={c.textSecondary} valueLabel={`${m.count}`} />
            ))}
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

function HIITContent({ data, accent, colors: c }: { data: HIITTrackerData; accent: string; colors: any }) {
  const avgGap = data.recoveryGaps.length > 0 ? Math.round(data.recoveryGaps.reduce((s, g) => s + g, 0) / data.recoveryGaps.length * 10) / 10 : null;
  return (
    <View>
      <GroupedSection title="Overview">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgDuration}m</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Duration</Text>
            </View>
            {data.avgCalories !== null && (
              <View style={styles.metricBox}>
                <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgCalories}</Text>
                <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Calories</Text>
              </View>
            )}
            {avgGap !== null && (
              <View style={styles.metricBox}>
                <Text style={[styles.metricBigValue, { color: c.text }]}>{avgGap}d</Text>
                <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Recovery</Text>
              </View>
            )}
          </View>
        </View>
      </GroupedSection>

      <GroupedSection title="Sessions per week">
        <View style={styles.cardInner}>
          <WeekChart data={data.sessionsPerWeek} accent={accent} colors={c} />
        </View>
      </GroupedSection>

      {data.intensityCurve.length >= 2 && (
        <GroupedSection title="Intensity curve (RPE)">
          <View style={styles.cardInner}>
            <Sparkline data={data.intensityCurve.map(d => d.rpe)} width={280} height={48} color={accent} />
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

function HyroxContent({ data, accent, colors: c }: { data: HyroxTrackerData; accent: string; colors: any }) {
  const maxDur = Math.max(...data.stationTimes.map(s => s.avgDuration), 1);
  return (
    <View>
      <GroupedSection title="Overview">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.totalSessions}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Total Sessions</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgSessionDuration}m</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Duration</Text>
            </View>
          </View>
        </View>
      </GroupedSection>

      <GroupedSection title="Station times">
        <View style={styles.cardInner}>
          {data.stationTimes.map((s) => (
            <HorizontalBar
              key={s.station}
              label={s.station}
              value={s.avgDuration}
              maxValue={maxDur}
              color={s.station === data.weakestStation ? SEMANTIC.danger : accent}
              labelColor={c.textSecondary}
              valueLabel={s.avgDuration > 0 ? `${s.avgDuration}m` : '—'}
            />
          ))}
          {data.weakestStation && (
            <Text style={[styles.weakPointsLabel, { color: SEMANTIC.danger, marginTop: 6 }]}>
              Focus area: {data.weakestStation}
            </Text>
          )}
        </View>
      </GroupedSection>
    </View>
  );
}

function MobilityContent({ data, accent, colors: c }: { data: MobilityTrackerData; accent: string; colors: any }) {
  return (
    <View>
      <GroupedSection title="Overview">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.totalSessions}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Total Sessions</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.consistencyStreak}w</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Week Streak</Text>
            </View>
          </View>
        </View>
      </GroupedSection>

      <GroupedSection title="Sessions per week">
        <View style={styles.cardInner}>
          <WeekChart data={data.sessionsPerWeek} accent={accent} colors={c} />
        </View>
      </GroupedSection>

      {data.areaCoverage.length > 0 && (
        <GroupedSection title="Body area coverage">
          <View style={styles.cardInner}>
            {data.areaCoverage.slice(0, 8).map((a) => (
              <HorizontalBar key={a.area} label={a.area} value={a.minutes} maxValue={Math.max(...data.areaCoverage.map(x => x.minutes), 1)} color={accent} labelColor={c.textSecondary} valueLabel={`${a.minutes}m`} />
            ))}
          </View>
        </GroupedSection>
      )}

      {data.rpeTrend.length >= 2 && (
        <GroupedSection title="RPE trend">
          <View style={styles.cardInner}>
            <Sparkline data={data.rpeTrend.map(d => d.rpe)} width={280} height={48} color={accent} />
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

function LowImpactContent({ data, accent, colors: c }: { data: LowImpactTrackerData; accent: string; colors: any }) {
  return (
    <View>
      <GroupedSection title="Overview">
        <View style={styles.cardInner}>
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.avgDuration}m</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Avg Duration</Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={[styles.metricBigValue, { color: c.text }]}>{data.exerciseVariety}</Text>
              <Text style={[styles.metricBoxLabel, { color: c.textMuted }]}>Exercise Variety</Text>
            </View>
          </View>
        </View>
      </GroupedSection>

      <GroupedSection title="Sessions per week">
        <View style={styles.cardInner}>
          <WeekChart data={data.sessionsPerWeek} accent={accent} colors={c} />
        </View>
      </GroupedSection>

      {data.bodyFocus.length > 0 && (
        <GroupedSection title="Body focus">
          <View style={styles.cardInner}>
            {data.bodyFocus.slice(0, 6).map((b) => (
              <HorizontalBar key={b.area} label={b.area} value={b.pct} maxValue={100} color={accent} labelColor={c.textSecondary} valueLabel={`${b.pct}%`} />
            ))}
          </View>
        </GroupedSection>
      )}

      {data.rpeTrend.length >= 2 && (
        <GroupedSection title="RPE trend">
          <View style={styles.cardInner}>
            <Sparkline data={data.rpeTrend.map(d => d.rpe)} width={280} height={48} color={accent} />
          </View>
        </GroupedSection>
      )}
    </View>
  );
}

// ─── Main Component ─────────────────────────────────────────

export default function StyleTrackerDrawer({ visible, onClose }: Props) {
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();

  const style = ctx.workoutStyle;
  const styleColor = WORKOUT_STYLE_COLORS[style] ?? BRAND_ORANGE;

  const trackerData = useMemo(() => {
    return getStyleTrackerData(
      style,
      tracking.workoutHistory,
      tracking.prHistory,
      { sex: ctx.sex === 'female' ? 'female' : 'male', weight: ctx.weight || 160 },
    );
  }, [style, tracking.workoutHistory, tracking.prHistory, ctx.sex, ctx.weight]);

  return (
    <Drawer visible={visible} onClose={onClose} title={`${style} Tracker`} stackBehavior="push" expand groupedBackground>
      {trackerData.type === 'strength' && <StrengthContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'bodybuilding' && <BodybuildingContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'crossfit' && <CrossFitContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'hiit' && <HIITContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'hyrox' && <HyroxContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'mobility' && <MobilityContent data={trackerData} accent={styleColor} colors={colors} />}
      {trackerData.type === 'low_impact' && <LowImpactContent data={trackerData} accent={styleColor} colors={colors} />}

    </Drawer>
  );
}

const styles = StyleSheet.create({
  cardInner: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4], gap: space[3] },
  sparklineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sparklineInfo: { gap: space[1] },
  sparklineName: { ...text.body },
  sparklineValue: { ...text.headline },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statLabel: { ...text.subhead },
  statValue: { ...text.headline },
  hBarRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  hBarLabel: { ...text.footnote, width: 84 },
  hBarArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  hBarTrack: { flex: 1, height: 6, borderRadius: radius.bar, overflow: 'hidden' },
  hBarFill: { height: '100%', borderRadius: radius.bar, minWidth: 2 },
  hBarValue: { ...text.caption, width: 60, textAlign: 'right' },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  metricBox: { alignItems: 'center', gap: space[1] },
  metricBigValue: { ...text.statNumber },
  metricBoxLabel: { ...text.caption, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[3] },
  dotsValue: { ...text.bigNumber },
  dotsDesc: { ...text.footnote, flex: 1 },
  weakPointsLabel: { ...text.footnote },
  weekChart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 56 },
  weekCol: { alignItems: 'center', flex: 1, gap: space[1] },
  weekBar: { width: 14, borderRadius: radius.bar },
  weekLabel: { ...text.caption },
});
