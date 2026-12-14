import React, { useCallback, useEffect, useRef, useState, memo } from 'react';
import { View, Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useZealTheme } from '@/context/AppContext';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { type RelationPropType } from 'react-native-gesture-handler/lib/typescript/components/utils';
import Animated, { interpolate, Extrapolation, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { BRAND_ORANGE } from '@/theme';
import { withAlpha } from '@/theme/color';
import { workoutAccent } from '@/theme/workout';
import { radius } from '@/theme/shape';

const BTN_W = 64;
const BTN_PAD = 8;
const REVEAL_W = BTN_W + BTN_PAD * 2;

interface Props {
  id: string;
  isOpen: boolean;
  onOpen: (id: string | null) => void;
  onDelete: () => void;
  /** Swipe right to log the set. Omit for a set that's already done. */
  onLog?: () => void;
  /** Accent for the log reveal. */
  logColor?: string;
  waitForGesture?: RelationPropType;
  children: React.ReactNode;
}

function DeleteButton({
  progress,
  onPress,
}: {
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const animStyle = useAnimatedStyle(() => {
    const scale = interpolate(progress.value, [0, 0.6, 1], [0.5, 1.05, 1], Extrapolation.CLAMP);
    const opacity = interpolate(progress.value, [0, 0.4, 1], [0, 0.9, 1], Extrapolation.CLAMP);
    return { transform: [{ scale }], opacity };
  });

  return (
    <Pressable
      style={({ pressed }) => [{
        width: BTN_W,
        height: '100%' as any,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(workoutAccent.iosRed, 0.15),
        borderRadius: radius.sub,
        borderWidth: 1,
        borderColor: withAlpha(workoutAccent.iosRed, 0.35),
      }, pressed && { opacity: 0.7 }]}
      onPress={onPress}
    >
      <Animated.View style={animStyle}>
        <PlatformIcon name="trash" size={17} color={withAlpha(workoutAccent.iosRed, 0.9)} strokeWidth={2} />
      </Animated.View>
    </Pressable>
  );
}

/** The reveal for swipe-to-log: a glass disc washed with the accent, scaling in as you drag. */
function LogReveal({ progress, color }: { progress: SharedValue<number>; color: string }) {
  const { isDark } = useZealTheme();
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.value, [0, 0.6, 1], [0.5, 1.05, 1], Extrapolation.CLAMP) }],
    opacity: interpolate(progress.value, [0, 0.4, 1], [0, 0.9, 1], Extrapolation.CLAMP),
  }));
  return (
    <View style={{ width: REVEAL_W, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={animStyle}>
        <GlassView
          intensity={isDark ? 60 : 45}
          tint={isDark ? 'dark' : 'light'}
          style={{ width: 40, height: 40, borderRadius: radius.group, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
        >
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: `${color}33` }} />
          <PlatformIcon name="check" size={18} color={color} strokeWidth={3} />
        </GlassView>
      </Animated.View>
    </View>
  );
}

function SwipeableSetRow({ id, isOpen, onOpen, onDelete, onLog, logColor = BRAND_ORANGE, waitForGesture, children }: Props) {
  const swipeableRef = useRef<SwipeableMethods>(null);
  const progressRef = useRef<SharedValue<number> | null>(null);
  // The Delete and Log buttons are only built once a swipe starts, so opening a panel
  // with many sets doesn't build two hidden buttons for every one of them.
  const [armed, setArmed] = useState(false);
  const arm = useCallback(() => setArmed(true), []);

  useEffect(() => {
    if (!isOpen) swipeableRef.current?.close();
  }, [isOpen]);

  const handleSwipeOpen = useCallback((direction?: 'left' | 'right') => {
    // Swiping right (revealing the left actions) logs the set straight away and snaps back.
    // The direction reported is the direction of the swipe.
    if (direction === 'right' && onLog) {
      swipeableRef.current?.close();
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onLog();
      return;
    }
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onOpen(id);
  }, [id, onOpen, onLog]);

  const handleSwipeClose = useCallback(() => onOpen(null), [onOpen]);

  const handleDelete = useCallback(() => {
    swipeableRef.current?.close();
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onDelete();
  }, [onDelete]);

  const renderRightActions = useCallback((progress: SharedValue<number>) => {
    progressRef.current = progress;
    if (!armed) return <View style={{ width: REVEAL_W }} />;
    return (
      <View style={{ width: REVEAL_W, alignItems: 'center', justifyContent: 'center', paddingHorizontal: BTN_PAD }}>
        <DeleteButton progress={progress} onPress={handleDelete} />
      </View>
    );
  }, [handleDelete, armed]);

  const renderLeftActions = useCallback(
    (progress: SharedValue<number>) => (armed ? <LogReveal progress={progress} color={logColor} /> : <View style={{ width: REVEAL_W }} />),
    [logColor, armed],
  );

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      renderLeftActions={onLog ? renderLeftActions : undefined}
      leftThreshold={REVEAL_W * 0.7}
      overshootLeft={false}
      renderRightActions={renderRightActions}
      rightThreshold={REVEAL_W / 2}
      overshootRight={false}
      enableTrackpadTwoFingerGesture={false}
      friction={1}
      onSwipeableOpen={handleSwipeOpen}
      onSwipeableClose={handleSwipeClose}
      onSwipeableOpenStartDrag={arm}
      simultaneousWithExternalGesture={waitForGesture}
      dragOffsetFromRightEdge={5}
      dragOffsetFromLeftEdge={5}
      animationOptions={{ mass: 0.5, damping: 40, stiffness: 500, overshootClamping: true }}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

export default memo(SwipeableSetRow);
