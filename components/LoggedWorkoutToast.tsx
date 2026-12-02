// SHARED UI: toast. Look and timing live in theme/toast.ts: edit there to change every toast.
import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BreakerGlass } from '@/components/BreakerGlass';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { FONT, IOS_TEXT, toast as toastTheme, SEMANTIC } from '@/theme';


/** "Logged: Strength · 45 min  Undo" — shown after Log a Workout saves. */
export default function LoggedWorkoutToast() {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const insets = useSafeAreaInsets();
  const item = tracking.lastLoggedWorkout;
  const { setLastLoggedWorkout } = tracking;

  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => setLastLoggedWorkout(null), toastTheme.visibleMs);
    return () => clearTimeout(t);
  }, [item, setLastLoggedWorkout]);

  if (!item) return null;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom - 13, 8) + toastTheme.aboveDock }]}>
      <Animated.View entering={FadeInDown.duration(toastTheme.fadeInMs)} exiting={FadeOutDown.duration(toastTheme.fadeOutMs)}>
        <BreakerGlass breaker="toastGlass" intensity={isDark ? toastTheme.blur.dark : toastTheme.blur.light} tint={isDark ? 'dark' : 'light'} style={[styles.toast, { backgroundColor: isDark ? toastTheme.fill.dark : toastTheme.fill.light }]}>
          <PlatformIcon name="check-circle" size={20} color={SEMANTIC.success} />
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
    gap: toastTheme.gap,
    paddingHorizontal: toastTheme.paddingH,
    paddingVertical: toastTheme.paddingV,
    borderRadius: toastTheme.radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  title: { ...IOS_TEXT.callout, ...FONT.semibold },
  sub: { ...IOS_TEXT.footnote, ...FONT.regular, marginTop: 1 },
  undo: { ...IOS_TEXT.callout, ...FONT.semibold },
});
