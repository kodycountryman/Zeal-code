/**
 * Daily distance challenges (Advent Run today, any day-by-day challenge later).
 *
 * A challenge is a list of days, each with a distance. Miles move FORWARD only
 * (owner, 2026-12-18):
 *
 *  1. A day's runs and walks add up (two 2 mi splits make a 4 mi day).
 *  2. That day's own miles plus anything rolled in from earlier days fill its distance.
 *  3. Whatever is over the distance rolls into the next day, then the next, as far as it reaches.
 *  4. A day covered only by rolled-in miles still opens on its own date, never before.
 *  5. A short day keeps its progress and stays unfinished; later miles never go back to it.
 *
 * Pure functions, no React, no storage: the challenge's own module (e.g. adventChallenge.ts)
 * feeds it activities and turns the result into its own shape.
 */

/** One activity that counts toward a challenge (a run, a walk, a treadmill session…). */
export interface ChallengeActivity {
  id: string;
  /** Local date it happened, YYYY-MM-DD. */
  date: string;
  miles: number;
  kind: 'run' | 'walk';
}

/** One day of a challenge: its date and the distance it asks for. */
export interface ChallengeDaySpec {
  date: string;
  miles: number;
}

/** Miles that came into a day from an earlier day's extra. */
export interface RolledMiles {
  /** The day the extra was run, YYYY-MM-DD. */
  from: string;
  miles: number;
}

export interface ChallengeDayResult {
  date: string;
  /** The distance the day asks for. */
  target: number;
  /** Miles run on this day itself (all activities added up). */
  ownMiles: number;
  /** This day's activities, in the order given. */
  activities: { id: string; kind: 'run' | 'walk'; miles: number }[];
  /** Miles rolled in from earlier days, by the day they were run. */
  rolledIn: RolledMiles[];
  /** Miles that count toward the target (own + rolled in, capped at the target). */
  progress: number;
  /** Miles passed on to the next day (0 for a short day). */
  rolledOut: number;
  /** The day the extra rolled into, if any (null after the last day). */
  rolledOutTo: string | null;
  /** Distance reached (own + rolled in), whatever the date. */
  covered: boolean;
  /** Covered AND its date has come: the door is open. */
  done: boolean;
  /** Done only thanks to rolled-in miles (its own miles alone fall short). */
  coveredByRollover: boolean;
}

export interface DailyChallengeOptions {
  /** Today's date, YYYY-MM-DD: days after it can bank rolled miles but don't open yet. */
  today: string;
  /** A day this much short still counts (GPS noise). Default 0.1 mi. */
  tolerance?: number;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Work out every day of a challenge from its activities. Activities outside the days are ignored. */
export function runDailyChallenge(
  days: ChallengeDaySpec[],
  activities: ChallengeActivity[],
  { today, tolerance = 0.1 }: DailyChallengeOptions,
): ChallengeDayResult[] {
  const byDate = new Map<string, ChallengeActivity[]>();
  for (const a of activities) {
    if (!(a.miles > 0)) continue;
    const list = byDate.get(a.date);
    if (list) list.push(a);
    else byDate.set(a.date, [a]);
  }

  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  // Extra still travelling forward, oldest first, each piece keeping the day it was run.
  let carry: RolledMiles[] = [];
  const out: ChallengeDayResult[] = [];

  sorted.forEach((spec, i) => {
    const acts = spec.date <= today ? byDate.get(spec.date) ?? [] : [];
    const ownMiles = round(acts.reduce((s, a) => s + a.miles, 0));
    const rolledIn = carry.filter((c) => c.miles > 0);
    const rolledTotal = round(rolledIn.reduce((s, c) => s + c.miles, 0));
    const available = round(ownMiles + rolledTotal);
    const covered = available + tolerance >= spec.miles;
    const progress = round(Math.min(spec.miles, available));

    // Rolled-in miles fill the day first (oldest first), then the day's own miles; what's
    // left of the pieces after the target travels on. A short day keeps everything.
    let need = spec.miles;
    const pieces: RolledMiles[] = [...rolledIn, { from: spec.date, miles: ownMiles }];
    const leftover: RolledMiles[] = [];
    for (const p of pieces) {
      const used = Math.min(need, p.miles);
      need = round(need - used);
      const rest = round(p.miles - used);
      if (rest > 0) leftover.push({ from: p.from, miles: rest });
    }
    const passOn = covered ? leftover : [];
    const rolledOut = round(passOn.reduce((s, p) => s + p.miles, 0));
    const next = sorted[i + 1];
    carry = next ? passOn : [];

    out.push({
      date: spec.date,
      target: spec.miles,
      ownMiles,
      activities: acts.map((a) => ({ id: a.id, kind: a.kind, miles: round(a.miles) })),
      rolledIn,
      progress,
      rolledOut: next ? rolledOut : 0,
      rolledOutTo: next && rolledOut > 0 ? next.date : null,
      covered,
      done: covered && spec.date <= today,
      coveredByRollover: covered && ownMiles + tolerance < spec.miles,
    });
  });

  return out;
}

/** Every day done on its own date: no short or empty day anywhere. */
export function allDaysOnTime(results: ChallengeDayResult[]): boolean {
  return results.length > 0 && results.every((d) => d.done);
}

const fmt = (m: number) => (Math.round(m * 10) / 10).toFixed(1);
const shortDay = (key: string) => {
  const [, m, d] = key.split('-').map(Number);
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${d}`;
};

/**
 * Where a day's miles came from and went, as short labels:
 * ["Run 2.0", "Walk 1.4", "+0.6 from Dec 4"] and, when there was extra, "+1.2 to Dec 6".
 */
export function dayBreakdown(d: Pick<ChallengeDayResult, 'activities' | 'rolledIn' | 'rolledOut' | 'rolledOutTo'>): {
  parts: string[];
  rolledOut: string | null;
} {
  const parts = [
    ...d.activities.map((a) => `${a.kind === 'walk' ? 'Walk' : 'Run'} ${fmt(a.miles)}`),
    ...d.rolledIn.map((r) => `+${fmt(r.miles)} from ${shortDay(r.from)}`),
  ];
  return { parts, rolledOut: d.rolledOut > 0 && d.rolledOutTo ? `+${fmt(d.rolledOut)} to ${shortDay(d.rolledOutTo)}` : null };
}
