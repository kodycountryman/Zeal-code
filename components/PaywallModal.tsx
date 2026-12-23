import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Modal,
  ActivityIndicator,
  Linking,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { PlatformIcon } from '@/components/PlatformIcon';
import PaywallPages from '@/components/paywall/PaywallPages';
import WorkoutBackdrop from '@/components/workout/WorkoutBackdrop';
import { useZealTheme } from '@/context/AppContext';
import { PAYWALL_PAGES, type PaywallTarget } from '@/services/paywallTarget';
import { useSubscription, PaywallVersion } from '@/context/SubscriptionContext';
import { PRO_GOLD } from '@/services/proGate';
import { SWIFT_REANIMATED_SPRING } from '@/theme/motion';
import { notice } from '@/services/confirm';
import { BRAND_ORANGE, ON_ACCENT } from '@/theme/color';
import { brandType, onDark, paywallLook } from '@/theme/brand';
import { radius, space, circle, GUTTER, TOUCH_MIN } from '@/theme/shape';
import { FONT, text } from '@/theme/type';

const GOLD = PRO_GOLD;

const TERMS_URL = 'https://zealplus.app/terms-of-service.html';
const PRIVACY_URL = 'https://zealplus.app/privacy-policy.html';

interface Props {
  visible: boolean;
  version: PaywallVersion;
  onClose: () => void;
  onPurchase: () => void;
  onRestore: () => void;
  isPurchasing: boolean;
  isRestoring: boolean;
  purchaseError: string | null;
  restoreError: string | null;
  /** Display price shown in paywall copy, e.g. "$5.99". */
  priceString: string | null;
  /** Where to open, from what the person tapped. */
  target?: PaywallTarget | null;
}

export default function PaywallModal({
  visible,
  version,
  onClose,
  onPurchase,
  onRestore,
  isPurchasing,
  isRestoring,
  purchaseError,
  restoreError,
  priceString,
  target,
}: Props) {
  const scaleAnim = useRef(new Animated.Value(0.96)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const ctaScale = useSharedValue(1);
  const ctaAnimStyle = useAnimatedStyle(() => ({ transform: [{ scale: ctaScale.value }] }));

  const isTrial = true;
  const { width } = useWindowDimensions();
  const { accent } = useZealTheme();
  // Read from the app window: a SafeAreaView inside this modal reports no inset and the header slid under the clock.
  const insets = useSafeAreaInsets();
  const pager = useRef<ScrollView>(null);
  const first = Math.max(0, PAYWALL_PAGES.indexOf(target?.page ?? 'styles'));
  const [page, setPage] = useState(first);

  useEffect(() => {
    if (visible) setPage(first);
  }, [visible, first]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          speed: 20,
          bounciness: 4,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.96);
      opacityAnim.setValue(0);
    }
  }, [visible]);

  useEffect(() => {
    if (purchaseError) void notice('Purchase Failed', purchaseError);
  }, [purchaseError]);

  useEffect(() => {
    if (restoreError) void notice('Restore Failed', restoreError);
  }, [restoreError]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
      testID="paywall-modal"
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.container, { opacity: opacityAnim, transform: [{ scale: scaleAnim }] }]}>
          <WorkoutBackdrop color={accent} />
          <View style={[styles.safeArea, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.topBar}>
              <View style={styles.topSide} />
              <View style={styles.zealProRow}>
                <PlatformIcon name="crown" size={14} color={GOLD} strokeWidth={2} />
                <Text style={styles.zealProLabel}>ZEAL PRO</Text>
              </View>
              <TouchableOpacity style={styles.topSide} onPress={onClose} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Close" testID="paywall-close">
                <View style={styles.closeBtn}>
                  <PlatformIcon name="x" size={16} color={onDark(0.6)} strokeWidth={2.5} />
                </View>
              </TouchableOpacity>
            </View>

            <PaywallPages
              ref={pager}
              width={width}
              first={first}
              detail={target?.detail}
              accent={accent}
              onPage={setPage}
            />

            <View style={styles.dots}>
              {PAYWALL_PAGES.map((key, i) => (
                <TouchableOpacity
                  key={key}
                  hitSlop={space[2]}
                  onPress={() => { pager.current?.scrollTo({ x: i * width, animated: true }); setPage(i); }}
                  accessibilityRole="button"
                  accessibilityLabel={`Page ${i + 1} of ${PAYWALL_PAGES.length}`}
                >
                  <View style={[styles.dot, i === page && styles.dotOn]} />
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.footer}>
              {/* The price stays in view on every page (App Store guideline 3.1.2). */}
              <View>
                <Text style={styles.priceLine}>7 days free, then {priceString ?? ''}/month</Text>
                <Text style={styles.priceSub}>No charge until Day 8. Auto-renews monthly until canceled.</Text>
              </View>
              <Reanimated.View style={[styles.full, ctaAnimStyle]}>
                <TouchableOpacity
                  style={[styles.ctaBtn, (isPurchasing || isRestoring) && styles.ctaBtnLoading]}
                  onPress={onPurchase}
                  onPressIn={() => { ctaScale.value = withSpring(0.96, SWIFT_REANIMATED_SPRING); }}
                  onPressOut={() => { ctaScale.value = withSpring(1, SWIFT_REANIMATED_SPRING); }}
                  activeOpacity={1}
                  disabled={isPurchasing || isRestoring}
                  testID="paywall-cta"
                >
                  {isPurchasing
                    ? <ActivityIndicator color={ON_ACCENT} size="small" />
                    : <Text style={styles.ctaBtnText}>{isTrial ? 'Start 7-Day Free Trial' : `Unlock Pro · ${priceString ?? ''}/mo`}</Text>}
                </TouchableOpacity>
              </Reanimated.View>

              {/* ── Apple-required subscription disclosures ── */}
              <Text style={styles.disclosureText}>
                Payment is charged to your Apple ID at confirmation of purchase. Subscription automatically renews each month unless canceled at least 24 hours before the end of the current period. Manage or cancel anytime in Settings › Apple ID › Subscriptions.
              </Text>

              <View style={styles.footerLinks}>
                <TouchableOpacity
                  onPress={onRestore}
                  disabled={isPurchasing || isRestoring}
                  activeOpacity={0.7}
                  testID="paywall-restore"
                >
                  {isRestoring
                    ? <ActivityIndicator color={onDark(0.3)} size="small" />
                    : <Text style={styles.footerLinkText}>Restore Purchases</Text>
                  }
                </TouchableOpacity>
                <Text style={styles.footerDot}>·</Text>
                <TouchableOpacity onPress={() => void Linking.openURL(TERMS_URL)} activeOpacity={0.7}>
                  <Text style={styles.footerLinkText}>Terms</Text>
                </TouchableOpacity>
                <Text style={styles.footerDot}>·</Text>
                <TouchableOpacity onPress={() => void Linking.openURL(PRIVACY_URL)} activeOpacity={0.7}>
                  <Text style={styles.footerLinkText}>Privacy</Text>
                </TouchableOpacity>
              </View>
            </View>

          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function ConnectedPaywallModal() {
  const {
    paywallOpen,
    paywallTarget,
    paywallVersion,
    closePaywall,
    startPurchase,
    restorePurchases,
    isPurchasing,
    isRestoring,
    purchaseError,
    restoreError,
  } = useSubscription();

  // Display copy is intentionally fixed to the approved App Store price.
  // RevenueCat offerings still drive purchasing in SubscriptionContext, but
  // sandbox/test products can report prices like $0.99 and make the paywall
  // copy look wrong.
  const priceString = '$5.99';

  return (
    <PaywallModal
      visible={paywallOpen}
      target={paywallTarget}
      version={paywallVersion}
      onClose={closePaywall}
      onPurchase={startPurchase}
      onRestore={restorePurchases}
      isPurchasing={isPurchasing}
      isRestoring={isRestoring}
      purchaseError={purchaseError}
      restoreError={restoreError}
      priceString={priceString}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: paywallLook.scrim,
  },
  container: {
    flex: 1,
    backgroundColor: paywallLook.bg,
    overflow: 'hidden',
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: GUTTER,
    paddingTop: space[1],
  },
  topSide: {
    ...circle(TOUCH_MIN),
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    ...circle(32),
    backgroundColor: onDark(0.1),
    alignItems: 'center',
    justifyContent: 'center',
  },
  zealProRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zealProLabel: {
    ...text.chartLabel,
    ...FONT.bold,
    color: GOLD,
    letterSpacing: 4,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space[2],
    paddingVertical: space[3],
  },
  dot: {
    ...circle(6),
    backgroundColor: onDark(0.22),
  },
  dotOn: {
    width: 18,
    backgroundColor: ON_ACCENT,
  },
  priceLine: {
    ...text.headline,
    color: ON_ACCENT,
    textAlign: 'center',
  },
  priceSub: {
    ...text.footnote,
    color: onDark(0.55),
    textAlign: 'center',
    marginTop: space[1],
  },
  full: {
    width: '100%',
  },

  // ── Footer / CTA ──────────────────────────────────
  footer: {
    paddingHorizontal: space[5],
    paddingBottom: space[2],
    gap: space[3],
    alignItems: 'center',
  },
  ctaBtn: {
    width: '100%',
    backgroundColor: BRAND_ORANGE,
    borderRadius: radius.button,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: BRAND_ORANGE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  ctaBtnLoading: {
    opacity: 0.75,
  },
  ctaBtnText: {
    ...text.headline,
    color: ON_ACCENT,
    ...FONT.bold,
    letterSpacing: -0.2,
  },
  disclosureText: {
    ...brandType.legalSmall,
    ...FONT.regular,
    color: onDark(0.35),
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerLinkText: {
    ...text.caption,
    color: onDark(0.3),
  },
  footerDot: {
    ...text.caption,
    color: onDark(0.2),
  },
});
