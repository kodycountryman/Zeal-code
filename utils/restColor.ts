// Rest-timer color: one continuous green → yellow → red gradient driven by how
// much of the rest is left (1 = just started, 0 = done). Shared by every in-app
// rest display so they all agree. The Live Activity widget mirrors these stops
// in Swift (targets/widget/ZealLiveActivityWidget.swift → restGradient).

export const REST_COLOR_STOPS: readonly (readonly [number, string])[] = [
  [0, '#ef4444'],
  [0.125, '#ef4444'],
  [0.5, '#eab308'],
  [1, '#22c55e'],
];

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The rest color for a remaining ratio in 0…1 (clamped). */
export function restProgressColor(ratio: number): string {
  const r = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  for (let i = 1; i < REST_COLOR_STOPS.length; i++) {
    const [p1, c1] = REST_COLOR_STOPS[i];
    if (r <= p1) {
      const [p0, c0] = REST_COLOR_STOPS[i - 1];
      const t = p1 === p0 ? 1 : (r - p0) / (p1 - p0);
      const a = hexToRgb(c0);
      const b = hexToRgb(c1);
      const mix = (k: number) => Math.round(a[k] + (b[k] - a[k]) * t);
      return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
    }
  }
  return REST_COLOR_STOPS[REST_COLOR_STOPS.length - 1][1];
}
