import createContextHook from '@nkzw/create-context-hook';
import { asPaywallTarget, type PaywallTarget } from '@/services/paywallTarget';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import PurchasesWrapper from '@/services/purchases';
import { offerFrom, paywallPackage, type OfferState } from '@/services/paywallOffer';
import { useAppContext } from '@/context/AppContext';
import { confirm, notice } from '@/services/confirm';
import { cancelTrialReminder, requestNotificationPermissions, scheduleTrialReminder } from '@/services/notificationService';
import { reminderDate } from '@/services/trialReminder';
import { TEST_ACCOUNT_ENABLED } from '@/constants/testAccount';

export type SubscriptionState = 'never_seen' | 'active' | 'lapsed';

const STORAGE_KEY = '@zeal_subscription_v2';

import { DEV_FORCE_PRO } from '@/constants/devFlags'; // must be null for TestFlight / App Store
import { useProOverride } from '@/services/breakers';
import { useFunMode } from '@/services/funMode';

interface PersistedState {
  hasEverStarted: boolean;
  appOpenCount: number;
  lastPaywallShownAtOpenCount: number;
}

const DEFAULT_PERSISTED: PersistedState = {
  hasEverStarted: false,
  appOpenCount: 0,
  lastPaywallShownAtOpenCount: -99,
};

function getRCApiKey(): string {
  const testKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY ?? '';

  // Use the test key only when explicitly available; otherwise fall back to native keys.
  // This prevents the "no singleton instance" error when running dev builds without env vars set.
  if (Platform.OS === 'web') return testKey;
  if (__DEV__ && testKey) return testKey;

  return Platform.select({
    ios: 'appl_TfLZeJsUZikUiPDhmQZAHyUCvrm',
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY ?? '',
    default: testKey,
  }) ?? '';
}



try {
  const key = getRCApiKey();
  __DEV__ && console.log('[subscription] RC configure attempt', {
    hasKey: Boolean(key),
    platform: Platform.OS,
    isDev: __DEV__,
  });
  if (key) {
    PurchasesWrapper.configure({ apiKey: key });
    __DEV__ && console.log('[subscription] RevenueCat configured');
  } else {
    __DEV__ && console.warn('[subscription] RevenueCat API key is empty; skipping RC.configure');
  }
} catch (e) {
  __DEV__ && console.warn('[subscription] RC configure failed:', e);
}

/** Asked once the trial has started, so nothing stands between the person and the trial button. */
async function offerTrialReminder(entitlement: unknown, price: string): Promise<void> {
  const at = reminderDate(entitlement);
  if (!at) return;
  const day = at.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const yes = await confirm({
    title: "You're in. Want a reminder?",
    message: `We can send one notification on ${day}, 3 days before the ${price} charge.`,
    cancelLabel: 'No Thanks',
    confirmLabel: 'Remind Me',
  });
  if (!yes) return;
  const set = (await requestNotificationPermissions()) === 'granted' && (await scheduleTrialReminder(at, price));
  if (!set) void notice('Reminder not set', 'Notifications are off for Zeal. Turn them on in your phone settings, or set your own reminder.');
}

export const [SubscriptionProvider, useSubscription] = createContextHook(() => {
  const app = useAppContext();
  const queryClient = useQueryClient();
  const hasTriggeredThisSession = useRef(false);
  const paywallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevResetTokenRef = useRef<number>(app.newUserResetToken);

  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallTarget, setPaywallTarget] = useState<PaywallTarget | null>(null);
  const [persisted, setPersisted] = useState<PersistedState>(DEFAULT_PERSISTED);
  const [persistedLoaded, setPersistedLoaded] = useState(false);

  const persistedRef = useRef(persisted);
  persistedRef.current = persisted;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedState>;
          setPersisted({ ...DEFAULT_PERSISTED, ...parsed });
        }
      } catch (e) {
        __DEV__ && console.warn('[subscription] Failed to load persisted state:', e);
      }
      setPersistedLoaded(true);
    })();
  }, []);

  const savePersisted = useCallback(async (state: PersistedState) => {
    setPersisted(state);
    persistedRef.current = state;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      __DEV__ && console.warn('[subscription] Failed to save state:', e);
    }
  }, []);

  const resetLocalSubscriptionState = useCallback(() => {
    if (paywallTimerRef.current) {
      clearTimeout(paywallTimerRef.current);
      paywallTimerRef.current = null;
    }
    hasTriggeredThisSession.current = false;
    persistedRef.current = DEFAULT_PERSISTED;
    setPersisted(DEFAULT_PERSISTED);
    setPaywallOpen(false);
    void AsyncStorage.removeItem(STORAGE_KEY).catch((e) =>
      __DEV__ && console.warn('[subscription] Failed to reset local state:', e)
    );
    void queryClient.invalidateQueries({ queryKey: ['rc_customer_info'] });
  }, [queryClient]);

  useEffect(() => {
    if (app.newUserResetToken !== 0 && app.newUserResetToken !== prevResetTokenRef.current) {
      prevResetTokenRef.current = app.newUserResetToken;
      resetLocalSubscriptionState();
    }
  }, [app.newUserResetToken, resetLocalSubscriptionState]);

  const customerInfoQuery = useQuery({
    queryKey: ['rc_customer_info'],
    queryFn: () => PurchasesWrapper.getCustomerInfo(),
    retry: 1,
    staleTime: 30_000,
    enabled: persistedLoaded,
  });

  const proStatusReady = persistedLoaded && (customerInfoQuery.isSuccess || customerInfoQuery.isError);

  // The test account (dev only, see constants/testAccount.ts) is always Pro so every feature shows populated.
  const proOverride = useProOverride(); // live dev switch (Breaker Panel); null in release builds
  const hasPro = proOverride !== null
    ? proOverride
    : TEST_ACCOUNT_ENABLED
    ? true
    : __DEV__ && DEV_FORCE_PRO !== null
      ? DEV_FORCE_PRO
      : customerInfoQuery.isSuccess && Boolean(customerInfoQuery.data?.entitlements.active['pro']);

  // Fun Mode is Pro: once Pro is known to be inactive, the look steps back (the switch keeps its place).
  useEffect(() => { useFunMode.setState({ locked: proStatusReady && !hasPro }); }, [proStatusReady, hasPro]);

  const hasPro_ref = useRef(hasPro);
  hasPro_ref.current = hasPro;

  useEffect(() => {
    return () => {
      if (paywallTimerRef.current) clearTimeout(paywallTimerRef.current);
    };
  }, []);

  // Auto-close the paywall if Pro status flips true while it's open — covers
  // the window between a successful purchase and the RC customerInfo refetch
  // landing, so the user isn't left staring at a paywall after paying.
  useEffect(() => {
    if (hasPro && paywallOpen) {
      __DEV__ && console.log('[subscription] hasPro flipped true — auto-closing paywall');
      setPaywallOpen(false);
      if (paywallTimerRef.current) {
        clearTimeout(paywallTimerRef.current);
        paywallTimerRef.current = null;
      }
    }
  }, [hasPro, paywallOpen]);

  useEffect(() => {
    if (customerInfoQuery.isSuccess && hasPro && persistedLoaded) {
      const p = persistedRef.current;
      if (!p.hasEverStarted) {
        __DEV__ && console.log('[subscription] Syncing hasEverStarted from RC');
        savePersisted({ ...p, hasEverStarted: true });
      }
    }
  }, [hasPro, persistedLoaded, customerInfoQuery.isSuccess, savePersisted]);

  // Canceled or already paying: the trial reminder would be wrong.
  useEffect(() => {
    if (customerInfoQuery.data && !reminderDate(customerInfoQuery.data.entitlements.active['pro'])) void cancelTrialReminder();
  }, [customerInfoQuery.data]);

  const deriveState = useCallback((p: PersistedState, hp: boolean): SubscriptionState => {
    if (hp) return 'active';
    if (p.hasEverStarted) return 'lapsed';
    return 'never_seen';
  }, []);

  const subscriptionState = deriveState(persisted, hasPro);

  const offeringsQuery = useQuery({
    queryKey: ['rc_offerings'],
    queryFn: () => PurchasesWrapper.getOfferings(),
    retry: 1,
    staleTime: 300_000,
    enabled: persistedLoaded,
  });

  // The store decides who still gets the trial, not our own history: it knows about other phones and reinstalls.
  const pkg = paywallPackage(offeringsQuery.data);
  const productId: string | null = pkg?.product?.identifier ?? null;
  const eligibilityQuery = useQuery({
    queryKey: ['rc_trial_eligibility', productId],
    // A query may not return undefined; null reads as "no trial".
    queryFn: async () => (await PurchasesWrapper.getTrialEligibility(productId!)) ?? null,
    retry: 1,
    staleTime: 300_000,
    enabled: Platform.OS === 'ios' && productId !== null,
  });
  const offersLoading = !persistedLoaded || offeringsQuery.isFetching && !pkg
    || Platform.OS === 'ios' && productId !== null && eligibilityQuery.isPending;
  const eligibility = eligibilityQuery.data ?? undefined;
  const paywallOffer = useMemo((): OfferState => {
    if (offersLoading) return { status: 'loading' };
    const offer = offerFrom(pkg, Platform.OS, eligibility);
    return offer ? { status: 'ready', ...offer } : { status: 'failed' };
  }, [offersLoading, pkg, eligibility]);

  const triggerAppOpen = useCallback(async () => {
    if (hasTriggeredThisSession.current) return;
    if (!persistedLoaded) return;
    hasTriggeredThisSession.current = true;

    const p = persistedRef.current;
    const hp = hasPro_ref.current;
    const newCount = p.appOpenCount + 1;
    const next: PersistedState = { ...p, appOpenCount: newCount };

    __DEV__ && console.log('[subscription] App open #', newCount, '| hasPro:', hp);

    // Pro users never see the paywall
    if (hp) {
      await savePersisted(next);
      return;
    }

    // Skip first open entirely — let new users explore
    // After that: show every other open (open 2, 4, 6, 8...)
    const shouldShow = newCount > 1 && newCount % 2 === 0;

    if (shouldShow) {
      await savePersisted({ ...next, lastPaywallShownAtOpenCount: newCount });
      if (paywallTimerRef.current) clearTimeout(paywallTimerRef.current);
      paywallTimerRef.current = setTimeout(() => {
        // Re-check Pro status at fire time — RevenueCat may have confirmed Pro
        // (or the user may have purchased from another entry point) during
        // the 7s delay, in which case we must not show the paywall.
        if (hasPro_ref.current) {
          __DEV__ && console.log('[subscription] Paywall timer fired but user is now Pro — suppressed');
          return;
        }
        setPaywallTarget(null);
        setPaywallOpen(true);
      }, 7000);
    } else {
      await savePersisted(next);
    }
  }, [persistedLoaded, savePersisted]);

  const openPaywall = useCallback((target?: unknown) => {
    // Guard against call sites that invoke openPaywall on Pro users (e.g. a
    // locked style chip tapped before hasPro_ref refreshed). Pro users never
    // see the paywall regardless of entry point.
    if (hasPro_ref.current) {
      __DEV__ && console.log('[subscription] openPaywall() suppressed — user is Pro');
      return;
    }
    __DEV__ && console.log('[subscription] Manual paywall open');
    setPaywallTarget(asPaywallTarget(target));
    setPaywallOpen(true);
  }, []);

  const closePaywall = useCallback(() => {
    __DEV__ && console.log('[subscription] Paywall closed');
    setPaywallOpen(false);
  }, []);

  const purchaseMutation = useMutation({
    mutationFn: async () => {
      __DEV__ && console.log('[subscription] Fetching offerings live before purchase...');
      let offerings = offeringsQuery.data;
      if (!offerings?.current) {
        offerings = await PurchasesWrapper.getOfferings();
        __DEV__ && console.log('[subscription] Live offerings fetch — current:', offerings?.current?.identifier ?? 'none');
        queryClient.setQueryData(['rc_offerings'], offerings);
      }
      const pkg = paywallPackage(offerings);
      if (!pkg) {
        __DEV__ && console.warn('[subscription] No package found. availablePackages:', offerings?.current?.availablePackages?.length ?? 0);
        throw new Error('No packages found in this offering. Please check your RevenueCat dashboard configuration.');
      }
      __DEV__ && console.log('[subscription] Purchasing package:', pkg.identifier);
      return PurchasesWrapper.purchasePackage(pkg);
    },
    onSuccess: async (result) => {
      const isActive = Boolean(result.customerInfo.entitlements.active['pro']);
      __DEV__ && console.log('[subscription] Purchase result — hasPro:', isActive);
      const p = persistedRef.current;
      await savePersisted({ ...p, hasEverStarted: true });
      await queryClient.invalidateQueries({ queryKey: ['rc_customer_info'] });
      // The trial is used now; ask again so a lapsed person is never offered a second one.
      void queryClient.invalidateQueries({ queryKey: ['rc_trial_eligibility'] });
      if (isActive) {
        setPaywallOpen(false);
        // After the paywall has slid away; an alert over a closing modal gets lost.
        const price = paywallOffer.status === 'ready' ? paywallOffer.price : '';
        if (price) setTimeout(() => void offerTrialReminder(result.customerInfo.entitlements.active['pro'], price), 700);
      }
    },
    onError: (e) => {
      __DEV__ && console.warn('[subscription] Purchase error:', e);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => PurchasesWrapper.restorePurchases(),
    onSuccess: async (customerInfo) => {
      const isActive = Boolean(customerInfo.entitlements.active['pro']);
      __DEV__ && console.log('[subscription] Restore result — hasPro:', isActive);
      if (isActive) {
        const p = persistedRef.current;
        await savePersisted({ ...p, hasEverStarted: true });
        await queryClient.invalidateQueries({ queryKey: ['rc_customer_info'] });
        setPaywallOpen(false);
      }
    },
    onError: (e) => {
      __DEV__ && console.warn('[subscription] Restore error:', e);
    },
  });

  return useMemo(() => ({
    subscriptionState,
    hasPro,
    proStatusReady,
    paywallOffer,
    retryPaywallOffer: () => { void offeringsQuery.refetch(); },
    paywallOpen,
    openPaywall,
    paywallTarget,
    closePaywall,
    triggerAppOpen,
    startPurchase: () => purchaseMutation.mutate(),
    isPurchasing: purchaseMutation.isPending,
    purchaseError: purchaseMutation.error ? String(purchaseMutation.error) : null,
    restorePurchases: () => restoreMutation.mutate(),
    isRestoring: restoreMutation.isPending,
    restoreError: restoreMutation.error ? String(restoreMutation.error) : null,
    loaded: persistedLoaded,
    offerings: offeringsQuery.data ?? null,
    // Exposed so other subsystems (ZealTipBanner, future onboarding nudges)
    // can gate behavior on the user's lifetime app-open count without
    // maintaining their own persisted counter.
    appOpenCount: persisted.appOpenCount,
  }), [
    subscriptionState, hasPro, proStatusReady, paywallOffer, offeringsQuery.refetch, paywallOpen,
    openPaywall, closePaywall, triggerAppOpen, paywallTarget,
    purchaseMutation.mutate, purchaseMutation.isPending, purchaseMutation.error,
    restoreMutation.mutate, restoreMutation.isPending, restoreMutation.error,
    persistedLoaded, offeringsQuery.data, persisted.appOpenCount,
  ]);
});
