// SHARED UI: "Logged: ..." toast after Log a Workout saves. Looks come from components/ui/ToastView
// and theme/toast.ts: edit there to change every toast.
import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ToastView from '@/components/ui/ToastView';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { toast as toastTheme } from '@/theme';

/** "Logged: Strength · 45 min  Undo" — shown after Log a Workout saves. */
export default function LoggedWorkoutToast() {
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
        <ToastView
          kind="success"
          title="Logged"
          message={item.summary}
          actionLabel="Undo"
          actionAccessibilityLabel="Undo logged workout"
          onAction={() => {
            tracking.removeWorkoutLog(item.id);
            setLastLoggedWorkout(null);
          }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 20, zIndex: 50 },
});
