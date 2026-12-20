import React, { useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, useWorkoutElapsed } from '@/context/WorkoutTrackingContext';
import { useTourTarget } from '@/context/AppTourContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import NativeHeaderScreen from '@/components/NativeHeaderScreen';
import { GlassButton } from '@/modules/zeal-native-sheet/src';
import { IS_IOS_27 } from '@/constants/platform';
import { text } from '@/theme/type';
import { radius, space } from '@/theme/shape';
import { WorkoutScreen, openWorkoutProfileDrawer, openWorkoutFocus, openWorkoutSettings } from './workout';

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
          size="small"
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
      style={[styles.focusPill, { backgroundColor: colors.card }]}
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
  const { activePlan, activeRunPlan } = useAppContext();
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

  // ── Occasional "Start a Plan" nudge ────────────────────────────────────
  // The Home-screen CTA was removed; instead, when the user has no active
  // plan at all, every 4th visit to this tab (starting with the 3rd) opens
  // the plan chooser. Counter persists across sessions. Guard values are
  // read through a ref so the effect fires once per tab focus, not again
  // when the chooser closes.
  const nudgeStateRef = useRef({ skip: false, setPlanChooserVisible: tracking.setPlanChooserVisible });
  nudgeStateRef.current = {
    skip:
      mode === 'run' ||
      !!activePlan ||
      !!activeRunPlan ||
      tracking.isWorkoutActive ||
      tracking.planChooserVisible,
    setPlanChooserVisible: tracking.setPlanChooserVisible,
  };
  useFocusEffect(
    useCallback(() => {
      if (nudgeStateRef.current.skip) return;
      let cancelled = false;
      (async () => {
        const raw = await AsyncStorage.getItem('train_plan_nudge_visits');
        const count = (parseInt(raw ?? '0', 10) || 0) + 1;
        AsyncStorage.setItem('train_plan_nudge_visits', String(count)).catch(() => {});
        if (cancelled || count % 4 !== 3) return;
        setTimeout(() => {
          if (!cancelled && !nudgeStateRef.current.skip) nudgeStateRef.current.setPlanChooserVisible(true);
        }, 600);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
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
      onAvatarPress={openWorkoutProfileDrawer}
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
});
