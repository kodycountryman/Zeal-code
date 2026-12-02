// SHARED UI: a big number with a small label under it. Type from theme/type.ts (`statNumber`, `caption`).
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import { text } from '@/theme';

export default function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  const { colors } = useZealTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[text.statNumber, { color: color ?? colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      <Text style={[text.caption, { color: colors.textMuted }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', flex: 1 },
});
