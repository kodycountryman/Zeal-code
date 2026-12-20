// The run types a runner can pick, before a run (Modify) and after one (the summary).
import type { RunType } from '@/types/run';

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
