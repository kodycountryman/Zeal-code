import React, { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { useRun } from '@/context/RunContext';
import RunSummary from '@/components/run/RunSummary';
import RunActionBar from '@/components/run/RunActionBar';
import { drawerNative, FLOATING_BAR_CLEARANCE } from '@/theme/drawer';
import { useSubscription } from '@/context/SubscriptionContext';
import { showProGate } from '@/services/proGate';
import { canOpenRoutePlanner, openRoutePlanner } from '@/services/routePlannerOpener';
import { routeFromRun } from '@/services/routePlanner';
import { RunLog, RunType } from '@/types/run';
import { GroupedSection } from '@/components/drawers/GroupedList';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** The run to display. Caller should clear this when the drawer closes. */
  runId: string | null;
  /** A run that was just finished and not saved yet. Same drawer, with Save and Discard on the bar. */
  pending?: {
    log: RunLog;
    rating: number | null;
    onRatingChange: (v: number) => void;
    notes: string;
    onNotesChange: (v: string) => void;
    onSave: () => void;
    onDiscard: () => void;
    onRunTypeChange: (runType: RunType) => void;
    isSaving: boolean;
    winter?: boolean;
    /** Shown above the summary (the Advent door sheet). */
    top?: React.ReactNode;
  };
  /** Show the "See running insights" row. Off when this drawer is opened from Insights. */
  insightsLink?: boolean;
}

export default function RunLogDrawer({ visible, onClose, runId, pending, insightsLink = true }: Props) {
  const run = useRun();
  const { hasPro, openPaywall } = useSubscription();

  // Resolve the log from run history
  const log: RunLog | null = useMemo(() => {
    if (pending) return pending.log;
    if (!runId) return null;
    return run.runHistory.find(r => r.id === runId) ?? null;
  }, [run.runHistory, runId, pending]);

  const handleDelete = useCallback(async () => {
    if (!log) return;
    await run.deleteRun(log.id);
    onClose();
  }, [log, run, onClose]);

  const handleSaveEdits = useCallback(
    async (updates: { rating: number | null; notes: string; averageHeartRate: number | null; maxHeartRate: number | null }) => {
      if (!log) return;
      await run.updateRun(log.id, {
        rating: updates.rating,
        notes: updates.notes,
        averageHeartRate: updates.averageHeartRate,
        maxHeartRate: updates.maxHeartRate,
      });
    },
    [log, run],
  );

  const runAgain = useCallback(() => {
    if (!log) return;
    if (!hasPro) {
      showProGate('routePlanner', openPaywall);
      return;
    }
    const planned = routeFromRun(log, `Run on ${new Date(log.startTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
    if (!planned) return;
    onClose();
    openRoutePlanner(planned);
  }, [hasPro, log, onClose, openPaywall]);

  const title = useMemo(() => {
    if (!log) return 'Run';
    const d = new Date(log.startTime);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);
    if (diffDays === 0) return "Today's Run";
    if (diffDays === 1) return "Yesterday's Run";
    if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }, [log]);

  return (
    <Drawer
      visible={visible}
      onClose={pending ? pending.onSave : onClose}
      title={pending ? '' : title}
      pinnedFooter={pending && log ? (
        <RunActionBar log={log} mode="post_run" onSave={pending.onSave} onDiscard={pending.onDiscard} isSaving={pending.isSaving} />
      ) : log ? (
        <RunActionBar
          log={log}
          mode="log_view"
          onDelete={handleDelete}
          onRunAgain={log.route.length > 1 && canOpenRoutePlanner() ? runAgain : undefined}
          onDone={onClose}
        />
      ) : undefined}
    >
      {pending?.top}
      {log && pending ? (
        <RunSummary
          log={log}
          mode="post_run"
          winter={pending.winter}
          rating={pending.rating}
          onRatingChange={pending.onRatingChange}
          notes={pending.notes}
          onNotesChange={pending.onNotesChange}
          onRunTypeChange={pending.onRunTypeChange}
        />
      ) : log ? (
        <RunSummary
          log={log}
          mode="log_view"
          editable
          onSaveEdits={handleSaveEdits}
          onRunTypeChange={(runType) => { void run.updateRun(log.id, { runType }); }}
        />
      ) : null}
      {log && insightsLink ? (
        // The summary above ends in a plain box, not a grouped section, so this row brings its own gap.
        <GroupedSection style={{ marginTop: drawerNative.sectionGap }}>
          <InsightsLinkRow tab="running" label="See running insights" />
        </GroupedSection>
      ) : null}
      <View style={{ height: FLOATING_BAR_CLEARANCE }} />
    </Drawer>
  );
}
