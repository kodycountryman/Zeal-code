// Which side of Home's Today card is full size, and in what order. Pure (no React Native imports) so
// scripts/audit/sides-tests.js can run it.
//
// Full size is for today: something to do, or something just done. Everything else is one line, and the line starts
// the other side, so nothing goes away.
import type { Side } from '@/constants/sides';

/** event = a plan's race or test day that isn't a lifting session. */
export type LiftState = 'ready' | 'progress' | 'done' | 'rest' | 'event';
/** rest = no run today, with one to come. none = nothing suggested: just a way to start one. */
export type RunState = 'due' | 'live' | 'done' | 'rest' | 'none';

export interface TodayBlock {
  /** 'rest' is one Rest day for both sides. */
  what: 'lift' | 'run' | 'rest';
  full: boolean;
}

/**
 * What a side with nothing today is called at full size. It is a rest day only when the other side has nothing today
 * either: right above "Upper today, 60 min" it says which side is off.
 */
export function offTitle(what: 'lift' | 'run', otherSideToday: boolean): string {
  if (!otherSideToday) return 'Rest day';
  return what === 'run' ? 'No run today' : 'No lifting today';
}

export function arrangeToday({ side, lift, run }: { side: Side; lift: LiftState; run: RunState }): TodayBlock[] {
  const liftLive = lift === 'progress';
  const runLive = run === 'live';
  const liftToday = lift !== 'rest';
  const runToday = run === 'due' || run === 'done' || runLive;

  // Both sides resting reads as one rest day. With no run to come, the small line still offers one.
  if (side === 'both' && !liftToday && !runToday) {
    return run === 'rest' ? [{ what: 'rest', full: true }] : [{ what: 'lift', full: true }, { what: 'run', full: false }];
  }

  const liftFull = liftLive || (side === 'lift' && !runLive) || (side !== 'run' && liftToday);
  const runFull = runLive || (side === 'run' && !liftLive) || (side !== 'lift' && runToday);
  const blocks: TodayBlock[] = [{ what: 'lift', full: liftFull }, { what: 'run', full: runFull }];
  // Lifting leads for Both. A session that is going comes first, then full size, then the line.
  const rank = (b: TodayBlock) => {
    if ((b.what === 'lift' && liftLive) || (b.what === 'run' && runLive)) return 0;
    if (!b.full) return 3;
    return side === 'run' && b.what === 'lift' ? 2 : 1;
  };
  return blocks.map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i).map(({ b }) => b);
}
