import type { AppIconName } from '@/constants/iconMap';
import React, { useCallback, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Blur from '@/components/ui/Blur';
import * as Haptics from 'expo-haptics';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radiusStep } from '@/theme/shape';

// ─────────────────────────────────────────────────────────────────
// FrostReveal — a frosted pane over a workout that the plan says to skip today.
//
// The workout is fully built behind it (never an empty screen). Tapping melts
// the frost away: the pane thins and fades while drifting up slightly, with a
// haptic, revealing the session underneath. Everything runs on the native
// driver so the reveal holds 60 fps.
// ─────────────────────────────────────────────────────────────────

interface Props {
  /** Small line above the question, e.g. "Plan says rest today". */
  eyebrow: string;
  title?: string;
  subtitle?: string;
  onReveal: () => void;
  /** Smaller layout for covering a single card (copy centered, no icon). */
  compact?: boolean;
  icon?: AppIconName;
  testID?: string;
}

export default function FrostReveal({
  eyebrow,
  title = 'Still feeling like training?',
  subtitle = 'Tap to reveal',
  onReveal,
  compact = false,
  icon = 'moon',
  testID,
}: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const melt = useRef(new Animated.Value(0)).current;
  const [melting, setMelting] = useState(false);

  const reveal = useCallback(() => {
    if (melting) return;
    setMelting(true);
    if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Animated.timing(melt, {
      toValue: 1,
      duration: 750,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => { if (finished) onReveal(); });
  }, [melting, melt, onReveal]);

  // The copy leaves first; the frost thins behind it.
  const paneOpacity = melt.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 0.85, 0] });
  const paneScale = melt.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const paneLift = melt.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const copyOpacity = melt.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { opacity: paneOpacity, transform: [{ translateY: paneLift }, { scale: paneScale }] }]}
      pointerEvents={melting ? 'none' : 'auto'}
    >
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={reveal}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${eyebrow}. ${title} ${subtitle}`}
      >
        <Blur intensity={isDark ? 38 : 30} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? withAlpha(swatch.gray900, 0.45) : withAlpha(swatch.gray25, 0.45) }]} />
        <Animated.View style={[compact ? styles.copyCompact : styles.copy, { opacity: copyOpacity }]}>
          {!compact && (
            <View style={[styles.icon, { backgroundColor: colors.card }]}>
              <PlatformIcon name={icon} size={22} color={colors.textSecondary} />
            </View>
          )}
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{eyebrow}</Text>
          <Text style={[compact ? styles.titleCompact : styles.title, { color: colors.text }]}>{title}</Text>
          <View style={[styles.pill, { backgroundColor: `${accent}22` }]}>
            <PlatformIcon name="sparkles" size={14} color={accent} />
            <Text style={[styles.pillText, { color: accent }]}>{subtitle}</Text>
          </View>
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 20, elevation: 20, overflow: 'hidden' },
  copy: { alignItems: 'center', paddingTop: 72, paddingHorizontal: 32, gap: 10 },
  copyCompact: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
  icon: { width: 52, height: 52, borderRadius: radiusStep.r26, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  eyebrow: { fontSize: TYPE_SIZE.footnote, ...FONT.semibold, letterSpacing: 0.4, textTransform: 'uppercase' },
  title: { fontSize: TYPE_SIZE.headline, lineHeight: 32, ...FONT.bold, textAlign: 'center', letterSpacing: -0.4 },
  titleCompact: { fontSize: TYPE_SIZE.title3, lineHeight: 25, ...FONT.bold, textAlign: 'center', letterSpacing: -0.3 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 36, borderRadius: radiusStep.r18, marginTop: 6 },
  pillText: { fontSize: TYPE_SIZE.subhead, ...FONT.semibold },
});
