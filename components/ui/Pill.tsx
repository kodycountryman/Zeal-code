// SHARED UI: small tinted label ("Pro", "+12%", "New"). Soft fill of the given color. Sizes from theme/shape.ts and theme/type.ts.
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { accentSoft, radius, space, text } from '@/theme';

export default function Pill({ text: label, color }: { text: string; color: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: accentSoft(color, 0.13) }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.meta, paddingHorizontal: space[2], paddingVertical: space[1] - 1, alignSelf: 'flex-start' },
  text: { ...text.caption, fontWeight: '600' },
});
