import React, { useEffect, useRef } from 'react';
import { Linking, LogBox, StyleSheet, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import FloatingDock from '@/components/FloatingDock';
import ZealTabBar from '@/components/dock/ZealTabBar';
import { useSubscription } from '@/context/SubscriptionContext';
import { ConnectedPaywallModal } from '@/components/PaywallModal';
import PlanMedalHost from '@/components/medals/PlanMedalHost';
import MonthlyMedalHost from '@/components/medals/MonthlyMedalHost';
import PlanSheets from '@/components/plan/PlanSheets';
import ProfileSheets from '@/components/ProfileSheets';
import ZealTipBanner from '@/components/ZealTipBanner';
import { ToastHost } from '@/components/ui';
import HealthImportReviewDrawer from '@/components/drawers/HealthImportReviewDrawer';
import LogWorkoutDrawer from '@/components/drawers/LogWorkoutDrawer';
import BuildWorkoutDrawer from '@/components/drawers/BuildWorkoutDrawer';
import MountWhenOpened from '@/components/MountWhenOpened';
import { useAppContext, useZealTheme, type SavedWorkout } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRunDock } from '@/services/runDock';
import { useLogRun } from '@/services/logRun';
import { AppTourProvider } from '@/context/AppTourContext';
import { openPreviewInvite } from '@/services/communityPreview';
import { communityStagingConfigured, inviteTokenFromUrl, useStagingInvite } from '@/services/communityStaging';
import { useCommunityEnabled, useNativeUI } from '@/services/breakers';
import { GestureDetector } from 'react-native-gesture-handler';
import { useTabSwipe } from '@/components/fun/useTabSwipe';
import { useFunOn } from '@/services/funMode';
import UnsavedRunGate from '@/components/run/UnsavedRunGate';
import SpotlightTour from '@/components/tour/SpotlightTour';

// WheelPicker uses FlatList inside the workout tab's ScrollView — known RN limitation, works correctly
LogBox.ignoreLogs(['VirtualizedLists should never be nested']);

/** Left to right, as in the dock. */
const TAB_ORDER = ['index', 'train', 'run'] as const;
const TAB_ORDER_COMMUNITY = ['index', 'community', 'train', 'run'] as const;

function TabsWithPaywall() {
  const { isWorkoutActive } = useWorkoutTracking();
  const runLive = useRunDock(s => s.live);
  const community = useCommunityEnabled() && !isWorkoutActive && !runLive;
  const inviteRouter = useRouter();
  const { currentUserId, isGuest } = useAppContext();
  const handledInitialInvite = useRef(false);

  useEffect(() => {
    if (!communityStagingConfigured) return;
    let active = true;
    function handleUrl(url: string) {
      if (!active || !community || !currentUserId || isGuest) return;
      const token = inviteTokenFromUrl(url);
      if (!token) return;
      useStagingInvite.setState({ incoming: { token, userId: currentUserId } });
      inviteRouter.navigate('/community');
    }
    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    if (!handledInitialInvite.current && currentUserId) {
      void Linking.getInitialURL().then((url) => {
        if (!active || handledInitialInvite.current) return;
        handledInitialInvite.current = true;
        if (url) handleUrl(url);
      }).catch(() => {});
    }
    return () => {
      active = false;
      subscription.remove();
    };
  }, [community, currentUserId, inviteRouter, isGuest]);

  useEffect(() => {
    const { incoming } = useStagingInvite.getState();
    if (incoming && (!community || isGuest || incoming.userId !== currentUserId)) {
      useStagingInvite.setState({ incoming: null });
    }
  }, [community, currentUserId, isGuest]);

  useEffect(() => {
    if (!__DEV__ || !community || communityStagingConfigured) return;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const match = /^zeal-plus:\/\/community\?demoInvite=(demo-[0-9]{1,16})$/.exec(url);
      if (!match) return;
      openPreviewInvite(match[1]);
      inviteRouter.navigate('/community');
    });
    return () => subscription.remove();
  }, [community, inviteRouter]);
  const native27 = useNativeUI('tabBar');
  const { colors } = useZealTheme();
  // Fun Mode swipes between tabs. Not during a session, so a stray swipe can't leave it.
  const swipe = useTabSwipe(useFunOn() && !isWorkoutActive && !runLive, community ? TAB_ORDER_COMMUNITY : TAB_ORDER);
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
      <GestureDetector gesture={swipe.gesture}>
      <View style={[styles.fill, { backgroundColor: colors.background }]} collapsable={false}>
      <Tabs
        screenOptions={{ headerShown: false }}
        // iOS 27+: the native Photos-style bar (tab pill leading, "+" menu
        // trailing). Older iOS keeps the custom floating dock.
        tabBar={(props) => { swipe.onBar(props); return native27 ? <ZealTabBar /> : <FloatingDock />; }}
      >
        <Tabs.Screen name="index" options={swipe.options('index')} />
        <Tabs.Protected guard={community}>
          <Tabs.Screen name="community" options={swipe.options('community')} />
        </Tabs.Protected>
        <Tabs.Screen name="train" options={{ lazy: false, ...swipe.options('train') }} />
        <Tabs.Protected guard={!isWorkoutActive || runLive}>
          <Tabs.Screen name="run" options={{ lazy: !swipe.ready, ...swipe.options('run') }} />
        </Tabs.Protected>
        <Tabs.Screen name="workout" options={{ href: null }} />
      </Tabs>
      </View>
      </GestureDetector>
      <ConnectedPaywallModal />
      <PlanMedalHost />
      <MonthlyMedalHost />
      <ZealTipBanner />
      <ToastHost />
      <HealthImportReviewDrawer />
      <LogWorkoutSheet />
      <FavoritesSheet />
      <PlanSheets />
      <ProfileSheets />
      <UnsavedRunGate />
      <SpotlightTour />
    </>
  );
}

/** Mounted here so "Log Activity" opens from whichever tab asked for it ("Log a run" opens it on Run). */
function LogWorkoutSheet() {
  const tracking = useWorkoutTracking();
  const runOpen = useLogRun((s) => s.visible);
  const closeRun = useLogRun((s) => s.close);
  return (
    <LogWorkoutDrawer
      visible={tracking.logPreviousVisible || runOpen}
      initialKind={runOpen ? 'run' : 'workout'}
      onClose={() => { tracking.setLogPreviousVisible(false); closeRun(); }}
    />
  );
}

/** Favorites (saved workouts + the builder), mounted here so it opens from whichever tab asked. */
function FavoritesSheet() {
  const tracking = useWorkoutTracking();
  const ctx = useAppContext();
  const router = useRouter();
  const load = (workout: SavedWorkout) => {
    ctx.setLoadedWorkout(workout);
    ctx.setCurrentWorkoutTitle(workout.name);
    ctx.saveState();
    router.push('/train?mode=workout');
  };
  return (
    <MountWhenOpened open={tracking.buildWorkoutVisible} warmAfterMs={4000}>
      <BuildWorkoutDrawer
        visible={tracking.buildWorkoutVisible}
        onClose={() => tracking.setBuildWorkoutVisible(false)}
        onLoadWorkout={load}
      />
    </MountWhenOpened>
  );
}

export default function TabLayout() {
  return (
    <AppTourProvider>
      <TabsWithPaywall />
    </AppTourProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
