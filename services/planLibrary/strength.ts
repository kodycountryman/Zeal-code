// Strength plans. Main lifts first on each day; the week tables below set
// their sets × reps, so the whole plan reads top to bottom.
import { L, addSets, deload, liftDay, mainSets, week } from './build';
import type { CuratedPlan, PlanSession, PlanWeek } from './types';

// ── Beginner Barbell Strength (free) ─────────────────────────────────────────
const bbA = liftDay('Workout A', [
  L('barbell_back_squat', 3, '5', 180),
  L('barbell_bench_press', 3, '5', 180),
  L('barbell_bent_over_row', 3, '8', 120),
  L('plank', 3, '30 sec', 60),
]);
const bbB = liftDay('Workout B', [
  L('barbell_back_squat', 3, '5', 180),
  L('standing_overhead_press', 3, '5', 150),
  L('conventional_deadlift', 1, '5', 180, 'One heavy set after warm-up sets'),
  L('lat_pulldown', 3, '10', 90),
]);
function beginnerBarbellWeek(i: number): PlanWeek {
  const ab = i % 2 === 0 ? [bbA, bbB, bbA] : [bbB, bbA, bbB];
  if (i < 2) {
    const learn = (d: PlanSession) => mainSets(d, 2, 3, '8', 'Light: learn the movement, stop well short of failure', { load: 0.75 });
    return week('Base', [learn(ab[0]), null, learn(ab[1]), null, learn(ab[2]), null, null], 'Light weights. Learn each lift and find your starting weights');
  }
  if (i === 6) return week('Deload', [deload(ab[0], 0.9), null, deload(ab[1], 0.9), null, deload(ab[2], 0.9), null, null], 'Easy week: about 10% lighter, so your body can catch up');
  if (i === 11) {
    const test = (d: PlanSession) => mainSets(d, 2, 3, '3', 'Work up to a heavy set of 3 with good form');
    return week('Test', [test(ab[0]), null, test(ab[1]), null, null, null, null], 'Test week: find a heavy 3 on each lift, then rest');
  }
  return week(i < 6 ? 'Build' : 'Peak', [ab[0], null, ab[1], null, ab[2], null, null], 'Add 5 lb to squat and deadlift, 2.5 lb to presses and rows, each session while every rep is clean');
}

// ── Dumbbell Strength at Home (free) ─────────────────────────────────────────
const dbA = liftDay('Workout A', [
  L('goblet_squat', 3, '10', 90),
  L('dumbbell_bench_press', 3, '10', 90, 'No bench? Press from the floor'),
  L('dumbbell_row', 3, '10', 75),
  L('dumbbell_rdl', 3, '10', 90),
  L('plank', 3, '30 sec', 45),
]);
const dbB = liftDay('Workout B', [
  L('bulgarian_split_squat', 3, '8', 90),
  L('seated_dumbbell_shoulder_press', 3, '10', 90),
  L('dumbbell_row', 3, '10', 75),
  L('dumbbell_curl', 3, '12', 60),
  L('dead_bug', 3, '10', 45),
]);
function dumbbellWeek(i: number): PlanWeek {
  const ab = i % 2 === 0 ? [dbA, dbB, dbA] : [dbB, dbA, dbB];
  if (i === 3) return week('Deload', [deload(ab[0]), null, deload(ab[1]), null, deload(ab[2]), null, null], 'Easy week: fewer sets, same moves');
  if (i >= 4 && i < 7) {
    const heavy = (d: PlanSession) => mainSets(d, 3, 4, '8', 'Heavier than weeks 1 to 3');
    return week('Build', [heavy(ab[0]), null, heavy(ab[1]), null, heavy(ab[2]), null, null], 'Heavier dumbbells, 4 sets of 8 on the first three moves');
  }
  if (i === 7) {
    const test = (d: PlanSession) => mainSets(d, 3, 3, '6', 'Heaviest you can do for 6 clean reps');
    return week('Test', [test(ab[0]), null, test(ab[1]), null, test(ab[2]), null, null], 'Test week: your heaviest clean sets of 6');
  }
  return week('Base', [ab[0], null, ab[1], null, ab[2], null, null], 'When all sets reach 12 reps, go up a dumbbell size');
}

// ── Upper / Lower Strength ───────────────────────────────────────────────────
const ulUpperA = liftDay('Upper A', [
  L('barbell_bench_press', 4, '6', 180),
  L('barbell_bent_over_row', 4, '6', 150),
  L('standing_overhead_press', 3, '8', 120),
  L('pull_up', 3, '6-8', 120, 'Use assistance if needed'),
  L('face_pull', 3, '15', 60),
]);
const ulLowerA = liftDay('Lower A', [
  L('barbell_back_squat', 4, '6', 180),
  L('romanian_deadlift', 3, '8', 150),
  L('walking_lunge', 3, '10 each leg', 90),
  L('standing_calf_raise', 3, '12', 60),
  L('hanging_leg_raise', 3, '10', 60),
]);
const ulUpperB = liftDay('Upper B', [
  L('standing_overhead_press', 4, '6', 150),
  L('incline_dumbbell_bench', 3, '8', 120),
  L('lat_pulldown', 3, '10', 90),
  L('dumbbell_row', 3, '10', 90),
  L('barbell_curl', 3, '12', 60),
  L('cable_tricep_pushdown', 3, '12', 60),
]);
const ulLowerB = liftDay('Lower B', [
  L('conventional_deadlift', 4, '5', 210),
  L('front_squat', 3, '6', 150),
  L('leg_curl', 3, '10', 75),
  L('hip_thrust', 3, '10', 90),
  L('plank', 3, '45 sec', 60),
]);
function upperLowerWeek(i: number): PlanWeek {
  const days = [ulUpperA, ulLowerA, ulUpperB, ulLowerB];
  const lay = (d: PlanSession[]) => [d[0], d[1], null, d[2], d[3], null, null];
  if (i === 3 || i === 7) return week('Deload', lay(days.map((d) => deload(d))), 'Deload: fewer sets and lighter weights');
  if (i === 11) {
    const test = (d: PlanSession) => mainSets(d, 1, 4, '1-3', 'Work up to a heavy single or triple');
    return week('Test', lay(days.map(test)), 'Test week: a heavy single or triple on the first lift of each day');
  }
  if (i < 3) return week('Base', lay(days.map((d) => mainSets(d, 2, 4, '6', undefined, { percent: 75 }))), 'Base block: 4 × 6 on the main lifts at about 75%');
  if (i < 7) return week('Build', lay(days.map((d) => mainSets(d, 2, 5, '4', undefined, { percent: 82.5 }))), 'Build block: 5 × 4 on the main lifts at about 80 to 85%');
  return week('Peak', lay(days.map((d) => mainSets(d, 2, 5, '3', undefined, { percent: 87.5 }))), 'Peak block: 5 × 3 on the main lifts at about 87 to 90%');
}

// ── Wave Strength (one main lift a day, 3-week waves) ────────────────────────
const waveSquat = liftDay('Squat day', [
  L('barbell_back_squat', 3, '5', 180),
  L('romanian_deadlift', 3, '10', 120),
  L('bulgarian_split_squat', 3, '10', 90),
  L('hanging_leg_raise', 3, '12', 60),
]);
const waveBench = liftDay('Bench day', [
  L('barbell_bench_press', 3, '5', 180),
  L('dumbbell_row', 4, '10', 90),
  L('dip', 3, '10', 90),
  L('face_pull', 3, '15', 60),
]);
const waveDead = liftDay('Deadlift day', [
  L('conventional_deadlift', 3, '5', 210),
  L('front_squat', 3, '8', 150),
  L('leg_curl', 3, '12', 75),
  L('plank', 3, '45 sec', 60),
]);
const wavePress = liftDay('Press day', [
  L('standing_overhead_press', 3, '5', 150),
  L('pull_up', 4, '6-8', 120),
  L('incline_dumbbell_bench', 3, '10', 90),
  L('barbell_curl', 3, '12', 60),
]);
function waveWeek(i: number): PlanWeek {
  const days = [waveSquat, waveBench, waveDead, wavePress];
  const lay = (d: PlanSession[]) => [d[0], d[1], null, d[2], d[3], null, null];
  const step = i % 4;
  if (step === 3) return week('Deload', lay(days.map((d) => mainSets(deload(d), 1, 3, '5', 'About 60% of your max', { percent: 60 }))), 'Deload week. Next wave starts 5 to 10 lb heavier');
  const scheme: [string, string, number | number[]] = step === 0 ? ['5', 'Wave week 1: 3 × 5 at about 75%, last set as many good reps as you can', 75]
    : step === 1 ? ['3', 'Wave week 2: 3 × 3 at about 85%, last set as many good reps as you can', 85]
      : ['5, 3, 1+', 'Wave week 3: sets of 5, 3 and 1+ at 75, 85 and 95%', [75, 85, 95]];
  return week(i < 4 ? 'Base' : i < 8 ? 'Build' : 'Peak', lay(days.map((d) => mainSets(d, 1, 3, scheme[0], 'Last set: as many good reps as you can', { percent: scheme[2] }))), scheme[1]);
}

// ── Powerbuilding 5-Day ──────────────────────────────────────────────────────
const pbSquat = liftDay('Heavy squat', [
  L('barbell_back_squat', 5, '5', 210),
  L('leg_press', 3, '10', 120),
  L('leg_curl', 3, '12', 75),
  L('standing_calf_raise', 4, '12', 60),
]);
const pbBench = liftDay('Heavy bench', [
  L('barbell_bench_press', 5, '5', 210),
  L('incline_dumbbell_bench', 3, '10', 120),
  L('dumbbell_lateral_raise', 4, '15', 60),
  L('cable_tricep_pushdown', 3, '12', 60),
]);
const pbDead = liftDay('Heavy deadlift', [
  L('conventional_deadlift', 5, '3', 240),
  L('barbell_bent_over_row', 4, '8', 120),
  L('lat_pulldown', 3, '10', 90),
  L('hammer_curl', 3, '12', 60),
]);
const pbUpper = liftDay('Upper volume', [
  L('standing_overhead_press', 4, '8', 150),
  L('pull_up', 4, '8', 120),
  L('dumbbell_bench_press', 3, '12', 90),
  L('cable_seated_row', 3, '12', 90),
  L('face_pull', 3, '15', 60),
  L('barbell_curl', 3, '10', 60),
]);
const pbLower = liftDay('Lower volume', [
  L('front_squat', 4, '8', 150),
  L('romanian_deadlift', 4, '8', 150),
  L('walking_lunge', 3, '12 each leg', 90),
  L('hip_thrust', 3, '10', 90),
  L('hanging_leg_raise', 3, '12', 60),
]);
function powerbuildingWeek(i: number): PlanWeek {
  const days = [pbSquat, pbBench, pbDead, pbUpper, pbLower];
  const lay = (d: PlanSession[]) => [d[0], d[1], d[2], null, d[3], d[4], null];
  if (i === 4) return week('Deload', lay(days.map((d) => deload(d))), 'Deload before the peak block');
  if (i === 9) {
    const t = (d: PlanSession) => mainSets(d, 1, 4, '1-2', 'Work up to a heavy single or double');
    return week('Test', [t(pbSquat), t(pbBench), t(pbDead), null, null, null, null], 'Test week: heavy singles on squat, bench and deadlift');
  }
  if (i < 4) return week('Build', lay(days), 'Build block: heavy fives plus muscle work. Add weight weekly');
  const heavy = [pbSquat, pbBench, pbDead].map((d) => mainSets(d, 1, 5, '3', 'About 85 to 90%', { percent: 87.5 }));
  return week('Peak', lay([...heavy, pbUpper, pbLower]), 'Peak block: heavy triples on the big three');
}

// ── Bodyweight Strength Foundations ─────────────────────────────────────────
const bwA = liftDay('Workout A', [
  L('bodyweight_squat', 3, '15', 60),
  L('push_up', 3, '8', 60, 'Hands on a bench if you need to'),
  L('inverted_row', 3, '8', 60, 'Under a sturdy table or a low bar'),
  L('glute_bridge', 3, '15', 45),
  L('plank', 3, '30 sec', 45),
]);
const bwB = liftDay('Workout B', [
  L('bodyweight_split_squat', 3, '10 each leg', 60),
  L('pike_push_up', 3, '8', 60),
  L('superman_hold', 3, '20 sec', 45),
  L('single_leg_glute_bridge', 3, '10 each leg', 45),
  L('side_plank', 3, '20 sec each side', 45),
]);
function bodyweightWeek(i: number): PlanWeek {
  const ab = i % 2 === 0 ? [bwA, bwB, bwA] : [bwB, bwA, bwB];
  if (i === 3) return week('Deload', [deload(ab[0]), null, deload(ab[1]), null, deload(ab[2]), null, null], 'Easy week');
  if (i >= 4) {
    const harder = (d: PlanSession) => addSets(d, [2, 4, 5, 5][i - 4]);
    return week(i === 7 ? 'Test' : 'Build', [harder(ab[0]), null, harder(ab[1]), null, harder(ab[2]), null, null],
      i === 7 ? 'Test week: max clean reps on the last set of each move' : i === 4 ? 'A fourth set on the first two moves. Slow the lowering to 3 seconds' : i === 5 ? 'A fourth set on the next two moves too' : 'Four sets of everything, still slow on the way down');
  }
  return week('Base', [ab[0], null, ab[1], null, ab[2], null, null], 'Add 1 to 2 reps a week on each move');
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export const STRENGTH_PLANS: CuratedPlan[] = [
  {
    id: 'strength-beginner-barbell', category: 'strength', name: 'Beginner Barbell Strength', level: 'beginner',
    weeks: 12, daysPerWeek: 3, equipment: 'gym', sessionMinutes: 40, free: true,
    goal: 'Get strong on the big barbell lifts',
    summary: 'Two 40-minute full-body workouts, A and B, three days a week. You add a little weight every session while the reps stay clean, with an easy week in the middle and a test week at the end.',
    whoFor: ['New to barbells, or back after a long break', 'Want steady strength gains with little guesswork', 'Have a gym with a squat rack'],
    schedule: range(12).map(beginnerBarbellWeek),
  },
  {
    id: 'strength-home-dumbbell', category: 'strength', name: 'Dumbbell Strength at Home', level: 'beginner',
    weeks: 8, daysPerWeek: 3, equipment: 'dumbbells', sessionMinutes: 45, free: true,
    goal: 'Build full-body strength with a pair of dumbbells',
    summary: 'Three 45-minute workouts a week with dumbbells and your body weight. Reps build first, then the weights get heavier, with a test week to finish.',
    whoFor: ['Train at home', 'Have adjustable dumbbells or a few pairs', 'Want strength without a gym'],
    schedule: range(8).map(dumbbellWeek),
  },
  {
    id: 'strength-upper-lower', category: 'strength', name: 'Upper / Lower Strength', level: 'intermediate',
    weeks: 12, daysPerWeek: 4, equipment: 'gym', sessionMinutes: 60, free: false,
    goal: 'Raise your squat, bench, deadlift and press',
    summary: 'Four days a week, two upper and two lower. Three 3-week blocks get heavier (4 × 6, then 5 × 4, then 5 × 3), each followed by a deload, and you test your lifts in week 12.',
    whoFor: ['Lifted consistently for 6 months or more', 'Beginner gains have slowed', 'Can train 4 days a week'],
    schedule: range(12).map(upperLowerWeek),
  },
  {
    id: 'strength-wave', category: 'strength', name: 'Wave Strength', level: 'intermediate',
    weeks: 12, daysPerWeek: 4, equipment: 'gym', sessionMinutes: 45, free: false,
    goal: 'Slow, steady strength gains that keep coming',
    summary: 'One main lift a day: squat, bench, deadlift, press. Each 4-week wave goes fives, threes, then 5-3-1, then a deload, and the next wave starts a little heavier.',
    whoFor: ['Intermediate lifters', 'Like a simple plan that runs for months', 'Want a set day for each big lift'],
    schedule: range(12).map(waveWeek),
  },
  {
    id: 'strength-powerbuilding', category: 'strength', name: 'Powerbuilding 5-Day', level: 'advanced',
    weeks: 10, daysPerWeek: 5, equipment: 'gym', sessionMinutes: 55, free: false,
    goal: 'Get stronger and bigger at the same time',
    summary: 'Three heavy days for squat, bench and deadlift plus two higher-rep days for muscle. Four build weeks, a deload, four peak weeks, then heavy singles in week 10.',
    whoFor: ['Experienced lifters', 'Want both strength and size', 'Can train 5 days a week'],
    schedule: range(10).map(powerbuildingWeek),
  },
  {
    id: 'strength-bodyweight', category: 'strength', name: 'Bodyweight Strength Foundations', level: 'beginner',
    weeks: 8, daysPerWeek: 3, equipment: 'none', sessionMinutes: 35, free: false,
    goal: 'Build real strength with no equipment',
    summary: 'Three 35-minute sessions a week using only your body weight. Reps build for three weeks, then slower lowering and a fourth set, added a move or two at a time, make it harder.',
    whoFor: ['No equipment, or traveling', 'Starting from scratch', 'Want a base before lifting weights'],
    schedule: range(8).map(bodyweightWeek),
  },
];
