import { useEffect, useState } from 'react';
import { duration } from '@/theme/motion';

/** What the header last showed. Module level, so the count from zero happens once per app launch. */
let lastShown = 0;

/** Counts up to the score when the app opens, and ticks up again only when the score changes. */
export function useScoreCountUp(score: number, focused: boolean): number {
  const [shown, setShown] = useState(lastShown);

  useEffect(() => {
    if (!focused || score === lastShown) return;
    const from = lastShown;
    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      start = start || now;
      const t = Math.min(1, (now - start) / duration.countUp);
      lastShown = Math.round(from + (score - from) * (1 - (1 - t) ** 3));
      setShown(lastShown);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    // A short wait so the splash screen is out of the way before the numbers move.
    const wait = setTimeout(() => { frame = requestAnimationFrame(tick); }, duration.countUpDelay);
    return () => { clearTimeout(wait); cancelAnimationFrame(frame); };
  }, [score, focused]);

  return shown;
}
