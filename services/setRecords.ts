import type { PersonalRecord } from '@/context/WorkoutTrackingContext';

/** The stored records a logged set beats. A first-ever set beats nothing: there is no record yet. */
export function recordsBeaten(
  exerciseName: string,
  set: { weight: number; reps: number },
  history: PersonalRecord[],
  date: string,
): PersonalRecord[] {
  const values = { weight: set.weight, reps: set.reps, volume: set.weight * set.reps };
  return (['weight', 'reps', 'volume'] as const).flatMap((type) => {
    const best = history.find((pr) => pr.exerciseName === exerciseName && pr.type === type);
    return best && values[type] > best.value && values[type] > 0
      ? [{ exerciseName, type, value: values[type], date, sessionId: '' }]
      : [];
  });
}

/** This session's records once a set is unlogged: each one that set brought goes, one at a time, so another set's stays. */
export function withoutRecords(session: PersonalRecord[], gone: PersonalRecord[]): PersonalRecord[] {
  const left = [...session];
  for (const g of gone) {
    const at = left.findIndex((pr) => pr.exerciseName === g.exerciseName && pr.type === g.type && pr.value === g.value);
    if (at !== -1) left.splice(at, 1);
  }
  return left;
}
