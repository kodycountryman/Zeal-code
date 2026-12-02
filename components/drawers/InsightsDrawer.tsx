import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import RunInsights from '@/components/run/RunInsights';
import InsightsSegments from '@/components/insights/InsightsSegments';
import OverviewTab from '@/components/insights/OverviewTab';
import AwardsTab from '@/components/insights/AwardsTab';
import StatsTab from '@/components/insights/StatsTab';
import { useZealTheme } from '@/context/AppContext';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type InsightsTab = 'overview' | 'awards' | 'stats' | 'running';

const TABS: { key: InsightsTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'awards', label: 'Awards' },
  { key: 'stats', label: 'Stats' },
  { key: 'running', label: 'Running' },
];

/**
 * Insights: a native-style sheet with a segmented control and one tab body at a time.
 * Each tab lives in components/insights and only mounts (and computes) while it is showing.
 */
export default function InsightsDrawer({ visible, onClose }: Props) {
  const { colors } = useZealTheme();
  const [tab, setTab] = useState<InsightsTab>('overview');
  const [runLogId, setRunLogId] = useState<string | null>(null);

  // Always open on Overview.
  useEffect(() => {
    if (visible) setTab('overview');
  }, [visible]);

  const openRun = useCallback((id: string) => setRunLogId(id), []);

  const header = (
    <View style={{ paddingBottom: 12 }}>
      <DrawerHeader title="Insights" onClose={onClose} />
      <InsightsSegments items={TABS} value={tab} onChange={setTab} />
    </View>
  );

  return (
    <>
      <BaseDrawer
        visible={visible}
        onClose={onClose}
        header={header}
        expand
        scrollResetKey={tab}
        backgroundColor={colors.background}
        snapPoints={['90%']}
      >
        <View style={{ paddingTop: 4, paddingBottom: 24, paddingHorizontal: 16 }}>
          {visible && tab === 'overview' ? <OverviewTab /> : null}
          {visible && tab === 'awards' ? <AwardsTab /> : null}
          {visible && tab === 'stats' ? <StatsTab /> : null}
          {visible && tab === 'running' ? <RunInsights onOpenRun={openRun} /> : null}
        </View>
      </BaseDrawer>

      <RunLogDrawer visible={runLogId !== null} runId={runLogId} onClose={() => setRunLogId(null)} />
    </>
  );
}
