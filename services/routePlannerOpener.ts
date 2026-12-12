// Lets any screen open the route planner that lives on the Run screen (the same pattern as
// openRunSettingsDrawer). The Run screen registers its opener on mount.
import type { PlannedRoute } from '@/services/routePlanner';

let opener: ((route?: PlannedRoute | null) => void) | null = null;

export function registerRoutePlannerOpener(fn: ((route?: PlannedRoute | null) => void) | null) {
  opener = fn;
}

/** Opens the planner, empty or with `route` drawn. Does nothing if the Run screen isn't mounted. */
export function openRoutePlanner(route?: PlannedRoute | null) {
  opener?.(route);
}

/** True when the Run screen is mounted, so opening the planner will work. */
export function canOpenRoutePlanner(): boolean {
  return opener !== null;
}
