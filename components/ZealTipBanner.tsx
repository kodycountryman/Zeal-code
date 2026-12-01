import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  TouchableOpacity,
  Modal,
  Platform,
  PanResponder,
} from 'react-native';
import ZealSwitch from '@/components/ZealSwitch';
import { BreakerGlass } from '@/components/BreakerGlass';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { ZEAL_TIPS } from '@/constants/zealTips';
import { useAppTour } from '@/context/AppTourContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { FONT } from '@/constants/typography';

const ACCENT = '#f87116';
const BANNER_DELAY_MS = 5500;
const BANNER_DURATION_MS = 6700;
// At most one tip per day, so it doesn't greet the user on every launch.
const TIP_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const LAST_TIP_KEY = '@zeal_last_tip_shown';

export default function ZealTipBanner() {
  const insets = useSafeAreaInsets();
  const { notifPrefs, saveNotifPrefs } = useAppContext();
  const { colors, isDark } = useZealTheme();
  const { tourActive } = useAppTour();
  // Defer tips until the user's 2nd app open — first-time users are already
  // absorbing the tour + onboarding flow, so an unprompted tip on top of that
  // feels noisy. appOpenCount is bumped inside triggerAppOpen before the
  // banner's 5.5s timer fires, so by the time the effect runs on open #2 the
  // count is already 2.
  const { appOpenCount, loaded: subLoaded } = useSubscription();

  const [visible, setVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentTip, setCurrentTip] = useState(ZEAL_TIPS[0]);

  const hasShownThisSession = useRef(false);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const translateY = useRef(new Animated.Value(-160)).current;
  const progressAnim = useRef(new Animated.Value(1)).current;

  const dismiss = useCallback(() => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    Animated.timing(translateY, {
      toValue: -160,
      duration: 320,
      easing: Easing.in(Easing.ease),
      useNativeDriver: true,
    }).start(() => setVisible(false));
  }, [translateY]);

  useEffect(() => {
    if (!notifPrefs.zealTipsEnabled) return;
    if (hasShownThisSession.current) return;
    if (tourActive) return;
    // Wait for persisted open-count to hydrate before deciding — otherwise on
    // cold launch we'd briefly see appOpenCount=0 and skip forever.
    if (!subLoaded) return;
    // Skip on the user's very first open (count is 1 after triggerAppOpen
    // runs). Tips start appearing from open #2 onward.
    if (appOpenCount < 2) return;

    let cancelled = false;
    AsyncStorage.getItem(LAST_TIP_KEY).catch(() => null).then((raw) => {
      if (cancelled) return;
      const last = raw ? Number(raw) : 0;
      if (last && Date.now() - last < TIP_COOLDOWN_MS) return;
      scheduleTip();
    });

    function scheduleTip() {
    autoTimerRef.current = setTimeout(() => {
      AsyncStorage.setItem(LAST_TIP_KEY, String(Date.now())).catch(() => {});
      const randomTip = ZEAL_TIPS[Math.floor(Math.random() * ZEAL_TIPS.length)];
      setCurrentTip(randomTip);
      translateY.setValue(-160);
      progressAnim.setValue(1);
      setVisible(true);

      // Drop in
      Animated.spring(translateY, {
        toValue: 0,
        damping: 20,
        stiffness: 200,
        useNativeDriver: true,
      }).start();

      // Progress bar
      Animated.timing(progressAnim, {
        toValue: 0,
        duration: BANNER_DURATION_MS,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start();

      // Auto-dismiss
      dismissTimerRef.current = setTimeout(() => dismiss(), BANNER_DURATION_MS);
      hasShownThisSession.current = true;
    }, BANNER_DELAY_MS);
    }

    return () => {
      cancelled = true;
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [tourActive, subLoaded, appOpenCount]); // eslint-disable-line react-hooks/exhaustive-deps — re-check when tour ends / subscription hydrates

  const handleTap = () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    progressAnim.stopAnimation();
    Animated.timing(translateY, {
      toValue: -160,
      duration: 280,
      easing: Easing.in(Easing.ease),
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
      setModalOpen(true);
    });
  };

  const handleDismissX = () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    progressAnim.stopAnimation();
    dismiss();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy < -6,
      onPanResponderGrant: () => {
        if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
        progressAnim.stopAnimation();
      },
      onPanResponderMove: (_, gs) => {
        if (gs.dy < 0) translateY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy < -50 || gs.vy < -0.6) {
          dismiss();
        } else {
          Animated.spring(translateY, {
            toValue: 0,
            tension: 140,
            friction: 18,
            useNativeDriver: true,
          }).start();
          // Restart auto-dismiss
          dismissTimerRef.current = setTimeout(() => dismiss(), 3000);
        }
      },
    })
  ).current;

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const topPos = insets.top + 8;

  return (
    <>
      {visible && (
        <Animated.View
          style={[
            styles.banner,
            { top: topPos, transform: [{ translateY }] },
          ]}
          {...panResponder.panHandlers}
        >
         <BreakerGlass breaker="toastGlass" intensity={isDark ? 70 : 55} tint={isDark ? 'dark' : 'light'} style={[styles.glass, { backgroundColor: isDark ? 'rgba(34,34,34,0.9)' : 'rgba(255,255,255,0.9)' }]}>
          <TouchableOpacity
            onPress={handleTap}
            activeOpacity={0.88}
            style={styles.bannerInner}
          >
            {/* Header row */}
            <View style={styles.headerRow}>
              <View style={styles.iconWrap}>
                <PlatformIcon name="lightbulb" size={14} color={ACCENT} strokeWidth={2.5} />
              </View>
              <Text style={styles.tagLabel}>Zeal Tip</Text>
              <TouchableOpacity
                onPress={handleDismissX}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={styles.closeBtn}
              >
                <PlatformIcon name="x" size={13} color={colors.textMuted} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>

            {/* Tip body */}
            <Text style={[styles.tipText, { color: colors.text }]} numberOfLines={2}>
              {currentTip.tip}
            </Text>
          </TouchableOpacity>
         </BreakerGlass>
        </Animated.View>
      )}

      {/* Tap-to-view sheet */}
      <BaseDrawer
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        header={<DrawerHeader title="Zeal Tip" onClose={() => setModalOpen(false)} />}
        backgroundColor={colors.background}
      >
        <View style={styles.sheetBody}>
          <GroupedSection>
            <View style={styles.tipBlock}>
              <PlatformIcon name="lightbulb" size={22} color={ACCENT} strokeWidth={2} />
              <Text style={[styles.sheetTip, { color: colors.text }]}>{currentTip.tip}</Text>
            </View>
          </GroupedSection>
          <GroupedSection footer="Hints shown when you open the app.">
            <ListRow
              label="Show Zeal Tips"
              trailing={
                <ZealSwitch
                  value={notifPrefs.zealTipsEnabled}
                  onValueChange={(v) => saveNotifPrefs({ zealTipsEnabled: v })}
                  trackColor={{ false: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)', true: `${ACCENT}50` }}
                  thumbColor={notifPrefs.zealTipsEnabled ? ACCENT : (isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.3)')}
                />
              }
            />
          </GroupedSection>
        </View>
      </BaseDrawer>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  glass: {
    borderRadius: 26,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  sheetBody: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 },
  tipBlock: { padding: 18, gap: 12 },
  sheetTip: { fontSize: 17, lineHeight: 24, ...FONT.regular },
  bannerInner: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconWrap: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(248,113,22,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagLabel: {
    flex: 1,
    fontSize: 11,
    ...FONT.bold,
    color: ACCENT,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  closeBtn: {
    padding: 2,
  },
  tipText: {
    fontSize: 13,
    ...FONT.regular,
    lineHeight: 19,
  },
  progressTrack: {
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 1,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressBar: {
    height: 2,
    backgroundColor: ACCENT,
    borderRadius: 1,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 14,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(248,113,22,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,22,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 20,
    ...FONT.bold,
    textAlign: 'center',
  },
  modalBody: {
    fontSize: 15,
    ...FONT.regular,
    textAlign: 'center',
    lineHeight: 23,
  },
  divider: {
    width: '100%',
    height: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  toggleLabel: {
    fontSize: 15,
    ...FONT.semibold,
  },
  toggleSub: {
    fontSize: 12,
    ...FONT.regular,
    marginTop: 2,
  },
  gotItBtn: {
    width: '100%',
    height: 52,
    borderRadius: 16,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  gotItText: {
    fontSize: 16,
    ...FONT.bold,
    color: '#fff',
  },
});
