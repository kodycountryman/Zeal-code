import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BreakerGlass } from '@/components/BreakerGlass';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, IOS_TEXT } from '@/constants/typography';

const VISIBLE_MS = 5500;

/** "Logged: Strength · 45 min  Undo" — shown after Log a Workout saves. */
export default function LoggedWorkoutToast() {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const insets = useSafeAreaInsets();
  const item = tracking.lastLoggedWorkout;
  const { setLastLoggedWorkout } = tracking;

  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setLastLoggedWorkout(null), VISIBLE_MS);
    return () => clearTimeout(t);
  }, [item, setLastLoggedWorkout]);

  if (!item) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom - 13, 8) + 78 }]}>
      <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(180)}>
        <BreakerGlass breaker="toastGlass" intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={[styles.toast, { backgroundColor: isDark ? 'rgba(38,38,38,0.94)' : 'rgba(255,255,255,0.94)' }]}>
          <PlatformIcon name="check-circle" size={20} color="#22c55e" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Logged</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>{item.summary}</Text>
          </View>
          <Pressable
            onPress={() => {
              tracking.removeWorkoutLog(item.id);
              setLastLoggedWorkout(null);
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Undo logged workout"
          >
            <Text style={[styles.undo, { color: accent }]}>Undo</Text>
          </Pressable>
        </BreakerGlass>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 20, zIndex: 50 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 26,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  title: { ...IOS_TEXT.callout, ...FONT.semibold },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 1 },
  undo: { ...IOS_TEXT.callout, ...FONT.semibold },
});
