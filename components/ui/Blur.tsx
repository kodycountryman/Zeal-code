// SHARED UI: a blurred backdrop that drops to a plain solid on the lighter look (see LIGHT_LOOK).
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { useZealTheme } from '@/context/AppContext';
import { LIGHT_LOOK } from '@/constants/platform';

interface Props {
  intensity?: number;
  tint?: 'dark' | 'light' | 'default' | string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export default function Blur({ intensity, tint, style, children }: Props) {
  const { colors } = useZealTheme();
  if (LIGHT_LOOK) {
    return <View style={[{ backgroundColor: colors.card }, style]}>{children}</View>;
  }
  return <BlurView intensity={intensity} tint={tint as any} style={style}>{children}</BlurView>;
}
