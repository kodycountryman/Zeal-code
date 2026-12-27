// What a training goal does to a workout (Phase 49). Run: node scripts/audit/goal-tests.js
const RealDate = Date;
const FIXED = new RealDate(2026, 10, 30, 12).getTime();
global.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
  static now() { return FIXED; }
};
let seedValue = 1;
Math.random = () => {
  seedValue = (seedValue + 0x6d2b79f5) | 0;
  let t = Math.imul(seedValue ^ (seedValue >>> 15), 1 | seedValue);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const { parseRest } = req('services/restRules.ts');
const { TRAINING_GOAL_KEYS } = req('constants/fitnessGoals.ts');
const G = req('services/goalRules.ts');
const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();
const byId = new Map(db.map((e) => [e.id, e]));

let failures = 0;
const check = (ok, label) => { if (!ok) failures += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); };
const build = (goal, s, extra = {}, plan = null) => {
  seedValue = s * 7919;
  return eng.generateWorkout({
    style: 'Strength', split: 'Push Day', targetDuration: 60, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate',
    sex: 'female', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false,
    addCardio: false, specificMuscles: [], seedOffset: s, bodyweightLbs: 140, goal, ...extra,
  }, plan);
};
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const DAYS = [['Strength', 'Push Day'], ['Strength', 'Full Body'], ['Strength', 'Lower'], ['Bodybuilding', 'Pull Day'], ['Bodybuilding', 'Full Body'], ['Hybrid', 'Upper']];
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const refOf = (e) => (e.exerciseRef?.id && byId.get(e.exerciseRef.id)) || db.find((x) => x.name === e.name);
const repBased = (e) => (refOf(e)?.tracking_metric?.primary ?? 'reps') === 'reps';
const conditioning = (e) => ['cardio', 'plyometric', 'carry'].includes(refOf(e)?.movement_pattern);
const lifts = (w) => w.workout.filter((e) => repBased(e) && !conditioning(e));
const reps = (e) => parseInt(String(e.reps), 10);

// ── Goals differ ────────────────────────────────────────
const stats = {};
for (const goal of [undefined, ...TRAINING_GOAL_KEYS]) {
  const all = DAYS.flatMap(([style, split]) => SEEDS.map((s) => build(goal, s, { style, split })));
  const l = all.flatMap(lifts);
  stats[goal ?? 'none'] = {
    reps: mean(l.map(reps)), rest: mean(l.map((e) => parseRest(e.rest) || 0)), sets: mean(all.map((w) => w.workout.reduce((n, e) => n + e.sets, 0))),
    pairs: mean(all.map((w) => new Set(w.workout.filter((e) => e.groupType === 'superset').map((e) => e.groupId)).size)),
    finish: mean(all.map((w) => w.cardio.filter((c) => c.goalFinish).reduce((n, c) => n + parseInt(c.duration, 10), 0))),
    stretch: mean(all.map((w) => w.cooldown.length)), time: mean(all.map((w) => w.estimatedDuration / 60)), all,
  };
}
console.log('\ngoal                 reps  rest  sets  pairs finish stretch time');
for (const [g, x] of Object.entries(stats)) console.log(g.padEnd(20), x.reps.toFixed(1).padStart(4), x.rest.toFixed(0).padStart(5), x.sets.toFixed(1).padStart(5), x.pairs.toFixed(1).padStart(5), x.finish.toFixed(0).padStart(6), x.stretch.toFixed(1).padStart(6), x.time.toFixed(2).padStart(6));
console.log('');
const S = stats;
check(S['Get Stronger'].reps < S['Build Muscle'].reps && S['Build Muscle'].reps < S['Tone Up'].reps, 'reps go up from Get Stronger to Build Muscle to Tone Up');
check(S['Get Stronger'].rest > S['Build Muscle'].rest && S['Build Muscle'].rest > S['Tone Up'].rest && S['Tone Up'].rest > S['Better Conditioning'].rest, 'rests go down from Get Stronger to Better Conditioning');
check(S['Lose Weight'].pairs > S['Tone Up'].pairs + 0.5, 'Lose Weight pairs more small lifts than Tone Up');
check(S['Lose Weight'].all.every((w) => {
  const ids = {}; w.workout.forEach((e, i) => { if (e.groupType === 'superset') (ids[e.groupId] = ids[e.groupId] || []).push(i); });
  return Object.values(ids).every((at) => at.length === 2 && at[1] === at[0] + 1 && at.every((i) => w.workout[i].role !== 'primary') && w.workout[at[0]].sets === w.workout[at[1]].sets);
}), 'pairs are two lifts side by side with the same sets, and never a main lift');
check(['Lose Weight', 'Better Conditioning'].every((g) => S[g].all.every((w) => w.workout.every((e) => {
  const ref = refOf(e);
  return e.groupType !== 'superset' || !(ref?.is_compound && ref?.spinal_load === 'heavy');
}))), 'a heavy lift such as a deadlift is never supersetted');
check(S['Improve Flexibility'].stretch > S.none.stretch + 1, 'Improve Flexibility stretches longer');
check(['Get Stronger', 'Build Muscle', 'Improve Flexibility', 'Sport Performance'].every((g) => S[g].finish === 0), 'only the goals that say so get a cardio finish');
check(S['Tone Up'].finish === 5 && S['Lose Weight'].finish === 10 && S['Better Conditioning'].finish === 10, 'an hour ends on 5, 10 and 10 minutes of cardio');
check(S['Sport Performance'].all.filter((w) => conditioning(w.workout[0])).length > S['Sport Performance'].all.length * 0.9, 'Sport Performance opens with a jump or throw');

// ── The time still fits ─────────────────────────────────
const off = [];
for (const goal of TRAINING_GOAL_KEYS) for (const [style, split] of DAYS) for (const minutes of [30, 45, 60, 75]) {
  const ratio = mean([1, 2, 3, 4].map((s) => build(goal, s, { style, split, targetDuration: minutes }).estimatedDuration / minutes));
  if (ratio < 0.9 || ratio > 1.1) off.push(`${goal}|${style}|${split}|${minutes} ${ratio.toFixed(2)}`);
}
check(off.length === 0, `finish included, sessions land within 10% of the time asked ${off.slice(0, 6).join(', ')}`);
const tooFew = TRAINING_GOAL_KEYS.flatMap((goal) => DAYS.flatMap(([style, split]) => [1, 2, 3].map((s) => build(goal, s, { style, split, targetDuration: 30 })))).filter((w) => w.workout.length < 3);
check(tooFew.length === 0, 'half an hour still has at least three lifts');
check(build('Lose Weight', 1, { targetDuration: 20 }).cardio.length === 0, 'a 20 minute session is all lifting');
check(build('Lose Weight', 1, { goalFinish: false }).cardio.length === 0, 'the finish can be turned off');
check(build('Lose Weight', 1, { addCardio: true }).cardio.every((c) => !c.goalFinish), 'the 20 minute add-on replaces the finish');

// ── What wins over the goal ─────────────────────────────
const outOfRange = []; const lowBeginner = [];
for (const goal of TRAINING_GOAL_KEYS) for (const [style, split] of DAYS) for (const s of SEEDS) {
  for (const e of lifts(build(goal, s, { style, split }))) {
    const ref = refOf(e);
    // Fewer pounds owned than suggested is made up for with reps, so only the low side and the goal's own top are checked.
    if (reps(e) < Math.min(ref.rep_range_floor, 15) || reps(e) > Math.max(ref.rep_range_ceiling, 15)) outOfRange.push(`${goal} ${e.name} ${e.reps} (${ref.rep_range_floor}-${ref.rep_range_ceiling})`);
  }
  for (const e of lifts(build(goal, s, { style, split, fitnessLevel: 'beginner' }))) if (reps(e) < Math.min(5, refOf(e).rep_range_ceiling)) lowBeginner.push(`${goal} ${e.name} ${e.reps}`);
}
check(outOfRange.length === 0, `every lift stays in its own safe rep range ${outOfRange.slice(0, 4).join(', ')}`);
check(lowBeginner.length === 0, `beginners never go under 5 reps ${lowBeginner.slice(0, 4).join(', ')}`);
// Improve Flexibility leaves reps to the style, so it is left out.
const hard = TRAINING_GOAL_KEYS.filter((g) => g !== 'Improve Flexibility').flatMap((g) => S[g].all.flatMap((w) => lifts(w).map((e) => ({ g, style: w.style, e })))).filter((x) => G.isHardBodyweight(refOf(x.e)));
const many = hard.filter((x) => reps(x.e) > 10);
check(hard.length > 20 && many.length === 0, `goals never ask for more than 10 pull-ups or dips (${hard.length} seen) ${many.slice(0, 5).map((x) => `${x.g} ${x.style} ${x.e.name} ${x.e.reps}`).join(', ')}`);
const jumpy = /jump|burpee|high knee|run\b|sprint/i;
const pregnant = TRAINING_GOAL_KEYS.flatMap((goal) => DAYS.flatMap(([style, split]) => SEEDS.map((s) => build(goal, s, { style, split, specialLifeCase: 'pregnant' }))));
check(pregnant.every((w) => w.cardio.every((c) => c.format === 'Steady' && !jumpy.test(c.name)) && !w.workout.some((e) => refOf(e)?.movement_pattern === 'plyometric')), 'pregnant: an easy, steady finish and no jumps');
const novice = SEEDS.map((s) => build('Sport Performance', s, { split: 'Lower', fitnessLevel: 'beginner' }));
check(novice.every((w) => refOf(w.workout[0])?.movement_pattern !== 'plyometric'), 'beginners are not asked to jump');
const NONE = Object.fromEntries(req('mocks/equipmentData.ts').ALL_EQUIPMENT_IDS.map((i) => [i, 0]));
const noGear = SEEDS.map((s) => build('Tone Up', s, { availableEquipment: NONE }));
check(noGear.every((w) => w.cardio.length === 1 && ['Outdoor Run', 'Brisk Walk'].includes(w.cardio[0].name)), 'no cardio machine: a steady finish is a run or a walk');

// ── Who it leaves alone ─────────────────────────────────
const same = (a, b) => JSON.stringify({ ...a, goal: undefined }) === JSON.stringify({ ...b, goal: undefined });
check(['HIIT', 'CrossFit', 'Hyrox', 'Mobility', 'Pilates', 'Low-Impact'].every((style) => SEEDS.every((s) => same(build('Lose Weight', s, { style, split: 'Auto' }), build(undefined, s, { style, split: 'Auto' })))), 'other styles are unchanged by a goal');
const day = { style: 'Strength', session_type: 'Upper', target_duration: 60, volume_modifier: 1, intensity_modifier: 1, phase: 'build', date: '2026-11-30', week_number: 1, day_of_week: 1, is_rest: false, is_deload_week: false };
check(SEEDS.every((s) => same(build('Lose Weight', s, {}, day), build(undefined, s, {}, day))), 'plan days follow the plan, not the goal');
check(SEEDS.every((s) => {
  const [f, m] = ['female', 'male'].map((sex) => build('Tone Up', s, { sex }).workout.map((e) => `${e.name}|${e.sets}|${e.reps}|${e.rest}`).join());
  return f === m;
}), 'the goal decides the workout, not sex: same lifts, sets, reps and rest');
// ── Focus areas ─────────────────────────────────────────
const F = req('services/focusAreas.ts');
const LEAD = { Glutes: ['glutes', 'abductors'], Shoulders: ['front_delt', 'side_delt', 'rear_delt'], Arms: ['biceps', 'triceps', 'forearms'], Chest: ['chest', 'upper_chest', 'lower_chest'], Back: ['lats', 'upper_back', 'rhomboids', 'traps'] };
const setsFor = (w, area) => w.workout.filter((e) => LEAD[area].includes(refOf(e)?.primary_muscles[0])).reduce((n, e) => n + e.sets, 0);
const muscles = (w) => new Set(w.workout.flatMap((e) => refOf(e)?.primary_muscles ?? []));
const long = [], skipped = [];
for (const [area, style, split] of [['Glutes', 'Strength', 'Lower'], ['Glutes', 'Strength', 'Full Body'], ['Shoulders', 'Strength', 'Push Day'], ['Arms', 'Bodybuilding', 'Pull Day'], ['Chest', 'Bodybuilding', 'Push Day'], ['Back', 'Strength', 'Upper']]) {
  const pairs = SEEDS.flatMap((s) => [undefined, 'Tone Up'].map((goal) => [build(goal, s, { style, split }), build(goal, s, { style, split, focusAreas: [area] })]));
  const before = mean(pairs.map(([a]) => setsFor(a, area))), after = mean(pairs.map(([, b]) => setsFor(b, area)));
  check(after >= before + 0.8, `${area} focus on a ${style} ${split} day: ${before.toFixed(1)} sets become ${after.toFixed(1)}`);
  for (const [a, b] of pairs) {
    if (setsFor(b, area) < setsFor(a, area)) skipped.push(`${area} ${split} lost sets`);
    for (const m of muscles(a)) if (!muscles(b).has(m)) skipped.push(`${area} ${split} lost ${m}`);
    if (b.estimatedDuration > 66) long.push(`${area} ${split} ${b.estimatedDuration} min`);
  }
}
check(skipped.length === 0, `a focus area never drops a muscle from the day ${skipped.slice(0, 5).join(', ')}`);
check(long.length === 0, `a focus area keeps to the chosen time ${long.slice(0, 5).join(', ')}`);
check(SEEDS.every((s) => same(build('Tone Up', s, { split: 'Lower', focusAreas: ['Chest'] }), build('Tone Up', s, { split: 'Lower' }))), 'a day that does not train the area is unchanged');
check(SEEDS.every((s) => same(build(undefined, s, { focusAreas: ['Glutes', 'Arms'] }, day), build(undefined, s, {}, day))), 'plan days ignore focus areas');
check(SEEDS.every((s) => same(build(undefined, s, { style: 'HIIT', split: 'Auto', focusAreas: ['Glutes'] }), build(undefined, s, { style: 'HIIT', split: 'Auto' }))), 'other styles ignore focus areas');
check(F.cleanFocus(['Glutes', 'Glutes', 'Nope', 'Arms', 'Chest']).join() === 'Glutes,Arms', 'at most two known areas');
check(G.goalNote({ goal: 'Tone Up', style: 'Strength' }) === 'Tone Up: 8 to 15 reps, short rests' && G.goalNote({ goal: 'Tone Up', style: 'HIIT' }) === null && G.goalNote({ goal: 'Old Goal', style: 'Strength' }) === null && G.goalNote({ goal: 'Tone Up', focus: ['Glutes'], style: 'Strength' }) === 'Tone Up: 8 to 15 reps, short rests, extra glutes', 'the workout says what the goal did, only when it did something');

console.log(failures === 0 ? '\nall goal checks passed' : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
