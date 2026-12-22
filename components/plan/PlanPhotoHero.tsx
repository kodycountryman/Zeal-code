// The big photo at the top of a plan's pages: edge to edge, fading into the sheet, with the plan name over it.
// Sits first inside a native-look drawer, and pulls itself out past the drawer's content padding.
import React from 'react';
import { View, Text, StyleSheet, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useZealTheme } from '@/context/AppContext';
import { withAlpha } from '@/theme/color';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import { text } from '@/theme/type';

const HEIGHT = 248;

export default function PlanPhotoHero({ source, title, subtitle }: { source: ImageSourcePropType; title: string; subtitle?: string }) {
  const { colors, isDark } = useZealTheme();
  const page = isDark ? drawerNative.dark.sheet : drawerNative.light.sheet;
  return (
    <View style={styles.hero}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(page, 0), withAlpha(page, 0.55), page]}
        locations={[0.35, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.words}>
        <Text style={[text.title, { color: colors.text }]} numberOfLines={2} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={[text.subhead, { color: colors.textSecondary }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: HEIGHT,
    marginHorizontal: -drawerNative.gutter,
    marginTop: -drawerNative.contentTop,
    marginBottom: space[3],
    justifyContent: 'flex-end',
  },
  words: { paddingHorizontal: drawerNative.gutter + space[2], gap: space[1] },
});
