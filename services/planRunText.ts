// How a planned run's distance and pace read, in the person's units. Shared by the day preview and the paywall.
import type { DayPrescription } from '@/services/planEngine';
import { formatPace } from '@/services/runTrackingService';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';

export function formatRunDistance(miles: number | undefined, units: 'imperial' | 'metric'): string | null {
  if (!miles || miles <= 0) return null;
  if (units === 'metric') return `${((miles * METERS_PER_MILE) / METERS_PER_KM).toFixed(1)} km`;
  return `${miles.toFixed(miles >= 10 && Number.isInteger(miles) ? 0 : 1)} mi`;
}

export function formatRunPace(day: DayPrescription, units: 'imperial' | 'metric'): string | null {
  if (!day.target_pace_min_sec_per_mile || !day.target_pace_max_sec_per_mile) return null;
  if (units === 'metric') {
    const min = day.target_pace_min_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    const max = day.target_pace_max_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    return min === max ? `${formatPace(min)}/km` : `${formatPace(min)}-${formatPace(max)}/km`;
  }
  if (day.target_pace_min_sec_per_mile === day.target_pace_max_sec_per_mile) return `${formatPace(day.target_pace_min_sec_per_mile)}/mi`;
  return `${formatPace(day.target_pace_min_sec_per_mile)}-${formatPace(day.target_pace_max_sec_per_mile)}/mi`;
}
