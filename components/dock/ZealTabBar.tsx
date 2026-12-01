import React from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useZealTheme } from '@/context/AppContext';
import { BreakerGlass } from '@/components/BreakerGlass';
import { TabBar, type TabBarTab } from '@/modules/zeal-native-sheet/src';
import { ResumeWorkoutAccessory, useIsLiveSession } from '@/components/dock/NativeTabBarExtras';
import { useDockQuickActions } from '@/components/dock/useDockQuickActions';

// iOS 27+ bottom bar, laid out like the Photos app: Home and Train in a glass
// pill pinned leading, the "+" quick-actions menu as a round glass button
// pinned trailing, both on one row. Built natively (see ZealTabBarView.swift);
// below iOS 27 the app keeps FloatingDock.

const BAR_HEIGHT = 62;
// The "+" is always the brand orange, whatever the training-style accent (STYLE.md).
const BRAND_ORANGE = '#f87116';

const TABS: (TabBarTab & { route: string })[] = [
  { key: 'home', title: 'Home', symbol: 'house.fill', selectedSymbol: 'house.fill', route: '/' },
  { key: 'train', title: 'Train', symbol: 'dumbbell.fill', selectedSymbol: 'dumbbell.fill', route: '/train' },
];

export default function ZealTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { accent, isDark } = useZealTheme();
  const isLiveSession = useIsLiveSession();
  // The native menu dismisses itself before running an action, so there's no
  // close animation to wait for.
  const actions = useDockQuickActions(() => {}, 0);

  // Legacy /workout and /run paths are redirect shims into Train.
  const activeKey = ['/train', '/workout', '/run'].includes(pathname) ? 'train' : 'home';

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
        plusTint={BRAND_ORANGE}
        actions={actions.map((a) => ({ key: a.key, title: a.label, symbol: a.sfSymbol }))}
        onSelectTab={(key) => {
          const tab = TABS.find((t) => t.key === key);
          if (tab) router.push(tab.route as any);
        }}
        onSelectAction={(key) => actions.find((a) => a.key === key)?.onPress()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  // The live-session "resume" pill, floating just above the bar.
  accessory: {
    height: 52,
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 26,
  },
});
