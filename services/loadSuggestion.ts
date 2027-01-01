/**
 * Suggested weight: one calculator for the generator and the workout screen.
 *
 * Idea: estimate what you can lift (an estimated 1RM) from your recent sets, then pick the weight that
 * lets you finish today's target reps with a few reps left in the tank (reps in reserve, RIR). The RIR
 * depends on the training style and the exercise's role, so the sets end at or near failure.
 *
 * Pure functions: no React, no storage. See docs/ROADMAP.md Phase 2.
 */

export interface LoggedSet {
  date: string; // YYYY-MM-DD
  weight: number;
  reps: number;
}

export type LoadRole = 'primary' | 'secondary' | 'accessory';

export interface LoadStandards {
  /** The user's bodyweight, if known. */
  bodyweightLbs?: number;
  /** 'male', 'female' or 'prefer_not'; picks the bodyweight the strength curve is anchored at. */
  sex?: string;
  /** Fraction of bodyweight for a typical ~8-rep working set (the load table's `multiplier`). */
  multiplier?: number;
  /** Absolute typical 8-rep working weight for this sex and level (the load table's fallback). */
  fallbackLbs?: number;
}

export interface LoadInput {
  targetReps: number;
  /** Reps the last session's top sets had to average to earn the next weight up. Defaults to the target. */
  stepUpReps?: number;
  /** No top set may fall below this. Defaults to one rep under the target. */
  stepUpFloor?: number;
  style: string; // any case: "Strength", "bodybuilding", ...
  role: LoadRole;
  /** Rounding step in lb (2.5 for dumbbells, 5 for most others). */
  step: number;
  /** Smallest sensible jump in lb. */
  increment: number;
  /** Lightest weight that makes sense (the empty bar for barbell lifts). Defaults to one rounding step. */
  minWeight?: number;
  /** Dumbbell lift: rounds to real rack sizes (2.5 lb up to 25 lb, then 5 lb). */
  dumbbell?: boolean;
  /** Completed sets for this exercise, any order, any age. */
  history: LoggedSet[];
  standards: LoadStandards;
  now?: Date;
}

export type LoadBasis = 'history' | 'detrained' | 'standards' | 'none';

export interface LoadResult {
  weight: number;
  basis: LoadBasis;
  /** Estimated 1RM the weight is based on (0 when unknown). */
  e1rm: number;
  /** Reps in reserve this weight is aimed at. */
  rir: number;
  /** The next weight up, when last session earned it (0 when not). */
  stepUp: number;
  /** Most recent comparable top set, for display. */
  lastWeight: number;
  lastReps: number;
}

/**
 * The load table's `multiplier` and `absolute_fallback_lbs` were about 1.5x too light for what people really lift
 * (a 160 lb intermediate benching 165 for 5 to 7 reps, an advanced friend doing 225 for 10, and common strength
 * standards all agree). This scales them up so first-time weights match real working weights.
 */
export const STANDARDS_SCALE = 1.5;

/**
 * Strength rises more slowly than bodyweight (heavier people lift more in total but less per pound).
 * Strength follows bodyweight^0.7, anchored at the bodyweight the load table was calibrated for.
 */
export const BODYWEIGHT_EXPONENT = 0.7;
const ANCHOR_BODYWEIGHT = { male: 160, female: 135 };
/** Which first-time weights to use. Only "male" gets the heavier table; no answer gets the lighter one. */
export function startingTable(sex?: string): 'male' | 'female' {
  return (sex ?? '').toLowerCase() === 'male' ? 'male' : 'female';
}
export function effectiveBodyweight(bodyweightLbs: number, sex?: string): number {
  const anchor = ANCHOR_BODYWEIGHT[startingTable(sex)];
  return anchor * Math.pow(bodyweightLbs / anchor, BODYWEIGHT_EXPONENT);
}

const DAY_MS = 86_400_000;
/** Sessions newer than this count as current. */
export const RECENT_DAYS = 42;
/** Between RECENT_DAYS and this, history still counts but is discounted for time off. */
const DETRAINED_MAX_DAYS = 180;
/** Reps beyond this tell us little about max strength, so they are capped (and trusted less). */
const REP_CAP_FOR_ESTIMATE = 12;

const epley = (weight: number, reps: number) => weight * (1 + Math.min(reps, REP_CAP_FOR_ESTIMATE) / 30);
const weightForReps = (e1rm: number, reps: number) => e1rm / (1 + Math.max(1, reps) / 30);

/** Reps to leave in reserve. Lower = closer to failure. */
export function targetRir(style: string, role: LoadRole): number {
  const s = style.trim().toLowerCase();
  if (s === 'strength') return role === 'primary' ? 2 : 1;
  if (s === 'bodybuilding') return role === 'accessory' ? 0 : 1;
  return role === 'accessory' ? 2 : 3; // hybrid, low impact, crossfit, hiit and so on: stay further from failure
}

function dayKeyToMs(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12).getTime();
}

function roundTo(value: number, step: number): number {
  if (!(step > 0)) return Math.round(value);
  return Math.round(value / step) * step;
}

/**
 * Round to a weight the gym really has. Dumbbell racks go up in 2.5 lb steps up to 25 lb, then 5 lb steps
 * (so no 47.5 lb dumbbells); everything else rounds to its own step.
 */
export function roundLoad(value: number, step: number, dumbbell = false): number {
  if (dumbbell) return value < 25 ? roundTo(value, 2.5) : roundTo(value, 5);
  return roundTo(value, step);
}

interface Session {
  date: string;
  ageDays: number;
  e1rm: number;
  best: LoggedSet;
  /** Every set of that day, in the order done. */
  sets: LoggedSet[];
}

function sessionsFrom(history: LoggedSet[], now: Date): Session[] {
  const byDate = new Map<string, LoggedSet[]>();
  for (const s of history) {
    if (!(s.weight > 0) || !(s.reps > 0)) continue;
    const arr = byDate.get(s.date);
    if (arr) arr.push(s);
    else byDate.set(s.date, [s]);
  }
  const nowMs = now.getTime();
  const out: Session[] = [];
  for (const [date, sets] of byDate) {
    let best = sets[0];
    for (const s of sets) if (epley(s.weight, s.reps) > epley(best.weight, best.reps)) best = s;
    out.push({ date, ageDays: Math.max(0, (nowMs - dayKeyToMs(date)) / DAY_MS), e1rm: epley(best.weight, best.reps), best, sets });
  }
  return out.sort((a, b) => a.ageDays - b.ageDays); // newest first
}

export function suggestLoad(input: LoadInput): LoadResult {
  const now = input.now ?? new Date();
  const target = Math.max(1, Math.round(input.targetReps || 8));
  const rir = targetRir(input.style, input.role);
  const failureReps = target + rir;
  const sessions = sessionsFrom(input.history, now);
  const recent = sessions.filter((s) => s.ageDays <= RECENT_DAYS);
  const last = sessions[0];

  let e1rm = 0;
  let basis: LoadBasis = 'none';

  if (recent.length > 0) {
    // What you ended with last time leads: the best set of the last two sessions, the newest counting double.
    const weights = [1, 0.5];
    let sum = 0;
    let wsum = 0;
    recent.slice(0, 2).forEach((s, i) => {
      const w = weights[i];
      sum += s.e1rm * w;
      wsum += w;
    });
    e1rm = sum / wsum;
    basis = 'history';
  } else if (last && last.ageDays <= DETRAINED_MAX_DAYS) {
    // Time off: trust the old numbers a bit less.
    e1rm = last.e1rm * (last.ageDays <= 84 ? 0.95 : 0.88);
    basis = 'detrained';
  } else {
    const { bodyweightLbs, multiplier } = input.standards;
    const fallbackLbs = input.standards.fallbackLbs ? input.standards.fallbackLbs * STANDARDS_SCALE : 0;
    let working8 = fallbackLbs;
    if (bodyweightLbs && bodyweightLbs > 0 && multiplier && multiplier > 0) {
      const fromBw = effectiveBodyweight(bodyweightLbs, input.standards.sex) * multiplier * STANDARDS_SCALE;
      // Stay within a sane band of the table value so one odd bodyweight can't give a silly start.
      working8 = fallbackLbs > 0 ? Math.min(Math.max(fromBw, fallbackLbs * 0.6), fallbackLbs * 1.6) : fromBw;
    }
    if (working8 > 0) {
      e1rm = working8 * (1 + 8 / 30);
      basis = 'standards';
    }
  }

  if (e1rm <= 0) return { weight: 0, basis: 'none', e1rm: 0, rir, stepUp: 0, lastWeight: 0, lastReps: 0 };

  let weight = weightForReps(e1rm, failureReps);

  // Don't let a logged session that hit its reps pull the weight down (people often stop short of failure).
  // Still allow a drop when the target was missed, and cap any jump at two increments.
  if (basis === 'history' && last && last.ageDays <= RECENT_DAYS && Math.abs(last.best.reps - target) <= 2) {
    if (last.best.reps >= target) weight = Math.max(weight, last.best.weight);
    weight = Math.min(weight, last.best.weight + 2 * input.increment);
  }

  // Last time's sets at the top weight reached their reps, and it ended on that weight: go up one step.
  // Without this, hitting the target exactly would hand back the same weight forever. It goes by the average,
  // because a range is planned falling (11, 10, 10, 9) and doing just what was asked has to count.
  let stepUp = 0;
  if (basis === 'history' && last && last.sets.length >= 2) {
    const need = Math.max(1, input.stepUpReps ?? target);
    const floor = Math.max(1, input.stepUpFloor ?? target - 1);
    const top = Math.max(...last.sets.map((s) => s.weight));
    const atTop = last.sets.filter((s) => s.weight >= top);
    const average = atTop.reduce((n, s) => n + s.reps, 0) / atTop.length;
    if (atTop.length >= 2 && last.sets[last.sets.length - 1].weight >= top && average >= need && atTop.every((s) => s.reps >= floor)) {
      stepUp = roundLoad(top + input.increment, input.step, input.dumbbell);
      weight = Math.max(weight, stepUp);
    }
  }

  weight = Math.max(input.minWeight ?? input.step, roundLoad(weight, input.step, input.dumbbell));
  return { weight, basis, e1rm: Math.round(e1rm), rir, stepUp, lastWeight: last?.best.weight ?? 0, lastReps: last?.best.reps ?? 0 };
}

/** Rough reps in reserve if `weight` were used for `reps` at this estimated 1RM. Used for checks and tests. */
export function estimatedRirAt(weight: number, reps: number, e1rm: number): number {
  if (!(weight > 0) || !(e1rm > 0)) return 0;
  const repsToFailure = (e1rm / weight - 1) * 30;
  return Math.round((repsToFailure - reps) * 10) / 10;
}

/**
 * Ramp: for heavy main lifts with four or more sets, the first set is a lighter step toward the working
 * weight. Every other set, and every other style or role, uses the full working weight.
 */
export function setLoadFactor(setIndex: number, totalSets: number, style: string, role: LoadRole): number {
  if (style.trim().toLowerCase() === 'strength' && role === 'primary' && totalSets >= 4 && setIndex === 0) return 0.9;
  return 1;
}

/** Adjust the remaining sets after the "too light / just right / too heavy" check. */
export type FeelCheck = 'light' | 'right' | 'heavy';
export function feelFactor(check: FeelCheck): number {
  if (check === 'light') return 1.05;
  if (check === 'heavy') return 0.93;
  return 1;
}

/** The lightest sensible load for a piece of equipment (an empty barbell is 45 lb). */
export function minLoadFor(equipment: string[] | string, step: number): number {
  const text = (Array.isArray(equipment) ? equipment.join(' ') : equipment).toLowerCase();
  if (text.includes('ez')) return 20;
  if (text.includes('barbell') || text.includes('trap_bar') || text.includes('trap bar')) return 45;
  if (text.includes('smith')) return 20;
  return step;
}

/**
 * Role of an exercise from what the workout screen knows about it. Heavy compounds (squat, deadlift) and
 * barbell compounds (bench, overhead press, rows) are the main lifts; other compounds are secondary.
 */
export function roleFromExercise(movementType: string | undefined, equipment: string | undefined): LoadRole {
  const eq = (equipment ?? '').toLowerCase();
  if (movementType === 'heavyCompound') return 'primary';
  if (movementType === 'moderateCompound') return eq.includes('barbell') && !eq.includes('ez') ? 'primary' : 'secondary';
  return 'accessory';
}
