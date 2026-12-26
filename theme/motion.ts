// SHARED TOKENS: springs, durations, haptics. Edit here to change feel everywhere.
import * as Haptics from 'expo-haptics';

/**
 * Swift-like spring for React Native Animated.spring — fast, minimal bounce.
 * Use with spread: Animated.spring(anim, { toValue: 1, ...SWIFT_SPRING }).start();
 */
export const SWIFT_SPRING = {
  speed: 20,
  bounciness: 4,
  useNativeDriver: true as const,
};

/** Reanimated withSpring — similar snappy feel (tune stiffness/damping). */
export const SWIFT_REANIMATED_SPRING = {
  damping: 28,
  stiffness: 320,
  mass: 0.65,
} as const;

/** Durations in ms. */
export const duration = { quick: 150, normal: 220, slow: 320, expand: 250, countUp: 1200, countUpDelay: 500, medalFlip: 1100, medalSweep: 1300 } as const;

/** One tab sliding in beside another (React Native Animated.spring): quick, and never past the edge. */
export const TAB_SLIDE = { stiffness: 300, damping: 34, mass: 1, overshootClamping: true } as const;

/** Standard iOS ease (in-out) for layout motion such as rows opening. */
export const EASE_STANDARD = [0.4, 0, 0.2, 1] as const;

/** Haptic feedback by meaning. Prefer these over calling expo-haptics directly. */
export const haptic = {
  select: () => { void Haptics.selectionAsync(); },
  light: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); },
  medium: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); },
  success: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); },
  warning: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); },
  error: () => { void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); },
} as const;

/**
 * Press feedback for controls on phones with no real glass (the look-alike glass of Phase 29). Real glass gets its
 * own touch shimmer from the system, so these only apply below iOS 27 and on Android.
 */
export const press = {
  /** Scale while a card or button is held down. */
  scale: 0.97,
  /** Spring used going down and coming back. */
  spring: { speed: 40, bounciness: 6 },
} as const;
