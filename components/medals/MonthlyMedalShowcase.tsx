// The earned medal, full screen: it flips in, light crosses it, a drag tilts it, and it can be shared.
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '@/components/Button';
import { PlatformIcon } from '@/components/PlatformIcon';
import { Snowfall } from '@/components/advent/ChristmasEffects';
import MonthlyMedalArt from '@/components/medals/MonthlyMedalArt';
import ShareViewer from '@/components/share/ShareViewer';
import { medalShareText, medalSharePages, type ShareMedal } from '@/components/share/medalSharePages';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { medalTitle, runMiles, workoutDays, type MonthlyMedal } from '@/services/monthlyChallenge';
import { BLACK, MEDAL_SHARE, WHITE, white } from '@/theme/color';
import { SWIFT_REANIMATED_SPRING, duration, haptic } from '@/theme/motion';
import { GUTTER, TOUCH_MIN, circle, space } from '@/theme/shape';
import { FONT, TYPE_SIZE, text } from '@/theme/type';

const TILT = 35;

interface Props { medal: Pick<MonthlyMedal, 'kind' | 'month' | 'tier'>; onClose: () => void }

/**
 * One screen for however many medals are waiting: the next medal replaces the last inside it. Closing one
 * full-screen Modal while opening another can leave iOS with an invisible one that blocks every touch.
 */
export default function MonthlyMedalShowcase({ medal, onClose }: Props) {
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Showcase key={`${medal.kind}-${medal.month}-${medal.tier}`} medal={medal} onClose={onClose} />
    </Modal>
  );
}

function Showcase({ medal, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { runHistory } = useRun();
  const { workoutHistory } = useWorkoutTracking();
  const [sharing, setSharing] = useState(false);

  const value = medal.kind === 'run' ? runMiles(runHistory, medal.month) : workoutDays(workoutHistory, medal.month);
  const total = medal.kind === 'run' ? `${Math.round(value * 10) / 10} mi` : `${value} ${value === 1 ? 'day' : 'days'}`;
  const share: ShareMedal = { kind: 'monthly', challenge: medal.kind, month: medal.month, tier: medal.tier, total };
  const word = medal.tier.charAt(0).toUpperCase() + medal.tier.slice(1);

  const spin = useSharedValue(-540);
  const grow = useSharedValue(0.3);
  const shine = useSharedValue(0);
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => {
    const out = { duration: duration.medalFlip, easing: Easing.out(Easing.cubic) };
    spin.value = withTiming(0, out);
    grow.value = withTiming(1, out);
    shine.value = withDelay(duration.medalFlip, withTiming(1, { duration: duration.medalSweep }));
    const thump = setTimeout(haptic.success, duration.medalFlip - duration.quick);
    return () => clearTimeout(thump);
  }, [spin, grow, shine]);

  const drag = useMemo(() => {
    const settle = () => {
      tiltX.value = withSpring(0, SWIFT_REANIMATED_SPRING);
      tiltY.value = withSpring(0, SWIFT_REANIMATED_SPRING);
      shine.value = 0;
      shine.value = withTiming(1, { duration: duration.medalSweep });
    };
    const clamp = (n: number) => Math.max(-TILT, Math.min(TILT, n / 4));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        tiltY.value = clamp(g.dx);
        tiltX.value = -clamp(g.dy);
        // The light follows the finger.
        shine.value = 0.5 + tiltY.value / (TILT * 2);
      },
      onPanResponderRelease: settle,
      onPanResponderTerminate: settle,
    });
  }, [shine, tiltX, tiltY]);

  const medalStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${tiltX.value}deg` },
      { rotateY: `${spin.value + tiltY.value}deg` },
      { scale: grow.value },
    ],
  }));

  const rise = (order: number) => FadeInDown.delay(duration.medalFlip + order * duration.quick).duration(duration.slow);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + space[3] }]} testID="monthly-medal-showcase" accessibilityViewIsModal>
      {medal.month.endsWith('-01') || medal.month.endsWith('-12') ? <Snowfall height={height} count={28} slow={2} /> : null}
      <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close" testID="monthly-medal-done">
        <PlatformIcon name="x" size={space[5]} color={WHITE} />
      </Pressable>

      <View style={styles.stage}>
        <View {...drag.panHandlers}>
          <Animated.View style={medalStyle} accessible accessibilityLabel={`${word} medal`}>
            <MonthlyMedalArt kind={medal.kind} month={medal.month} tier={medal.tier} size={Math.min(width * 0.72, height * 0.4)} shine={shine} />
          </Animated.View>
        </View>
        <Animated.Text entering={rise(0)} style={[styles.word, { color: MEDAL_SHARE[medal.tier].word }]}>{word}</Animated.Text>
        <Animated.View entering={rise(1)} style={styles.lines}>
          <Text style={styles.name}>{medalTitle(medal)} {medal.kind === 'run' ? 'running' : 'workout'} challenge</Text>
          <Text style={styles.total}>{total}</Text>
        </Animated.View>
      </View>

      {/* No fade-in: a glass button drawn inside a fading parent comes out with no glass. */}
      <View style={styles.actions}>
        <Button label="Share" icon="image" size="lg" fullWidth onPress={() => setSharing(true)} testID="monthly-medal-share" />
      </View>
      <ShareViewer visible={sharing} onClose={() => setSharing(false)} pages={medalSharePages(share)} fallbackText={medalShareText(share)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BLACK },
  close: { ...circle(TOUCH_MIN), alignItems: 'center', justifyContent: 'center', backgroundColor: white(0.12), marginLeft: GUTTER, marginTop: space[2] },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], paddingHorizontal: GUTTER },
  word: { fontFamily: 'Outfit_800ExtraBold', fontSize: TYPE_SIZE.giant, letterSpacing: -2 },
  lines: { alignItems: 'center', gap: space[1] },
  name: { ...text.body, color: white(0.65), textAlign: 'center' },
  total: { ...FONT.bold, fontSize: TYPE_SIZE.title3, color: WHITE },
  actions: { paddingHorizontal: GUTTER },
});
