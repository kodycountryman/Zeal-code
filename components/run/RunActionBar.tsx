// The floating bar for a run summary: delete (or discard), share and one wide primary button.
// Used by the post-run screen (Save Run) and the saved-run drawer (Run this route again / Done).
import React, { useState } from 'react';
import FloatingActionBar from '@/components/ui/FloatingActionBar';
import ShareViewer from '@/components/share/ShareViewer';
import { runSharePages } from '@/components/share/runSharePages';
import { flyoverSharePages } from '@/components/run/FlyoverPlayer';
import { adventSharePages } from '@/components/share/adventSharePages';
import { useAdventStore } from '@/services/adventChallenge';
import { useRun } from '@/context/RunContext';
import { useZealTheme } from '@/context/AppContext';
import { confirm } from '@/services/confirm';
import type { RunLog } from '@/types/run';

interface Props {
  log: RunLog;
  mode: 'post_run' | 'log_view';
  /** post_run: Save Run. */
  onSave?: () => void;
  isSaving?: boolean;
  /** post_run: after the discard is confirmed and the run is deleted. */
  onDiscard?: () => void;
  /** log_view: after the delete is confirmed. */
  onDelete?: () => void;
  /** log_view: the primary button (Run this route again). Without it the button is Done. */
  onRunAgain?: () => void;
  onDone?: () => void;
}

export default function RunActionBar({ log, mode, onSave, isSaving, onDiscard, onDelete, onRunAgain, onDone }: Props) {
  const run = useRun();
  const { accent } = useZealTheme();
  const adventYearJoined = useAdventStore((s) => s.joinedYear);
  const [sharing, setSharing] = useState(false);

  const handleDelete = async () => {
    if (mode === 'post_run') {
      const yes = await confirm({ title: 'Discard run?', message: 'This run will not be saved.', cancelLabel: 'Keep run', confirmLabel: 'Discard', destructive: true });
      if (!yes) return;
      void run?.deleteRun(log.id);
      onDiscard?.();
    } else {
      const yes = await confirm({ title: 'Delete run?', message: 'This run will be permanently removed from your history.', confirmLabel: 'Delete', destructive: true });
      if (yes) onDelete?.();
    }
  };

  const primary = mode === 'post_run'
    ? { label: 'Save Run', onPress: () => onSave?.() }
    : onRunAgain
      ? { label: 'Run this route again', onPress: onRunAgain }
      : { label: 'Done', onPress: () => onDone?.() };

  return (
    <>
      <FloatingActionBar
        primaryLabel={primary.label}
        onPrimary={primary.onPress}
        primaryLoading={isSaving}
        onShare={() => setSharing(true)}
        onDelete={mode === 'post_run' || onDelete ? handleDelete : undefined}
        deleteLabel={mode === 'post_run' ? 'Discard run' : 'Delete run'}
        testID="run-bar"
      />
      <ShareViewer
        visible={sharing}
        onClose={() => setSharing(false)}
        pages={sharing ? [...flyoverSharePages(log, run?.runPRs ?? []), ...adventSharePages(log, run?.runHistory ?? [], adventYearJoined), ...runSharePages(log, accent)] : []}
      />
    </>
  );
}
