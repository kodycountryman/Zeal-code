// Phase 42: the one-time welcome sheet. Shows once on Home, then asks whether to show the tours.
import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useAppContext } from '@/context/AppContext';
import { useAppTour } from '@/context/AppTourContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useMonthlyStore } from '@/services/monthlyChallenge';
import { useOpenSheets } from '@/services/openSheets';
import { haptic } from '@/theme/motion';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';

/** Mounted on Home. `ready`: Home is focused and nothing else is covering it. */
export default function WelcomeSheet({ ready }: { ready: boolean }) {
  const { loaded, choice, choose } = useAppTour();
  const runner = useAppContext().sides.pick === 'run';
  const { paywallOpen } = useSubscription();
  // An earned medal goes first; the two must never open over each other.
  const covered = useOpenSheets((s) => s.count > 0);
  const medalWaiting = useMonthlyStore((s) => s.queue.length > 0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!loaded || choice || !ready || paywallOpen || covered || medalWaiting) return;
    const t = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(t);
  }, [loaded, choice, ready, paywallOpen, covered, medalWaiting]);

  const pick = (c: 'tour' | 'explore') => {
    haptic.select();
    choose(c);
    setVisible(false);
  };

  return (
    <Drawer
      visible={visible}
      onClose={() => pick('explore')}
      title="Welcome to Zeal+"
      groupedBackground
      pinnedFooter={(
        <View style={styles.footer}>
          <Button label="Show me around" size="lg" fullWidth onPress={() => pick('tour')} testID="welcome-tour" />
          <Button label="I'll explore" variant="tertiary" size="md" fullWidth onPress={() => pick('explore')} testID="welcome-explore" />
        </View>
      )}
    >
      <GroupedSection footer="A short tour shows up the first time you open each tab. You can replay it from Settings > Help.">
        {runner ? [
          <ListRow key="today" icon="calendar" label="Today's run" subtitle="Picked from your recent runs, or from your plan" />,
          <ListRow key="run" icon="figure-run" label="Run your way" subtitle="GPS or treadmill, with live pace, intervals and voice" />,
          <ListRow key="lift" icon="dumbbell" label="Workouts" subtitle="One line on Home whenever you want to lift" />,
          <ListRow key="insights" icon="bar-chart-3" label="Insights" subtitle="Training Score, pace and records" />,
        ] : [
          <ListRow key="today" icon="calendar" label="Today's workout" subtitle="A session built for you every day, or from your plan" />,
          <ListRow key="lift" icon="dumbbell" label="Train your way" subtitle="List mode for the whole workout, Focus mode for one set at a time" />,
          <ListRow key="run" icon="figure-run" label="Runs" subtitle="GPS runs, plans and races, with live pace and voice" />,
          <ListRow key="insights" icon="bar-chart-3" label="Insights" subtitle="Training Score, muscle readiness and records" />,
        ]}
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: drawerNative.gutter, paddingVertical: space[2], gap: space[1] },
});
