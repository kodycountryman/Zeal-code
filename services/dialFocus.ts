// ─────────────────────────────────────────────────────────────────
// The arithmetic behind Focus mode's dial (Phase 58): stepping through a
// set's values, laying the ring's pieces around the dial, finding the piece
// under a finger, and working out which sets the minus button takes away.
// No React here, so scripts/audit/dial-tests.js can check it.
// ─────────────────────────────────────────────────────────────────

/** The value `steps` places along `values` from `current`; a value between two entries counts from the one it passes. */
export function stepValue(values: number[], current: number, steps: number): number {
  if (values.length === 0 || steps === 0) return current;
  let at = values.indexOf(current);
  if (at === -1) {
    const above = values.findIndex((v) => v > current);
    const next = above === -1 ? values.length : above;
    at = steps > 0 ? next - 1 : next;
  }
  return values[Math.min(values.length - 1, Math.max(0, at + steps))];
}

/** One drawn piece of the ring, in degrees clockwise from 12 o'clock. */
export interface RingPiece {
  key: string;
  start: number;
  end: number;
}

const UNIT_GAP = 9.6;
const INNER_GAP = 5.6;

/**
 * Lay the ring out. `units` is one entry per set (or per round of a superset), each listing the
 * keys of the pieces inside it: wide gaps between units, narrow ones inside.
 */
export function ringPieces(units: string[][]): RingPiece[] {
  const full = units.filter((u) => u.length > 0);
  if (full.length === 0) return [];
  const span = 360 / full.length;
  const gap = Math.min(UNIT_GAP, span / 3);
  const out: RingPiece[] = [];
  full.forEach((keys, u) => {
    const inner = Math.min(INNER_GAP, gap * 0.6);
    const length = Math.max(0.5, (span - gap - inner * (keys.length - 1)) / keys.length);
    keys.forEach((key, i) => {
      const start = u * span + gap / 2 + i * (length + inner);
      out.push({ key, start, end: start + length });
    });
  });
  return out;
}

/**
 * The piece under a touch, or null off the ring. `x`/`y` are inside a square of side `size`;
 * the band is given in the ring's own 300-wide drawing.
 */
export function pieceAt(pieces: RingPiece[], x: number, y: number, size: number, inner = 118, outer = 172): string | null {
  if (size <= 0) return null;
  const k = 300 / size;
  const dx = x * k - 150;
  const dy = y * k - 150;
  const r = Math.hypot(dx, dy);
  if (r < inner || r > outer) return null;
  const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const at = (angle + 360) % 360;
  const off = (p: RingPiece) => (at >= p.start && at <= p.end ? 0 : Math.min(
    Math.abs(((at - p.start + 540) % 360) - 180),
    Math.abs(((at - p.end + 540) % 360) - 180),
  ));
  let best: RingPiece | null = null;
  for (const p of pieces) if (!best || off(p) < off(best)) best = p;
  return best && off(best) <= UNIT_GAP ? best.key : null;
}

/** The three movements a long circuit shows around the one you're on: the one before, it, and the next. */
export function stackWindow(count: number, active: number, size = 3): [number, number] {
  if (count <= size) return [0, count];
  const start = Math.min(count - size, Math.max(0, active - 1));
  return [start, start + size];
}
