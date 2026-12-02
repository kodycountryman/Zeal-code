import React, { memo, useEffect, useState, type ReactNode } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useTrain, type TrainMode } from '@/context/TrainContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import { SegmentedControl, isSegmentedControlAvailable } from '@/modules/zeal-native-sheet/src';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { SEMANTIC } from '@/theme';

/**
 * The Train tab's mode-switcher. One pill containing two icons
 * (dumbbell | figure-run), with a sliding circular indicator that springs to
 * whichever mode is active — a mini echo of the FloatingDock's active bubble.
 *
 * Each icon carries a small status dot indicating the off-screen mode's state:
 *   - Orange pulse → that mode has an active session right now
 *   - Green dot    → that mode has been completed today
 *   - No dot       → that mode is idle (nothing started/completed today)
 *
 * The currently-active icon never gets a status dot — you're already looking
 * at it, so the status is implied by the visible screen.
 *
 * Suppressed on hybrid days (TrainContext.isHybridToday) because the layout
 * switches to a stacked-cards view with no toggle needed.
 */

// Timing curve tuned to match the TrainScreen content slide exactly so the
// bubble, content, and header elements all land on the same frame. Using
// `withTiming` (not `withSpring`) because the spring's overshoot made the
// bubble briefly pass its target and recoil — read as a "bounce back to the
// other slot" glitch by the user.
const BUBBLE_DURATION_MS = 300;
const BUBBLE_EASING = Easing.out(Easing.cubic);

// The dock-style bubble (inset 2 inside the pill) is slightly larger than the
// 30pt slot, so it overhangs each side of the slot by this much.
const BUBBLE_OVERHANG = 2;

const MODES: TrainMode[] = ['workout', 'run'];

interface ModeToggleIconsProps {
  /**
   * Optional content rendered inside the same glass container, after the two
   * mode icons (the Train header uses it for the Run-mode settings gear). The
   * wrapper's animated style drives its width/opacity, so the container grows
   * and shrinks with it. JS (pre-iOS 27) path only.
   */
  trailing?: ReactNode;
  trailingStyle?: StyleProp<ViewStyle>;
}

function ModeToggleIcons({ trailing, trailingStyle }: ModeToggleIconsProps = {}) {
  const native27 = useNativeUI('controls');
  const { colors, accent, isDark } = useZealTheme();
  const { mode, setMode, isHybridToday } = useTrain();
  const tracking = useWorkoutTracking();
  const run = useRun();

  const workoutActive = tracking.isWorkoutActive;
  const runActive = run.status === 'running' || run.status === 'paused';

  const workoutDoneToday = !workoutActive && tracking.todayLogs.length > 0;
  const runDoneToday =
    !runActive &&
    run.runHistory.some((r) => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return r.date === today;
    });

  const handleTap = (next: TrainMode) => {
    if (next === mode) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setMode(next);
  };

  // ── Sliding bubble measurement ──────────────────────────────────────────
  // We capture each slot's x offset on first layout, then animate a shared
  // value between [0, 1] where the two endpoints index into the measured
  // offsets. Same measurement pattern as FloatingDock.
  const [slotXOffsets, setSlotXOffsets] = useState<number[]>([0, 0]);
  const [slotWidth, setSlotWidth] = useState(0);

  const handleSlotLayout = (index: number) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setSlotXOffsets((prev) => {
      if (prev[index] === x) return prev;
      const next = [...prev];
      next[index] = x;
      return next;
    });
    if (width > 0) setSlotWidth(width);
  };

  const bubbleX = useSharedValue(0);
  useEffect(() => {
    const targetIdx = MODES.indexOf(mode);
    const targetX = slotXOffsets[targetIdx] ?? 0;
    bubbleX.value = withTiming(targetX - BUBBLE_OVERHANG, { duration: BUBBLE_DURATION_MS, easing: BUBBLE_EASING });
  }, [mode, slotXOffsets, bubbleX]);

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: bubbleX.value }],
  }));

  if (isHybridToday) return null;

  // iOS 27+: the system segmented control. No JS-animated bubble or onLayout
  // measuring, which fought the native navigation bar and made taps unreliable.
  if (native27 && isSegmentedControlAvailable) {
    const dotFor = (target: TrainMode): StatusDotState => {
      if (mode === target) return 'none'; // you're already looking at it
      if (target === 'workout') return workoutActive ? 'active' : workoutDoneToday ? 'done' : 'none';
      return runActive ? 'active' : runDoneToday ? 'done' : 'none';
    };
    return (
      <View style={styles.nativeToggle}>
        <SegmentedControl
          items={[
            { symbol: 'dumbbell.fill', label: `Workout mode${mode === 'workout' ? ', selected' : ''}` },
            { symbol: 'figure.run', label: `Run mode${mode === 'run' ? ', selected' : ''}` },
          ]}
          selectedIndex={MODES.indexOf(mode)}
          tint={accent}
          onChange={(index) => {
            const next = MODES[index];
            if (next && next !== mode) setMode(next);
          }}
          style={styles.nativeToggle}
        />
        <StatusDotOverlay state={dotFor('workout')} accentColor={accent} style={styles.dotWorkout} />
        <StatusDotOverlay state={dotFor('run')} accentColor={accent} style={styles.dotRun} />
      </View>
    );
  }

  // Same glass container + selected-bubble tokens as FloatingDock, so the
  // header toggle reads as a miniature of the dock (no extra layers).
  return (
    <GlassView
      intensity={isDark ? 70 : 55}
      tint={isDark ? 'dark' : 'light'}
      style={[styles.pill, { borderColor: colors.glass.controlStrong, shadowColor: colors.shadow }]}
    >
      {/* Sliding indicator — pointer-events off so taps pass through to the
          underlying slot buttons. Only renders once we've measured the
          slots to avoid flashing a bubble at x=0 on first paint. */}
      {slotWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bubble,
            {
              width: slotWidth + BUBBLE_OVERHANG * 2,
              backgroundColor: isDark ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.70)',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.50)',
              shadowColor: accent,
            },
            bubbleStyle,
          ]}
        />
      )}

      <ModeSlot
        iconName="dumbbell"
        selected={mode === 'workout'}
        accentColor={accent}
        mutedColor={colors.textMuted}
        onPress={() => handleTap('workout')}
        onLayout={handleSlotLayout(0)}
        statusDot={
          mode === 'workout'
            ? 'none'
            : workoutActive
              ? 'active'
              : workoutDoneToday
                ? 'done'
                : 'none'
        }
        testID="train-toggle-workout"
        accessibilityLabel={`Workout mode${mode === 'workout' ? ', selected' : ''}`}
      />
      <ModeSlot
        iconName="figure-run"
        selected={mode === 'run'}
        accentColor={accent}
        mutedColor={colors.textMuted}
        onPress={() => handleTap('run')}
        onLayout={handleSlotLayout(1)}
        statusDot={
          mode === 'run'
            ? 'none'
            : runActive
              ? 'active'
              : runDoneToday
                ? 'done'
                : 'none'
        }
        testID="train-toggle-run"
        accessibilityLabel={`Run mode${mode === 'run' ? ', selected' : ''}`}
      />
      {trailing != null && (
        <Animated.View style={[styles.trailing, trailingStyle]}>{trailing}</Animated.View>
      )}
    </GlassView>
  );
}

export default memo(ModeToggleIcons);

// ─── StatusDotOverlay (iOS 27+: dot drawn over a native segment) ─────────────

type StatusDotState = 'none' | 'active' | 'done';

function StatusDotOverlay({
  state,
  accentColor,
  style,
}: {
  state: StatusDotState;
  accentColor: string;
  style: object;
}) {
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(1);
  useEffect(() => {
    if (state !== 'active') return;
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.6, { duration: 600, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.in(Easing.ease) }),
      ),
      -1,
      false,
    );
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.35, { duration: 600, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.in(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [state, pulseScale, pulseOpacity]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  if (state === 'none') return null;
  if (state === 'done') {
    return <View pointerEvents="none" style={[styles.dot, style, { backgroundColor: SEMANTIC.success }]} />;
  }
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.dot, style, { backgroundColor: accentColor }, pulseStyle]}
    />
  );
}

// ─── ModeSlot (single icon inside the pill with optional status dot + pulse)

interface ModeSlotProps {
  iconName: 'dumbbell' | 'figure-run';
  selected: boolean;
  accentColor: string;
  mutedColor: string;
  onPress: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
  statusDot: 'none' | 'active' | 'done';
  testID?: string;
  accessibilityLabel?: string;
}

function ModeSlot({
  iconName,
  selected,
  accentColor,
  mutedColor,
  onPress,
  onLayout,
  statusDot,
  testID,
  accessibilityLabel,
}: ModeSlotProps) {
  // Status-dot pulse (unchanged from prior implementation).
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(1);
  useEffect(() => {
    if (statusDot !== 'active') return;
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1.6, { duration: 600, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.in(Easing.ease) }),
      ),
      -1,
      false,
    );
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.35, { duration: 600, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 600, easing: Easing.in(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [statusDot, pulseScale, pulseOpacity]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const iconColor = selected ? accentColor : mutedColor;

  return (
    <TouchableOpacity
      onPress={onPress}
      onLayout={onLayout}
      activeOpacity={0.7}
      style={styles.slot}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
    >
      {/* Bold, solid glyphs like the dock. SF Symbols has a `.fill` dumbbell; the run
          figure has no fill variant because it is already a solid glyph. */}
      <PlatformIcon
        name={iconName}
        size={19}
        color={iconColor}
        strokeWidth={selected ? 2.5 : 2.25}
        fill={iconName === 'dumbbell' ? iconColor : undefined}
      />
      {statusDot === 'active' && (
        <Animated.View style={[styles.dot, { backgroundColor: accentColor }, pulseStyle]} />
      )}
      {statusDot === 'done' && <View style={[styles.dot, { backgroundColor: SEMANTIC.success }]} />}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // iOS 27+ native segmented control box, and where each segment's status dot sits.
  nativeToggle: {
    width: 96,
    height: 34,
  },
  dotWorkout: {
    top: 4,
    left: 38,
    right: undefined,
  },
  dotRun: {
    top: 4,
    left: undefined,
    right: 6,
  },
  // Mirrors FloatingDock's `pill` (glass, border, radius, shadow).
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 10,
  },
  // Mirrors FloatingDock's `activeBubble` (inset 2 top/bottom).
  bubble: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 0,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  // Wrapper for the optional trailing content (width/opacity animated by the caller).
  trailing: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  slot: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    // Explicit z-index above bubble so icon + status dot render on top.
    zIndex: 1,
  },
  dot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
