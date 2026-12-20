import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useRunDock } from '@/services/runDock';
import { WHITE, INK_DARK, white, black, getContrastTextColor } from '@/theme/color';

// The bottom bar during a live run, drawn where "+" otherwise sits:
//   running  → Pause, then a blue check to finish (press and hold)
//   paused   → blue Resume, outlined check beside it
// Holding the check fills a ring and finishes the run when it closes, so there is no
// confirm dialog to dismiss. Starting a run is the Start Run button on the Run tab.

const HOLD_MS = 900;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function RunDockControls({ size = 62 }: { size?: number }) {
  const { isDark, accent } = useZealTheme();
  const fin = size;
  const ringR = fin / 2 - 3;
  const ringC = 2 * Math.PI * ringR;
  const run = useRun();
  const end = useRunDock((s) => s.end);
  const progress = useSharedValue(0);

  const isPaused = run.status === 'paused';
  const live = run.status === 'running' || isPaused;
  const tint = isDark ? 'dark' : 'light';

  const finish = useCallback(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    end?.();
  }, [end]);

  const holdStart = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    progress.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (done) => {
      if (done) {
        progress.value = 0;
        runOnJS(finish)();
      }
    });
  }, [progress, finish]);

  const holdCancel = useCallback(() => {
    progress.value = withTiming(0, { duration: 180 });
  }, [progress]);

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: ringC * (1 - progress.value),
    opacity: progress.value > 0.01 ? 1 : 0,
  }));

  const onMain = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (isPaused) run.resumeRun();
    else run.pauseRun();
  }, [isPaused, run]);

  const mainIcon = isPaused ? 'play' : 'pause';
  const mainLabel = isPaused ? 'Resume run' : 'Pause run';

  // The post-run summary has its own Save / Discard buttons.
  if (!live) return null;

  const finishInk = getContrastTextColor(accent);

  return (
    <View style={[styles.row, { height: size }]} pointerEvents="box-none">
      <Pressable
        onPress={onMain}
        testID="run-pause-resume-button"
        accessibilityRole="button"
        accessibilityLabel={mainLabel}
      >
        <GlassView
          interactive
          intensity={isDark ? 70 : 55}
          tint={tint}
          tintColor={isPaused ? accent : undefined}
          style={[
            { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
            { backgroundColor: isPaused ? accent : isDark ? white(0.1) : black(0.06) },
          ]}
        >
          <PlatformIcon
            name={mainIcon}
            size={26}
            color={isPaused ? finishInk : isDark ? WHITE : INK_DARK}
            fill={isPaused ? finishInk : isDark ? WHITE : INK_DARK}
          />
        </GlassView>
      </Pressable>

      <Animated.View entering={ZoomIn.duration(220)} exiting={ZoomOut.duration(160)}>
        <Pressable
          onPressIn={holdStart}
          onPressOut={holdCancel}
          testID="run-stop-button"
          accessibilityRole="button"
          accessibilityLabel="Finish run"
          accessibilityHint="Press and hold to finish the run"
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => finish()}
          hitSlop={8}
        >
          <GlassView
            interactive
            intensity={isDark ? 70 : 55}
            tint={tint}
            tintColor={isPaused ? undefined : accent}
            style={[
              { width: fin, height: fin, borderRadius: fin / 2, alignItems: 'center', justifyContent: 'center' },
              isPaused
                ? { backgroundColor: isDark ? white(0.1) : black(0.06), borderWidth: 2, borderColor: accent }
                : { backgroundColor: accent },
            ]}
          >
            <PlatformIcon name="check" size={30} strokeWidth={3.6} color={isPaused ? accent : finishInk} />
          </GlassView>
          <Svg width={fin} height={fin} style={styles.ring} pointerEvents="none">
            <AnimatedCircle
              cx={fin / 2}
              cy={fin / 2}
              r={ringR}
              stroke={isPaused ? accent : finishInk}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${ringC} ${ringC}`}
              animatedProps={ringProps}
              rotation={-90}
              originX={fin / 2}
              originY={fin / 2}
            />
          </Svg>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
