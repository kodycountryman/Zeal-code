// Turns a run into the text the native flyover reads, with the app's colors and record names.
import { RECORD_LABEL } from '@/constants/runTypes';
import { buildFlyover } from '@/services/flyover';
import { BRAND_ORANGE } from '@/theme/color';
import { swatch } from '@/theme/palette';
import type { RunLog, RunPR, RunPRType } from '@/types/run';

/** Slow to fast. The scene draws a key for it, since the map uses other colors. */
const PALETTE = [swatch.blue500, swatch.violet500, swatch.pink500, swatch.orange500, swatch.gold200];

/** The record worth naming when a run holds several. */
const RECORD_ORDER: RunPRType[] = ['fastest_marathon', 'fastest_half_marathon', 'fastest_10k', 'fastest_5k', 'fastest_mile', 'longest_distance', 'highest_elevation_gain', 'longest_duration'];

export function flyoverRecord(log: RunLog, prs: RunPR[]): string | null {
  const held = RECORD_ORDER.find((type) => prs.some((pr) => pr.runId === log.id && pr.type === type));
  return held ? RECORD_LABEL[held] : null;
}

/** What the native scene reads, or null when this run cannot be flown (or its ends cannot be hidden). */
export function flyoverScript(log: RunLog, record: string | null, hideEnds = false): string | null {
  const script = buildFlyover(log, { record, hideEnds });
  return script ? JSON.stringify({ ...script, palette: PALETTE, brand: BRAND_ORANGE }) : null;
}
