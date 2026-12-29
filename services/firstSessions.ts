/**
 * Your first day of each exercise, kept apart from the workout history, which only holds the last
 * 100 workouts. Pure functions: no React, no storage.
 */

export interface FirstSession {
  logId: string;
  date: string; // YYYY-MM-DD
  sets: { weight: number; reps: number }[];
}
export type FirstSessions = Record<string, FirstSession>; // by exercise name, lower case

interface Log {
  id: string;
  date: string;
  exercises: { exerciseName: string; sets: { weight: number; reps: number; done: boolean }[] }[];
}

/** `firsts` brought up to date with `logs`; the same object when nothing changed. */
export function rememberFirsts(firsts: FirstSessions, logs: Log[]): FirstSessions {
  let next = firsts;
  for (const log of logs) {
    for (const exercise of log.exercises) {
      const sets = exercise.sets.filter((s) => s.done && s.weight > 0 && s.reps > 0).map(({ weight, reps }) => ({ weight, reps }));
      if (sets.length === 0) continue;
      const name = exercise.exerciseName.toLowerCase();
      const known = next[name];
      const edited = known?.logId === log.id && JSON.stringify(known.sets) !== JSON.stringify(sets);
      if (known && log.date >= known.date && !edited) continue;
      if (next === firsts) next = { ...firsts };
      next[name] = { logId: log.id, date: log.date, sets };
    }
  }
  return next;
}

/** The earlier of the two for every exercise. */
export function mergeFirsts(a: FirstSessions, b: FirstSessions): FirstSessions {
  const next = { ...a };
  for (const [name, first] of Object.entries(b)) if (!next[name] || first.date < next[name].date) next[name] = first;
  return next;
}

/** Without anything that came from a deleted workout. */
export function forgetLog(firsts: FirstSessions, logId: string): FirstSessions {
  return Object.fromEntries(Object.entries(firsts).filter(([, first]) => first.logId !== logId));
}
