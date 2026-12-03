import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, FieldRow, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { RunLog, RunUnits, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import ProgressRing from '@/components/ui/ProgressRing';
import { Bars, StatTiles } from '@/components/insights/parts';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

interface Props {
  runHistory: RunLog[];
  units: RunUnits;
  weeklyGoalMeters: number | null;
  onUpdateGoal?: (meters: number | null) => void;
}

const DAY_MS = 86400000;

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfMonth(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function startOfYear(date: Date): Date {
  const d = new Date(date.getFullYear(), 0, 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function metersToUnit(meters: number, units: RunUnits): number {
  return units === 'metric' ? meters / METERS_PER_KM : meters / METERS_PER_MILE;
}

function unitSuffix(units: RunUnits): string {
  return units === 'metric' ? 'km' : 'mi';
}

function formatDist(meters: number, units: RunUnits, decimals = 1): string {
  return metersToUnit(meters, units).toFixed(decimals);
}

/**
 * Parse a "5.0" or "5" string into meters using the user's units. Returns null if invalid.
 */
function parseGoalInput(input: string, units: RunUnits): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parsed = parseFloat(trimmed);
  if (isNaN(parsed) || parsed <= 0) return null;
  return parsed * (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
}

export default function MileageTracker({ runHistory, units, weeklyGoalMeters, onUpdateGoal }: Props) {
  const { colors } = useZealTheme();
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [goalInput, setGoalInput] = useState(() => {
    if (!weeklyGoalMeters) return '';
    return metersToUnit(weeklyGoalMeters, units).toFixed(1);
  });

  // ── Compute weekly buckets (8 weeks ending this week) ─────────────────
  const weekBars = useMemo(() => {
    const now = new Date();
    const currentWeekStart = startOfWeek(now);
    const bars: { label: string; meters: number; isCurrent: boolean; weekStart: Date }[] = [];

    for (let w = 7; w >= 0; w--) {
      const weekStart = new Date(currentWeekStart);
      weekStart.setDate(weekStart.getDate() - w * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      let meters = 0;
      for (const r of runHistory) {
        const t = new Date(r.startTime).getTime();
        if (t >= weekStart.getTime() && t < weekEnd.getTime()) {
          meters += r.distanceMeters;
        }
      }
      bars.push({
        label: w === 0 ? 'Now' : `${w}w`,
        meters,
        isCurrent: w === 0,
        weekStart,
      });
    }
    return bars;
  }, [runHistory]);

  // ── Monthly and yearly totals ──────────────────────────────────────────
  const monthlyMeters = useMemo(() => {
    const monthStart = startOfMonth(new Date()).getTime();
    return runHistory
      .filter(r => new Date(r.startTime).getTime() >= monthStart)
      .reduce((sum, r) => sum + r.distanceMeters, 0);
  }, [runHistory]);

  const yearlyMeters = useMemo(() => {
    const yearStart = startOfYear(new Date()).getTime();
    return runHistory
      .filter(r => new Date(r.startTime).getTime() >= yearStart)
      .reduce((sum, r) => sum + r.distanceMeters, 0);
  }, [runHistory]);

  const currentWeekMeters = weekBars[weekBars.length - 1]?.meters ?? 0;
  const goalPct = weeklyGoalMeters && weeklyGoalMeters > 0
    ? Math.min(1, currentWeekMeters / weeklyGoalMeters)
    : 0;
  const goalPercent = Math.round(goalPct * 100);

  const handleSaveGoal = () => {
    if (!onUpdateGoal) return;
    const parsed = parseGoalInput(goalInput, units);
    onUpdateGoal(parsed);
    setGoalModalVisible(false);
  };

  const handleClearGoal = () => {
    if (!onUpdateGoal) return;
    setGoalInput('');
    onUpdateGoal(null);
    setGoalModalVisible(false);
  };

  const unit = unitSuffix(units);

  return (
    <>
      <GroupedSection title="Mileage">
        {weeklyGoalMeters ? (
          <Pressable onPress={() => setGoalModalVisible(true)} accessibilityRole="button" accessibilityLabel="Edit weekly goal" testID="mileage-goal">
            <View style={styles.goalRow}>
              <ProgressRing progress={goalPct} done={goalPct >= 1} size={64} strokeWidth={6}>
                <Text style={[text.footnote, FONT.semibold, { color: colors.text }]}>{goalPercent}%</Text>
              </ProgressRing>
              <View style={styles.goalBody}>
                <Text style={[text.footnote, { color: colors.textSecondary }]}>Weekly goal</Text>
                <Text style={[text.statNumber, { color: colors.text }]}>
                  {formatDist(currentWeekMeters, units, 1)} / {formatDist(weeklyGoalMeters, units, 0)} {unit}
                </Text>
              </View>
              <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
            </View>
          </Pressable>
        ) : (
          <ListRow label="Set a weekly goal" icon="target" chevron onPress={() => setGoalModalVisible(true)} testID="mileage-goal" />
        )}
        <StatTiles
          items={[
            { label: `${unit} this month`, value: formatDist(monthlyMeters, units, 1) },
            { label: `${unit} this year`, value: formatDist(yearlyMeters, units, 0) },
          ]}
        />
      </GroupedSection>

      <GroupedSection title="Last 8 weeks" footer={`Biggest week: ${formatDist(Math.max(...weekBars.map((w) => w.meters)), units, 1)} ${unit}.`}>
        <Bars values={weekBars.map((w) => w.meters)} labels={weekBars.map((w) => w.label)} height={88} minValue={weeklyGoalMeters ?? 0} />
      </GroupedSection>

      {/* ── Goal editor ──────────────────────────────────────────────── */}
      <Drawer
        visible={goalModalVisible}
        onClose={() => setGoalModalVisible(false)}
        title="Weekly goal"
        onDone={handleSaveGoal}
        doneDisabled={parseGoalInput(goalInput, units) === null}
        doneTestID="mileage-goal-save"
        stackBehavior="push"
        hasTextInput
      >
        <GroupedSection footer="How far do you want to run each week?">
          <FieldRow
            label="Distance"
            unit={`${unitSuffix(units)} / week`}
            value={goalInput}
            onChangeText={setGoalInput}
            placeholder="25"
            keyboardType="decimal-pad"
            autoFocus
          />
        </GroupedSection>
        {weeklyGoalMeters ? (
          <GroupedSection>
            <ListRow label="Remove goal" destructive onPress={handleClearGoal} />
          </GroupedSection>
        ) : null}
      </Drawer>
    </>
  );
}

const styles = StyleSheet.create({
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: space[4] },
  goalBody: { flex: 1, gap: 2 },
});
