import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Card } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { actionFill, onFill } from '@/theme/packs';
import { useSeventyFiveHard } from '@/context/SeventyFiveHardContext';
import {
  OUTDOOR_ACTIVITIES,
  OUTDOOR_DURATION_OPTIONS,
  type OutdoorActivity,
} from '@/services/seventyFiveHardTypes';
import { BRAND_ORANGE, ON_ACCENT, withAlpha, radius, circle, text, TYPE_SIZE, FONT } from '@/theme';
import { confirm } from '@/services/confirm';

// Phase 11: activities that benefit from GPS tracking go through the Run engine.
const GPS_ACTIVITIES = new Set<OutdoorActivity>(['Walk', 'Run', 'Hike', 'Bike']);


const ACTIVITY_ICONS: Record<string, string> = {
  Walk: 'footprints',
  Run: 'zap',
  Hike: 'mountain',
  Bike: 'bike',
  Swim: 'waves',
  Sport: 'trophy',
  Yoga: 'person-standing',
  Other: 'ellipsis',
};

type Mode = 'choice' | 'timer' | 'manual' | 'log';

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function OutdoorWorkoutCard() {
  const { colors, look } = useZealTheme();
  const GREEN = colors.status.success;
  const { todayChecklist, state, setOutdoorConfig, markOutdoorComplete, unmarkOutdoorComplete } = useSeventyFiveHard();

  const [selectedActivity, setSelectedActivity] = useState<OutdoorActivity | null>(
    state?.outdoor2Config?.activity ?? null
  );
  const [selectedDuration, setSelectedDuration] = useState<number>(
    state?.outdoor2Config?.duration ?? 45
  );
  const [mode, setMode] = useState<Mode | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [logDistance, setLogDistance] = useState('');
  const [logHeartRate, setLogHeartRate] = useState('');
  const [logCalories, setLogCalories] = useState('');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isComplete = todayChecklist.workout2Complete;
  const isConfigured = !!state?.outdoor2Config;

  // Clean up interval on unmount
  useEffect(() => {
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  const handleSelectActivity = (act: OutdoorActivity) => {
    setSelectedActivity(act);
    setMode('choice');
    Haptics.selectionAsync().catch(() => {});
  };

  const handleStartTimer = () => {
    setElapsed(0);
    setMode('timer');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    intervalRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
  };

  const handleStopTimer = () => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    const minutes = Math.max(1, Math.round(elapsed / 60));
    setSelectedDuration(minutes);
    setMode('log');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const handleAlreadyDone = () => {
    setMode('manual');
    Haptics.selectionAsync().catch(() => {});
  };

  const handleConfirmActivity = () => {
    if (!selectedActivity) return;
    setMode('log');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const handleLogComplete = () => {
    if (!selectedActivity) return;
    setOutdoorConfig(selectedActivity, selectedDuration);
    markOutdoorComplete();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const handleMarkComplete = () => {
    markOutdoorComplete();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const handleUnlog = () => {
    void confirm({ title: 'Remove Outdoor Workout?', message: 'This will unmark your second workout for today.', confirmLabel: 'Remove', destructive: true }).then((yes) => {
      if (!yes) return;
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
      unmarkOutdoorComplete();
      setSelectedActivity(null);
      setSelectedDuration(45);
      setMode(null);
      setElapsed(0);
      setLogDistance('');
      setLogHeartRate('');
      setLogCalories('');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    });
  };

  // ── Completed state ──
  if (isComplete) {
    return (
      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={[styles.iconCircle, { backgroundColor: withAlpha(GREEN, 0.15) }]}>
              <PlatformIcon name="check" size={16} color={GREEN} strokeWidth={3} />
            </View>
            <View>
              <Text style={[styles.title, { color: GREEN }]}>Outdoor Workout</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {state?.outdoor2Config?.activity ?? 'Activity'} · {state?.outdoor2Config?.duration ?? 45} min
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleUnlog} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.6}>
            <PlatformIcon name="rotate-ccw" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </Card>
    );
  }

  // ── Configured — ready to mark complete ──
  if (isConfigured) {
    return (
      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <PlatformIcon name="sun" size={32} color={BRAND_ORANGE} />
            <View>
              <Text style={[styles.title, { color: colors.text }]}>Outdoor Workout</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {state?.outdoor2Config?.activity} · {state?.outdoor2Config?.duration} min
              </Text>
            </View>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: actionFill(look, BRAND_ORANGE) }]}
          onPress={handleMarkComplete}
          activeOpacity={0.85}
        >
          <PlatformIcon name="check" size={14} color={onFill(look, ON_ACCENT)} strokeWidth={3} />
          <Text style={[styles.actionBtnText, { color: onFill(look, ON_ACCENT) }]}>Mark Complete</Text>
        </TouchableOpacity>
      </Card>
    );
  }

  // ── Not configured — show picker ──
  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <PlatformIcon name="sun" size={32} color={BRAND_ORANGE} />
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Outdoor Workout</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Choose your activity (45 min+)</Text>
          </View>
        </View>
      </View>

      {/* Activity chips */}
      <View style={styles.chipWrap}>
        {OUTDOOR_ACTIVITIES.map((act) => {
          const isSelected = selectedActivity === act;
          return (
            <TouchableOpacity
              key={act}
              style={[
                styles.activityChip,
                { borderColor: isSelected ? colors.text : colors.border },
                isSelected && { backgroundColor: withAlpha(colors.text, 0.12) },
              ]}
              onPress={() => handleSelectActivity(act)}
              activeOpacity={0.7}
            >
              <PlatformIcon
                name={ACTIVITY_ICONS[act] as any ?? 'activity'}
                size={14}
                color={isSelected ? colors.text : colors.textSecondary}
              />
              <Text style={[styles.chipText, { color: isSelected ? colors.text : colors.text }]}>{act}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Divider */}
      {!!selectedActivity && (
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
      )}

      {/* Choice buttons — Track with GPS (when applicable) / Start Timer / Already Done */}
      {mode === 'choice' && (
        <>
          {/* Phase 11: For Walk/Run/Hike/Bike, surface a GPS-tracked option that
              hands off to the Run engine — same map, route, pace, share card. */}
          {selectedActivity && GPS_ACTIVITIES.has(selectedActivity) && (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: actionFill(look, BRAND_ORANGE) }]}
              onPress={() => {
                if (!selectedActivity) return;
                setOutdoorConfig(selectedActivity, selectedDuration);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                // Hand off to the Run tab, tagged so the run completion auto-marks
                // today's 75 Hard outdoor workout complete (handled in run.tsx).
                router.push(`/run?75hardOutdoor=${encodeURIComponent(selectedActivity)}`);
              }}
              activeOpacity={0.85}
              testID="outdoor-track-gps"
            >
              <PlatformIcon name="figure-run" size={14} color={onFill(look, ON_ACCENT)} strokeWidth={2.5} />
              <Text style={[styles.actionBtnText, { color: onFill(look, ON_ACCENT) }]}>Track with GPS</Text>
            </TouchableOpacity>
          )}
          <View style={styles.choiceRow}>
            <TouchableOpacity
              style={[styles.choiceBtn, { borderColor: colors.text, backgroundColor: withAlpha(colors.text, 0.08) }]}
              onPress={handleStartTimer}
              activeOpacity={0.8}
            >
              <PlatformIcon name="timer" size={15} color={colors.text} />
              <Text style={[styles.choiceBtnText, { color: colors.text }]}>Start Timer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.choiceBtn, { borderColor: colors.border }]}
              onPress={handleAlreadyDone}
              activeOpacity={0.8}
            >
              <PlatformIcon name="check-circle" size={15} color={colors.textSecondary} />
              <Text style={[styles.choiceBtnText, { color: colors.text }]}>Already Done</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Timer running */}
      {mode === 'timer' && (
        <View style={styles.timerSection}>
          <Text style={[styles.timerDisplay, { color: colors.text }]}>{formatTime(elapsed)}</Text>
          <Text style={[styles.timerLabel, { color: colors.textSecondary }]}>
            {selectedActivity} in progress
          </Text>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.text, marginTop: 4 }]}
            onPress={handleStopTimer}
            activeOpacity={0.85}
          >
            <PlatformIcon name="check" size={14} color={colors.background} strokeWidth={3} />
            <Text style={[styles.actionBtnText, { color: colors.background }]}>Stop & Log</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Manual — duration chips + confirm */}
      {mode === 'manual' && (
        <>
          <View style={styles.durationRow}>
            {OUTDOOR_DURATION_OPTIONS.map((d) => {
              const isSelected = selectedDuration === d;
              return (
                <TouchableOpacity
                  key={d}
                  style={[
                    styles.durationChip,
                    { borderColor: isSelected ? colors.text : colors.border },
                    isSelected && { backgroundColor: withAlpha(colors.text, 0.12) },
                  ]}
                  onPress={() => setSelectedDuration(d)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.durationText, { color: isSelected ? colors.text : colors.text }]}>
                    {d}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: withAlpha(colors.text, 0.12), borderWidth: 1, borderColor: colors.text }]}
            onPress={handleConfirmActivity}
            activeOpacity={0.85}
          >
            <PlatformIcon name="arrow-right" size={14} color={colors.text} strokeWidth={2.5} />
            <Text style={[styles.actionBtnText, { color: colors.text }]}>Next</Text>
          </TouchableOpacity>
        </>
      )}

      {/* Log data inputs */}
      {mode === 'log' && (
        <>
          <View style={styles.logSummary}>
            <Text style={[styles.logSummaryText, { color: colors.text }]}>
              {selectedActivity} · {selectedDuration} min
            </Text>
          </View>
          <View style={styles.logInputRow}>
            <View style={styles.logInputGroup}>
              <Text style={[styles.logInputLabel, { color: colors.textSecondary }]}>Distance</Text>
              <TextInput
                style={[styles.logInput, { color: colors.text, borderColor: colors.border, backgroundColor: `${colors.card}` }]}
                value={logDistance}
                onChangeText={setLogDistance}
                placeholder="mi"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
            </View>
            <View style={styles.logInputGroup}>
              <Text style={[styles.logInputLabel, { color: colors.textSecondary }]}>Avg HR</Text>
              <TextInput
                style={[styles.logInput, { color: colors.text, borderColor: colors.border, backgroundColor: `${colors.card}` }]}
                value={logHeartRate}
                onChangeText={setLogHeartRate}
                placeholder="bpm"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                returnKeyType="done"
              />
            </View>
            <View style={styles.logInputGroup}>
              <Text style={[styles.logInputLabel, { color: colors.textSecondary }]}>Calories</Text>
              <TextInput
                style={[styles.logInput, { color: colors.text, borderColor: colors.border, backgroundColor: `${colors.card}` }]}
                value={logCalories}
                onChangeText={setLogCalories}
                placeholder="cal"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                returnKeyType="done"
              />
            </View>
          </View>
          <Text style={[styles.logOptionalHint, { color: colors.textMuted }]}>All fields optional</Text>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: GREEN }]}
            onPress={handleLogComplete}
            activeOpacity={0.85}
          >
            <PlatformIcon name="check" size={14} color={onFill(look, ON_ACCENT)} strokeWidth={3} />
            <Text style={[styles.actionBtnText, { color: onFill(look, ON_ACCENT) }]}>Log Workout</Text>
          </TouchableOpacity>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    ...circle(40),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.bold,
  },
  subtitle: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.regular,
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  activityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipText: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.semibold,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: -2,
  },
  choiceRow: {
    flexDirection: 'row',
    gap: 10,
  },
  choiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 13,
  },
  choiceBtnText: {
    fontSize: TYPE_SIZE.small,
    ...FONT.semibold,
  },
  timerSection: {
    alignItems: 'center',
    gap: 4,
  },
  timerDisplay: {
    ...text.heroNumber,
  },
  timerLabel: {
    fontSize: TYPE_SIZE.caption,
    ...FONT.regular,
    marginBottom: 4,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  durationChip: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 10,
  },
  durationText: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.bold,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.pill,
    paddingVertical: 14,
    width: '100%',
  },
  actionBtnText: {
    color: ON_ACCENT,
    fontSize: TYPE_SIZE.small,
    ...FONT.bold,
  },
  logSummary: {
    alignItems: 'center',
  },
  logSummaryText: {
    fontSize: TYPE_SIZE.subhead,
    ...FONT.bold,
  },
  logInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  logInputGroup: {
    flex: 1,
    gap: 4,
  },
  logInputLabel: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.semibold,
    letterSpacing: 0.5,
  },
  logInput: {
    borderWidth: 1,
    borderRadius: radius.sub,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: TYPE_SIZE.subhead,
    ...FONT.semibold,
    textAlign: 'center',
  },
  logOptionalHint: {
    fontSize: TYPE_SIZE.mini,
    ...FONT.regular,
    textAlign: 'center',
    marginTop: -6,
  },
});
