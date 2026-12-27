// SHARED UI: used by 3 screens (Login, onboarding, walkthrough). The big orange gradient button of the first-run
// screens. Edit here to change it everywhere. Tokens live in theme/.
import React from 'react';
import { Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { brandScreen, dawn } from '@/theme/brand';
import { radius } from '@/theme/shape';
import { text, FONT } from '@/theme/type';

export default function BrandButton({ label, onPress, testID, disabled }: { label: string; onPress: () => void; testID?: string; disabled?: boolean }) {
  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.off]}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      activeOpacity={0.88}
      accessibilityRole="button"
      testID={testID}
    >
      <LinearGradient colors={brandScreen.button} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill}>
        <Text style={styles.label}>{label}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: radius.button, overflow: 'hidden' },
  fill: { height: brandScreen.buttonHeight, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  label: { ...text.headline, ...FONT.bold, color: dawn.onLine, letterSpacing: 0.3 },
});
