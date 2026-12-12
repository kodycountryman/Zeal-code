import React, { useEffect, useRef } from 'react';
import { LogBox } from 'react-native';
import { Tabs } from 'expo-router';
import FloatingDock from '@/components/FloatingDock';
import ZealTabBar from '@/components/dock/ZealTabBar';
import { useSubscription } from '@/context/SubscriptionContext';
import { ConnectedPaywallModal } from '@/components/PaywallModal';
import PlanMedalHost from '@/components/medals/PlanMedalHost';
import PlanSheets from '@/components/plan/PlanSheets';
import ZealTipBanner from '@/components/ZealTipBanner';
import { ToastHost } from '@/components/ui';
import LogRunDrawer from '@/components/drawers/LogRunDrawer';
import HealthImportReviewDrawer from '@/components/drawers/HealthImportReviewDrawer';
import LogWorkoutDrawer from '@/components/drawers/LogWorkoutDrawer';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useLogRun } from '@/services/logRun';
import { AppTourProvider } from '@/context/AppTourContext';
import { IS_IOS_27 } from '@/constants/platform';
import { useNativeUI } from '@/services/breakers';
import UnsavedRunGate from '@/components/run/UnsavedRunGate';

// WheelPicker uses FlatList inside the workout tab's ScrollView — known RN limitation, works correctly
LogBox.ignoreLogs(['VirtualizedLists should never be nested']);

function TabsWithPaywall() {
  const native27 = useNativeUI('tabBar');
  const { loaded, triggerAppOpen } = useSubscription();
  const triggered = useRef(false);

  useEffect(() => {
    if (loaded && !triggered.current) {
      triggered.current = true;
      __DEV__ && console.log('[tabs] Triggering app open for subscription check');
      triggerAppOpen();
    }
  }, [loaded]);

  // Tour auto-start was moved to the Train tab (see app/(tabs)/train.tsx) so
  // new users see the Home tab first and only encounter the tour when they
  // actually land on the workout screen.

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false }}
        // iOS 27+: the native Photos-style bar (tab pill leading, "+" menu
        // trailing). Older iOS keeps the custom floating dock.
        tabBar={() => (native27 ? <ZealTabBar /> : <FloatingDock />)}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="train" />
        {/* Legacy /workout and /run Tabs.Screen entries were removed —
            no remaining router.push('/workout' | '/run') call sites in the
            codebase, and keeping them registered surfaced a React
            static-flag assertion when TrainScreen also composed the same
            route components. /train is the sole entry point now. */}
      </Tabs>
      <ConnectedPaywallModal />
      <PlanMedalHost />
      <ZealTipBanner />
      <ToastHost />
      <LogRunSheet />
      <HealthImportReviewDrawer />
      <LogWorkoutSheet />
      <PlanSheets />
      <UnsavedRunGate />
    </>
  );
}

function LogRunSheet() {
  const visible = useLogRun((s) => s.visible);
  const close = useLogRun((s) => s.close);
  return <LogRunDrawer visible={visible} onClose={close} />;
}

/** Mounted here so "Log a Workout" opens from whichever tab asked for it. */
function LogWorkoutSheet() {
  const tracking = useWorkoutTracking();
  return <LogWorkoutDrawer visible={tracking.logPreviousVisible} onClose={() => tracking.setLogPreviousVisible(false)} />;
}

export default function TabLayout() {
  return (
    <AppTourProvider>
      <TabsWithPaywall />
    </AppTourProvider>
  );
}
