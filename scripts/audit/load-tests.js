// Suggested-weight tests and the sample-user table. Run: node scripts/audit/load-tests.js
const assert = require('assert');
const { require: req } = require('./harness.js');
const L = req('services/loadSuggestion.ts');

const NOW = new Date(2026, 10, 30, 12);
const day = (n) => { const d = new Date(NOW); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const set = (daysAgo, weight, reps) => ({ date: day(daysAgo), weight, reps });
const BENCH = { bodyweightLbs: 180, sex: 'male', multiplier: 0.65, fallbackLbs: 135 };
const base = { targetReps: 8, style: 'Bodybuilding', role: 'primary', step: 5, increment: 5, history: [], standards: BENCH, now: NOW };
const run = (o) => L.suggestLoad({ ...base, ...o });

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('new user: bodyweight-scaled start, rounded', () => {
  const r = run({});
  assert.strictEqual(r.basis, 'standards');
  assert.ok(r.weight >= 130 && r.weight <= 185, `bench start ${r.weight}`);
  assert.strictEqual(r.weight % 5, 0);
});
test('real-world check: 160 lb intermediate man, bench, lands near the 165 x 5-7 he actually lifts', () => {
  const inter = { bodyweightLbs: 160, multiplier: 0.65, fallbackLbs: 135 };
  const strength = run({ style: 'Strength', targetReps: 5, standards: inter }).weight;
  const bodybuilding = run({ style: 'Bodybuilding', targetReps: 8, standards: inter }).weight;
  assert.ok(strength >= 150 && strength <= 170, `strength 5 reps ${strength}`);
  assert.ok(bodybuilding >= 140 && bodybuilding <= 165, `bodybuilding 8 reps ${bodybuilding}`);
});
test('real-world check: advanced 160 lb man is clearly heavier than intermediate (friend did 225 x 10)', () => {
  const inter = run({ standards: { bodyweightLbs: 160, multiplier: 0.65, fallbackLbs: 135 } }).weight;
  const adv = run({ targetReps: 10, standards: { bodyweightLbs: 160, multiplier: 0.9, fallbackLbs: 185 } }).weight;
  assert.ok(adv >= 185 && adv <= 235, `advanced 10 reps ${adv}`);
  assert.ok(adv > inter);
});
test('new user: heavier person starts heavier, within the safe band', () => {
  const light = run({ standards: { ...BENCH, bodyweightLbs: 130 } }).weight;
  const heavy = run({ standards: { ...BENCH, bodyweightLbs: 240 } }).weight;
  assert.ok(heavy > light);
  assert.ok(heavy <= 135 * 1.5 * 1.6 && light >= 135 * 1.5 * 0.6 * 0.6);
});
test('new user: fewer target reps means a heavier weight', () => {
  assert.ok(run({ targetReps: 5 }).weight > run({ targetReps: 12 }).weight);
});
test('Strength starts a bit lighter than Bodybuilding on a main lift (more reps in reserve)', () => {
  assert.ok(run({ style: 'Strength' }).weight <= run({ style: 'Bodybuilding' }).weight);
});
test('bodyweight exercise (no table weight) stays at 0', () => {
  const r = run({ standards: { bodyweightLbs: 180, multiplier: 0, fallbackLbs: 0 } });
  assert.strictEqual(r.weight, 0);
  assert.strictEqual(r.basis, 'none');
});
test('returning user: uses recent history, and lands within 0-2 reps of failure', () => {
  const r = run({ history: [set(3, 185, 8), set(3, 185, 7), set(10, 180, 8)] });
  assert.strictEqual(r.basis, 'history');
  const rir = L.estimatedRirAt(r.weight, 8, r.e1rm);
  assert.ok(rir >= -0.5 && rir <= 2.5, `rir ${rir}`);
});
test('hit the reps last time: never suggested below last weight', () => {
  const r = run({ history: [set(4, 200, 8)] });
  assert.ok(r.weight >= 200, `got ${r.weight}`);
});
test('missed the reps last time: weight comes down', () => {
  const r = run({ history: [set(4, 200, 4)] });
  assert.ok(r.weight < 200, `got ${r.weight}`);
});
test('jump is capped at two increments over last weight', () => {
  const r = run({ history: [set(4, 135, 12)] });
  assert.ok(r.weight <= 135 + 2 * 5, `got ${r.weight}`);
});
test('long layoff (10 weeks): discounted, labelled detrained', () => {
  const fresh = run({ history: [set(5, 200, 8)] }).e1rm;
  const old = run({ history: [set(70, 200, 8)] });
  assert.strictEqual(old.basis, 'detrained');
  assert.ok(old.e1rm < fresh);
});
test('very old history (a year): falls back to standards', () => {
  assert.strictEqual(run({ history: [set(400, 300, 5)] }).basis, 'standards');
});
test('high-rep sets do not inflate the estimate', () => {
  const light20 = run({ history: [set(3, 95, 20)], targetReps: 12 });
  const light12 = run({ history: [set(3, 95, 12)], targetReps: 12 });
  assert.strictEqual(light20.e1rm, light12.e1rm);
});
test('dumbbells round to 2.5, barbells to 5', () => {
  const db = run({ step: 2.5, increment: 2.5, history: [set(3, 42.5, 10)], targetReps: 10, style: 'Bodybuilding', role: 'accessory' });
  assert.strictEqual(db.weight % 2.5, 0);
});
test('barbell lifts never go below the empty bar', () => {
  const r = run({ standards: { bodyweightLbs: 110, multiplier: 0.25, fallbackLbs: 40 }, step: 5, minWeight: L.minLoadFor(['barbell'], 5) });
  assert.ok(r.weight >= 45, `got ${r.weight}`);
  assert.strictEqual(L.minLoadFor(['dumbbell'], 2.5), 2.5);
  assert.strictEqual(L.minLoadFor(['ez_curl_bar'], 5), 20);
});
test('heavier people lift more, but not in a straight line', () => {
  const at = (bw) => run({ standards: { bodyweightLbs: bw, sex: 'male', multiplier: 0.65, fallbackLbs: 135 } });
  const w160 = at(160).weight, w300 = at(300).weight;
  assert.ok(w300 > w160, 'a 300 lb man should start heavier than a 160 lb man');
  assert.ok(w300 < w160 * (300 / 160), `not proportional: ${w300} vs ${w160 * 300 / 160}`);
  assert.ok(w300 / 300 < w160 / 160, 'relative strength drops as bodyweight rises');
});
test('no answer for sex starts on the lighter table, never the 160 lb man', () => {
  const { getDifficultyKey } = req('services/engineConstants.ts');
  const { UNANSWERED_BODY } = req('constants/profileDefaults.ts');
  assert.strictEqual(getDifficultyKey('prefer_not', 'intermediate'), 'female_intermediate');
  assert.strictEqual(getDifficultyKey('male', 'beginner'), 'male_beginner');
  assert.strictEqual(UNANSWERED_BODY.sex, 'prefer_not');
  const { generateWorkout } = req('services/workoutEngine.ts');
  const build = (body) => {
    let seed = 7; const real = Math.random; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    try {
      return generateWorkout({ style: 'Strength', split: 'Full Body', targetDuration: 60, restSlider: 50, availableEquipment: { barbell: 1, dumbbells: 1, bench: 1, squat_rack: 1, cable_machine: 1 },
        fitnessLevel: 'beginner', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false, specificMuscles: [], ...body }).workout;
    } finally { Math.random = real; }
  };
  const pounds = (w) => w.reduce((n, e) => n + (parseFloat(String(e.suggestedWeight)) || 0), 0);
  const skipped = build({ sex: UNANSWERED_BODY.sex, bodyweightLbs: UNANSWERED_BODY.weight }), man = build({ sex: 'male', bodyweightLbs: 160 });
  assert.deepStrictEqual(skipped.map((e) => e.name), man.map((e) => e.name), 'same exercises');
  assert.ok(pounds(skipped) > 0 && pounds(skipped) < pounds(man) * 0.8, `skipped ${pounds(skipped)} lb, man ${pounds(man)} lb`);
});
test('the curve leaves the 160 lb anchor unchanged', () => {
  const r = run({ standards: { bodyweightLbs: 160, sex: 'male', multiplier: 0.65, fallbackLbs: 135 } });
  assert.strictEqual(r.weight, 150);
});
test('dumbbells round to real rack sizes (2.5 lb under 25, then 5 lb)', () => {
  assert.strictEqual(L.roundLoad(47.5, 2.5, true) % 5, 0);
  assert.strictEqual(L.roundLoad(22.4, 2.5, true), 22.5);
  assert.strictEqual(L.roundLoad(26.2, 2.5, true), 25);
  assert.strictEqual(L.roundLoad(47.5, 5, false), 50);
});
test('barbell compounds count as main lifts, accessories do not', () => {
  assert.strictEqual(L.roleFromExercise('moderateCompound', 'Barbell'), 'primary');
  assert.strictEqual(L.roleFromExercise('moderateCompound', 'Dumbbell'), 'secondary');
  assert.strictEqual(L.roleFromExercise('heavyCompound', 'Barbell'), 'primary');
  assert.strictEqual(L.roleFromExercise('isolation', 'Cable'), 'accessory');
});
test('each style and role has a sensible reps-in-reserve target', () => {
  assert.strictEqual(L.targetRir('Strength', 'primary'), 2);
  assert.strictEqual(L.targetRir('Bodybuilding', 'accessory'), 0);
  assert.ok(L.targetRir('HIIT', 'primary') >= L.targetRir('Strength', 'primary'));
});
test('ramp applies only to heavy main lifts with 4+ sets', () => {
  assert.strictEqual(L.setLoadFactor(0, 5, 'Strength', 'primary'), 0.9);
  assert.strictEqual(L.setLoadFactor(1, 5, 'Strength', 'primary'), 1);
  assert.strictEqual(L.setLoadFactor(0, 3, 'Strength', 'primary'), 1);
  assert.strictEqual(L.setLoadFactor(0, 5, 'Bodybuilding', 'primary'), 1);
});
test('feel check: light raises, heavy lowers, right keeps', () => {
  assert.ok(L.feelFactor('light') > 1);
  assert.ok(L.feelFactor('heavy') < 1);
  assert.strictEqual(L.feelFactor('right'), 1);
});

test('last workout leads: 60 x 8 last week with a 12 rep target stays well above a light start', () => {
  const r = run({ style: 'Bodybuilding', role: 'secondary', dumbbell: true, step: 2.5, increment: 2.5, targetReps: 12, history: [set(6, 60, 8)] });
  assert.strictEqual(r.basis, 'history');
  assert.ok(r.weight >= 45 && r.weight <= 60, `dumbbell incline ${r.weight}`);
});
test('only the last two sessions count: an old light session does not pull the weight down', () => {
  const a = run({ history: [set(4, 185, 8), set(11, 185, 8)] }).weight;
  const b = run({ history: [set(4, 185, 8), set(11, 185, 8), set(18, 135, 8), set(25, 135, 8)] }).weight;
  assert.strictEqual(a, b);
});
test('the best set of a session sets the 1RM, not its last set', () => {
  const r = run({ history: [set(3, 200, 5), set(3, 150, 10)] });
  assert.ok(r.e1rm >= 230, `e1rm ${r.e1rm}`);
});

const D = req('services/dumbbells.ts');
const db = (name) => ({ name, equipment: 'Dumbbell' });
test('a dumbbell in each hand reads "lb ea"', () => {
  for (const n of ['Dumbbell Bench Press', 'Lateral Raise', 'Bulgarian Split Squat', 'Hammer Curl']) assert.strictEqual(D.lbUnit(db(n)), 'lb ea', n);
  assert.strictEqual(D.lbUnit({ name: 'DB Shoulder Press' }), 'lb ea');
});
test('one dumbbell, a barbell or a machine reads "lb"', () => {
  for (const n of ['Goblet Squat', 'Single-Arm Dumbbell Row', 'Concentration Curl', 'Dumbbell Snatch']) assert.strictEqual(D.lbUnit(db(n)), 'lb', n);
  assert.strictEqual(D.lbUnit({ name: 'Barbell Back Squat', equipment: 'Barbell' }), 'lb');
  assert.strictEqual(D.lbUnit({ name: 'Leg Press', equipment: 'Machine' }), 'lb');
  assert.strictEqual(D.lbUnit(null), 'lb');
});

// Superset rest: once per round, when every movement has done it.
const S = req('services/workoutSession.ts');
const lift = (id, sets, extra) => ({ id, name: id, sets, reps: '10', rest: '60s', restSec: 60, movementType: 'compound', equipment: 'Barbell', groupId: 'g', groupType: 'superset', ...extra });
const logs = (done) => (ex) => Array.from({ length: ex.sets }, (_, i) => ({ setNumber: i + 1, weight: 100, reps: 10, done: (done[ex.id] ?? []).includes(i) }));
const [A, B] = [lift('A', 3), lift('B', 3)];
const restFor = (ex, i, done, all = [A, B]) => S.restAfterSet(ex, all, 1, i, logs(done));
test('superset: no rest after the first movement, rest after the second', () => {
  assert.strictEqual(restFor(A, 0, {}), 0);
  assert.strictEqual(restFor(B, 0, { A: [0] }), 60);
});
test('superset: the same rule when the second movement is logged first', () => {
  assert.strictEqual(restFor(B, 0, {}), 0);
  assert.strictEqual(restFor(A, 0, { B: [0] }), 60);
});
test('superset: the last set of the first movement does not rest', () => {
  assert.strictEqual(restFor(A, 2, { A: [0, 1], B: [0, 1] }), 0);
});
test('superset: a set with no partner set left rests', () => {
  const longA = lift('A', 4);
  assert.strictEqual(restFor(longA, 3, { A: [0, 1, 2], B: [0, 1, 2] }, [longA, B]), 60);
});
test('superset of three rests after the third; a straight set always rests', () => {
  const C = lift('C', 3);
  assert.deepStrictEqual([restFor(A, 0, {}, [A, B, C]), restFor(B, 0, { A: [0] }, [A, B, C]), restFor(C, 0, { A: [0], B: [0] }, [A, B, C])], [0, 0, 60]);
  assert.strictEqual(restFor(lift('D', 3, { groupId: null, groupType: null }), 0, {}), 60);
});
test('the walk-through and Dynamic Island rest at the end of each round', () => {
  const { allSteps } = S.planSession({ workout: [A, B] }, logs({}), 1);
  assert.deepStrictEqual(allSteps.map((x) => `${x.exercise.id}${x.restAfterSec}`), ['A0', 'B60', 'A0', 'B60', 'A0', 'B60']);
});

// The owner's case (2026-12-29): 50 lb dumbbells for every rep last time, and 50 offered again.
const ownerPress = { targetReps: 10, stepUpReps: 11, role: 'secondary', step: 2.5, increment: 5, dumbbell: true };
test('every set hit its reps last time: the next dumbbell up', () => {
  assert.strictEqual(run({ ...ownerPress, history: [set(3, 50, 12), set(3, 50, 11), set(3, 50, 11)] }).weight, 55);
});
test('a set fell short last time: the weight stays', () => {
  assert.strictEqual(run({ ...ownerPress, history: [set(3, 50, 12), set(3, 50, 11), set(3, 50, 9)] }).weight, 50);
});
test('the weight was dropped partway: no step up', () => {
  assert.strictEqual(run({ ...ownerPress, history: [set(3, 50, 12), set(3, 40, 12)] }).stepUp, 0);
});
// The owner's rows (2027-01-01): 55 x 10, 50 x 12, 55 x 12, 55 x 12 with a target of 11, and 55 offered again.
test('one lighter set in the middle does not hold the weight back', () => {
  assert.strictEqual(run({ targetReps: 11, role: 'secondary', step: 2.5, increment: 5, dumbbell: true, history: [set(5, 55, 10), set(5, 50, 12), set(5, 55, 12), set(5, 55, 12)] }).weight, 60);
});
// The app plans a range falling from its top to its bottom. Doing exactly that must earn the next weight.
for (const [min, max, reps] of [[9, 11, [11, 10, 10, 9]], [8, 12, [12, 11, 9, 8]], [8, 12, [12, 10, 8]], [9, 10, [10, 10, 9]], [6, 8, [8, 7, 7, 6]]]) {
  test(`doing the planned ${min} to ${max} reps moves the weight up`, () => {
    assert.strictEqual(run({ targetReps: min, stepUpReps: (min + max) / 2, stepUpFloor: min, role: 'primary', step: 5, increment: 5, history: reps.map((r) => set(4, 130, r)) }).stepUp, 135);
  });
}
test('a set under the range keeps the weight', () => {
  assert.strictEqual(run({ targetReps: 9, stepUpReps: 10, stepUpFloor: 9, role: 'primary', step: 5, increment: 5, history: [12, 12, 12, 7].map((r) => set(4, 130, r)) }).stepUp, 0);
});
test('one logged set is not enough to move up', () => {
  assert.strictEqual(run({ ...ownerPress, history: [set(3, 50, 12)] }).stepUp, 0);
});

console.log(`${passed} tests passed${process.exitCode ? ' (some failed)' : ''}`);

// Sample users: weight, estimated reps in reserve at the target reps, and where it came from.
const people = [
  ['New man, 160 lb, intermediate, bench', { standards: { bodyweightLbs: 160, multiplier: 0.65, fallbackLbs: 135 } }],
  ['New man, 160 lb, advanced, bench (10 reps)', { targetReps: 10, standards: { bodyweightLbs: 160, multiplier: 0.9, fallbackLbs: 185 } }],
  ['New man, 180 lb, beginner, bench', { standards: { bodyweightLbs: 180, multiplier: 0.4, fallbackLbs: 95 } }],
  ['New woman, 140 lb, beginner, bench', { standards: { bodyweightLbs: 140, multiplier: 0.2, fallbackLbs: 45 } }],
  ['Intermediate, benched 185x8 three days ago', { history: [set(3, 185, 8), set(10, 180, 8), set(17, 175, 8)] }],
  ['Intermediate, did 225x5 last week (target 8)', { history: [set(7, 225, 5)] }],
  ['Returning after 10 weeks (was 200x8)', { history: [set(70, 200, 8)] }],
  ['Struggling: only 4 reps at 200 (target 8)', { history: [set(4, 200, 4)] }],
];
console.log('\nSample users (Bodybuilding main lift, 8 reps)');
for (const [label, o] of people) {
  const r = run(o);
  const rir = r.e1rm ? L.estimatedRirAt(r.weight, 8, r.e1rm) : null;
  console.log(`  ${label.padEnd(48)} ${String(r.weight).padStart(4)} lb  basis ${r.basis.padEnd(9)} est. reps left ${rir === null ? '-' : rir}`);
}
