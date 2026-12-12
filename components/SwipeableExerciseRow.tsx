import React, { useCallback, useEffect, useRef, memo } from 'react';
import { View, StyleSheet, Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useZealTheme } from '@/context/AppContext';
import { PlatformIcon } from '@/components/PlatformIcon';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useAnimatedReaction,
  runOnJS,
  type SharedValue,
} from 'react-native-reanimated';
import { withAlpha } from '@/theme/color';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { LIGHT_LOOK } from '@/constants/platform';
import { workoutAccent } from '@/theme/workout';

const BTN_W = 48;
const DISC = 40;
const BTN_GAP = 8;
const BTN_PAD = 8;
const REVEAL_W = BTN_W * 3 + BTN_GAP * 2 + BTN_PAD * 2;
/** Dragging this far past the buttons is a full swipe: it deletes. */
const FULL_SWIPE_EXTRA = 80;

interface Props {
  id: string;
  isOpen: boolean;
  onOpen: (id: string | null) => void;
  onInfo: () => void;
  onSwap: () => void;
  onDelete: () => void;
  rowBg: string;
  /** When false, horizontal swipe is disabled (e.g. while reordering via grip drag). */
  enabled?: boolean;
  children: React.ReactNode;
}

type PillProps = {
  progress: SharedValue<number>;
  icon: React.ComponentProps<typeof PlatformIcon>['name'];
  label: string;
  fill: string;
  onPress: () => void;
  grow?: boolean;
};

// One action: a glass disc washed with the action's colour, its label underneath (iOS style).
function ActionPill({ progress, icon, label, fill, onPress, grow }: PillProps) {
  const { colors, isDark } = useZealTheme();
  const animStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.4, 1], [0, 0.6, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.8, 1], Extrapolation.CLAMP) }],
  }));
  return (
    <Animated.View style={[styles.pillWrap, grow ? styles.pillGrow : styles.pillFixed, animStyle]}>
      <Pressable
        style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={styles.disc}>
          {LIGHT_LOOK ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.card }]} />
          ) : (
            <GlassView intensity={isDark ? 60 : 45} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          )}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(fill, 0.26) }]} />
          <PlatformIcon name={icon} size={18} color={fill} strokeWidth={2.2} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Actions({ progress, translation, onFull, onInfo, onSwap, onDelete }: {
  progress: SharedValue<number>;
  translation: SharedValue<number>;
  onFull: (full: boolean) => void;
  onInfo: () => void;
  onSwap: () => void;
  onDelete: () => void;
}) {
  // Tick once when the drag crosses into (or back out of) a full swipe.
  useAnimatedReaction(
    () => -translation.value > REVEAL_W + FULL_SWIPE_EXTRA,
    (full, prev) => { if (full !== prev) runOnJS(onFull)(full); },
  );
  // The row is see-through, so the buttons live in a strip clipped to exactly what the swipe has
  // uncovered: nothing shows behind the row, and they slide out with the finger. The outer box
  // keeps its full width so the swipe library can measure it.
  const clip = useAnimatedStyle(() => ({ width: Math.max(0, -translation.value) }));
  const inner = useAnimatedStyle(() => ({ width: Math.max(REVEAL_W, -translation.value) }));
  return (
    <View style={styles.measure}>
      <Animated.View style={[styles.clip, clip]}>
        <Animated.View style={[styles.actions, inner]}>
          <ActionPill progress={progress} icon="info" label="Info" fill={workoutAccent.iosBlue} onPress={onInfo} />
          <ActionPill progress={progress} icon="arrow-left-right" label="Swap" fill={workoutAccent.iosOrange} onPress={onSwap} />
          <ActionPill progress={progress} icon="trash" label="Delete" fill={workoutAccent.iosRed} onPress={onDelete} grow />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function SwipeableExerciseRow({
  id,
  isOpen,
  onOpen,
  onInfo,
  onSwap,
  onDelete,
  rowBg,
  enabled = true,
  children,
}: Props) {
  const swipeableRef = useRef<SwipeableMethods>(null);
  const fullRef = useRef(false);

  useEffect(() => {
    if (!enabled) swipeableRef.current?.close();
  }, [enabled]);

  // Close this row when another row becomes the open one
  useEffect(() => {
    if (!isOpen) swipeableRef.current?.close();
  }, [isOpen]);

  const handleFull = useCallback((full: boolean) => {
    fullRef.current = full;
    if (Platform.OS !== 'web') Haptics.impactAsync(full ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handleDelete = useCallback(() => {
    swipeableRef.current?.close();
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onDelete();
  }, [onDelete]);

  const handleWillOpen = useCallback(() => {
    // Let go past the full-swipe line: delete (the screen offers Undo).
    if (fullRef.current) {
      fullRef.current = false;
      handleDelete();
    }
  }, [handleDelete]);

  const handleSwipeOpen = useCallback(() => {
    if (Platform.OS !== 'web') Haptics.selectionAsync();
    onOpen(id);
  }, [id, onOpen]);

  const handleSwipeClose = useCallback(() => {
    fullRef.current = false;
    onOpen(null);
  }, [onOpen]);

  const handleInfo = useCallback(() => { swipeableRef.current?.close(); onInfo(); }, [onInfo]);
  const handleSwap = useCallback(() => { swipeableRef.current?.close(); onSwap(); }, [onSwap]);

  const renderRightActions = useCallback(
    (progress: SharedValue<number>, translation: SharedValue<number>) => (
      <Actions
        progress={progress}
        translation={translation}
        onFull={handleFull}
        onInfo={handleInfo}
        onSwap={handleSwap}
        onDelete={handleDelete}
      />
    ),
    [handleFull, handleInfo, handleSwap, handleDelete],
  );

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      renderRightActions={renderRightActions}
      rightThreshold={REVEAL_W / 3}
      overshootRight
      overshootFriction={1}
      enableTrackpadTwoFingerGesture={false}
      friction={1}
      onSwipeableWillOpen={handleWillOpen}
      onSwipeableOpen={handleSwipeOpen}
      onSwipeableClose={handleSwipeClose}
      enabled={enabled}
      // A clearly sideways drag starts it, so vertical scrolling and reorder drags pass through.
      dragOffsetFromRightEdge={18}
      dragOffsetFromLeftEdge={18}
      animationOptions={{ damping: 26, stiffness: 260, mass: 0.9 }}
      containerStyle={styles.container}
    >
      <View style={[styles.rowFront, { backgroundColor: rowBg }]}>{children}</View>
    </ReanimatedSwipeable>
  );
}

export default memo(SwipeableExerciseRow);

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  rowFront: { alignSelf: 'stretch', width: '100%' },
  measure: { width: REVEAL_W, alignSelf: 'stretch' },
  clip: { position: 'absolute', top: 0, bottom: 0, right: 0, overflow: 'hidden' },
  actions: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: BTN_GAP,
    paddingHorizontal: BTN_PAD,
    paddingVertical: 4,
    minWidth: REVEAL_W,
  },
  pillWrap: { alignSelf: 'stretch' },
  pillFixed: { width: BTN_W },
  pillGrow: { flex: 1, minWidth: BTN_W },
  pill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 },
  disc: { width: DISC, height: DISC, borderRadius: DISC / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
