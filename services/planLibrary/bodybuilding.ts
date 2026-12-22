// Bodybuilding plans: 8 to 15 reps, sets climb through each block, a deload
// every fourth or fifth week.
import { L, deload, liftDay, shiftSets, week } from './build';
import type { CuratedPlan, PlanSession, PlanWeek, WeekPhase } from './types';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * Sets climb inside a block: base sets, +1, +1 (and so on), then a deload.
 * `blocks` lists how many hard weeks each block has; a deload follows each,
 * except the last block when `endOnHard` is set.
 */
function hypertrophyWeeks(
  layout: (days: PlanSession[]) => (PlanSession | null)[],
  days: PlanSession[],
  blocks: number[],
  endOnHard = true,
): PlanWeek[] {
  const out: PlanWeek[] = [];
  blocks.forEach((hard, b) => {
    for (let w = 0; w < hard; w++) {
      const delta = w === 0 ? 0 : w < 3 ? 1 : 2;
      const phase: WeekPhase = b === 0 ? 'Base' : b === blocks.length - 1 ? 'Peak' : 'Build';
      out.push(week(phase, layout(days.map((d) => shiftSets(d, delta))),
        delta === 0 ? 'Start of a block: pick weights that leave 2 to 3 reps in the tank'
          : delta === 1 ? 'One more set on every exercise. Push closer to failure on the last set'
            : 'Hardest week of the block: last set of each exercise close to failure'));
    }
    const last = b === blocks.length - 1;
    if (!last || !endOnHard) out.push(week('Deload', layout(days.map((d) => deload(d))), 'Deload: fewer sets, lighter weights. Growth happens here'));
  });
  return out;
}

// ── Full Body Hypertrophy ────────────────────────────────────────────────────
const fbA = liftDay('Full body A', 55, [
  L('barbell_back_squat', 3, '8-10', 150),
  L('dumbbell_bench_press', 3, '10-12', 90),
  L('cable_seated_row', 3, '10-12', 90),
  L('dumbbell_lateral_raise', 3, '12-15', 60),
  L('leg_curl', 3, '10-12', 60),
  L('cable_tricep_pushdown', 2, '12-15', 60),
]);
const fbB = liftDay('Full body B', 55, [
  L('romanian_deadlift', 3, '8-10', 150),
  L('incline_dumbbell_bench', 3, '10-12', 90),
  L('lat_pulldown', 3, '10-12', 90),
  L('leg_press', 3, '12-15', 90),
  L('face_pull', 3, '15', 60),
  L('dumbbell_curl', 2, '12-15', 60),
]);
const fbC = liftDay('Full body C', 55, [
  L('goblet_squat', 3, '12', 90),
  L('seated_dumbbell_shoulder_press', 3, '10-12', 90),
  L('dumbbell_row', 3, '10-12', 75),
  L('hip_thrust', 3, '10-12', 90),
  L('cable_chest_fly', 3, '12-15', 60),
  L('hanging_leg_raise', 3, '12', 60),
]);

// ── Upper / Lower Hypertrophy ────────────────────────────────────────────────
const hulUpper1 = liftDay('Upper 1', 60, [
  L('barbell_bench_press', 3, '8-10', 120),
  L('barbell_bent_over_row', 3, '8-10', 120),
  L('incline_dumbbell_bench', 3, '10-12', 90),
  L('lat_pulldown', 3, '10-12', 90),
  L('dumbbell_lateral_raise', 3, '15', 60),
  L('ez_bar_curl', 3, '10-12', 60),
  L('skull_crusher', 3, '10-12', 60),
]);
const hulLower1 = liftDay('Lower 1', 60, [
  L('barbell_back_squat', 3, '8-10', 150),
  L('romanian_deadlift', 3, '8-10', 120),
  L('leg_extension', 3, '12-15', 60),
  L('leg_curl', 3, '12-15', 60),
  L('standing_calf_raise', 4, '12-15', 45),
]);
const hulUpper2 = liftDay('Upper 2', 60, [
  L('seated_dumbbell_shoulder_press', 3, '10-12', 90),
  L('pull_up', 3, '8-10', 90, 'Use assistance if needed'),
  L('machine_chest_press', 3, '10-12', 90),
  L('cable_seated_row', 3, '10-12', 90),
  L('rear_delt_fly', 3, '15', 60),
  L('hammer_curl', 3, '12', 60),
  L('overhead_tricep_extension', 3, '12', 60),
]);
const hulLower2 = liftDay('Lower 2', 60, [
  L('leg_press', 4, '10-12', 120),
  L('hip_thrust', 3, '10-12', 90),
  L('bulgarian_split_squat', 3, '10 each leg', 90),
  L('standing_leg_curl', 3, '12', 60),
  L('seated_calf_raise', 4, '15', 45),
  L('ab_wheel_rollout', 3, '10', 60),
]);

// ── Push / Pull / Legs ───────────────────────────────────────────────────────
const push1 = liftDay('Push', 65, [
  L('barbell_bench_press', 4, '6-8', 150),
  L('seated_dumbbell_shoulder_press', 3, '8-10', 90),
  L('incline_dumbbell_bench', 3, '10-12', 90),
  L('cable_lateral_raise', 4, '12-15', 45),
  L('cable_tricep_pushdown', 3, '10-12', 60),
  L('overhead_tricep_extension', 3, '12', 60),
]);
const pull1 = liftDay('Pull', 65, [
  L('conventional_deadlift', 3, '5', 180),
  L('pull_up', 4, '6-10', 120),
  L('cable_seated_row', 3, '10-12', 90),
  L('face_pull', 3, '15', 60),
  L('barbell_curl', 3, '8-10', 60),
  L('hammer_curl', 3, '12', 60),
]);
const legs1 = liftDay('Legs', 65, [
  L('barbell_back_squat', 4, '6-8', 180),
  L('romanian_deadlift', 3, '8-10', 120),
  L('leg_press', 3, '12-15', 90),
  L('leg_curl', 3, '12', 60),
  L('standing_calf_raise', 4, '12-15', 45),
]);
const push2 = liftDay('Push (volume)', 60, [
  L('standing_overhead_press', 4, '8', 120),
  L('dumbbell_bench_press', 3, '10-12', 90),
  L('cable_chest_fly', 3, '12-15', 60),
  L('dumbbell_lateral_raise', 4, '15', 45),
  L('dip', 3, '10-12', 75),
]);
const pull2 = liftDay('Pull (volume)', 60, [
  L('barbell_bent_over_row', 4, '8-10', 120),
  L('lat_pulldown', 3, '10-12', 90),
  L('dumbbell_row', 3, '12', 75),
  L('rear_delt_fly', 3, '15', 45),
  L('preacher_curl', 3, '12', 60),
]);
const legs2 = liftDay('Legs (volume)', 60, [
  L('front_squat', 3, '8-10', 150),
  L('hip_thrust', 3, '10-12', 90),
  L('walking_lunge', 3, '12 each leg', 90),
  L('leg_extension', 3, '15', 60),
  L('seated_calf_raise', 4, '15', 45),
  L('hanging_leg_raise', 3, '12', 60),
]);

// ── Dumbbell Hypertrophy at Home ─────────────────────────────────────────────
const dhUpper1 = liftDay('Upper A', 45, [
  L('dumbbell_bench_press', 4, '10-12', 90),
  L('dumbbell_row', 4, '10-12', 75),
  L('seated_dumbbell_shoulder_press', 3, '10-12', 75),
  L('dumbbell_chest_fly', 3, '12-15', 60),
  L('dumbbell_curl', 3, '12', 45),
  L('overhead_tricep_extension', 3, '12', 45),
]);
const dhLower1 = liftDay('Lower A', 45, [
  L('goblet_squat', 4, '12', 90),
  L('dumbbell_rdl', 4, '10-12', 90),
  L('reverse_lunge', 3, '10 each leg', 60),
  L('single_leg_calf_raise', 3, '15 each leg', 45),
  L('dead_bug', 3, '10', 45),
]);
const dhUpper2 = liftDay('Upper B', 45, [
  L('incline_dumbbell_bench', 4, '10-12', 90),
  L('rear_delt_fly', 3, '15', 45),
  L('dumbbell_lateral_raise', 4, '15', 45),
  L('push_up', 3, 'AMRAP', 60),
  L('hammer_curl', 3, '12', 45),
  L('tricep_kickback', 3, '12', 45),
]);
const dhLower2 = liftDay('Lower B', 45, [
  L('bulgarian_split_squat', 4, '10 each leg', 90),
  L('single_leg_rdl', 3, '10 each leg', 75),
  L('dumbbell_squat', 3, '15', 75),
  L('glute_bridge', 3, '15', 45),
  L('russian_twist', 3, '20', 45),
]);

// ── Classic 5-Day Split ──────────────────────────────────────────────────────
const csChest = liftDay('Chest', 55, [
  L('barbell_bench_press', 4, '8-10', 120),
  L('incline_dumbbell_bench', 3, '10-12', 90),
  L('pec_deck_fly', 3, '12-15', 60),
  L('dip', 3, '10-12', 75),
  L('plank', 3, '45 sec', 45),
]);
const csBack = liftDay('Back', 55, [
  L('pull_up', 4, '6-10', 120),
  L('barbell_bent_over_row', 4, '8-10', 120),
  L('cable_seated_row', 3, '10-12', 90),
  L('straight_arm_pulldown', 3, '12-15', 60),
  L('barbell_shrug', 3, '12', 60),
]);
const csLegs = liftDay('Legs', 60, [
  L('barbell_back_squat', 4, '8-10', 180),
  L('leg_press', 3, '12', 120),
  L('romanian_deadlift', 3, '10', 120),
  L('leg_extension', 3, '15', 60),
  L('leg_curl', 3, '12', 60),
  L('standing_calf_raise', 4, '15', 45),
]);
const csShoulders = liftDay('Shoulders', 50, [
  L('standing_overhead_press', 4, '8', 120),
  L('arnold_press', 3, '10-12', 90),
  L('dumbbell_lateral_raise', 4, '15', 45),
  L('reverse_pec_deck', 3, '15', 45),
  L('face_pull', 3, '15', 45),
]);
const csArms = liftDay('Arms', 45, [
  L('close_grip_bench_press', 3, '8-10', 90),
  L('barbell_curl', 3, '8-10', 75),
  L('skull_crusher', 3, '10-12', 60),
  L('preacher_curl', 3, '12', 60),
  L('cable_tricep_pushdown', 3, '15', 45),
  L('hammer_curl', 3, '12', 45),
]);

export const BODYBUILDING_PLANS: CuratedPlan[] = [
  {
    id: 'bb-full-body', category: 'bodybuilding', name: 'Full Body Hypertrophy', level: 'beginner',
    weeks: 8, daysPerWeek: 3, equipment: 'gym', sessionMinutes: 55,
    goal: 'Build muscle all over, three days a week',
    summary: 'Three different full-body workouts a week, so every muscle is trained three times. Sets climb for three weeks, then a deload, then a second, harder block.',
    whoFor: ['New to building muscle', 'Only have 3 days a week', 'Want a balanced look, not one body part'],
    schedule: hypertrophyWeeks((d) => [d[0], null, d[1], null, d[2], null, null], [fbA, fbB, fbC], [3, 4]),
  },
  {
    id: 'bb-upper-lower', category: 'bodybuilding', name: 'Upper / Lower Hypertrophy', level: 'intermediate',
    weeks: 10, daysPerWeek: 4, equipment: 'gym', sessionMinutes: 60,
    goal: 'More muscle with each body part hit twice a week',
    summary: 'Two upper and two lower days a week. Two 4-week blocks where sets climb each week, each ending with a deload.',
    whoFor: ['A year or so of lifting', 'Want to train each muscle twice a week', 'Can train 4 days'],
    schedule: hypertrophyWeeks((d) => [d[0], d[1], null, d[2], d[3], null, null], [hulUpper1, hulLower1, hulUpper2, hulLower2], [4, 4], false),
  },
  {
    id: 'bb-ppl', category: 'bodybuilding', name: 'Push / Pull / Legs', level: 'advanced',
    weeks: 12, daysPerWeek: 6, equipment: 'gym', sessionMinutes: 65,
    goal: 'High volume for maximum muscle',
    summary: 'Push, pull and legs twice a week: a heavier version early in the week and a volume version later. Three blocks of climbing sets with deloads between.',
    whoFor: ['Experienced lifters', 'Can recover from 6 days a week', 'Size is the main goal'],
    schedule: hypertrophyWeeks((d) => [d[0], d[1], d[2], null, d[3], d[4], d[5]], [push1, pull1, legs1, push2, pull2, legs2], [3, 3, 4]),
  },
  {
    id: 'bb-dumbbell-home', category: 'bodybuilding', name: 'Dumbbell Hypertrophy at Home', level: 'beginner',
    weeks: 8, daysPerWeek: 4, equipment: 'dumbbells', sessionMinutes: 45,
    goal: 'Build muscle at home with dumbbells',
    summary: 'Four 45-minute upper and lower workouts using dumbbells and a bench. Higher reps make up for lighter weights.',
    whoFor: ['Train at home', 'Have dumbbells and a bench', 'Want to build muscle without a gym'],
    schedule: hypertrophyWeeks((d) => [d[0], d[1], null, d[2], d[3], null, null], [dhUpper1, dhLower1, dhUpper2, dhLower2], [3, 4]),
  },
  {
    id: 'bb-classic-split', category: 'bodybuilding', name: 'Classic 5-Day Split', level: 'intermediate',
    weeks: 8, daysPerWeek: 5, equipment: 'gym', sessionMinutes: 55,
    goal: 'One big session for each body part',
    summary: 'Chest, back, legs, shoulders and arms each get their own day. Sets climb for three weeks, then a deload, then a four-week block.',
    whoFor: ['Like focusing on one body part a day', 'Can train 5 days', 'Some lifting experience'],
    schedule: hypertrophyWeeks((d) => [d[0], d[1], d[2], null, d[3], d[4], null], [csChest, csBack, csLegs, csShoulders, csArms], [3, 4]),
  },
];
