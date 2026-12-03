import React, { useCallback, useMemo } from 'react';
import Drawer from '@/components/ui/Drawer';
import { useRun } from '@/context/RunContext';
import RunSummary from '@/components/run/RunSummary';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { RunLog } from '@/types/run';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** The run to display. Caller should clear this when the drawer closes. */
  runId: string | null;
}

export default function RunLogDrawer({ visible, onClose, runId }: Props) {
  const run = useRun();

  // Resolve the log from run history
  const log: RunLog | null = useMemo(() => {
    if (!runId) return null;
    return run.runHistory.find(r => r.id === runId) ?? null;
  }, [run.runHistory, runId]);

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
    <Drawer visible={visible} onClose={onClose} title={title}>
      {log ? (
        <>
          {log.isTentative && (
            <GroupedSection footer="This run was saved automatically. Keep it, or delete it below.">
              <ListRow label="Keep this run" icon="check" onPress={() => void run.completeTentativeSave(log.id, {})} />
            </GroupedSection>
          )}
          <RunSummary
            log={log}
            mode="log_view"
            editable
            onSaveEdits={handleSaveEdits}
            onDelete={handleDelete}
          />
        </>
      ) : null}
    </Drawer>
  );
}
