// Thins a recorded route before it is saved. Pure, so it can be tested on its own.

export function downsampleRoute<T>(route: T[], maxPoints: number): T[] {
  if (route.length <= maxPoints || maxPoints < 2) return route;
  const at = (i: number) => (route[i] as { timestamp?: number }).timestamp;
  const first = at(0);
  const last = at(route.length - 1);
  // Without usable times, fall back to an even pick by position.
  if (typeof first !== 'number' || typeof last !== 'number' || !(last > first)) {
    const out: T[] = [];
    const step = (route.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) out.push(route[Math.round(i * step)]);
    return out;
  }
  // Even in TIME, not position: a stretch the phone recorded sparsely keeps all its points,
  // so it is never thinned into a long straight line. Dense stretches shrink to about one
  // point per (duration / maxPoints) seconds.
  const every = (last - first) / (maxPoints - 1);
  const out: T[] = [route[0]];
  let lastKept = first;
  for (let i = 1; i < route.length - 1; i++) {
    const t = at(i) as number;
    if (t - lastKept >= every) {
      out.push(route[i]);
      lastKept = t;
    }
  }
  // Always end on the real last point; it replaces the previous one if that is closer than one step.
  if (last - lastKept < every && out.length > 1) out.pop();
  out.push(route[route.length - 1]);
  return out;
}

/**
 * Drops points closer in time than `minGapMs` to the one before, keeping the first and last.
 * Used while a run is being recorded: unlike shape-based simplification it never turns a
 * straight stretch into one long jump, so charts and records stay accurate.
 */
export function thinByTime<T extends { timestamp: number }>(points: T[], minGapMs: number): T[] {
  if (points.length < 3) return points;
  const out: T[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (points[i].timestamp - out[out.length - 1].timestamp >= minGapMs) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}
