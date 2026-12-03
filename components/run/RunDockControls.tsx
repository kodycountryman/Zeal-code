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
import { WHITE, INK_DARK, BRAND_ORANGE, white, black, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep } from '@/theme/shape';

// The bottom bar during a live run, drawn where "+" otherwise sits:
//   running  → Pause, with a smaller red End beside it (press and hold to end)
//   paused   → orange Resume, End beside it
// Holding End fills a ring and finishes the run when it closes, so there is no
// confirm dialog to dismiss. Starting a run is the Start Run button on the Run tab.

const HOLD_MS = 900;
const END_SIZE = 46;
const RING_R = 21;
const RING_C = 2 * Math.PI * RING_R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function RunDockControls({ size = 62 }: { size?: number }) {
  const { isDark } = useZealTheme();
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
    strokeDashoffset: RING_C * (1 - progress.value),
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

  return (
    <View style={[styles.row, { height: size }]} pointerEvents="box-none">
      <Animated.View entering={ZoomIn.duration(220)} exiting={ZoomOut.duration(160)}>
        <Pressable
          style={styles.endWrap}
          onPressIn={holdStart}
          onPressOut={holdCancel}
          testID="run-stop-button"
          accessibilityRole="button"
          accessibilityLabel="End run"
          accessibilityHint="Press and hold to end the run"
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => finish()}
          hitSlop={8}
        >
          <GlassView
            interactive
            intensity={isDark ? 70 : 55}
            tint={tint}
            tintColor={withAlpha(swatch.iosRed, 0.55)}
            style={[styles.endCircle, { backgroundColor: isDark ? withAlpha(swatch.iosRed, 0.5) : withAlpha(swatch.iosRed, 0.8) }]}
          >
            <View style={styles.stopGlyph} />
          </GlassView>
          <Svg width={END_SIZE + 8} height={END_SIZE + 8} style={styles.ring} pointerEvents="none">
            <AnimatedCircle
              cx={(END_SIZE + 8) / 2}
              cy={(END_SIZE + 8) / 2}
              r={RING_R + 2}
              stroke={WHITE}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${RING_C} ${RING_C}`}
              animatedProps={ringProps}
              rotation={-90}
              originX={(END_SIZE + 8) / 2}
              originY={(END_SIZE + 8) / 2}
            />
          </Svg>
        </Pressable>
      </Animated.View>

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
          tintColor={isPaused ? BRAND_ORANGE : undefined}
          style={[
            { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
            {
              backgroundColor: isPaused
                ? BRAND_ORANGE
                : isDark
                  ? white(0.1)
                  : black(0.06),
            },
          ]}
        >
          <PlatformIcon
            name={mainIcon}
            size={26}
            color={isPaused || isDark ? WHITE : INK_DARK}
            fill={isPaused || isDark ? WHITE : INK_DARK}
          />
        </GlassView>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  endWrap: {
    width: END_SIZE + 8,
    height: END_SIZE + 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endCircle: {
    width: END_SIZE,
    height: END_SIZE,
    borderRadius: END_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  stopGlyph: {
    width: 14,
    height: 14,
    borderRadius: radiusStep.r3_5,
    backgroundColor: WHITE,
  },
});
