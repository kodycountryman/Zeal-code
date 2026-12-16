import { useTourTarget } from '@/context/AppTourContext';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useZealTheme } from '@/context/AppContext';
import { BreakerGlass } from '@/components/BreakerGlass';
import { TabBar, type TabBarTab } from '@/modules/zeal-native-sheet/src';
import { ResumeWorkoutAccessory, useIsLiveSession } from '@/components/dock/NativeTabBarExtras';
import { useDockQuickActions } from '@/components/dock/useDockQuickActions';
import RunDockControls from '@/components/run/RunDockControls';
import { useTrain } from '@/context/TrainContext';
import { useRunDock } from '@/services/runDock';
import { BRAND_ORANGE } from '@/theme/color';
import { radiusStep } from '@/theme/shape';

// iOS 27+ bottom bar, laid out like the Photos app: Home and Train in a glass
// pill pinned leading, the "+" quick-actions menu as a round glass button
// pinned trailing, both on one row. Built natively (see ZealTabBarView.swift);
// below iOS 27 the app keeps FloatingDock.

const BAR_HEIGHT = 62;
// The "+" is always the brand orange, whatever the training-style accent (STYLE.md).

const TABS: (TabBarTab & { route: string })[] = [
  { key: 'home', title: 'Home', symbol: 'house.fill', selectedSymbol: 'house.fill', route: '/' },
  { key: 'train', title: 'Train', symbol: 'dumbbell.fill', selectedSymbol: 'dumbbell.fill', route: '/train' },
];

export default function ZealTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { accent, isDark, look } = useZealTheme();
  const isLiveSession = useIsLiveSession();
  // The native menu dismisses itself before running an action, so there's no
  // close animation to wait for.
  const actions = useDockQuickActions(() => {}, 0);

  // Legacy /workout and /run paths are redirect shims into Train.
  const activeKey = ['/train', '/workout', '/run'].includes(pathname) ? 'train' : 'home';
  // During a live run on the Run tab the round button on the right is Pause + End, not "+".
  const { mode } = useTrain();
  const runLive = useRunDock((s) => s.live);
  const runMode = activeKey === 'train' && mode === 'run' && runLive;
  const tourPlusRef = useTourTarget('dock-plus');

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(insets.bottom - 13, 8) }]}
      pointerEvents="box-none"
    >
      {isLiveSession && (
        <BreakerGlass breaker="floatingGlass" tint={isDark ? 'dark' : 'light'} style={styles.accessory}>
          <ResumeWorkoutAccessory />
        </BreakerGlass>
      )}
      <TabBar
        height={BAR_HEIGHT}
        tabs={TABS}
        selectedKey={activeKey}
        tint={accent}
        plusTint={look.plusTint ?? BRAND_ORANGE}
        plusHidden={runMode}
        plusIcon="menu"
        actions={actions.map((a) => ({ key: a.key, title: a.label, symbol: a.sfSymbol }))}
        onSelectTab={(key) => {
          const tab = TABS.find((t) => t.key === key);
          if (tab) router.push(tab.route as any);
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
