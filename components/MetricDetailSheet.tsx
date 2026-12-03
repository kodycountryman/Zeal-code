import React, { useRef, useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Keyboard } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { FieldRow, GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { withAlpha } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { text } from '@/theme/type';
import {
  getMetricDef,
  resolveMetricValue,
  type MetricSlotKey,
  type MetricSlotInput,
} from '@/constants/metricSlots';
import { radiusStep } from '@/theme/shape';

interface Props {
  visible: boolean;
  slotIndex: number | null;
  metricKey: MetricSlotKey | null;
  slotInput: MetricSlotInput;
  onClose: () => void;
  /** Opens the picker for this slot (Change button) */
  onChangeMetric: (slotIndex: number) => void;
}

// Per-metric "how it's calculated" copy
const METRIC_EXPLAINER: Partial<Record<MetricSlotKey, string>> = {
  streak: 'A streak counts the number of consecutive days you\'ve logged a workout. Missing a day resets it to zero.',
  weeklyHours: 'Total active training time logged this calendar week (Sun–Sat), displayed in hours once you\'ve exceeded 60 minutes.',
  sessionsThisWeek: 'The number of workouts you\'ve completed since the start of this calendar week (Sunday).',
  target: 'Your weekly session goal. The target number is set in your profile. Green when you hit it.',
  prsThisMonth: 'Any exercise where you logged a new best performance this calendar month. PRs are counted per exercise.',
  avgDuration: 'Mean workout length across all sessions you\'ve ever logged in Zeal.',
  volumeThisWeek: 'Total weight moved this week — sets × reps × weight across every logged exercise. Displayed in lbs.',
  caloriesToday: 'Active calories burned today, pulled directly from Apple Health or Health Connect. Requires permission.',
  stepsToday: 'Total step count for today from your device\'s motion sensor via Apple Health or Health Connect.',
  restingBpm: 'Your resting heart rate as reported by Apple Health or Health Connect. Typically averaged over the past night.',
  longestStreak: 'The longest unbroken chain of consecutive training days you\'ve ever achieved in Zeal. A personal record of consistency.',
  exercisesThisWeek: 'The number of unique exercises you\'ve performed across all workouts logged this calendar week (Sun–Sat).',
  consistencyPct: 'Sessions completed vs your weekly target over the last 28 days. 100% means you hit your target every single week.',
  restingHeartRate: 'Your resting heart rate as reported by Apple Health or Health Connect. Lower values typically indicate better cardiovascular fitness.',
  bodyWeight: 'Your current logged body weight in lbs. Tap "Update" to enter a new reading — this syncs to your profile.',
};

// Per-metric "context" tip shown below the big value
const METRIC_CONTEXT: Partial<Record<MetricSlotKey, (input: MetricSlotInput) => string | null>> = {
  streak: (d) => {
    if (d.streak === 0) return 'Log your first workout to start a streak.';
    if (d.streak < 3) return 'You\'re building momentum — keep it going.';
    if (d.streak < 7) return 'A great habit is forming. Don\'t break the chain.';
    return `${d.streak} days in a row. That\'s elite consistency.`;
  },
  weeklyHours: (d) => {
    const hrs = d.weeklyHoursMin / 60;
    if (hrs < 1) return 'Even short sessions add up — aim for 3–5 hrs weekly.';
    if (hrs < 3) return 'On track. Most goals are met with 3–5 hrs per week.';
    return 'Strong training volume. Make sure recovery keeps pace.';
  },
  sessionsThisWeek: (d) => {
    const sessions = d.workoutHistory.filter((l) => {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      weekStart.setHours(0, 0, 0, 0);
      return new Date(l.date) >= weekStart;
    }).length;
    if (sessions === 0) return 'No sessions yet this week. Start today.';
    if (sessions === 1) return 'One session down. Consistency is the goal.';
    return `${sessions} sessions this week. Strong work.`;
  },
  target: (d) => {
    const done = Math.min(d.targetDone, d.targetTotal);
    const remaining = d.targetTotal - done;
    if (remaining <= 0) return '🎯 Weekly target hit! Great consistency.';
    if (remaining === 1) return 'One session away from your weekly target.';
    return `${remaining} more session${remaining > 1 ? 's' : ''} to reach your goal this week.`;
  },
  prsThisMonth: (d) => {
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const count = d.workoutHistory
      .filter((l) => l.date.startsWith(prefix))
      .reduce((s, l) => s + (l.prsHit ?? 0), 0);
    if (count === 0) return 'No PRs yet this month. Push the limits on your next session.';
    if (count === 1) return 'One PR this month — the first one is always the hardest.';
    return `${count} PRs this month. You\'re getting stronger.`;
  },
  avgDuration: (d) => {
    if (d.workoutHistory.length === 0) return null;
    const avg = Math.round(d.workoutHistory.reduce((s, l) => s + l.duration, 0) / d.workoutHistory.length);
    if (avg < 20) return 'Short and sharp — great for HIIT and minimalist training.';
    if (avg < 45) return 'Solid session length for most training goals.';
    return 'Long sessions — make sure intensity matches duration.';
  },
  volumeThisWeek: () => 'Progressive overload over time is the primary driver of muscle and strength gains.',
  caloriesToday: (d) => {
    if (!d.healthConnected) return null;
    if (d.calories === null || d.calories === 0) return 'No activity recorded yet today.';
    if (d.calories < 300) return 'Light activity day — great for active recovery.';
    if (d.calories < 600) return 'Solid burn. You\'re staying active.';
    return 'High output day. Fuel well and recover.';
  },
  stepsToday: (d) => {
    if (!d.healthConnected) return null;
    if (d.steps === null || d.steps === 0) return 'Start moving — every step counts.';
    if (d.steps < 5000) return 'Below average — aim for 7,500–10,000 steps for general health.';
    if (d.steps < 10000) return 'Good daily movement. Close to the 10k mark.';
    return '10k+ steps. Excellent non-exercise activity.';
  },
  restingBpm: (d) => {
    if (!d.healthConnected) return null;
    if (d.heartRate === null) return 'No heart rate data available yet.';
    if (d.heartRate < 50) return 'Athletic resting HR. Your cardiovascular fitness is excellent.';
    if (d.heartRate < 60) return 'Very good resting HR. Well-conditioned cardiovascular system.';
    if (d.heartRate < 70) return 'Normal resting HR. Consistent training can lower this over time.';
    return 'Slightly elevated. Sleep, hydration, and stress can all affect resting HR.';
  },
  longestStreak: (d) => {
    if (d.longestStreakDays === 0) return 'Log your first workout to start building your all-time streak record.';
    if (d.longestStreakDays < 7) return 'Keep going — a 7-day streak is your next milestone.';
    if (d.longestStreakDays < 30) return `${d.longestStreakDays} days is solid. Can you break a 30-day record?`;
    return `${d.longestStreakDays} days is elite-level consistency. Impressive.`;
  },
  exercisesThisWeek: (d) => {
    if (d.exercisesThisWeekCount === 0) return 'No movements logged yet this week. Start your first session.';
    if (d.exercisesThisWeekCount < 10) return 'Building variety. More exercises means broader muscle stimulus.';
    if (d.exercisesThisWeekCount < 20) return 'Good movement variety this week.';
    return `${d.exercisesThisWeekCount} unique movements. High-volume training week.`;
  },
  consistencyPct: (d) => {
    if (d.consistencyPct === 0) return 'No sessions logged in the last 4 weeks. Your journey starts now.';
    if (d.consistencyPct < 50) return 'Below target. Small improvements in consistency compound fast.';
    if (d.consistencyPct < 80) return 'Making progress. Aim to hit your target every week.';
    if (d.consistencyPct < 100) return 'Strong consistency. You\'re close to a perfect run.';
    return '100% — you\'ve hit your target every week for a month. Elite.';
  },
  restingHeartRate: (d) => {
    if (!d.healthConnected) return null;
    if (d.heartRate === null) return 'No heart rate data available yet.';
    if (d.heartRate < 50) return 'Athletic resting HR. Your cardiovascular fitness is excellent.';
    if (d.heartRate < 60) return 'Very good resting HR. Well-conditioned cardiovascular system.';
    if (d.heartRate < 70) return 'Normal resting HR. Consistent training can lower this over time.';
    return 'Slightly elevated. Sleep, hydration, and stress can all affect resting HR.';
  },
  bodyWeight: (d) => {
    if (d.bodyWeight === null) return 'No weight logged yet. Tap "Update Weight" to add your current weight.';
    return 'Tracking body weight over time helps measure progress toward your physique goals.';
  },
};

export default function MetricDetailSheet({
  visible,
  slotIndex: slotProp,
  metricKey: keyProp,
  slotInput,
  onClose,
  onChangeMetric,
}: Props) {
  const { colors, accent } = useZealTheme();
  const { setWeight } = useAppContext();

  // Keeps the last metric on screen while the sheet slides away.
  const last = useRef({ slotIndex: slotProp, metricKey: keyProp });
  if (slotProp !== null && keyProp !== null) last.current = { slotIndex: slotProp, metricKey: keyProp };
  const { slotIndex, metricKey } = last.current;

  // Body weight editing state
  const [editingWeight, setEditingWeight] = useState(false);
  const [weightInput, setWeightInput] = useState('');

  useEffect(() => {
    if (visible && slotIndex !== null && metricKey !== null) {
      // Reset weight editing when opening
      setEditingWeight(false);
      setWeightInput(slotInput.bodyWeight !== null ? String(slotInput.bodyWeight) : '');
    }
  }, [visible, slotIndex, metricKey]);

  const handleSaveWeight = useCallback(() => {
    const parsed = parseFloat(weightInput);
    if (!isNaN(parsed) && parsed > 0) {
      setWeight(Math.round(parsed));
    }
    Keyboard.dismiss();
    setEditingWeight(false);
  }, [weightInput, setWeight]);

  const def = metricKey ? (getMetricDef(metricKey) ?? null) : null;
  const resolved = metricKey ? resolveMetricValue(metricKey, slotInput) : null;
  const explainer = metricKey ? (METRIC_EXPLAINER[metricKey] ?? null) : null;
  const contextFn = metricKey ? (METRIC_CONTEXT[metricKey] ?? null) : null;
  const contextText = contextFn ? contextFn(slotInput) : null;

  const handleChange = () => {
    if (slotIndex === null) return;
    onClose();
    // Wait for this sheet to finish closing before the picker opens.
    setTimeout(() => onChangeMetric(slotIndex), 500);
  };

  if (!def || !resolved) return null;

  const isWeight = metricKey === 'bodyWeight' && !resolved.needsHealth;

  return (
    <Drawer
      visible={visible && keyProp !== null}
      onClose={onClose}
      title={def.label}
      stackBehavior="push"
      hasTextInput
      rightContent={
        slotIndex !== null ? (
          <DrawerHeaderButton title="Change" kind="secondary" onPress={handleChange} testID="metric-change">
            <TouchableOpacity onPress={handleChange} activeOpacity={0.7} hitSlop={8}>
              <Text style={[styles.changeText, { color: accent }]}>Change</Text>
            </TouchableOpacity>
          </DrawerHeaderButton>
        ) : undefined
      }
    >
      <GroupedSection
        footer={resolved.needsHealth ? 'Connect Apple Health or Health Connect in Settings to see this.' : undefined}
      >
        <View style={styles.valueRow}>
          <View style={[styles.iconCircle, { backgroundColor: withAlpha(accent, 0.13) }]}>
            <PlatformIcon
              name={def.icon as AppIconName}
              size={22}
              color={resolved.needsHealth ? colors.textSecondary : accent}
              strokeWidth={1.8}
            />
          </View>
          <View>
            <Text style={[styles.bigValue, { color: resolved.needsHealth ? colors.textSecondary : colors.text }]}>
              {resolved.needsHealth ? '—' : resolved.value}
            </Text>
            {resolved.needsHealth ? null : (
              <Text style={[styles.bigUnit, { color: colors.textSecondary }]}>{resolved.unit}</Text>
            )}
          </View>
        </View>
        {isWeight && editingWeight ? (
          <FieldRow
            label="New weight"
            unit="lb"
            value={weightInput}
            onChangeText={setWeightInput}
            keyboardType="decimal-pad"
            placeholder="0"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSaveWeight}
          />
        ) : null}
        {isWeight ? (
          editingWeight ? (
            <ListRow label="Save weight" onPress={handleSaveWeight} />
          ) : (
            <ListRow
              label="Update weight"
              icon="pencil"
              onPress={() => {
                setWeightInput(slotInput.bodyWeight !== null ? String(slotInput.bodyWeight) : '');
                setEditingWeight(true);
              }}
            />
          )
        ) : null}
      </GroupedSection>

      {contextText ? (
        <GroupedSection>
          <View style={styles.block}>
            <Text style={[styles.body, { color: colors.text }]}>{contextText}</Text>
          </View>
        </GroupedSection>
      ) : null}

      {explainer ? (
        <GroupedSection title="How this is calculated">
          <View style={styles.block}>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{explainer}</Text>
          </View>
        </GroupedSection>
      ) : null}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  changeText: { ...text.headline },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: 18,
  },
  iconCircle: { width: 50, height: 50, borderRadius: radiusStep.r25, alignItems: 'center', justifyContent: 'center' },
  bigValue: { ...text.bigNumber },
  bigUnit: { ...text.footnote },
  block: { paddingHorizontal: drawerNative.rowPaddingH, paddingVertical: 16 },
  body: { ...text.subhead },
});
