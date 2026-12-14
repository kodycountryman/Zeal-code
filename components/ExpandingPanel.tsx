/**
 * ExpandingPanel — fades its content in when it opens and out when it closes.
 *
 * The height change is not animated here: the row that holds the panel carries
 * ROW_GLIDE (a Reanimated layout transition), so the row grows or shrinks and the
 * rows below glide, all on the UI thread. A closing panel is taken out of layout at
 * once (the row starts shrinking) while its content fades over the top.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { duration, EASE_STANDARD } from '@/theme/motion';

const EASE = Easing.bezier(...EASE_STANDARD);

/** Put on each list row: its size and position changes slide instead of jumping. */
export const ROW_GLIDE = LinearTransition.duration(duration.expand).easing(EASE);

const PANEL_IN = FadeIn.duration(duration.expand).easing(EASE);
const PANEL_OUT = FadeOut.duration(duration.quick).easing(EASE);

interface Props {
  visible: boolean;
  children: React.ReactNode;
}

export default function ExpandingPanel({ visible, children }: Props) {
  if (!visible) return null;
  return (
    <Animated.View entering={PANEL_IN} exiting={PANEL_OUT} style={styles.container}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
});
