// The run types a runner can pick, before a run (Modify) and after one (the summary).
import type { RunPRType, RunType } from '@/types/run';

export const RUN_TYPE_OPTIONS: { value: RunType; label: string }[] = [
  { value: 'free', label: 'Free Run' },
  { value: 'easy', label: 'Easy Run' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'recovery', label: 'Recovery' },
  // Counts as a workout and toward mileage, but never toward pace or records.
  { value: 'walk', label: 'Walk' },
];

/** What each running record is called. */
export const RECORD_LABEL: Record<RunPRType, string> = {
  fastest_mile: 'Fastest mile',
  fastest_5k: 'Fastest 5K',
  fastest_10k: 'Fastest 10K',
  fastest_half_marathon: 'Fastest half marathon',
  fastest_marathon: 'Fastest marathon',
  longest_distance: 'Longest run',
  longest_duration: 'Longest time',
  highest_elevation_gain: 'Most climbing',
};
