// Pure helpers for the smart Apple Health pull: decide which Health workouts are
// genuinely new to Zeal and which are the same session Zeal already has (or wrote).
// No React, no storage, so they can be tested on their own.

export interface TimeSpan {
  /** ms since epoch */
  start: number;
  end: number;
}

const TEN_MINUTES = 10 * 60 * 1000;

export function toSpan(startISO: string, durationMin: number, endISO?: string): TimeSpan {
  const start = new Date(startISO).getTime();
  const end = endISO ? new Date(endISO).getTime() : start + durationMin * 60000;
  return { start, end: end > start ? end : start + durationMin * 60000 };
}

/**
 * Two recordings are the same session when they overlap for at least half of the shorter one,
 * or start within ten minutes of each other (a watch and a phone rarely press Start at the
 * exact same second).
 */
export function isSameSession(a: TimeSpan, b: TimeSpan): boolean {
  const lenA = a.end - a.start;
  const lenB = b.end - b.start;
  if (lenA <= 0 || lenB <= 0) return false;
  const overlap = Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  if (overlap / Math.min(lenA, lenB) >= 0.5) return true;
  return Math.abs(a.start - b.start) <= TEN_MINUTES;
}

/** Workouts Zeal itself wrote to Health come back from the read; never import those. */
export function isZealSource(sourceId?: string | null, sourceName?: string | null): boolean {
  const id = (sourceId ?? '').toLowerCase();
  const name = (sourceName ?? '').toLowerCase();
  return id.startsWith('com.kodycountryman.zealplus') || name === 'zeal' || name === 'zeal+' || name.startsWith('zeal+ ');
}

export type ImportKind = 'run' | 'workout';

/** Runs with a distance become Run history entries; everything else becomes a workout log. */
export function importKind(activityType: string, distanceMeters?: number): ImportKind {
  return /run/i.test(activityType) && (distanceMeters ?? 0) > 0 ? 'run' : 'workout';
}

/** Too short or too trivial to be worth a history entry. */
export function isTrivial(activityType: string, durationMin: number): boolean {
  if (durationMin < 5) return true;
  if (/walk/i.test(activityType) && durationMin < 15) return true;
  return false;
}

/**
 * Older Zeal logs may have a date and duration but no start time. Call those the same session
 * when they fall on the same day with a similar length.
 */
export function matchesUndatedLog(
  sessionDate: string,
  sessionDurationMin: number,
  logDate: string,
  logDurationMin: number,
): boolean {
  return sessionDate === logDate && Math.abs(sessionDurationMin - logDurationMin) <= Math.max(10, logDurationMin * 0.15);
}
