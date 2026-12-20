import { useRun } from '@/context/RunContext';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import { FONT, IOS_TEXT } from '@/theme/type';
import { radius } from '@/theme/shape';

// ─────────────────────────────────────────────────────────────────
// Live-session helpers for the iOS 27+ bottom bar (see ZealTabBar.tsx): the
// "resume workout" row shown above the bar while a Live Track session runs.
// ─────────────────────────────────────────────────────────────────

// Same format as the FloatingDock resume pill.
function fmtElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useIsLiveSession(): boolean {
  const tracking = useWorkoutTracking();
  return tracking.isWorkoutActive && tracking.activeWorkout?.style === 'Freestyle';
}

/**
 * Content of the resume row while a Live Track session is running: tap to
 * return to it. The glass container is drawn by the caller.
 */
export function ResumeWorkoutAccessory() {
  const router = useRouter();
  const { colors, accent } = useZealTheme();
  const tracking = useWorkoutTracking();
  const isLiveSession = tracking.isWorkoutActive;

  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!isLiveSession) { setElapsed(0); return; }
    const id = setInterval(() => setElapsed(Math.floor(tracking.workoutElapsedRef.current)), 1000);
    return () => clearInterval(id);
  }, [isLiveSession, tracking.workoutElapsedRef]);

  // Pulsing dot — breathes while the session is live.
  const dotOpacity = useSharedValue(1);
  useEffect(() => {
    dotOpacity.value = isLiveSession ? withRepeat(withTiming(0.25, { duration: 900 }), -1, true) : 1;
  }, [isLiveSession, dotOpacity]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: dotOpacity.value }));

  const title = tracking.activeWorkout?.split ?? 'Live Workout';

  return (
    <Pressable
      onPress={() => router.push((tracking.activeWorkout?.style === 'Freestyle' ? '/live-track' : '/train?mode=workout') as any)}
      style={styles.accessory}
      accessibilityRole="button"
      accessibilityLabel={`Resume ${title}, ${fmtElapsed(elapsed)} elapsed`}
    >
      <Animated.View style={[styles.accessoryDot, { backgroundColor: accent }, dotStyle]} />
      <Text style={[styles.accessoryTitle, { color: colors.text }]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.accessoryTimer, { color: accent }]}>{fmtElapsed(elapsed)}</Text>
      <PlatformIcon name="chevron-up" size={13} color={colors.textSecondary} />
    </Pressable>
  );
}

export function ResumeRunAccessory() {
  const { liveMetrics } = useRun();
  const { colors, accent } = useZealTheme();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Resume run" testID="dock-resume-run" style={styles.accessory} onPress={() => router.navigate('/run')}>
      <PlatformIcon name="footprints" size={16} color={accent} />
      <Text style={[styles.accessoryTitle, { color: colors.text }]}>Resume run</Text>
      <Text style={[styles.accessoryTimer, { color: accent }]}>{fmtElapsed(liveMetrics.elapsedSeconds)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  accessory: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  accessoryDot: {
    width: 8,
    height: 8,
    borderRadius: radius.bar,
  },
  accessoryTitle: {
    flex: 1,
    ...IOS_TEXT.subheadline,
    ...FONT.semibold,
  },
  accessoryTimer: {
    ...IOS_TEXT.subheadline,
    ...FONT.semibold,
    fontVariant: ['tabular-nums'],
  },
});
