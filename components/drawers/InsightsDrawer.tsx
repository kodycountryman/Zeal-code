import React, { useCallback, useEffect, useState } from 'react';
import Drawer from '@/components/ui/Drawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import RunInsights from '@/components/run/RunInsights';
import InsightsSegments from '@/components/insights/InsightsSegments';
import OverviewTab from '@/components/insights/OverviewTab';
import AwardsTab from '@/components/insights/AwardsTab';
import StatsTab from '@/components/insights/StatsTab';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type InsightsTab = 'overview' | 'awards' | 'stats' | 'running';

const TABS: { key: InsightsTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'stats', label: 'Strength' },
  { key: 'running', label: 'Running' },
  { key: 'awards', label: 'Awards' },
];

/**
 * Insights: a native-style sheet with a segmented control and one tab body at a time.
 * Each tab lives in components/insights and only mounts (and computes) while it is showing.
 */
export default function InsightsDrawer({ visible, onClose }: Props) {
  const [tab, setTab] = useState<InsightsTab>('overview');
  const [runLogId, setRunLogId] = useState<string | null>(null);

  // Always open on Overview.
  useEffect(() => {
    if (visible) setTab('overview');
  }, [visible]);

  const openRun = useCallback((id: string) => setRunLogId(id), []);

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Insights"
        headerExtra={<InsightsSegments items={TABS} value={tab} onChange={setTab} />}
        expand
        scrollResetKey={tab}
        groupedBackground
        deep
        snapPoints={['90%']}
      >
        {visible && tab === 'overview' ? <OverviewTab /> : null}
        {visible && tab === 'awards' ? <AwardsTab /> : null}
        {visible && tab === 'stats' ? <StatsTab /> : null}
        {visible && tab === 'running' ? <RunInsights onOpenRun={openRun} /> : null}
      </Drawer>

      <RunLogDrawer visible={runLogId !== null} runId={runLogId} onClose={() => setRunLogId(null)} />
    </>
  );
}
