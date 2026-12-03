import React, { memo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
} from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { SEMANTIC, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { TYPE_SIZE } from '@/theme/type';
import { radiusStep, radius } from '@/theme/shape';

function HealthImportBanner() {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();

  const pendingCount = tracking.pendingHealthImports.length;
  const dupCount = tracking.duplicateCandidates.length;
  const totalCount = pendingCount + dupCount;

  const slideAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (totalCount > 0) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 1,
          useNativeDriver: true,
          damping: 18,
          stiffness: 280,
          mass: 0.8,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [totalCount]);

  if (totalCount === 0) return null;

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 0],
  });

  const hasDups = dupCount > 0;
  const bannerColor = hasDups ? swatch.amber500 : SEMANTIC.success;
  const bannerBg = isDark
    ? hasDups ? withAlpha(swatch.amber500, 0.12) : withAlpha(SEMANTIC.success, 0.1)
    : hasDups ? withAlpha(swatch.amber500, 0.1) : withAlpha(SEMANTIC.success, 0.08);
  const borderColor = hasDups ? withAlpha(swatch.amber500, 0.35) : withAlpha(SEMANTIC.success, 0.3);

  const label = hasDups
    ? dupCount === 1
      ? '1 possible duplicate from Health'
      : `${dupCount} possible duplicates from Health`
    : pendingCount === 1
      ? '1 workout imported from Health'
      : `${pendingCount} workouts imported from Health`;

  const subLabel = hasDups
    ? 'Your watch may have logged this too'
    : 'Tap to review and add to your log';

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: opacityAnim,
          transform: [{ translateY }],
        },
      ]}
      testID="health-import-banner"
    >
      <TouchableOpacity
        style={[
          styles.banner,
          {
            backgroundColor: colors.card,
          },
        ]}
        onPress={() => tracking.setHealthImportReviewVisible(true)}
        activeOpacity={0.82}
      >
        <View style={[styles.iconWrap, { backgroundColor: `${bannerColor}20` }]}>
          {hasDups
            ? <PlatformIcon name="alert-circle" size={16} color={bannerColor} />
            : <PlatformIcon name="arrow-down-to-line" size={16} color={bannerColor} />
          }
        </View>

        <View style={styles.textWrap}>
          <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]} numberOfLines={1}>
            {subLabel}
          </Text>
        </View>

        <View style={[styles.reviewChip, { backgroundColor: `${bannerColor}20` }]}>
          <Text style={[styles.reviewText, { color: bannerColor }]}>Review</Text>
          <PlatformIcon name="chevron-right" size={12} color={bannerColor} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default memo(HealthImportBanner);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radiusStep.r22,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: radiusStep.r10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    gap: 1,
  },
  label: {
    fontSize: TYPE_SIZE.footnote,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
  },
  sub: {
    fontSize: TYPE_SIZE.mini,
    fontWeight: '400' as const,
  },
  reviewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.group,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 2,
    flexShrink: 0,
  },
  reviewText: {
    fontSize: TYPE_SIZE.caption,
    fontWeight: '600' as const,
  },
});
