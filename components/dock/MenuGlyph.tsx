import React from 'react';
import { View, StyleSheet } from 'react-native';

// The "two lines" menu mark: a long line over a shorter one, right aligned.
// SF Symbols only has this as a circled icon, so it is drawn here (the native
// tab bar draws the same shapes in ZealTabBarView.swift).

type Props = { color: string; size?: number };

export default function MenuGlyph({ color, size = 26 }: Props) {
  const thick = Math.max(2, Math.round(size * 0.13));
  return (
    <View style={{ width: size * 0.86, height: size, justifyContent: 'center', alignItems: 'flex-end', gap: Math.round(size * 0.22) }}>
      <View style={[styles.line, { width: size * 0.86, height: thick, borderRadius: thick / 2, backgroundColor: color }]} />
      <View style={[styles.line, { width: size * 0.54, height: thick, borderRadius: thick / 2, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {},
});
