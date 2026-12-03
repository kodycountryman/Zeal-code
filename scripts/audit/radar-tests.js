// Tests for the Fitness profile scores. Run: node scripts/audit/radar-tests.js
const assert = require('assert');
const { require: req } = require('./harness.js');
const R = req('constants/strengthStandards.ts');

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const sets = (weight, reps, done = true) => [1, 2, 3].map(() => ({ weight, reps, done }));
const lift = (exerciseName, weight = 200, reps = 8, muscleGroup = '', done = true) =>
  ({ date: today, duration: 45, workoutStyle: 'Strength', exercises: [{ exerciseName, muscleGroup, sets: sets(weight, reps, done) }] });
const score = (logs, runs = [], age = 30) => R.getRadarPercentiles('male', 180, [], logs, runs, age);
const area = (result, category) => result.find((d) => d.category === category);
const scored = (log) => score([log]).filter((d) => d.percentile !== null).map((d) => d.category);

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('leg presses and squats count as lower body', () => {
  for (const n of ['Hack Squat', 'Front Squat', 'Goblet Squat', 'Leg Extension']) assert.deepStrictEqual(scored(lift(n)), ['lower_body'], n);
  assert.deepStrictEqual(scored(lift('Pause Back Squat', 200, 8, 'quads')), ['lower_body']);
  assert.deepStrictEqual(scored(lift('Leg Press (Machine)', 200, 8, 'Legs')), ['lower_body']);
});
test('lateral raise is a push, back extension is lower body', () => {
  assert.deepStrictEqual(scored(lift('Dumbbell Lateral Raise', 20)), ['upper_push']);
  assert.deepStrictEqual(scored(lift('Back Extension', 45)), ['lower_body']);
});
test('pull-ups count bodyweight', () => {
  const added = area(score([lift('Weighted Pull-Up', 45, 5)]), 'upper_pull');
  assert.strictEqual(added.source, 'benchmark');
  assert.ok(added.percentile >= 60, `+45 x5 scored ${added.percentile}`);
  const body = area(score([lift('Pull-Up', 0, 8)]), 'upper_pull');
  assert.ok(body.percentile >= 40, `bodyweight x8 scored ${body.percentile}`);
});
test('no max is estimated from sets over 12 reps', () => {
  assert.notStrictEqual(area(score([lift('Barbell Bench Press', 95, 30)]), 'upper_push').source, 'benchmark');
  assert.strictEqual(area(score([lift('Barbell Bench Press', 95, 12)]), 'upper_push').source, 'benchmark');
});
test('sets that were never done do not count', () => assert.deepStrictEqual(scored(lift('Barbell Bench Press', 200, 5, '', false)), []));

const run = (runType, minutes = 40, extra = {}) => ({ date: today, runType, durationSeconds: minutes * 60, distanceMeters: 8000, averagePaceSecondsPerMeter: 0.33, ...extra });
test('hard runs count toward conditioning, easy runs only toward cardio', () => {
  assert.ok(area(score([], [run('interval')]), 'conditioning').percentile > 0);
  const easy = score([], [run('easy')]);
  assert.strictEqual(area(easy, 'conditioning').percentile, null);
  assert.ok(area(easy, 'cardio').percentile > 0);
});
test('a high heart rate makes an easy-labelled session hard', () => {
  assert.ok(area(score([], [run('free', 40, { averageHeartRate: 165 })]), 'conditioning').percentile > 0);
  assert.strictEqual(area(score([], [run('free', 40, { averageHeartRate: 125 })]), 'conditioning').percentile, null);
});
test('a watch walk no longer counts', () => {
  assert.strictEqual(area(score([{ date: today, duration: 40, workoutStyle: 'Cardio', exercises: [] }]), 'conditioning').percentile, null);
});
test('about 75 hard minutes a week scores around 60', () => {
  const sessions = Array.from({ length: 12 }, () => ({ date: today, duration: 25, workoutStyle: 'HIIT', exercises: [] }));
  assert.strictEqual(area(score(sessions), 'conditioning').percentile, 60);
});

console.log(`radar: ${passed} tests passed`);
