// Hybrid plans: lifting and running in the same week. Hard runs never sit the
// day after a heavy leg day, except in race week, when both are light.
import {
  L, addSets, circuitDay, deload, easyRun, taperLift, hillsRun, liftDay, longRun, phaseFor, raceDay, repeatsRun, stridesRun, tempoRun, timeRun, week,
} from './build';
import type { CuratedPlan, PlanSession, PlanWeek, WeekPhase } from './types';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const NOTE: Record<WeekPhase, string> = {
  Base: 'Find your rhythm with both. Runs easy, lifts with 2 to 3 reps to spare',
  Build: 'A little more of each. Keep easy runs easy',
  Peak: 'Hardest weeks. Sleep and protein matter most now',
  Deload: 'Lighter week for both lifting and running',
  Taper: 'Less volume so you arrive fresh',
  Race: 'Race week: light lifting, short runs, then race',
  Test: 'Test week',
};

// ── Hybrid Starter ───────────────────────────────────────────────────────────
const hsA = liftDay('Full body A', [
  L('goblet_squat', 3, '10', 90),
  L('dumbbell_bench_press', 3, '10', 90),
  L('cable_seated_row', 3, '10', 75),
  L('dumbbell_rdl', 3, '10', 90),
  L('plank', 3, '30 sec', 45),
]);
const hsB = liftDay('Full body B', [
  L('trap_bar_deadlift', 3, '8', 120),
  L('seated_dumbbell_shoulder_press', 3, '10', 90),
  L('lat_pulldown', 3, '10', 75),
  L('reverse_lunge', 3, '8 each leg', 75),
  L('dead_bug', 3, '10', 45),
]);
const hsRun1 = [2, 2, 2.5, 2, 2.5, 3, 3, 2];
const hsRun2 = [2.5, 3, 3.5, 2.5, 4, 4.5, 5, 3];
const hybridStarter: PlanWeek[] = range(8).map((i) => {
  const dl = i === 3 || i === 7;
  const phase: WeekPhase = dl ? 'Deload' : i < 3 ? 'Base' : 'Build';
  const lift = (d: PlanSession) => (dl ? deload(d) : i >= 4 ? addSets(d, 2) : d);
  return week(phase, [lift(hsA), easyRun(hsRun1[i], 11), null, lift(hsB), null, longRun(hsRun2[i], 11.5), null], NOTE[phase]);
});

// ── Lift + 10K ───────────────────────────────────────────────────────────────
const l10Lower = liftDay('Lower strength', [
  L('barbell_back_squat', 4, '5', 180),
  L('romanian_deadlift', 3, '8', 120),
  L('bulgarian_split_squat', 3, '8 each leg', 90),
  L('single_leg_calf_raise', 3, '12 each leg', 45),
]);
const l10Upper = liftDay('Upper strength', [
  L('barbell_bench_press', 4, '5', 180),
  L('pull_up', 4, '6-8', 120),
  L('seated_dumbbell_shoulder_press', 3, '8', 90),
  L('dumbbell_row', 3, '10', 75),
  L('pallof_press', 3, '10 each side', 45),
]);
const l10Long = [5, 5.5, 6, 5, 6.5, 7, 5.5, 7.5, 5, 6.2];
const p = 9.5;
const lift10k: PlanWeek[] = l10Long.map((_, i) => {
  const phase = phaseFor(i, l10Long, 1, true);
  const easy = phase === 'Deload' || phase === 'Taper' || phase === 'Race';
  const ease = phase === 'Deload' ? deload : taperLift;
  const lower = easy ? ease(l10Lower) : l10Lower;
  const upper = easy ? ease(l10Upper) : l10Upper;
  const quality = [repeatsRun(6, 800, 120, 5, p, '10K pace'), tempoRun(5, 20, p), repeatsRun(5, 1000, 120, 5.5, p, '10K pace'), hillsRun(6, 45, 4, p),
    tempoRun(5.5, 25, p), repeatsRun(4, 1600, 150, 6, p, '10K pace'), stridesRun(4, p), tempoRun(6, 30, p), repeatsRun(3, 1000, 120, 4, p, '10K pace'),
    repeatsRun(4, 400, 90, 3.5, p, '10K pace')][i];
  const last = i === l10Long.length - 1;
  return week(phase, [last ? lower : upper, quality, null, last ? upper : lower, stridesRun(last ? 2 : phase === 'Taper' ? 3 : 3.5, p), null, last ? raceDay('10K', 6.2, p - 1) : longRun(l10Long[i], p + 0.5)], NOTE[phase]);
});

// ── Strength + Half Marathon ─────────────────────────────────────────────────
const shLower = liftDay('Lower strength', [
  L('barbell_back_squat', 4, '5', 180),
  L('conventional_deadlift', 3, '3', 210),
  L('walking_lunge', 3, '10 each leg', 90),
  L('standing_calf_raise', 3, '15', 45),
]);
const shUpper = liftDay('Upper strength', [
  L('barbell_bench_press', 4, '5', 180),
  L('barbell_bent_over_row', 4, '6', 150),
  L('standing_overhead_press', 3, '6', 150),
  L('pull_up', 3, '8', 90),
]);
const shFull = liftDay('Full body power', [
  L('front_squat', 3, '5', 150),
  L('kettlebell_swing', 4, '15', 75),
  L('dumbbell_bench_press', 3, '10', 90),
  L('single_leg_rdl', 3, '8 each leg', 75),
  L('hanging_leg_raise', 3, '10', 60),
]);
const shLong = [7, 8, 9, 7, 10, 11, 8, 12, 12, 13, 9, 13.1];
const strengthHalf: PlanWeek[] = shLong.map((_, i) => {
  const phase = phaseFor(i, shLong, 1, true);
  const easy = phase === 'Deload' || phase === 'Taper' || phase === 'Race';
  const ease = phase === 'Deload' ? deload : taperLift;
  const last = i === shLong.length - 1;
  const quality = [repeatsRun(6, 800, 120, 6, p, '10K pace'), hillsRun(8, 60, 5.5, p), repeatsRun(5, 1200, 120, 6.5, p, '10K pace'), hillsRun(6, 45, 5, p),
    repeatsRun(4, 1600, 150, 7, p, '10K pace'), tempoRun(7, 30, p), hillsRun(8, 45, 5.5, p), repeatsRun(3, 2400, 180, 8, p, 'half marathon pace'),
    tempoRun(8, 35, p), repeatsRun(4, 2000, 150, 8, p, 'half marathon pace'), repeatsRun(6, 800, 90, 5.5, p, '10K pace'), repeatsRun(4, 400, 90, 4, p, 'half marathon pace')][i];
  return week(phase, [
    last ? ease(shLower) : easy ? ease(shUpper) : shUpper,
    quality,
    last ? ease(shUpper) : easy ? ease(shLower) : shLower,
    easyRun(last ? 3 : [4, 4, 4.5, 4, 5, 5, 4, 5, 5, 5, 4, 3][i], p),
    last ? null : easy ? ease(shFull) : shFull,
    null,
    last ? raceDay('Half Marathon', 13.1, p) : longRun(shLong[i], p + 0.5),
  ], NOTE[phase]);
});

// ── Hybrid Race Prep (run + functional stations) ─────────────────────────────
const hrStrength = liftDay('Full-body strength', [
  L('barbell_back_squat', 4, '6', 150),
  L('standing_overhead_press', 3, '6', 120),
  L('romanian_deadlift', 3, '8', 120),
  L('pull_up', 3, '6-8', 120, 'Use assistance if needed'),
  L('pallof_press', 2, '10 each side', 45),
]);
/** All eight race stations, in race order. */
const hrStations = (rounds: number, title = 'Stations circuit') => circuitDay(title, [
  L('ski_erg_intervals', rounds, '500 m', 20),
  L('sled_push', rounds, '25 m', 20),
  L('sled_pull', rounds, '25 m', 20),
  L('burpee', rounds, '10', 20),
  L('rowing_machine_intervals', rounds, '500 m', 20),
  L('farmers_carry', rounds, '50 m', 20),
  L('sandbag_lunges', rounds, '10 each leg', 20),
  L('wall_ball', rounds, '15', 20),
], 120, `${rounds} rounds of all eight stations. Move straight from one to the next, then rest 2 min after each round`);
const hrReps = [4, 5, 6, 4, 6, 7, 4, 8, 5, 3];
const hrEasy = [3, 3.5, 4, 3, 4.5, 5, 3.5, 5.5, 3.5, 2];
const hrRunMins = [30, 35, 40, 30, 45, 50, 35, 55, 35, 30];
const raceprep: PlanWeek[] = hrRunMins.map((_, i) => {
  const dl = i === 3 || i === 6;
  const taper = i === 8;
  const last = i === 9;
  const phase: WeekPhase = last ? 'Race' : taper ? 'Taper' : dl ? 'Deload' : i < 3 ? 'Base' : i < 7 ? 'Build' : 'Peak';
  // About 0.6 mi a repeat, plus the easy running before, between and after.
  const intervals = repeatsRun(hrReps[i], 1000, 90, Math.round((hrReps[i] * 0.65 + 2) * 2) / 2, 9, 'race effort');
  const compromised = timeRun('Run + stations', hrRunMins[i], `${Math.round(hrRunMins[i] / 8)} rounds: 1 km run, then 20 wall balls or 20 m lunges. Practise running on tired legs`, 'Race effort');
  return week(phase, [
    intervals,
    last || taper ? taperLift(hrStrength) : dl ? deload(hrStrength) : hrStrength,
    null,
    last ? easyRun(hrEasy[i], 10, 'plus 4 short strides') : easyRun(hrEasy[i], 10),
    last ? null : dl || taper ? hrStations(2) : hrStations(3),
    null,
    last ? timeRun('Race day', 75, 'Race day: 8 × 1 km run with a station after each. Pace the first run easy') : compromised,
  ], NOTE[phase]);
});

// ── Home Hybrid ──────────────────────────────────────────────────────────────
const hhA = liftDay('Dumbbell full body A', [
  L('goblet_squat', 3, '12', 75),
  L('push_up', 3, '10', 60),
  L('dumbbell_row', 3, '10', 60),
  L('glute_bridge', 3, '15', 45),
  L('plank', 3, '30 sec', 45),
]);
const hhB = liftDay('Dumbbell full body B', [
  L('dumbbell_rdl', 3, '10', 75),
  L('seated_dumbbell_shoulder_press', 3, '10', 60),
  L('reverse_lunge', 3, '8 each leg', 60),
  L('dumbbell_row', 3, '12', 60),
  L('side_plank', 3, '20 sec each side', 45),
]);
const homeHybrid: PlanWeek[] = range(8).map((i) => {
  const dl = i === 3 || i === 7;
  const phase: WeekPhase = dl ? 'Deload' : i < 3 ? 'Base' : 'Build';
  const lift = (d: PlanSession) => (dl ? deload(d) : i >= 4 ? addSets(d, 2) : d);
  return week(phase, [lift(hhA), easyRun([2, 2, 2.5, 2, 2.5, 3, 3, 2][i], 11), null, lift(hhB), null, stridesRun([2.5, 3, 3, 2.5, 3.5, 4, 4, 3][i], 11), null], NOTE[phase]);
});

export const HYBRID_PLANS: CuratedPlan[] = [
  {
    id: 'hybrid-starter', category: 'hybrid', name: 'Hybrid Starter', level: 'beginner',
    weeks: 8, daysPerWeek: 4, equipment: 'gym', sessionMinutes: 45,
    goal: 'Get stronger and fitter at the same time',
    summary: 'Two full-body lifting days and two easy runs a week. Simple, balanced and easy to recover from.',
    whoFor: ['New to mixing lifting and running', 'Want all-round fitness', 'Have 4 days a week'],
    schedule: hybridStarter,
  },
  {
    id: 'hybrid-10k', category: 'hybrid', name: 'Lift + 10K', level: 'intermediate',
    weeks: 10, daysPerWeek: 5, equipment: 'gym', sessionMinutes: 50, event: '10K',
    goal: 'Keep your strength while racing a 10K',
    summary: 'Two heavy lifting days and three runs a week (speed, easy and long). Lifting backs off in lighter weeks and in race week.',
    whoFor: ['Lift regularly and want a race goal', 'Can run 4 miles', 'Have 5 days a week'],
    schedule: lift10k,
  },
  {
    id: 'hybrid-half', category: 'hybrid', name: 'Strength + Half Marathon', level: 'advanced',
    weeks: 12, daysPerWeek: 6, equipment: 'gym', sessionMinutes: 50, event: 'Half Marathon',
    goal: 'Run a strong half marathon without losing muscle',
    summary: 'Three lifting days and three runs a week. Heavy squats, deadlifts and presses sit next to intervals, tempo work and a long run that reaches 13 miles.',
    whoFor: ['Experienced with both lifting and running', 'Can train 6 days a week', 'Want to be strong and fast'],
    schedule: strengthHalf,
  },
  {
    id: 'hybrid-race-prep', category: 'hybrid', name: 'Hybrid Race Prep', level: 'intermediate',
    weeks: 10, daysPerWeek: 5, equipment: 'gym', sessionMinutes: 50, event: 'Fitness race',
    goal: 'Get ready for a run-and-stations fitness race',
    summary: 'One full-body strength day, one interval run, one easy run that grows, one circuit of all eight race stations, and one run-plus-stations session where you practise running on tired legs.',
    whoFor: ['Signed up for an indoor fitness race', 'Have a gym with a sled, rower and ski machine', 'Some lifting and running background'],
    schedule: raceprep,
  },
  {
    id: 'hybrid-home', category: 'hybrid', name: 'Home Hybrid', level: 'beginner',
    weeks: 8, daysPerWeek: 4, equipment: 'dumbbells', sessionMinutes: 40,
    goal: 'Lift and run with only dumbbells at home',
    summary: 'Two 40-minute dumbbell workouts and two short runs a week. No gym needed.',
    whoFor: ['Train at home', 'Have a pair of dumbbells', 'Want strength and cardio in one plan'],
    schedule: homeHybrid,
  },
];
