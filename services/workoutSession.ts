import type { GeneratedWorkout, WorkoutExercise } from '@/services/workoutEngine';
import { lbUnit } from '@/services/dumbbells';
import { calculateRest } from '@/services/workoutEngine';
import { parseRest } from '@/services/restRules';
import { warmupSetIndex, WARMUP_REST_SECONDS } from '@/services/warmupSets';
import type { MovementType } from '@/mocks/exerciseDatabase';
import { getExerciseTrackingType } from '@/services/exerciseTracking';
import type { SetLog } from '@/context/WorkoutTrackingContext';
import type { DayPrescription } from '@/services/planEngine';

// ─────────────────────────────────────────────────────────────────
// Workout session engine — the single answer to "what's next?".
//
// Turns a workout plus its set logs into the ordered list of sets still to do,
// each with its target weight/reps and the rest that follows it. The workout
// list, the walk-through and the Live Activity (Dynamic Island, Lock Screen and
// Control Center quick-log) all read from here, so they always agree on the
// next set and on how long to rest after it.
//
// Ordering: groups (a single exercise, or a superset/circuit sharing a groupId)
// run in workout order; inside a group the sets go round-robin (A1, B1, A2,
// B2…) so supersets alternate movements.
// ─────────────────────────────────────────────────────────────────

export type StepMetric = 'reps' | 'hold' | 'cals' | 'dist';

export interface SessionGroup {
  key: string;
  groupType: WorkoutExercise['groupType'];
  exercises: WorkoutExercise[];
}

export interface SessionStep {
  /** `${exerciseId}:${setIndex}` — stable while the workout doesn't change. */
  key: string;
  exercise: WorkoutExercise;
  setIndex: number;
  setCount: number;
  /** One of the lighter sets before the working ones. */
  warmup?: boolean;
  weight: number;
  reps: number;
  showWeight: boolean;
  metric: StepMetric;
  /** Rest started once this set is logged (0 between movements of a superset). */
  restAfterSec: number;
  group: SessionGroup;
  /** 0-based round within the group (equals setIndex for a single exercise). */
  round: number;
}

/** Group consecutive exercises that share a groupId. Includes the core finisher. */
export function groupWorkout(workout: GeneratedWorkout): SessionGroup[] {
  const groups: SessionGroup[] = [];
  for (const ex of [...workout.workout, ...(workout.coreFinisher ?? [])]) {
    const last = groups[groups.length - 1];
    if (ex.groupId && last && last.key === `g-${ex.groupId}`) {
      last.exercises.push(ex);
    } else if (ex.groupId) {
      groups.push({ key: `g-${ex.groupId}`, groupType: ex.groupType, exercises: [ex] });
    } else {
      groups.push({ key: ex.id, groupType: null, exercises: [ex] });
    }
  }
  // The same movement can appear twice in a workout; every group needs its own key.
  const seen = new Map<string, number>();
  for (const g of groups) {
    const n = seen.get(g.key) ?? 0;
    seen.set(g.key, n + 1);
    if (n > 0) g.key = `${g.key}#${n}`;
  }
  return groups;
}

/**
 * The rest between sets of `exercise`: what you set in edit mode, else what its card says.
 * The style's usual rest only covers older workouts with no readable rest.
 */
export function exerciseRest(exercise: WorkoutExercise, restBetweenSets: number): number {
  return exercise.restSec
    ?? parseRest(exercise.rest)
    ?? calculateRest(exercise.movementType as MovementType, Math.round(restBetweenSets * 100));
}

/** The movements of the superset `exercise` is in; just itself when it isn't in one. */
export function supersetMembers(exercise: WorkoutExercise, exercises: WorkoutExercise[]): WorkoutExercise[] {
  if (exercise.groupType !== 'superset' || !exercise.groupId) return [exercise];
  const members = exercises.filter(ex => ex.groupId === exercise.groupId);
  return members.length > 0 ? members : [exercise];
}

/**
 * Rest after logging set `setIndex` of `exercise`. A superset rests once per round, when every
 * movement has done that set, whichever order they are logged in. A movement with fewer sets
 * doesn't hold up the rounds it isn't in. Lighter sets rest after the last movement's only.
 */
export function restAfterSet(
  exercise: WorkoutExercise,
  exercises: WorkoutExercise[],
  restBetweenSets: number,
  setIndex: number,
  setsFor: (exercise: WorkoutExercise) => SetLog[],
): number {
  const members = supersetMembers(exercise, exercises);
  const last = members[members.length - 1];
  const waiting = setIndex < 0
    ? last.id !== exercise.id
    : members.some(ex => ex.id !== exercise.id && setsFor(ex)[setIndex]?.done === false);
  return waiting ? 0 : exerciseRest(last, restBetweenSets);
}

/** What the set wheels offer: 5 m steps to 100 m (sled lanes are 25 m), then 10 m steps to 2000 m. */
export const DISTANCE_VALUES_METERS = [
  ...Array.from({ length: 20 }, (_, i) => i * 5),
  ...Array.from({ length: 191 }, (_, i) => 100 + i * 10),
];
export const CALORIES_VALUES = Array.from({ length: 151 }, (_, i) => i);

export function stepMetric(exercise: WorkoutExercise): { showWeight: boolean; metric: StepMetric } {
  const t = getExerciseTrackingType(exercise);
  return {
    showWeight: !t.isRepsOnly && !t.isHoldForTime && !t.isCaloriesMovement && !t.isDistanceOnly,
    metric: t.isHoldForTime ? 'hold' : t.isCaloriesMovement ? 'cals' : (t.isDistanceOnly || t.isWeightDistance) ? 'dist' : 'reps',
  };
}

function formatHold(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

/** "200 lb × 6", "40 lb ea × 9" (a dumbbell in each hand), "12 reps", "45s hold", "20 cal", "400 m". */
export function formatStepTarget(step: Pick<SessionStep, 'exercise' | 'weight' | 'reps' | 'showWeight' | 'metric'>): string {
  const lb = lbUnit(step.exercise);
  switch (step.metric) {
    case 'hold': return `${formatHold(step.reps)} hold`;
    case 'cals': return `${step.reps} cal`;
    case 'dist': return step.showWeight && step.weight > 0 ? `${step.weight} ${lb} · ${step.reps} m` : `${step.reps} m`;
    default:
      return step.showWeight && step.weight > 0 ? `${step.weight} ${lb} × ${step.reps}` : `${step.reps} reps`;
  }
}

/** The same target in two parts, for a row with the weight over the reps. */
export function stepTargetParts(step: Pick<SessionStep, 'exercise' | 'weight' | 'reps' | 'showWeight' | 'metric'>): { weight: string | null; amount: string } {
  const weight = step.showWeight && step.weight > 0 ? `${step.weight} ${lbUnit(step.exercise)}` : null;
  return { weight, amount: formatStepTarget({ ...step, showWeight: false }) };
}

export interface SessionPlan {
  groups: SessionGroup[];
  /** Every set of the workout in order, done or not. */
  allSteps: (SessionStep & { done: boolean })[];
  /** Sets still to do, in order. `remaining[0]` is the next set. */
  remaining: SessionStep[];
  doneCount: number;
  totalCount: number;
}

/**
 * Plan the session. `setsFor` returns an exercise's set rows — the live log when
 * it exists, otherwise the defaults it will get (see tracking.previewSets).
 */
export function planSession(
  workout: GeneratedWorkout,
  setsFor: (exercise: WorkoutExercise) => SetLog[],
  restBetweenSets: number,
  warmupsFor: (exercise: WorkoutExercise) => SetLog[] = () => [],
): SessionPlan {
  const groups = groupWorkout(workout);
  const allSteps: SessionPlan['allSteps'] = [];

  for (const group of groups) {
    const setsByEx = group.exercises.map(ex => setsFor(ex));
    // Lighter sets come before the first round. Once working sets are logged, unticked ones are moot.
    group.exercises.forEach((exercise, i) => {
      const warmups = warmupsFor(exercise);
      const started = setsByEx[i].some(set => set.done);
      const { showWeight, metric } = stepMetric(exercise);
      warmups.forEach((set, k) => {
        if (started && !set.done) return;
        allSteps.push({
          key: `${exercise.id}:w${k}`,
          exercise,
          setIndex: warmupSetIndex(k),
          setCount: warmups.length,
          warmup: true,
          weight: set.weight,
          reps: set.reps,
          showWeight,
          metric,
          restAfterSec: Math.min(WARMUP_REST_SECONDS, restAfterSet(exercise, group.exercises, restBetweenSets, warmupSetIndex(k), setsFor)),
          group,
          round: -1,
          done: set.done,
        });
      });
    });
    const rounds = Math.max(0, ...setsByEx.map(sets => sets.length));
    for (let r = 0; r < rounds; r++) {
      group.exercises.forEach((exercise, i) => {
        const set = setsByEx[i][r];
        if (!set) return;
        const { showWeight, metric } = stepMetric(exercise);
        allSteps.push({
          key: `${exercise.id}:${r}`,
          exercise,
          setIndex: r,
          setCount: setsByEx[i].length,
          weight: set.weight,
          reps: set.reps,
          showWeight,
          metric,
          // By the time this set comes up, the movements before it have done theirs.
          restAfterSec: restAfterSet(exercise, group.exercises.slice(i), restBetweenSets, r, setsFor),
          group,
          round: r,
          done: set.done,
        });
      });
    }
  }

  // Steps of a repeated movement would share a key; make each one unique.
  const seenKeys = new Map<string, number>();
  for (const st of allSteps) {
    const n = seenKeys.get(st.key) ?? 0;
    seenKeys.set(st.key, n + 1);
    if (n > 0) st.key = `${st.key}#${n}`;
  }

  const remaining = allSteps.filter(s => !s.done);
  return {
    groups,
    allSteps,
    remaining,
    // Progress counts working sets only.
    doneCount: allSteps.filter(s => s.done && !s.warmup).length,
    totalCount: allSteps.filter(s => !s.warmup).length,
  };
}

/**
 * The next training (non-rest) day in a plan after `todayStr` (YYYY-MM-DD).
 * On a rest day this session is pulled forward so Train always has a workout.
 */
export function nextPlannedSession(
  schedule: { weeks: { days: DayPrescription[] }[] } | null | undefined,
  todayStr: string,
): DayPrescription | null {
  if (!schedule) return null;
  for (const week of schedule.weeks) {
    for (const day of week.days) {
      if (day.date > todayStr && !day.is_rest && day.style) return day;
    }
  }
  return null;
}

/** A day the Train tab has a session for: not rest, not a run. */
export function isTrainDay(day: DayPrescription): boolean {
  return !day.is_rest && !!day.style && day.activity_type !== 'run' && day.activity_type !== 'cross_train';
}

/** The next session for the Train tab. An event is never pulled forward. */
export function nextTrainSession(
  schedule: { weeks: { days: DayPrescription[] }[] } | null | undefined,
  todayStr: string,
): DayPrescription | null {
  return schedule?.weeks.flatMap((w) => w.days).find((d) => d.date > todayStr && isTrainDay(d) && !d.event_milestone) ?? null;
}

/** The next run a workout plan holds (hybrid and race plans keep theirs among the workouts). */
export function nextPlannedRun(
  schedule: { weeks: { days: DayPrescription[] }[] } | null | undefined,
  todayStr: string,
): DayPrescription | null {
  return schedule?.weeks.flatMap((w) => w.days).find((d) => d.date > todayStr && !d.is_rest && d.activity_type === 'run') ?? null;
}
