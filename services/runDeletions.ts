// Deleted runs are remembered so neither cloud sync nor Apple Health can bring them back.
// Pure (no React Native imports) so scripts/audit/run-records-tests.js can run it.
import type { DeletedRun, RunLog } from '@/types/run';
import { isSameSession, toSpan } from '@/services/healthDedupe';

const MAX_REMEMBERED = 500;

export function rememberDeleted(run: RunLog): DeletedRun {
  return {
    id: run.id,
    startTime: run.startTime,
    endTime: run.endTime,
    durationSeconds: run.durationSeconds,
    healthWorkoutId: run.healthWorkoutId,
  };
}

export function mergeDeleted(...lists: (DeletedRun[] | undefined)[]): DeletedRun[] {
  const byId = new Map<string, DeletedRun>();
  for (const list of lists) for (const d of list ?? []) byId.set(d.id, d);
  return Array.from(byId.values()).slice(-MAX_REMEMBERED);
}

/** The same run: by id, or the Apple Health copy of a deleted one. */
export function isDeletedRun(run: { id: string }, deleted: DeletedRun[]): boolean {
  return deleted.some(
    (d) => d.id === run.id || (!!d.healthWorkoutId && run.id === `health_${d.healthWorkoutId}`),
  );
}

/** For Apple Health imports: a watch's recording of a deleted run has its own id but the same time. */
export function matchesDeletedRun(
  item: { id: string; startTime: string; endTime: string; durationSeconds: number },
  deleted: DeletedRun[],
): boolean {
  const span = toSpan(item.startTime, item.durationSeconds / 60, item.endTime);
  return (
    isDeletedRun({ id: `health_${item.id}` }, deleted) ||
    deleted.some((d) => d.healthWorkoutId === item.id || isSameSession(span, toSpan(d.startTime, d.durationSeconds / 60, d.endTime)))
  );
}
