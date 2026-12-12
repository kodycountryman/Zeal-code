// SHARED UI: press feedback (a small spring shrink) for look-alike glass controls. Does nothing on iOS 27, where the
// real glass has its own touch response. Spread the result onto a TouchableOpacity / Pressable and add `style`.
import { useRef, useCallback } from 'react';
import { Animated } from 'react-native';
import { LIGHT_LOOK } from '@/constants/platform';
import { press } from '@/theme/motion';

export function usePressScale() {
  const scale = useRef(new Animated.Value(1)).current;
  const to = useCallback(
    (value: number) => {
      if (!LIGHT_LOOK) return;
      Animated.spring(scale, { toValue: value, useNativeDriver: true, ...press.spring }).start();
    },
    [scale],
  );
  return {
    /** Add to the touchable's style array. */
    style: LIGHT_LOOK ? { transform: [{ scale }] } : undefined,
    onPressIn: () => to(press.scale),
    onPressOut: () => to(1),
  };
}
