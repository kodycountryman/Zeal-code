import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useRunDock } from '@/services/runDock';

// The Run tab's round action, drawn where "+" lives on other tabs:
//   idle     → orange Play
//   running  → Pause, with a smaller red End beside it (press and hold to end)
//   paused   → orange Resume, End beside it
// Holding End fills a ring and finishes the run when it closes, so there is no
// confirm dialog to dismiss.

const BRAND_ORANGE = '#f87116';
const HOLD_MS = 900;
const END_SIZE = 46;
const RING_R = 21;
const RING_C = 2 * Math.PI * RING_R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function RunDockControls({ size = 62 }: { size?: number }) {
  const { isDark } = useZealTheme();
  const run = useRun();
  const start = useRunDock((s) => s.start);
  const end = useRunDock((s) => s.end);
  const candy = useRunDock((s) => s.candy);
  const typePill = useRunDock((s) => s.typePill);
  const { colors } = useZealTheme();
  const progress = useSharedValue(0);
  const { width: screenW } = useWindowDimensions();
  // Room between the tab pill (left edge 20 + ~172 wide) and the Play button, so the type pill never covers the tabs.
  const pillRoom = Math.max(70, screenW - 20 - 172 - 8 - size - 12 - 20);
  const tight = pillRoom < 130; // 430 pt+ phones keep the dot and hint

  const isIdle = run.status === 'idle';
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
    if (isIdle) start?.();
    else if (isPaused) run.resumeRun();
    else run.pauseRun();
  }, [isIdle, isPaused, start, run]);

  const mainOrange = isIdle || isPaused;
  const candyCane = candy && isIdle;
  const mainIcon = isIdle || isPaused ? 'play' : 'pause';
  const mainLabel = isIdle ? 'Start run' : isPaused ? 'Resume run' : 'Pause run';

  // The post-run summary has its own Save / Discard buttons.
  if (run.status === 'completed') return null;

  return (
    <View style={[styles.row, { height: size }]} pointerEvents="box-none">
      {isIdle && typePill && (
        // Top edge lines up with the tab pill and the Play button; a muted hint sits underneath.
        <View style={[styles.pillCol, { maxWidth: pillRoom }]} pointerEvents="box-none">
          <Pressable
            onPress={typePill.onPress}
            accessibilityRole="button"
            accessibilityLabel={`Run type: ${typePill.label}`}
            testID="run-type-pill"
          >
            <GlassView interactive intensity={isDark ? 70 : 55} tint={tint} style={[styles.typePill, tight && styles.typePillTight]}>
              {!tight && <View style={[styles.typeDot, { backgroundColor: typePill.color }]} />}
              <Text style={[styles.typePillText, { color: colors.text, flexShrink: 1 }]} numberOfLines={1} ellipsizeMode="tail">{typePill.label}</Text>
              <PlatformIcon name="chevron-down" size={13} color={colors.textMuted} />
            </GlassView>
          </Pressable>
          {!tight && <Text style={[styles.hint, { color: colors.textMuted }]} numberOfLines={1}>Tap Play to start run</Text>}
        </View>
      )}
      {live && (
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
              tintColor="rgba(255,59,48,0.55)"
              style={[styles.endCircle, { backgroundColor: isDark ? 'rgba(255,59,48,0.5)' : 'rgba(255,59,48,0.8)' }]}
            >
              <View style={styles.stopGlyph} />
            </GlassView>
            <Svg width={END_SIZE + 8} height={END_SIZE + 8} style={styles.ring} pointerEvents="none">
              <AnimatedCircle
                cx={(END_SIZE + 8) / 2}
                cy={(END_SIZE + 8) / 2}
                r={RING_R + 2}
                stroke="#ffffff"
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
      )}

      <Pressable
        onPress={onMain}
        testID={isIdle ? 'run-start-button' : 'run-pause-resume-button'}
        accessibilityRole="button"
        accessibilityLabel={mainLabel}
      >
        <GlassView
          interactive
          intensity={isDark ? 70 : 55}
          tint={tint}
          tintColor={mainOrange ? BRAND_ORANGE : undefined}
          style={[
            { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
            {
              backgroundColor: mainOrange
                ? BRAND_ORANGE
                : isDark
                  ? 'rgba(255,255,255,0.10)'
                  : 'rgba(0,0,0,0.06)',
            },
          ]}
        >
          {candyCane && <CandyCane size={size} />}
          <PlatformIcon
            name={mainIcon}
            size={26}
            color={mainOrange ? '#fff' : isDark ? '#fff' : '#111'}
            fill={mainOrange ? '#fff' : isDark ? '#fff' : '#111'}
          />
        </GlassView>
      </Pressable>
    </View>
  );
}

// Red and white diagonal stripes around a solid red center, so the play glyph stays readable.
function CandyCane({ size }: { size: number }) {
  const r = size / 2;
  const band = 11;
  const bands: string[] = [];
  // Diagonal bands (45 degrees) across the whole circle; every other one is drawn in white.
  for (let c = -size; c < size * 2; c += band * 2) {
    bands.push(`M ${c} 0 L ${c + band} 0 L ${c + band - size} ${size} L ${c - size} ${size} Z`);
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <ClipPath id="candyClip">
            <Circle cx={r} cy={r} r={r} />
          </ClipPath>
        </Defs>
        <G clipPath="url(#candyClip)">
          <Circle cx={r} cy={r} r={r} fill="#d4202c" />
          {bands.map((d, i) => (
            <Path key={i} d={d} fill="#ffffff" />
          ))}
        </G>
        <Circle cx={r} cy={r} r={r * 0.62} fill="#b3121e" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pillCol: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
    gap: 6,
  },
  typePill: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typePillTight: { paddingHorizontal: 10, gap: 6 },
  typeDot: { width: 9, height: 9, borderRadius: 5 },
  typePillText: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 12, paddingLeft: 6 },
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
    borderRadius: 3.5,
    backgroundColor: '#fff',
  },
});
