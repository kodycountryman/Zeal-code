import React from 'react';
import { View } from 'react-native';
import { GlassView } from '@/modules/zeal-glass-view/src';
import { useBreaker } from '@/services/breakers';
import { useZealTheme } from '@/context/AppContext';
import type { GLASS_BREAKERS } from '@/constants/devFlags';

type Props = React.ComponentProps<typeof GlassView> & {
  breaker: (typeof GLASS_BREAKERS)[number];
};

/** GlassView that falls back to a plain solid surface when its breaker is off (dev panel). */
export function BreakerGlass({ breaker, style, children, ...rest }: Props) {
  const on = useBreaker(breaker);
  const { colors } = useZealTheme();
  if (!on) {
    return <View style={[style, { backgroundColor: colors.card }]}>{children}</View>;
  }
  return <GlassView {...rest} style={style}>{children}</GlassView>;
}
