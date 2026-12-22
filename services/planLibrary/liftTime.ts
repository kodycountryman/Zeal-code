// How long a library lifting day really takes: warm-up, lighter sets, working sets, rest,
// setup, water breaks and cool-down. The same clock custom workouts are fitted to.
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import type { ZealExercise } from '@/mocks/exerciseDatabase';
import { calculateSetDuration, expectedOutsideSeconds, rampCounts, rampSeconds } from '@/services/sessionTime';
import { DISTRACTION_FACTOR_BY_STYLE, TRANSITION_BUFFER_BY_STYLE } from '@/services/styleTables';
import type { LiftRx } from './types';

let byId: Map<string, ZealExercise> | null = null;
function exerciseOf(id: string): ZealExercise | undefined {
  if (!byId) byId = new Map(getZealExerciseDatabase().map((e) => [e.id, e]));
  return byId.get(id);
}

/** Rowing or skiing at a steady race effort. */
const ERG_METERS_PER_SECOND = 4;
const AMRAP_REPS = 12;

/** The number in the middle of "8-10" or "5, 3, 1+". */
function middle(reps: string): number {
  const all = (reps.match(/\d+/g) ?? []).map(Number);
  return all.length ? all.reduce((a, b) => a + b, 0) / all.length : AMRAP_REPS;
}

function setSeconds(lift: LiftRx, ex: ZealExercise): number {
  const amount = middle(lift.reps);
  const bothSides = /each/.test(lift.reps) ? 2 : 1;
  if (/sec/.test(lift.reps)) return amount * bothSides;
  if (/\d m$/.test(lift.reps) && ex.tracking_metric?.primary !== 'distance_meters') return amount / ERG_METERS_PER_SECOND;
  return calculateSetDuration({ ...ex, is_unilateral: ex.is_unilateral || bothSides === 2 }, amount);
}

export function liftMinutes(lifts: LiftRx[], circuit = false): number {
  const style = circuit ? 'hyrox' : 'strength';
  const moves = lifts.map((lift) => ({ lift, ex: exerciseOf(lift.id) })).filter((m): m is { lift: LiftRx; ex: ZealExercise } => !!m.ex);
  const work = moves.reduce((sum, { lift, ex }, i) => {
    // In a circuit every round's rest counts but the last one.
    const rests = circuit && i < moves.length - 1 ? lift.sets : lift.sets - 1;
    return sum + setSeconds(lift, ex) * lift.sets + lift.rest * rests + ex.setup_time_seconds + TRANSITION_BUFFER_BY_STYLE[style];
  }, 0);
  const ramps = circuit ? [] : rampCounts(moves.map(({ lift, ex }) => ({
    compound: ex.is_compound, loaded: (ex.weight_increment ?? 0) > 0, reps: parseInt(lift.reps, 10) || AMRAP_REPS,
  })));
  const seconds = work / DISTRACTION_FACTOR_BY_STYLE[style]
    + rampSeconds(ramps.map((warmups) => ({ warmups })))
    + expectedOutsideSeconds({ warmUp: true, coolDown: true, recovery: false }, 0, 60);
  return Math.round(seconds / 300) * 5;
}
