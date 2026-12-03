import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Card } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, IOS_TEXT } from '@/theme/type';
import { minutesLabel } from '@/utils/duration';
import { SEMANTIC } from '@/theme/color';
import { radiusStep } from '@/theme/shape';

/**
 * Workouts logged by hand today ("Log a Workout"). They're extra sessions: they
 * show here beside the planned workout instead of marking it complete.
 */
export default function LoggedTodayRows() {
  const { colors, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const logs = tracking.todayManualLogs;
  if (logs.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {logs.map((log) => (
        <Card padded={false}
          key={log.id}
          onPress={() => {
            tracking.setSelectedLogId(log.id);
            tracking.setWorkoutLogDetailVisible(true);
          }}
          style={styles.card}
        >
          <View style={styles.row}>
            <View style={styles.dot} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                Logged today · {log.workoutStyle}
              </Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
                {minutesLabel(log.duration)}{log.exercises.length > 0 ? ` · ${log.exercises.length} ${log.exercises.length === 1 ? 'exercise' : 'exercises'}` : ''}
                {log.trainingScore > 0 ? ` · +${log.trainingScore} score` : ''}
              </Text>
            </View>
            <PlatformIcon name="chevron-right" size={14} color={colors.textMuted} strokeWidth={2.6} />
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 12 },
  card: { borderRadius: radiusStep.r22 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, gap: 12 },
  dot: { width: 9, height: 9, borderRadius: radiusStep.r5, backgroundColor: SEMANTIC.success },
  title: { ...IOS_TEXT.callout, ...FONT.semibold },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 2 },
});
