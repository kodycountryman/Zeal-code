/**
 * InsightsLinkRow — a list row that opens Insights on one tab, stacked over the drawer
 * it sits in, so closing Insights lands back where you were.
 *
 * Insights is Pro: for free users the row shows a crown and opens the upgrade prompt,
 * the same as "My Fitness Insights" in the Athlete Profile.
 */
import React, { useCallback, useState } from 'react';
import { ListRow } from '@/components/drawers/GroupedList';
import InsightsDrawer, { type InsightsTab } from '@/components/drawers/InsightsDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate, PRO_GOLD } from '@/services/proGate';
import { iconSize } from '@/theme/shape';

interface Props {
  tab: InsightsTab;
  label: string;
}

export default function InsightsLinkRow({ tab, label }: Props) {
  const { hasPro, openPaywall } = useSubscription();
  const [open, setOpen] = useState(false);
  // Insights is only built once it has been opened from here.
  const [built, setBuilt] = useState(false);

  const onPress = useCallback(() => {
    if (!hasPro) {
      showProGate('insights', openPaywall);
      return;
    }
    setBuilt(true);
    setOpen(true);
  }, [hasPro, openPaywall]);

  return (
    <>
      <ListRow
        label={label}
        icon="bar-chart-3"
        chevron={hasPro}
        trailing={hasPro ? undefined : <PlatformIcon name="crown" size={iconSize.sm} color={PRO_GOLD} strokeWidth={2} />}
        onPress={onPress}
        testID={`insights-link-${tab}`}
      />
      {built ? (
        <InsightsDrawer visible={open} onClose={() => setOpen(false)} initialTab={tab} />
      ) : null}
    </>
  );
}
