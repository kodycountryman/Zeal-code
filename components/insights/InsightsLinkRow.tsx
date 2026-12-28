/**
 * InsightsLinkRow — a list row that opens Insights on one tab, stacked over the drawer
 * it sits in, so closing Insights lands back where you were.
 *
 * Insights is free to open, the same as "My Fitness Insights" in the Athlete Profile.
 * The Pro limits live inside it (history, fitness profile detail, 8 week load trend).
 */
import React, { useCallback, useState } from 'react';
import { ListRow } from '@/components/drawers/GroupedList';
import InsightsDrawer, { type InsightsTab } from '@/components/drawers/InsightsDrawer';

interface Props {
  tab: InsightsTab;
  label: string;
}

export default function InsightsLinkRow({ tab, label }: Props) {
  const [open, setOpen] = useState(false);
  // Insights is only built once it has been opened from here.
  const [built, setBuilt] = useState(false);

  const onPress = useCallback(() => {
    setBuilt(true);
    setOpen(true);
  }, []);

  return (
    <>
      <ListRow
        label={label}
        icon="bar-chart-3"
        chevron
        onPress={onPress}
        testID={`insights-link-${tab}`}
      />
      {built ? (
        <InsightsDrawer visible={open} onClose={() => setOpen(false)} initialTab={tab} />
      ) : null}
    </>
  );
}
