// SHARED UI: the lifter made of light (modules/zeal-fun). Train and Focus tell it what to show; it never holds a button.
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { LifterView } from '@/modules/zeal-fun/src';
import { funFailed } from '@/services/funMode';
import type { LifterShow } from '@/services/funLifter';

interface Props {
  show: LifterShow;
  /** Points from the top of this view: the line, and the feet. */
  lineY: number;
  footY: number;
  playing: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The bar sits this far above the floor in a squat, metres: feet and line together set the lifter's size. */
const BAR_HEIGHT = 1.47;

export const FunLifter = React.memo(function FunLifter({ show, lineY, footY, playing, style }: Props) {
  const still = useReducedMotion();
  if (!LifterView) return null;
  return (
    <LifterView
      motion={show.motion}
      back={show.back}
      heat={show.heat}
      plates={show.plates}
      lineY={lineY}
      footY={footY}
      bodyScale={Math.max(120, (footY - lineY) / BAR_HEIGHT)}
      playing={playing}
      still={still}
      onFail={funFailed}
      style={style}
    />
  );
});
