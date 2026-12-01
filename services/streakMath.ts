/**
 * The streak: every calendar day since it started counts, rest days included, so it goes up by one each day.
 * It only ends after three days in a row with no workout or run logged, and then it starts again at one.
 * Derived from logged activity (plus a persisted start date), not from opening the app.
 */

/** Days in a row with nothing logged that end a streak. */
export const STREAK_BREAK_DAYS = 3;

export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  if (!ay || !by) return Number.POSITIVE_INFINITY;
  return Math.round((new Date(by, bm - 1, bd).getTime() - new Date(ay, am - 1, ad).getTime()) / 86400000);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}

export interface StreakResult {
  streak: number;
  /** The date the current streak started; persist it (it changes only when a streak resets). */
  start: string;
}

/**
 * @param activeDates dates (YYYY-MM-DD) with a logged workout or run
 * @param anchor      the persisted start of the current streak (a new account's first day, or where the last reset began)
 * @param today       today's date
 */
export function computeStreak(activeDates: Iterable<string>, anchor: string, today: string): StreakResult {
  const active = Array.from(new Set(activeDates)).filter((d) => d <= today).sort().reverse(); // newest first
  const anchorDay = anchor > today ? today : anchor;

  // The most recent day that counts as "something happened": a logged session, or the day the streak began.
  const lastActive = active[0] ?? '';
  const ref = lastActive > anchorDay ? lastActive : anchorDay;

  // Three days in a row with nothing logged since then: the streak is over and today is day one.
  if (daysBetween(ref, today) > STREAK_BREAK_DAYS) return { streak: 1, start: today };

  // Walk back through logged days while the gaps between them stay short enough to keep the streak alive.
  let cur = ref;
  for (const a of active) {
    if (a > cur) continue;
    if (daysBetween(a, cur) <= STREAK_BREAK_DAYS) cur = a;
    else break;
  }
  const start = cur < anchorDay ? cur : anchorDay;
  return { streak: daysBetween(start, today) + 1, start };
}
