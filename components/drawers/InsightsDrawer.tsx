import React, { useCallback, useEffect, useState } from 'react';
import Drawer from '@/components/ui/Drawer';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import RunInsights from '@/components/run/RunInsights';
import InsightsSegments from '@/components/insights/InsightsSegments';
import OverviewTab from '@/components/insights/OverviewTab';
import AwardsTab from '@/components/insights/AwardsTab';
import StatsTab from '@/components/insights/StatsTab';
import { TourTarget, useFirstTimeTour } from '@/context/AppTourContext';
import { useOpenSheets } from '@/services/openSheets';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Tab to open on. Defaults to Overview. */
  initialTab?: InsightsTab;
}

export type InsightsTab = 'overview' | 'awards' | 'stats' | 'running';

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
export default function InsightsDrawer({ visible, onClose, initialTab = 'overview' }: Props) {
  const [tab, setTab] = useState<InsightsTab>(initialTab);
  const [runLogId, setRunLogId] = useState<string | null>(null);

  // Open on the tab asked for (Overview unless a link picked one).
  useEffect(() => {
    if (visible) setTab(initialTab);
  }, [visible, initialTab]);

  const openRun = useCallback((id: string) => setRunLogId(id), []);
  // Phase 42: the Insights tour the first time it opens (after the sheet has slid up).
  // Insights may open over another sheet (Profile): the tour waits only for sheets opened above it.
  const [sheetsBelow, setSheetsBelow] = useState(1);
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setSheetsBelow(Math.max(1, useOpenSheets.getState().count)), 50);
    return () => clearTimeout(t);
  }, [visible]);
  useFirstTimeTour('insights', visible && tab === 'overview', 900, sheetsBelow);

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Insights"
        headerExtra={<TourTarget id="insights-segments"><InsightsSegments items={TABS} value={tab} onChange={setTab} /></TourTarget>}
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

      {/* A run opened from Insights has no link back into Insights (that would stack a loop). */}
      <RunLogDrawer visible={runLogId !== null} runId={runLogId} onClose={() => setRunLogId(null)} insightsLink={false} />
    </>
  );
}
