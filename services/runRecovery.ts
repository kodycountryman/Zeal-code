// A run brought back after the app closed. Pure, so scripts/audit/run-recovery-tests.js can run it.
import type { ActiveRunState } from '@/types/run';

/** True when saving `next` would replace a copy of the same run that has a route with one that has none. */
export function losesTheRoute(stored: { id: string; points: number } | null, next: Pick<ActiveRunState, 'id' | 'route'>): boolean {
  return !!stored && stored.id === next.id && stored.points > 0 && next.route.length === 0;
}
