import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { useTourTarget } from '@/context/AppTourContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import { GlassButton } from '@/modules/zeal-native-sheet/src';
import { IS_IOS_27 } from '@/constants/platform';
import { text } from '@/theme/type';
import { radius, space, TOUCH_MIN } from '@/theme/shape';
import { WorkoutScreen, openWorkoutFocus } from './workout';
import { openProfile, openWorkoutSettings } from '@/services/profileSheets';

function HeaderElapsedClock() {
  const { colors } = useZealTheme();
  const elapsed = useWorkoutElapsed();
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  const h = Math.floor(m / 60);
  const label =
    h > 0
      ? `${h}:${(m % 60).toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
      : `${m}:${s.toString().padStart(2, '0')}`;
  return <Text style={[styles.headerClockText, { color: colors.textSecondary }]}>{label}</Text>;
}

function SettingsGear() {
  const { colors } = useZealTheme();
  if (IS_IOS_27) {
    // A native glass button: React touch handling is unreliable inside a bar item.
    return (
      <GlassButton symbol="gearshape" kind="secondary" diameter={34}
        onPress={openWorkoutSettings} testID="workout-settings-button" accessibilityLabel="Workout settings" />
    );
  }
  return (
    <TouchableOpacity onPress={openWorkoutSettings} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Workout settings" testID="workout-settings-button">
      <PlatformIcon name="settings" size={20} color={colors.text} />
    </TouchableOpacity>
  );
}

function FocusPill() {
  const { colors, accent } = useZealTheme();
  const onPress = useCallback(() => openWorkoutFocus(), []);
  const tourRef = useTourTarget('train-focus-pill');
  if (IS_IOS_27) {
    // A native glass button: React touch handling is unreliable inside a bar item.
    return (
      <View ref={tourRef} collapsable={false}>
        <GlassButton
          title="Focus"
          symbol="scope"
          kind="secondary"
          style={styles.tall}
          onPress={onPress}
          testID="train-focus-pill"
          accessibilityLabel="Open Focus mode"
        />
      </View>
    );
  }
  return (
    <TouchableOpacity
      ref={tourRef as never}
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.focusPill, styles.tall, { backgroundColor: colors.card }]}
      accessibilityRole="button"
      accessibilityLabel="Open Focus mode"
      testID="train-focus-pill"
    >
      <PlatformIcon name="compass" size={14} color={accent} />
      <Text style={[styles.focusPillText, { color: colors.text }]}>Focus</Text>
    </TouchableOpacity>
  );
}

export default function TrainScreen() {
  const router = useRouter();
  const tracking = useWorkoutTracking();
  const { mode, '75hardOutdoor': outdoor } = useLocalSearchParams<{
    mode?: string;
    '75hardOutdoor'?: string;
  }>();

  useFocusEffect(
    useCallback(() => {
      if (mode !== 'run') return;
      // Clear the legacy query before navigating so a later Train tap stays here.
      router.setParams({ mode: undefined, '75hardOutdoor': undefined });
      if (!tracking.isWorkoutActive) {
        router.navigate({ pathname: '/run', params: outdoor ? { '75hardOutdoor': outdoor } : {} });
      }
    }, [mode, outdoor, router, tracking.isWorkoutActive]),
  );

  // The settings gear sits in the same place as on the Run tab; during a workout it gives way to the timer and Focus.
  const controls = (
    <View style={styles.controls}>
      {tracking.isWorkoutActive ? (
        <>
          <HeaderElapsedClock />
          <FocusPill />
        </>
      ) : (
        <SettingsGear />
      )}
    </View>
  );

  return (
    <NativeHeaderScreen
      title="Workout"
      leftTitle="Workout"
      onAvatarPress={openProfile}
      right={controls}
      transparentBar
    >
      <WorkoutScreen headerRight={controls} />
    </NativeHeaderScreen>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  headerClockText: { ...text.subhead, fontVariant: ['tabular-nums'] },
  focusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    borderRadius: radius.pill,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  focusPillText: text.footnote,
  // As tall as Back and View in Focus mode.
  tall: { height: TOUCH_MIN },
});
