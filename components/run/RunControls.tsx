import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import type { RunStatus } from '@/types/run';
import { FONT } from '@/constants/typography';
import { GlassView } from '@/modules/zeal-glass-view/src';

interface Props {
  status: RunStatus;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

const triggerHaptic = (style: 'light' | 'medium' | 'heavy' = 'medium') => {
  if (Platform.OS === 'web') return;
  const map = {
    light: Haptics.ImpactFeedbackStyle.Light,
    medium: Haptics.ImpactFeedbackStyle.Medium,
    heavy: Haptics.ImpactFeedbackStyle.Heavy,
  };
  Haptics.impactAsync(map[style]).catch(() => {});
};

export default function RunControls({
  status,
  onStart,
  onPause,
  onResume,
  onStop,
}: Props) {
  const { accent, colors, isDark } = useZealTheme();

  // Subtle pulse on the compact pill — smaller amplitude than the old 124px
  // circle since the new form factor doesn't need to shout for attention.
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (status === 'idle') {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.02, duration: 1100, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulse.setValue(1);
  }, [status, pulse]);

  // Pre-run idle state — compact pill anchored above the dock.
  if (status === 'idle') {
    return (
      <View style={styles.idleContainer}>
        <Animated.View style={[styles.startPillWrap, { transform: [{ scale: pulse }] }]}>
          <TouchableOpacity
            style={[styles.startPill, { backgroundColor: accent }]}
            onPress={() => {
              triggerHaptic('heavy');
              onStart();
            }}
            activeOpacity={0.85}
            testID="run-start-button"
            accessibilityRole="button"
            accessibilityLabel="Start run"
            accessibilityHint="Begins GPS tracking for a new run"
          >
            <PlatformIcon name="play" size={18} color="#fff" />
            <Text style={styles.startPillLabel}>Start Run</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  }

  // Running or paused — two labeled glass capsules (iOS 26 style):
  // Pause/Resume (neutral glass, accent-tinted when paused) and Stop (red glass).
  const isPaused = status === 'paused';
  const tint = isDark ? 'dark' : 'light';
  const primaryTint = isPaused ? accent : undefined;
  const primaryFg = isPaused ? '#fff' : colors.text;

  return (
    <View style={styles.activeContainer}>
      <TouchableOpacity
        style={styles.capsuleTouch}
        onPress={() => {
          triggerHaptic('medium');
          if (isPaused) onResume();
          else onPause();
        }}
        activeOpacity={0.85}
        testID="run-pause-resume-button"
        accessibilityRole="button"
        accessibilityLabel={isPaused ? 'Resume run' : 'Pause run'}
        accessibilityState={{ checked: !isPaused }}
      >
        <GlassView
          interactive
          intensity={isDark ? 70 : 55}
          tint={tint}
          tintColor={primaryTint}
          style={[styles.capsule, !isPaused && { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }, isPaused && { backgroundColor: accent }]}
        >
          <PlatformIcon name={isPaused ? 'play' : 'pause'} size={20} color={primaryFg} fill={primaryFg} />
          <Text style={[styles.capsuleLabel, { color: primaryFg }]}>{isPaused ? 'Resume' : 'Pause'}</Text>
        </GlassView>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.capsuleTouch}
        onPress={() => {
          triggerHaptic('heavy');
          onStop();
        }}
        activeOpacity={0.85}
        testID="run-stop-button"
        accessibilityRole="button"
        accessibilityLabel="Stop run"
        accessibilityHint="Ends the current run and opens the post-run summary"
      >
        <GlassView
          interactive
          intensity={isDark ? 70 : 55}
          tint={tint}
          tintColor="rgba(255,59,48,0.55)"
          style={[styles.capsule, { backgroundColor: isDark ? 'rgba(255,59,48,0.55)' : 'rgba(255,59,48,0.85)' }]}
        >
          <View style={styles.stopGlyph} />
          <Text style={[styles.capsuleLabel, { color: '#fff' }]}>Stop</Text>
        </GlassView>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  idleContainer: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  startPillWrap: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
  },
  startPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 999,
    minWidth: 200,
    justifyContent: 'center',
  },
  startPillLabel: {
    fontSize: 15,
    ...FONT.bold,
    letterSpacing: 0.2,
    color: '#fff',
  },
  activeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  capsuleTouch: {
    flex: 1,
  },
  capsule: {
    height: 58,
    borderRadius: 29,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  capsuleLabel: {
    fontSize: 17,
    ...FONT.semibold,
  },
  stopGlyph: {
    width: 16,
    height: 16,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
});
