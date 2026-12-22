// Small helpers the plan files are written with. They only shorten the
// writing: every value still comes from the plan file, so a plan is the
// same every time it is built.
import { EASY_WEEK_LOAD, LIBRARY_DELOAD_LOAD } from '@/services/planLoad';
import { liftMinutes } from './liftTime';
import type { IntervalSet, LiftRx, PlanSession, PlanWeek, WeekPhase } from './types';

export const L = (id: string, sets: number, reps: string, rest = 90, note?: string): LiftRx =>
  note ? { id, sets, reps, rest, note } : { id, sets, reps, rest };

/** `week` fills in the minutes, once the week's sets are settled. */
export function liftDay(title: string, lifts: LiftRx[], detail?: string): PlanSession {
  return {
    kind: 'lift',
    title,
    minutes: 0,
    lifts,
    detail: detail ?? `${lifts.length} exercises`,
  };
}

/** Stations done one after another, `lifts[0].sets` times round, with `roundRest` seconds after each round. */
export function circuitDay(title: string, lifts: LiftRx[], roundRest: number, detail: string): PlanSession {
  return {
    ...liftDay(title, lifts.map((l, i) => (i === lifts.length - 1 ? { ...l, rest: roundRest } : l)), detail),
    circuit: true,
  };
}

/** A week: exactly seven days, Day 1 first. null = rest. */
export function week(phase: WeekPhase, days: (PlanSession | null)[], note?: string): PlanWeek {
  if (days.length !== 7) throw new Error(`planLibrary: a week needs 7 days, got ${days.length}`);
  const timed = days.map((d) => (d?.lifts ? { ...d, minutes: liftMinutes(d.lifts, d.circuit) } : d));
  return note ? { phase, note, days: timed } : { phase, days: timed };
}

/** Change the sets (and optionally reps) of the first `count` lifts of a day: the main lifts. */
export function mainSets(day: PlanSession, count: number, sets: number, reps: string, note?: string, weight?: Pick<LiftRx, 'percent' | 'load'>): PlanSession {
  if (!day.lifts) return day;
  return {
    ...day,
    lifts: day.lifts.map((l, i) => (i < count ? { ...l, sets, reps, ...(note ? { note } : {}), ...weight } : l)),
  };
}

/** One more set on the first `count` lifts of a day. */
export function addSets(day: PlanSession, count: number): PlanSession {
  if (!day.lifts) return day;
  return { ...day, lifts: day.lifts.map((l, i) => (i < count ? { ...l, sets: l.sets + 1 } : l)) };
}

/** Add (or take away) sets on every lift of a day, never below `floor`. */
export function shiftSets(day: PlanSession, delta: number, floor = 2): PlanSession {
  if (!day.lifts) return day;
  return { ...day, lifts: day.lifts.map((l) => ({ ...l, sets: Math.max(floor, l.sets + delta) })) };
}

function lighter(day: PlanSession, load: number, why: string): PlanSession {
  if (!day.lifts) return day;
  const fewer = shiftSets(day, -1);
  return {
    ...fewer,
    lifts: fewer.lifts?.map((l) => ({ ...l, load })),
    detail: `${why}: same ${day.circuit ? 'stations, fewer rounds' : 'lifts, fewer sets'}, about ${Math.round((1 - load) * 100)}% lighter`,
  };
}

/** A deload copy of a lifting day: one set fewer on each lift, and lighter. */
export const deload = (day: PlanSession, load = LIBRARY_DELOAD_LOAD): PlanSession => lighter(day, load, 'Deload');

/** Before a race: fewer sets, but the weight stays close to normal so strength holds. */
export const taperLift = (day: PlanSession): PlanSession => lighter(day, EASY_WEEK_LOAD, 'Taper');

// ── Endurance sessions ───────────────────────────────────────────────────────

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function easyRun(miles: number, pace = 10, extra?: string): PlanSession {
  return {
    kind: 'run', title: 'Easy run', runType: 'easy', distance: miles, effort: 'Easy',
    minutes: Math.round(miles * pace),
    detail: `${fmt(miles)} mi easy, at a pace you can talk at${extra ? `, ${extra}` : ''}`,
  };
}

export function stridesRun(miles: number, pace = 10): PlanSession {
  return {
    ...easyRun(miles, pace),
    title: 'Easy run + strides',
    minutes: Math.round(miles * pace) + 5,
    detail: `${fmt(miles)} mi easy, then 6 × 20 sec fast strides with a walk back between`,
  };
}

export function longRun(miles: number, pace = 10.5, extra?: string): PlanSession {
  return {
    kind: 'run', title: 'Long run', runType: 'long_run', distance: miles, effort: 'Easy',
    minutes: Math.round(miles * pace),
    detail: `${fmt(miles)} mi slow and steady${extra ? `, ${extra}` : ''}`,
  };
}

export function tempoRun(miles: number, tempoMinutes: number, pace = 9.5): PlanSession {
  return {
    kind: 'run', title: 'Tempo run', runType: 'tempo', distance: miles, effort: 'Tempo',
    minutes: Math.round(miles * pace),
    detail: `${fmt(miles)} mi: 1 mi easy, ${tempoMinutes} min comfortably hard (you can say a few words), easy to finish`,
    intervals: { warmupMinutes: 10, cooldownMinutes: 10, sets: [{ count: 1, workSeconds: tempoMinutes * 60, description: `${tempoMinutes} min tempo` }] },
  };
}

export function repeatsRun(count: number, meters: number, recoverSeconds: number, miles: number, pace = 9.5, effort = '5K pace'): PlanSession {
  return {
    kind: 'run', title: 'Intervals', runType: 'interval', distance: miles, effort,
    minutes: Math.round(miles * pace) + 5,
    detail: `10 min easy, ${count} × ${meters} m at ${effort} with ${recoverSeconds} sec easy jog between, 10 min easy`,
    intervals: { warmupMinutes: 10, cooldownMinutes: 10, sets: [{ count, workMeters: meters, recoverSeconds, description: `${meters} m at ${effort}` }] },
  };
}

export function hillsRun(count: number, seconds: number, miles: number, pace = 10): PlanSession {
  return {
    kind: 'run', title: 'Hill repeats', runType: 'hill_repeats', distance: miles, effort: 'Hard uphill',
    minutes: Math.round(miles * pace) + 5,
    detail: `10 min easy, ${count} × ${seconds} sec hard up a hill, walk or jog back down, 10 min easy`,
    intervals: { warmupMinutes: 10, cooldownMinutes: 10, sets: [{ count, workSeconds: seconds, recoverSeconds: seconds * 2, description: `${seconds} sec uphill` }] },
  };
}

export function racePaceRun(miles: number, paceMiles: number, pace = 9.5, race = 'goal race'): PlanSession {
  return {
    kind: 'run', title: 'Race-pace run', runType: 'race_pace', distance: miles, effort: 'Race pace',
    minutes: Math.round(miles * pace),
    detail: `${fmt(miles)} mi with the middle ${fmt(paceMiles)} mi at ${race} pace`,
  };
}

export function raceDay(name: string, miles: number, pace = 10): PlanSession {
  return {
    kind: 'run', title: `Race day: ${name}`, runType: 'race', distance: miles, effort: 'Race',
    minutes: Math.round(miles * pace),
    detail: `Run your ${name}. Start slower than you want to, and finish strong`,
  };
}

/** Run/walk intervals measured in time (Couch to 5K, comebacks). */
export function runWalk(title: string, minutes: number, detail: string, sets: IntervalSet[]): PlanSession {
  return {
    kind: 'run', title, runType: 'easy', effort: 'Easy', minutes, detail,
    intervals: { warmupMinutes: 5, cooldownMinutes: 5, sets },
  };
}

export function timeRun(title: string, minutes: number, detail: string, effort = 'Easy'): PlanSession {
  return { kind: 'run', title, runType: 'easy', effort, minutes, detail };
}

export function swim(title: string, yards: number, minutes: number, detail: string, effort = 'Steady'): PlanSession {
  return { kind: 'swim', title, distance: yards, minutes, effort, detail };
}

export function bike(title: string, minutes: number, detail: string, effort = 'Zone 2', miles?: number): PlanSession {
  return miles !== undefined
    ? { kind: 'bike', title, minutes, effort, detail, distance: miles }
    : { kind: 'bike', title, minutes, effort, detail };
}

export function brick(bikeMinutes: number, runMinutes: number, extra?: string): PlanSession {
  return {
    kind: 'brick', title: 'Brick: bike + run', minutes: bikeMinutes + runMinutes + 5, effort: 'Zone 2',
    detail: `${bikeMinutes} min bike, change fast, then ${runMinutes} min run${extra ? `. ${extra}` : ''}`,
  };
}

export function walk(title: string, minutes: number, detail: string, miles?: number, effort = 'Brisk'): PlanSession {
  return miles !== undefined
    ? { kind: 'walk', title, minutes, effort, detail, distance: miles }
    : { kind: 'walk', title, minutes, effort, detail };
}

export function mobility(title: string, minutes: number, detail: string): PlanSession {
  return { kind: 'mobility', title, minutes, detail, effort: 'Easy' };
}

/** Round to the nearest `step` (for minutes and yards built from a load table). */
export const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** Phase for a load-table week: drops are deloads, the last weeks taper. */
export function phaseFor(i: number, loads: number[], taperWeeks: number, lastIsRace: boolean): WeekPhase {
  const n = loads.length;
  if (lastIsRace && i === n - 1) return 'Race';
  if (i >= n - taperWeeks - (lastIsRace ? 1 : 0) && i < n - (lastIsRace ? 1 : 0)) return 'Taper';
  if (i > 0 && loads[i] < loads[i - 1] - 0.08 && i < n - taperWeeks - 1) return 'Deload';
  const frac = i / n;
  if (frac < 0.35) return 'Base';
  if (frac < 0.75) return 'Build';
  return 'Peak';
}
