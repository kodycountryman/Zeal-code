// The kinds of activity "Log Activity" can add, and what each one asks for.
//   workout  -> the existing Log a Workout form (lifting, classes, anything with exercises)
//   run/walk -> saved as a run (history, weekly mileage, PRs, Advent), like a tracked one
//   the rest -> saved as a workout log with a distance, so calendar, streak and score pick it up

export type ActivityKind = 'workout' | 'run' | 'walk' | 'cycle' | 'swim' | 'row' | 'elliptical' | 'hiit' | 'other';

export type HealthSport = 'running' | 'walking' | 'hiking' | 'cycling' | 'swimming' | 'rowing' | 'elliptical' | 'hiit' | 'other';

export interface ActivityDef {
  kind: ActivityKind;
  label: string;
  /** Workout-log style for kinds saved as a workout log. */
  style?: string;
  /** Asks for a distance. */
  distance: boolean;
  /** Distance unit family: miles/km, yards/meters (pool), meters/km (rowing). */
  distanceUnit?: 'long' | 'pool' | 'row';
  health: HealthSport;
}

export const ACTIVITIES: ActivityDef[] = [
  { kind: 'workout', label: 'Workout', distance: false, health: 'other' },
  { kind: 'run', label: 'Run', distance: true, distanceUnit: 'long', health: 'running' },
  { kind: 'walk', label: 'Walk / Hike', distance: true, distanceUnit: 'long', health: 'walking' },
  { kind: 'cycle', label: 'Cycling', style: 'Cycling', distance: true, distanceUnit: 'long', health: 'cycling' },
  { kind: 'swim', label: 'Swimming', style: 'Swimming', distance: true, distanceUnit: 'pool', health: 'swimming' },
  { kind: 'row', label: 'Rowing', style: 'Rowing', distance: true, distanceUnit: 'row', health: 'rowing' },
  { kind: 'elliptical', label: 'Elliptical / Stair climber', style: 'Elliptical', distance: false, health: 'elliptical' },
  { kind: 'hiit', label: 'HIIT / Jump rope / Boxing', style: 'HIIT', distance: false, health: 'hiit' },
  { kind: 'other', label: 'Other cardio', style: 'Cardio', distance: true, distanceUnit: 'long', health: 'other' },
];

export const activityDef = (kind: ActivityKind): ActivityDef => ACTIVITIES.find((a) => a.kind === kind) ?? ACTIVITIES[0];

/** Kinds saved through the run path (history, mileage, PRs). */
export const isRunFamily = (kind: ActivityKind) => kind === 'run' || kind === 'walk';
