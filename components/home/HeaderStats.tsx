// The two numbers at the top right of Home: training score (blue bolt) and streak (burnt orange flame).
import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useScoreCountUp } from '@/hooks/useScoreCountUp';
import { STREAK_FLAME } from '@/theme/color';
import { duration } from '@/theme/motion';
import { space } from '@/theme/shape';
import { TYPE_SIZE } from '@/theme/type';

const ICON = 17;
/** One flicker per app launch. */
let flickered = false;

interface Props {
  /** null before there is anything to score. */
  score: number | null;
  streak: number;
  focused: boolean;
  onScore: () => void;
  onStreak: () => void;
  /** The page shows the streak itself (Fun Mode). */
  hideStreak?: boolean;
}

function HeaderStats({ score, streak, focused, onScore, onStreak, hideStreak }: Props) {
  const { accent, look } = useZealTheme();
  const streakColor = look.paint?.flame ?? STREAK_FLAME;
  const shown = useScoreCountUp(score ?? 0, focused);
  const flame = useSharedValue(1);

  useEffect(() => {
    if (flickered || !focused || streak === 0) return;
    flickered = true;
    const beat = (to: number) => withTiming(to, { duration: duration.quick });
    flame.value = withDelay(duration.countUpDelay, withSequence(beat(1.35), beat(0.9), beat(1.2), beat(0.95), beat(1)));
  }, [focused, streak, flame]);

  const flameStyle = useAnimatedStyle(() => ({ transform: [{ scale: flame.value }] }));

  return (
    <View style={styles.row}>
      {score != null ? (
        <TouchableOpacity onPress={onScore} hitSlop={10} style={styles.stat} accessibilityRole="button" accessibilityLabel={`Training score ${score} of 1000. View details`} testID="header-score">
          <PlatformIcon name="zap" size={ICON} color={accent} fill={accent} />
          <Text style={[styles.value, { color: accent }]}>{shown}</Text>
        </TouchableOpacity>
      ) : null}
      {hideStreak ? null : <TouchableOpacity onPress={onStreak} hitSlop={10} style={styles.stat} accessibilityRole="button" accessibilityLabel={`${streak} day streak. View details`} testID="header-streak">
        <Animated.View style={flameStyle}>
          <PlatformIcon name="flame" size={ICON} color={streakColor} fill={streakColor} />
        </Animated.View>
        <Text style={[styles.value, { color: streakColor }]}>{streak}</Text>
      </TouchableOpacity>}
    </View>
  );
}

export default HeaderStats;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  value: { fontSize: TYPE_SIZE.title3, fontFamily: 'Outfit_800ExtraBold', fontVariant: ['tabular-nums'] },
});
