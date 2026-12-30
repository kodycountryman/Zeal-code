import { showPage } from '@/services/communityPreview';
import { ResumeRunAccessory } from '@/components/dock/NativeTabBarExtras';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { FONT, TYPE_SIZE } from '@/theme/type';

function fmtElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
import * as Haptics from 'expo-haptics';
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Animated as RNAnimated,
  Platform,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
  withTiming,
  withRepeat,
  interpolate,
  runOnJS,
  Extrapolation,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { BreakerGlass } from '@/components/BreakerGlass';
import Blur from '@/components/ui/Blur';
import GlassCard from '@/components/GlassCard';
import { usePressScale } from '@/components/ui/PressScale';
import { useRouter, usePathname } from 'expo-router';
import RunDockControls from '@/components/run/RunDockControls';
import { useRunDock } from '@/services/runDock';
import { useCommunityEnabled } from '@/services/breakers';
import { useTabTitles } from '@/services/tabTitles';
import { dockDestinations, destinationKey } from '@/components/dock/destinations';
import { PlatformIcon } from '@/components/PlatformIcon';
import TwoPlateDumbbell from '@/components/icons/TwoPlateDumbbell';
import { PRO_GOLD, PRO_LOCKED_OPACITY } from '@/services/proGate';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useZealTheme } from '@/context/AppContext';
import { actionFill, onFill } from '@/theme/packs';
import { useTourTarget } from '@/context/AppTourContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useDockQuickActions } from '@/components/dock/useDockQuickActions';
import MenuGlyph from '@/components/dock/MenuGlyph';
import { SWIFT_SPRING, SWIFT_REANIMATED_SPRING } from '@/theme/motion';
import { white, black, rgbaOf } from '@/theme/color';
import { radiusStep, radius, space } from '@/theme/shape';

type TabDef = ReturnType<typeof dockDestinations>[number];

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

export default function FloatingDock() {
  const enabled = useCommunityEnabled();
  const tracking = useWorkoutTracking();
  const runLive = useRunDock(s => s.live);
  const onTrain = destinationKey(usePathname()) === 'train';
  const tabs = dockDestinations(enabled, tracking.isWorkoutActive, runLive, onTrain);
  // Reset measurements when the tabs change, preserving the drag indicator.
  return <DockContents key={tabs.map((t) => t.key).join()} tabs={tabs} />;
}

function DockContents({ tabs: TABS }: { tabs: TabDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, accent, isDark, look } = useZealTheme();
  const tracking = useWorkoutTracking();
  const communityEnabled = useCommunityEnabled();
  const runLive = useRunDock((s) => s.live);

  // ── Live-track session detection ──────────────────────────────────────────
  const freestyle = tracking.activeWorkout?.style === 'Freestyle';
  const isLiveSession = tracking.isWorkoutActive && (freestyle || pathname !== '/train');
  const [liveElapsed, setLiveElapsed] = useState(0);
  useEffect(() => {
    if (!isLiveSession) { setLiveElapsed(0); return; }
    const id = setInterval(() => {
      setLiveElapsed(Math.floor(tracking.workoutElapsedRef.current));
    }, 1000);
    return () => clearInterval(id);
  }, [isLiveSession, tracking.workoutElapsedRef]);

  // Pulsing dot for the resume pill — opacity breathes in/out while live
  const dotOpacity = useSharedValue(1);
  useEffect(() => {
    if (!isLiveSession) {
      dotOpacity.value = 1;
      return;
    }
    dotOpacity.value = withRepeat(
      withTiming(0.25, { duration: 900 }),
      -1,
      true,
    );
  }, [isLiveSession, dotOpacity]);
  const dotPulseStyle = useAnimatedStyle(() => ({ opacity: dotOpacity.value }));

  const [menuOpen, setMenuOpen] = useState(false);
  const plusPress = usePressScale();
  // Legacy RN Animated for the menu modal (unchanged from previous version)
  const fadeAnim = useRef(new RNAnimated.Value(0)).current;
  const slideAnim = useRef(new RNAnimated.Value(30)).current;

  // AppTour refs — keep the test IDs so the tour still finds these targets.
  const tourHomeRef = useTourTarget('dock-home');
  const tourTrainRef = useTourTarget('dock-train');
  const tourPlusRef = useTourTarget('dock-plus');

  // ───── Theme-derived colors ─────
  const bgHex = colors.background;
  const r = parseInt(bgHex.slice(1, 3), 16);
  const g = parseInt(bgHex.slice(3, 5), 16);
  const b = parseInt(bgHex.slice(5, 7), 16);
  const darkGradient: [string, string, string, string, string] = [
    rgbaOf(r, g, b, 1),
    rgbaOf(r, g, b, 0.96),
    rgbaOf(r, g, b, 0.75),
    rgbaOf(r, g, b, 0.3),
    rgbaOf(r, g, b, 0),
  ];
  const gradientHeight = 180;

  const dockBlurTint = isDark ? 'dark' : 'light';
  const dockBorderColor = colors.glass.controlStrong;
  // Inner stroke removed — Apple doesn't double-border
  const inactiveIconColor = isDark ? white(0.5) : black(0.5);

  // ───── Active tab index (derived from pathname) ─────
  const activeIndex = useMemo(() => {
    const idx = TABS.findIndex((t) => t.key === destinationKey(pathname));
    return idx === -1 ? 0 : idx;
  }, [pathname, TABS]);

  // ───── Tab layout measurement (same pattern as workout.tsx segment control) ─────
  // Measure each tab's actual x offset and width via onLayout — no padding math needed.
  const [tabXOffsets, setTabXOffsets] = useState<number[]>(TABS.map(() => 0));
  const [tabItemWidth, setTabItemWidth] = useState(0);

  // ───── Shared values driving the bubble ─────
  const bubbleX = useSharedValue<number>(activeIndex);
  const isDragging = useSharedValue<boolean>(false);
  const dragStart = useSharedValue<number>(0);
  const hasMeasured = useRef(false);

  const handleTabLayout = useCallback((index: number, x: number, width: number) => {
    setTabXOffsets((prev) => {
      const next = [...prev];
      next[index] = x;
      return next;
    });
    if (width > 0) setTabItemWidth(width);
    if (!hasMeasured.current && width > 0) {
      bubbleX.value = activeIndex;
      hasMeasured.current = true;
    }
  }, [activeIndex, bubbleX]);

  // For drag gesture: derive tabWidth from measured width
  const tabWidth = tabItemWidth;

  // When the route changes, spring bubble to that tab.
  useEffect(() => {
    if (!hasMeasured.current) return;
    if (isDragging.value) return;
    bubbleX.value = withSpring(activeIndex, SWIFT_REANIMATED_SPRING);
  }, [activeIndex, bubbleX, isDragging]);

  // ───── Bubble animated style — uses measured x offsets directly ─────
  // No left inset: pill's overflow:hidden + borderRadius clips Home bubble's left corner naturally.
  // Right inset only: shrinks the bubble 3px on the Workout (rightmost) tab so it doesn't
  // visually break through the pill's right border.
  const PILL_LEFT_INSET = 1;
  const PILL_RIGHT_INSET = 3;

  const bubbleAnimatedStyle = useAnimatedStyle(() => {
    const inputRange = TABS.map((_, i) => i);
    const x = interpolate(bubbleX.value, inputRange, tabXOffsets, Extrapolation.CLAMP);
    const leftAdjust = interpolate(
      bubbleX.value,
      inputRange,
      TABS.map((_, i) => (i === 0 ? PILL_LEFT_INSET : 0)),
      Extrapolation.CLAMP,
    );
    const rightAdjust = interpolate(
      bubbleX.value,
      inputRange,
      TABS.map((_, i) => (i === TABS.length - 1 ? PILL_RIGHT_INSET : 0)),
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ translateX: x + leftAdjust }],
      width: tabItemWidth > 0 ? tabItemWidth - leftAdjust - rightAdjust : 0,
    };
  }, [tabXOffsets, tabItemWidth]);

  // ───── Menu helpers (unchanged) ─────
  const openMenu = () => {
    setMenuOpen(true);
    RNAnimated.parallel([
      RNAnimated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
      RNAnimated.spring(slideAnim, { toValue: 0, ...SWIFT_SPRING }),
    ]).start();
  };

  const closeMenu = () => {
    RNAnimated.parallel([
      RNAnimated.timing(fadeAnim, { toValue: 0, duration: 180, useNativeDriver: true }),
      RNAnimated.spring(slideAnim, { toValue: 30, ...SWIFT_SPRING }),
    ]).start(() => setMenuOpen(false));
  };

  const handlePlusPress = () => {
    if (menuOpen) {
      closeMenu();
    } else {
      if (typeof Haptics !== 'undefined') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      openMenu();
    }
  };

  // ───── Navigation helpers ─────
  const navigateToTab = (index: number) => {
    const tab = TABS[index];
    if (!tab) return;
    closeMenu();
    if (__DEV__ && tab.key === 'community') showPage('feed');
    router.navigate(tab.route);
  };

  const fireSelectionHaptic = () => {
    if (typeof Haptics !== 'undefined') {
      void Haptics.selectionAsync();
    }
  };

  const handleTabTap = (index: number) => {
    if (index === activeIndex) {
      // Re-tap current tab: just nav (in case of stacked screens), no haptic
      navigateToTab(index);
      return;
    }
    fireSelectionHaptic();
    // Spring immediately toward the tapped index for responsive feel
    bubbleX.value = withSpring(index, SWIFT_REANIMATED_SPRING);
    navigateToTab(index);
  };

  // ───── Pan gesture: drag bubble between tabs ─────
  const panGesture = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart(() => {
      isDragging.value = true;
      dragStart.value = bubbleX.value;
    })
    .onUpdate((e) => {
      if (tabWidth <= 0) return;
      const next = dragStart.value + e.translationX / tabWidth;
      // Clamp to [0, TABS.length - 1]
      if (next < 0) {
        bubbleX.value = 0;
      } else if (next > TABS.length - 1) {
        bubbleX.value = TABS.length - 1;
      } else {
        bubbleX.value = next;
      }
    })
    .onEnd(() => {
      const nearest = Math.round(bubbleX.value);
      const clamped = Math.max(0, Math.min(TABS.length - 1, nearest));
      bubbleX.value = withSpring(clamped, SWIFT_REANIMATED_SPRING);
      isDragging.value = false;
      if (clamped !== activeIndex) {
        runOnJS(fireSelectionHaptic)();
        runOnJS(navigateToTab)(clamped);
      }
    });

  // Close animation takes 180ms — delay all drawer opens to 220ms so menu is fully gone
  const MENU_CLOSE_DELAY = 220;

  const menuItems = useDockQuickActions(closeMenu, MENU_CLOSE_DELAY).map((action) => ({
    ...action,
    icon: <PlatformIcon name={action.iconName} size={20} color={accent} />,
  }));

  const dockBottom = insets.bottom > 0 ? insets.bottom : 16;
  const menuBaseBottom = dockBottom + 100;

  return (
    <>
      <View style={[styles.wrapper, { paddingBottom: dockBottom }]} pointerEvents="box-none">
        {/* Background gradient fade behind dock */}
        <LinearGradient
          colors={darkGradient}
          locations={[0, 0.2, 0.5, 0.78, 1]}
          start={{ x: 0, y: 1 }}
          end={{ x: 0, y: 0 }}
          style={[styles.gradientLayer, { height: gradientHeight }]}
          pointerEvents="none"
        />

        {runLive && pathname !== '/run' && !tracking.isWorkoutActive && (
          <View style={styles.resumePillTouchable}>
            <Blur intensity={isDark ? 70 : 55} tint={dockBlurTint}
              style={[styles.resumePill, { height: 46, width: 240, borderColor: accent }]}>
              <ResumeRunAccessory />
            </Blur>
          </View>
        )}
        {/* ── Live session resume pill ── */}
        {isLiveSession && (
          <TouchableOpacity
            onPress={() => { closeMenu(); router.push((freestyle ? '/live-track' : '/train?mode=workout') as any); }}
            activeOpacity={0.82}
            style={styles.resumePillTouchable}
          >
            <Blur
              intensity={isDark ? 70 : 55}
              tint={dockBlurTint}
              style={[styles.resumePill, { borderColor: `${accent}50`, shadowColor: accent }]}
            >
              <Animated.View style={[styles.resumePillDot, { backgroundColor: accent }, dotPulseStyle]} />
              <PlatformIcon name="dumbbell" size={13} color={accent} />
              <Text style={[styles.resumePillText, { color: colors.text }]} numberOfLines={1}>
                {tracking.activeWorkout?.split ?? 'Live Workout'}
              </Text>
              <Text style={[styles.resumePillTimer, { color: accent }]}>{fmtElapsed(liveElapsed)}</Text>
              <PlatformIcon name="chevron-up" size={13} color={colors.textSecondary} />
            </Blur>
          </TouchableOpacity>
        )}

        <View style={[styles.dockRow, TABS.length > 2 && styles.multiTabs]} pointerEvents="box-none">
          {/* ───── Left: Glass pill with icon tabs + draggable bubble ───── */}
          <View style={styles.pillContainer}>
            <GestureDetector gesture={panGesture}>
              <BreakerGlass breaker="tabBarGlass"
                kind="bar"
                intensity={isDark ? 70 : 55}
                tint={dockBlurTint}
                style={[styles.pill, { borderColor: dockBorderColor, shadowColor: colors.shadow }]}
              >
                {/* Single shared bubble — absolutely positioned, translated by shared value */}
                {tabItemWidth > 0 && (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.activeBubble,
                      bubbleAnimatedStyle,
                      {
                        backgroundColor: isDark
                          ? white(0.2)
                          : white(0.7),
                        borderColor: isDark
                          ? white(0.12)
                          : white(0.5),
                        shadowColor: accent,
                      },
                    ]}
                  />
                )}

                {/* Tabs */}
                {TABS.map((tab, index) => {
                  const ref =
                    tab.key === 'home'
                      ? (tourHomeRef as any)
                      : tab.key === 'train'
                        ? (tourTrainRef as any)
                        : undefined;
                  return (
                    <DockTab
                      key={tab.key}
                      ref={ref}
                      tab={tab}
                      index={index}
                      bubbleX={bubbleX}
                      accent={accent}
                      // The accent is too pale for small text on light glass, so there only the icon takes it.
                      activeTitleColor={isDark ? accent : colors.text}
                      inactiveIconColor={inactiveIconColor}
                      onPress={() => handleTabTap(index)}
                      onTabLayout={handleTabLayout}
                      selected={index === activeIndex}
                      contentShiftX={tab.key === 'train' ? 1.5 : 0}
                    />
                  );
                })}
              </BreakerGlass>
            </GestureDetector>
          </View>

          {TABS[activeIndex]?.key === 'run' && runLive ? (
            <RunDockControls size={54} />
          ) : communityEnabled && (tracking.isWorkoutActive || runLive) ? null : (
            <>
          {/* ───── Right: Glass pill FAB — matches tab pill height ───── */}
          <TouchableOpacity
            ref={tourPlusRef as any}
            onPress={handlePlusPress}
            onPressIn={plusPress.onPressIn}
            onPressOut={plusPress.onPressOut}
            testID="dock-plus"
            activeOpacity={0.85}
            style={[styles.plusTouchable, plusPress.style]}
          >
            <BreakerGlass breaker="floatingGlass"
              intensity={isDark ? 70 : 55}
              tint={dockBlurTint}
              interactive
              style={[
                styles.plusButton,
                { borderColor: dockBorderColor, shadowColor: colors.shadow },
                // A picture theme's menu button is filled, like its main buttons.
                look.paint && { backgroundColor: actionFill(look, accent) },
              ]}
            >
              {menuOpen ? (
                <PlatformIcon name="x" size={22} color={onFill(look, accent)} strokeWidth={2.8} />
              ) : (
                <MenuGlyph color={onFill(look, accent)} size={26} />
              )}
            </BreakerGlass>
          </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* ───── Action menu modal ───── */}
      {menuOpen && (
        <Modal
          visible={menuOpen}
          transparent
          animationType="none"
          statusBarTranslucent
          onRequestClose={closeMenu}
        >
          <Pressable style={styles.modalOverlay} onPress={closeMenu}>
            {/* Backdrop fades in/out with the same animation as the items */}
            <RNAnimated.View style={[StyleSheet.absoluteFill, { opacity: fadeAnim }]}>
              {Platform.OS !== 'web' ? (
                <Blur
                  intensity={isDark ? 55 : 40}
                  tint={isDark ? 'dark' : 'light'}
                  style={StyleSheet.absoluteFill}
                />
              ) : null}
              <View style={[styles.modalDark, StyleSheet.absoluteFill]} />
            </RNAnimated.View>

            <View style={styles.menuContent} pointerEvents="box-none">
              <RNAnimated.View
                style={[
                  styles.menuItemsCol,
                  {
                    bottom: menuBaseBottom,
                    opacity: fadeAnim,
                    transform: [{ translateY: slideAnim }],
                  },
                ]}
              >
                {/* One glass card with a row per action, like the native menu on iOS 27 (Phase 29) */}
                <GlassCard shell radius={radius.card} style={styles.menuCard}>
                  {menuItems.map((item, i) => (
                    <React.Fragment key={i}>
                      {i > 0 ? <View style={[styles.menuDivider, { backgroundColor: colors.border }]} /> : null}
                      <TouchableOpacity
                        style={[styles.menuRow, item.locked && { opacity: PRO_LOCKED_OPACITY }]}
                        onPress={item.onPress}
                        activeOpacity={0.6}
                      >
                        <View style={[styles.menuPillIcon, { backgroundColor: `${accent}20` }]}>
                          {item.icon}
                        </View>
                        <Text style={[styles.menuPillLabel, { color: colors.text }]}>{item.label}</Text>
                        {item.locked && <PlatformIcon name="crown" size={14} color={PRO_GOLD} strokeWidth={2} />}
                      </TouchableOpacity>
                    </React.Fragment>
                  ))}
                </GlassCard>
              </RNAnimated.View>
            </View>
          </Pressable>
        </Modal>
      )}
    </>
  );
}

// ══════════════════════════════════════════════════════════
// DockTab — individual tab whose icon colors interpolate
// based on how close the shared bubble is to its slot.
// ══════════════════════════════════════════════════════════
type DockTabProps = {
  tab: TabDef;
  index: number;
  bubbleX: ReturnType<typeof useSharedValue<number>>;
  accent: string;
  activeTitleColor: string;
  inactiveIconColor: string;
  onPress: () => void;
  onTabLayout: (index: number, x: number, width: number) => void;
  selected: boolean;
  contentShiftX?: number;
};

const DockTab = React.forwardRef<any, DockTabProps>(function DockTab(
  { tab, index, bubbleX, accent, activeTitleColor, inactiveIconColor, onPress, onTabLayout, selected, contentShiftX = 0 },
  ref,
) {
  const showTitle = useTabTitles((s) => s.on);
  // closeness: 1 when bubble sits directly on this tab, 0 when one-or-more slots away
  const closeness = useDerivedValue(() => {
    const dist = Math.abs(bubbleX.value - index);
    return Math.max(0, 1 - dist);
  });

  // No scale animation — Apple keeps icons at constant size
  const iconContainerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 }],
  }));

  // Reanimated cannot animate Lucide icon colors (they're props, not style).
  // We fake it by overlaying a second tinted View via useAnimatedStyle opacity,
  // but the cleanest path is: render BOTH icons stacked, fade between them.
  const inactiveIconStyle = useAnimatedStyle(() => ({
    opacity: 1 - closeness.value,
  }));
  const activeIconStyle = useAnimatedStyle(() => ({
    opacity: closeness.value,
  }));

  return (
    <AnimatedTouchable
      ref={ref as any}
      style={styles.tab}
      onPress={onPress}
      testID={tab.testID}
      accessibilityRole="tab"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected }}
      activeOpacity={0.75}
      onLayout={(e: LayoutChangeEvent) => {
        const { x, width } = e.nativeEvent.layout;
        onTabLayout(index, x, width);
      }}
    >
      <View style={[styles.tabContent, contentShiftX ? { transform: [{ translateX: contentShiftX }] } : undefined]}>
        <Animated.View style={[styles.iconStack, iconContainerStyle]}>
          <Animated.View style={[StyleSheet.absoluteFillObject as any, styles.iconCenter, inactiveIconStyle]}>
            {tab.key === 'train'
              ? <TwoPlateDumbbell size={28} color={inactiveIconColor} />
              : <PlatformIcon name={tab.iconName} size={22} color={inactiveIconColor} strokeWidth={1.8} fill={tab.key === 'run' ? undefined : inactiveIconColor} />}
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFillObject as any, styles.iconCenter, activeIconStyle]}>
            {tab.key === 'train'
              ? <TwoPlateDumbbell size={28} color={accent} />
              : <PlatformIcon name={tab.iconName} size={22} color={accent} strokeWidth={2} fill={tab.key === 'run' ? undefined : accent} />}
          </Animated.View>
        </Animated.View>
        {showTitle ? (
          <View>
            <Animated.Text style={[styles.tabTitle, { color: inactiveIconColor }, inactiveIconStyle]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{tab.label}</Animated.Text>
            <Animated.Text style={[styles.tabTitle, styles.tabTitleActive, { color: activeTitleColor }, activeIconStyle]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{tab.label}</Animated.Text>
          </View>
        ) : null}
      </View>
    </AnimatedTouchable>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    pointerEvents: 'box-none',
  } as any,
  gradientLayer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },

  // ───── Dock row layout (pill on left + plus on right) ─────
  dockRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },

  // ───── Glass pill ─────
  multiTabs: { gap: space[4] },
  pillContainer: {
    flexShrink: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 5,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 10,
  },
  tab: {
    width: 90,
    flexShrink: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
  },
  tabContent: {
    alignItems: 'center',
    gap: 2,
  },
  tabTitle: {
    fontSize: TYPE_SIZE.micro,
    ...FONT.semibold,
    textAlign: 'center',
  },
  tabTitleActive: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  iconStack: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBubble: {
    position: 'absolute',
    top: 2,
    left: 0,
    bottom: 2,
    // width comes from bubbleAnimatedStyle
    borderRadius: radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },

  // ───── Standalone + button (iOS-style glass FAB) ─────
  plusTouchable: {
    // hit area sizing handled by plusButton
  },
  plusButton: {
    aspectRatio: 1,
    flex: 1,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 10,
  },

  // ───── Action menu ─────
  modalOverlay: {
    flex: 1,
  },
  modalDark: {
    backgroundColor: black(0.45),
  },
  menuContent: {
    flex: 1,
  },
  menuItemsCol: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'flex-end',
    paddingHorizontal: 20,
  },
  menuCard: {
    width: 280,
    overflow: 'hidden',
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  menuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: '100%',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  menuPillIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuPillLabel: {
    fontSize: TYPE_SIZE.callout,
    ...FONT.semibold,
    flex: 1,
  },

  // ── Live session resume pill ──────────────────────────────────────────────
  resumePillTouchable: {
    alignSelf: 'center',
    marginBottom: 10,
  },
  resumePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  resumePillDot: {
    width: 6,
    height: 6,
    borderRadius: radiusStep.r3,
  },
  resumePillText: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.semibold,
    flex: 1,
    maxWidth: 160,
  },
  resumePillTimer: {
    fontSize: TYPE_SIZE.footnote,
    ...FONT.bold,
    letterSpacing: 0.5,
  },
});
