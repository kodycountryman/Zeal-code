// What an event plan trains. The plan builder, the plan editor and the engine all read this table,
// so a marathon plan is a marathon plan everywhere. Pure (no React Native imports) so
// scripts/audit/plan-engine-check.js can run it.
import type { ExperienceLevel, HybridSlot, PlanGoal, RunType } from '@/services/planConstants';
import type { DayPrescription } from '@/services/planEngine';

type RunGoal = Extract<PlanGoal, 'run_5k' | 'run_10k' | 'run_half_marathon' | 'run_marathon' | 'run_general'>;

export interface EventPlan {
  /** The style shown on the plan and used for its lifting or circuit days. */
  style: string;
  kind: 'hyrox' | 'run' | 'powerlifting' | 'sessions';
  /** Days a week on offer. */
  days: readonly number[];
  /** Whether you choose how the lifting days are split. */
  picksSplit: boolean;
  /** Which week-by-week build it follows. */
  goal: PlanGoal;
  /** One line for the builder: what the week is made of. */
  summary: string;
  // ── Plans with running in them ──
  runGoal?: RunGoal;
  /** The event is the run itself, so the plan ends with it. */
  isRace?: boolean;
  /** Lifting or circuit days for each number of training days. */
  otherDays?: Record<number, number>;
  otherStyle?: string;
  /** The week's fast run, before weeks take turns with tempo. */
  fastRun?: RunType;
  /** Fewer weeks than this and there is too little time to build the distance. */
  goodWeeks?: number;
}

const RACE_LIFT_DAYS = { 3: 1, 4: 1, 5: 2, 6: 2 };
const race = (runGoal: RunGoal, goodWeeks: number, fastRun: RunType): EventPlan => ({
  style: 'Hybrid', kind: 'run', days: [3, 4, 5, 6], picksSplit: false, goal: runGoal, runGoal, isRace: true, goodWeeks, fastRun,
  otherDays: RACE_LIFT_DAYS, otherStyle: 'Strength', summary: 'Runs that build to race day, plus 1 or 2 full-body lifting days',
});

export const EVENT_PLANS: Record<string, EventPlan> = {
  'Hyrox Race': { style: 'Hyrox', kind: 'hyrox', days: [2, 3, 4, 5, 6, 7], picksSplit: false, goal: 'event_preparation', summary: 'Runs, stations and strength circuits, with race simulations' },
  'CrossFit Competition': { style: 'CrossFit', kind: 'sessions', days: [2, 3, 4, 5, 6], picksSplit: false, goal: 'event_preparation', summary: 'CrossFit workouts that peak for competition day' },
  '5K': race('run_5k', 6, 'interval'),
  '10K': race('run_10k', 8, 'interval'),
  'Half Marathon': race('run_half_marathon', 10, 'tempo'),
  'Marathon': race('run_marathon', 14, 'tempo'),
  'Powerlifting Meet': { style: 'Strength', kind: 'powerlifting', days: [2, 3, 4, 5], picksSplit: false, goal: 'build_strength', summary: 'Squat, bench and deadlift, getting heavier until meet day. Needs a barbell and rack' },
  'Bodybuilding Show': { style: 'Bodybuilding', kind: 'sessions', days: [3, 4, 5, 6], picksSplit: true, goal: 'build_muscle', summary: 'Muscle-building days on the split you pick' },
  'Obstacle Race': {
    style: 'Hybrid', kind: 'run', days: [3, 4, 5, 6], picksSplit: false, goal: 'run_general', runGoal: 'run_general', fastRun: 'hill_repeats',
    otherDays: { 3: 1, 4: 2, 5: 2, 6: 3 }, otherStyle: 'HIIT', summary: 'Runs with hills, plus full-body circuits',
  },
  'Military/Police Test': {
    style: 'Hybrid', kind: 'run', days: [3, 4, 5, 6], picksSplit: false, goal: 'run_5k', runGoal: 'run_5k', fastRun: 'interval',
    otherDays: { 3: 1, 4: 2, 5: 2, 6: 3 }, otherStyle: 'HIIT', summary: 'Fast runs, plus full-body circuits',
  },
};

export const eventPlanFor = (events: string[] | undefined): EventPlan | undefined => (events?.[0] ? EVENT_PLANS[events[0]] : undefined);

/** The nearest number of days this event offers. */
export const eventDays = (plan: EventPlan, wanted: number): number =>
  Math.max(plan.days[0], Math.min(plan.days[plan.days.length - 1], wanted));

// ── Weeks built around a last-day race or long run ─────────────────────────

/**
 * Where runs (R) and lifting or circuit days (S) go. The long run is always the last day of the
 * week, after a rest day or an easy run, so a race lands on the plan's last day.
 */
const WEEKS: Record<string, string[]> = {
  '1S_2R': ['-', 'fast', '-', 'S', '-', '-', 'long'],
  '1S_3R': ['-', 'fast', 'S', '-', 'easy', '-', 'long'],
  '2S_2R': ['-', 'S', 'fast', '-', 'S', '-', 'long'],
  '2S_3R': ['-', 'fast', 'S', 'easy', 'S', '-', 'long'],
  '2S_4R': ['-', 'fast', 'S', 'easy', 'S', 'easy', 'long'],
  '3S_3R': ['S', 'fast', 'S', '-', 'S', 'easy', 'long'],
};

export function eventWeek(plan: EventPlan, daysPerWeek: number): HybridSlot[] {
  const other = plan.otherDays?.[daysPerWeek] ?? 1;
  return WEEKS[`${other}S_${daysPerWeek - other}R`].map((slot, i): HybridSlot => {
    if (slot === '-') return { day_of_week: i, activity_type: 'rest' };
    if (slot === 'S') return { day_of_week: i, activity_type: 'strength', strength_session: 'Full Body' };
    return { day_of_week: i, activity_type: 'run', run_type: slot === 'long' ? 'long_run' : slot === 'easy' ? 'easy' : plan.fastRun ?? 'tempo' };
  });
}

// ── Powerlifting ───────────────────────────────────────────────────────────

type PlannedLift = NonNullable<DayPrescription['curated_exercises']>[number];
type Main = 'squat' | 'bench' | 'deadlift';

const MAIN: Record<Main, { exerciseId: string; name: string }> = {
  squat: { exerciseId: 'barbell_back_squat', name: 'Barbell Back Squat' },
  bench: { exerciseId: 'barbell_bench_press', name: 'Barbell Bench Press' },
  deadlift: { exerciseId: 'conventional_deadlift', name: 'Conventional Deadlift' },
};
const extra = (exerciseId: string, name: string, reps = '10', rest_seconds = 90): PlannedLift => ({ exerciseId, name, sets: 3, reps, rest_seconds });

interface MeetSession {
  title: string;
  heavy: Main[];
  /** Practised lighter, for more good reps. */
  light?: Main;
  extras: PlannedLift[];
}
const SESSIONS: Record<'squat' | 'bench' | 'deadlift' | 'volume' | 'benchTwo' | 'squatBench' | 'deadliftBench', MeetSession> = {
  squat: { title: 'Squat Day', heavy: ['squat'], extras: [extra('romanian_deadlift', 'Romanian Deadlift', '8', 120), extra('leg_press', 'Leg Press'), extra('hanging_leg_raise', 'Hanging Leg Raise', '12', 60)] },
  bench: { title: 'Bench Day', heavy: ['bench'], extras: [extra('barbell_bent_over_row', 'Barbell Bent-Over Row', '8', 120), extra('close_grip_bench_press', 'Close-Grip Bench Press', '8', 120), extra('face_pull', 'Face Pull', '15', 60)] },
  deadlift: { title: 'Deadlift Day', heavy: ['deadlift'], extras: [extra('front_squat', 'Front Squat', '6', 150), extra('leg_curl', 'Lying Leg Curl'), extra('plank', 'Plank', '45 sec', 60)] },
  benchTwo: { title: 'Bench Volume', heavy: [], light: 'bench', extras: [extra('lat_pulldown', 'Lat Pulldown'), extra('dumbbell_row', 'Dumbbell Row'), extra('cable_tricep_pushdown', 'Cable Tricep Pushdown', '12', 60)] },
  volume: { title: 'Squat Volume', heavy: [], light: 'squat', extras: [extra('bulgarian_split_squat', 'Bulgarian Split Squat', '8'), extra('leg_curl', 'Lying Leg Curl'), extra('plank', 'Plank', '45 sec', 60)] },
  squatBench: { title: 'Squat and Bench', heavy: ['squat', 'bench'], extras: [extra('barbell_bent_over_row', 'Barbell Bent-Over Row', '8', 120), extra('hanging_leg_raise', 'Hanging Leg Raise', '12', 60)] },
  deadliftBench: { title: 'Deadlift and Bench', heavy: ['deadlift'], light: 'bench', extras: [extra('lat_pulldown', 'Lat Pulldown'), extra('leg_curl', 'Lying Leg Curl')] },
};
const MEET_WEEKS: Record<number, MeetSession[]> = {
  2: [SESSIONS.squatBench, SESSIONS.deadliftBench],
  3: [SESSIONS.squat, SESSIONS.bench, SESSIONS.deadlift],
  4: [SESSIONS.squat, SESSIONS.bench, SESSIONS.deadlift, SESSIONS.benchTwo],
  5: [SESSIONS.squat, SESSIONS.bench, SESSIONS.deadlift, SESSIONS.volume, SESSIONS.benchTwo],
};

export type MeetWeek = 'build' | 'deload' | 'openers' | 'meet';

/** Reps come down as the weight goes up. */
const setsAt = (percent: number): [sets: number, reps: string] =>
  percent < 72.5 ? [4, '6'] : percent < 77.5 ? [5, '5'] : percent < 82.5 ? [5, '4'] : percent < 87.5 ? [5, '3'] : [4, '2'];
const toHalfStep = (n: number) => Math.round(n / 2.5) * 2.5;

/** One lifting day of a powerlifting plan. `progress` runs 0 to 1 over the hard weeks. */
export function meetSession(p: {
  daysPerWeek: number; turn: number; week: MeetWeek; progress: number; level: ExperienceLevel; minutes: number;
}): { title: string; lifts: PlannedLift[]; minutes: number } {
  const week = MEET_WEEKS[Math.max(2, Math.min(5, p.daysPerWeek))];
  const session = week[p.turn % week.length];
  const [from, to] = p.level === 'beginner' ? [65, 85] : [70, 90];
  const percent = toHalfStep(from + (to - from) * p.progress);
  const fewer = p.level === 'beginner' ? 1 : 0;

  const heavy = (main: Main): PlannedLift => {
    const base = { ...MAIN[main], rest_seconds: main === 'deadlift' ? 210 : 180 };
    if (p.week === 'deload') return { ...base, sets: 3, reps: '5', percent: 60, note: 'About 60% of your max. Move it fast' };
    if (p.week === 'openers') return { ...base, sets: 3, reps: '1', percent: [80, 87.5, 90], note: 'Work up to your opener: a weight you could lift on a bad day' };
    if (p.week === 'meet') return { ...base, sets: 3, reps: '2', percent: 65, note: 'Light and quick. Save it for the meet' };
    const [sets, reps] = setsAt(percent);
    return { ...base, sets: sets - fewer, reps, percent, note: `About ${percent}% of your max` };
  };
  const light = (main: Main): PlannedLift => {
    const pct = p.week === 'build' ? toHalfStep(percent - 12.5) : 60;
    return { ...MAIN[main], rest_seconds: 150, sets: p.week === 'build' ? 4 : 2, reps: p.week === 'build' ? '6' : '4', percent: pct, note: `About ${pct}% of your max. Pause each rep` };
  };

  const lifts = [...session.heavy.map(heavy), ...(session.light ? [light(session.light)] : [])];
  const cost = (l: PlannedLift) => (l.sets * (l.rest_seconds + 40)) / 60;
  const room = p.week === 'meet' ? 0 : p.week === 'build' ? session.extras.length : 1;
  let spent = 10 + lifts.reduce((n, l) => n + cost(l), 0);
  for (const lift of session.extras.slice(0, room)) {
    if (spent + cost(lift) > p.minutes + 3) break;
    lifts.push(p.week === 'build' ? lift : { ...lift, sets: 2, load: 0.9 });
    spent += cost(lifts[lifts.length - 1]);
  }
  return { title: session.title, lifts, minutes: Math.round(spent / 5) * 5 };
}

/** Three attempts at each lift, the way a meet runs. */
export function meetDay(): { title: string; lifts: PlannedLift[]; minutes: number } {
  return {
    title: 'Meet Day',
    minutes: 120,
    lifts: (['squat', 'bench', 'deadlift'] as Main[]).map((main) => ({
      ...MAIN[main], sets: 3, reps: '1', rest_seconds: 300, percent: [90, 95, 100],
      note: 'Three attempts: your opener, a solid second, then go for it',
    })),
  };
}

// ── Race dates ─────────────────────────────────────────────────────────────

export const MIN_RACE_WEEKS = 4;
export const MAX_RACE_WEEKS = 16;

const dayNumber = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };
const dateOf = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** The first race date a plan starting today can be ready for. */
export const earliestRaceDate = (today: string) => dateOf(dayNumber(today) + MIN_RACE_WEEKS * 7 - 1);

/**
 * Whole weeks that end on race day: as many as fit from today, 4 to 16. The start is up to six days
 * away so every week is a full one, or later when the race is more than 16 weeks out.
 */
export function raceWindow(today: string, raceDate: string): { weeks: number; startDate: string } {
  const race = dayNumber(raceDate);
  const weeks = Math.max(MIN_RACE_WEEKS, Math.min(MAX_RACE_WEEKS, Math.floor((race - dayNumber(today) + 1) / 7)));
  return { weeks, startDate: dateOf(race - weeks * 7 + 1) };
}
