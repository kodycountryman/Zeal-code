// Both session graphs (pace and heart rate) draw the same number of points, so they look alike
// and neither turns grainy when there are thousands of readings.

export const GRAPH_POINTS = 70;

/** Points grouped into equal slices of the session, in order. `points` must be sorted by `at`. */
export function slices<T>(points: T[], at: (p: T) => number, sliceMs: number): T[][] {
  const out: T[][] = [];
  let last = NaN;
  for (const p of points) {
    const slice = Math.floor(at(p) / Math.max(1, sliceMs));
    if (slice !== last) out.push([]);
    last = slice;
    out[out.length - 1].push(p);
  }
  return out;
}

export const mean = (values: number[]) => values.reduce((n, v) => n + v, 0) / values.length;
