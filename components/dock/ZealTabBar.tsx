import { showPage } from '@/services/communityPreview';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useTourTarget } from '@/context/AppTourContext';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useZealTheme } from '@/context/AppContext';
import { onFill } from '@/theme/packs';
import { BreakerGlass } from '@/components/BreakerGlass';
import { TabBar } from '@/modules/zeal-native-sheet/src';
import { ResumeRunAccessory, ResumeWorkoutAccessory, useIsLiveSession } from '@/components/dock/NativeTabBarExtras';
import { useDockQuickActions } from '@/components/dock/useDockQuickActions';
import RunDockControls from '@/components/run/RunDockControls';
import { useCommunityEnabled } from '@/services/breakers';
import { dockDestinations, destinationKey } from '@/components/dock/destinations';
import { useRunDock } from '@/services/runDock';
import { useTabTitles } from '@/services/tabTitles';
import { BRAND_ORANGE } from '@/theme/color';
import { radiusStep } from '@/theme/shape';

// iOS 27+ bottom bar, laid out like the Photos app: Home and Train in a glass
// pill pinned leading, the "+" quick-actions menu as a round glass button
// pinned trailing, both on one row. Built natively (see ZealTabBarView.swift);
// below iOS 27 the app keeps FloatingDock.

const BAR_HEIGHT = 62;
// The "+" is always the brand orange, whatever the training-style accent (STYLE.md).

export default function ZealTabBar() {
  const community = useCommunityEnabled();
  const tracking = useWorkoutTracking();
  const runLive = useRunDock((s) => s.live);
  const router = useRouter();
  const pathname = usePathname();
  const routeKey = destinationKey(pathname);
  const destinations = dockDestinations(community, tracking.isWorkoutActive, runLive, routeKey === 'train');
  const insets = useSafeAreaInsets();
  const { accent, isDark, look } = useZealTheme();
  const isLiveSession = useIsLiveSession();
  // The native menu dismisses itself before running an action, so there's no
  // close animation to wait for.
  const actions = useDockQuickActions(() => {}, 0);

  const tabs = destinations.map(({ key, label, symbol }) => ({ key, title: label, symbol, selectedSymbol: symbol }));
  const activeKey = destinations.some((tab) => tab.key === routeKey) ? routeKey : 'home';
  const runMode = activeKey === 'run' && runLive;
  const resumeRun = runLive && pathname !== '/run' && !tracking.isWorkoutActive;
  const showTitles = useTabTitles((s) => s.on);
  const tourPlusRef = useTourTarget('dock-plus');

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(insets.bottom - 13, 8) }]}
      pointerEvents="box-none"
    >
      {(resumeRun || isLiveSession || (tracking.isWorkoutActive && pathname !== '/train')) && (
        <BreakerGlass breaker="floatingGlass" tint={isDark ? 'dark' : 'light'} style={styles.accessory}>
          {resumeRun ? <ResumeRunAccessory /> : <ResumeWorkoutAccessory />}
        </BreakerGlass>
      )}
      <TabBar
        height={BAR_HEIGHT}
        tabs={tabs}
        showTitles={showTitles}
        selectedKey={activeKey}
        tint={accent}
        plusTint={look.plusTint ?? BRAND_ORANGE}
        plusInk={onFill(look)}
        plusHidden={runMode || (community && (runLive || tracking.isWorkoutActive))}
        plusIcon="menu"
        actions={actions.map((a) => ({ key: a.key, title: a.label, symbol: a.sfSymbol }))}
        onSelectTab={(key) => {
          const tab = destinations.find((t) => t.key === key);
          if (__DEV__ && key === 'community') showPage('feed');
          if (tab) router.navigate(tab.route);
        }}
        onSelectAction={(key) => actions.find((a) => a.key === key)?.onPress()}
      />
      {/* Where the native "+" sits, so the first-time tour can point at it (Phase 42). */}
      <View ref={tourPlusRef} collapsable={false} pointerEvents="none" style={styles.plusMarker} />
      {runMode && (
        <View style={styles.runDock} pointerEvents="box-none">
          <RunDockControls size={BAR_HEIGHT} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  // Sits exactly where the native "+" is (trailing, bar-height tall).
  plusMarker: {
    position: 'absolute',
    right: 20,
    bottom: 0,
    width: BAR_HEIGHT,
    height: BAR_HEIGHT,
  },
  runDock: {
    position: 'absolute',
    right: 20,
    bottom: 0,
    height: BAR_HEIGHT,
    justifyContent: 'center',
  },
  // The live-session "resume" pill, floating just above the bar.
  accessory: {
    height: 52,
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: radiusStep.r26,
  },
});
