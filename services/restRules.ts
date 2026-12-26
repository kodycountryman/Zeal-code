// How long to rest between sets, and what a rest label means.
// Pure (no React Native imports) so scripts/audit/timing-check.js can run it.

const LIFTING: Record<string, { main: number; big: number; small: number }> = {
  strength: { main: 150, big: 120, small: 60 },
  bodybuilding: { main: 120, big: 90, small: 60 },
  hybrid: { main: 120, big: 90, small: 60 },
};

export interface RestedLift {
  /** One of the session's main lifts, with something to load. */
  isMain: boolean;
  isCompound: boolean;
}

/** Rest for a lifting set, moved by the rest slider. Null when the style keeps its own rules. A goal can bring its own. */
export function liftingRest(style: string, lift: RestedLift, sliderMultiplier: number, goalRest?: { main: number; big: number; small: number } | null): number | null {
  const rests = goalRest ?? LIFTING[style];
  if (!rests) return null;
  const base = lift.isMain && lift.isCompound ? rests.main : lift.isCompound ? rests.big : rests.small;
  return Math.round(Math.min(300, Math.max(30, base * sliderMultiplier)) / 5) * 5;
}

/** "2m 30s", "90 sec", "30s", "None" to seconds. Null when there is no number to read. */
export function parseRest(label: string | null | undefined): number | null {
  if (!label) return null;
  const text = label.trim().toLowerCase();
  if (text === 'none') return 0;
  const minutes = text.match(/(\d+)\s*m(?:in)?\b/);
  const seconds = text.match(/(\d+)\s*s(?:ec)?\b/);
  if (minutes || seconds) return (minutes ? Number(minutes[1]) * 60 : 0) + (seconds ? Number(seconds[1]) : 0);
  return /^\d+$/.test(text) ? Number(text) : null;
}
