import type { Split } from '@/types/run';

export interface HRZone {
  label: string;
  color: string;
  minPct: number; // of maxHR
  maxPct: number;
  durationSeconds: number;
  percentage: number; // of total time with HR data
}

export const ZONE_DEFS = [
  { label: 'Light',     color: '#6366f1', minPct: 0.50, maxPct: 0.60 },
  { label: 'Moderate',  color: '#3b82f6', minPct: 0.60, maxPct: 0.70 },
  { label: 'Aerobic',   color: '#22c55e', minPct: 0.70, maxPct: 0.80 },
  { label: 'Threshold', color: '#f59e0b', minPct: 0.80, maxPct: 0.90 },
  { label: 'VO₂ Max',   color: '#ef4444', minPct: 0.90, maxPct: 1.10 },
];

/**
 * Compute HR zone breakdown from splits data.
 * maxHR: estimated max heart rate (220 - age, or 190 as default if unknown)
 */
export function computeHRZones(splits: Split[], maxHR: number = 190): HRZone[] {
  const splitsWithHR = splits.filter(s => s.averageHeartRate && s.averageHeartRate > 0);
  if (splitsWithHR.length === 0) return [];

  const totalDuration = splitsWithHR.reduce((s, sp) => s + sp.durationSeconds, 0);

  return ZONE_DEFS.map(def => {
    const inZone = splitsWithHR.filter(sp => {
      const pct = (sp.averageHeartRate ?? 0) / maxHR;
      return pct >= def.minPct && pct < def.maxPct;
    });
    const dur = inZone.reduce((s, sp) => s + sp.durationSeconds, 0);
    return {
      ...def,
      durationSeconds: dur,
      percentage: totalDuration > 0 ? dur / totalDuration : 0,
    };
  }).filter(z => z.durationSeconds > 0);
}

/** A reading stands for the time until the next one, but never longer than this. */
const MAX_HOLD_MS = 60_000;

/** Time in all five zones from raw readings, hardest first. Zones with no time stay listed. */
export function computeZonesFromSamples(samples: { t: number; bpm: number }[], end: number, maxHR: number): HRZone[] {
  const seconds = ZONE_DEFS.map(() => 0);
  samples.forEach((s, i) => {
    const held = Math.max(0, Math.min((samples[i + 1]?.t ?? end) - s.t, MAX_HOLD_MS)) / 1000;
    const pct = s.bpm / maxHR;
    const zone = ZONE_DEFS.findIndex((d) => pct >= d.minPct && pct < d.maxPct);
    if (zone >= 0) seconds[zone] += held;
  });
  const total = seconds.reduce((n, v) => n + v, 0);
  if (total <= 0) return [];
  return ZONE_DEFS.map((def, i) => ({
    ...def,
    durationSeconds: Math.round(seconds[i]),
    percentage: seconds[i] / total,
  })).reverse();
}

export function formatZoneDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
