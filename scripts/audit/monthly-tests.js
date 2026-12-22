// Monthly challenge tests. Run: npm run audit:runs
const assert = require('assert');
const Module = require('module');
// The store needs AsyncStorage, which only exists on a phone.
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === '@react-native-async-storage/async-storage') {
    return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  }
  return load.call(this, request, ...rest);
};
const { require: req } = require('./harness.js');
const M = req('services/monthlyChallenge.ts');

const run = (date, miles, extra) => ({ date, distanceMeters: miles * 1609.344, ...extra });
const days = (month, n) => Array.from({ length: n }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}` }));

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('run tiers at 10, 25 and 40 miles', () => {
  assert.deepStrictEqual([9, 10, 25, 39.95, 80].map((v) => M.tierFor('run', v)), [null, 'bronze', 'silver', 'gold', 'gold']);
});
test('workout tiers at 8, 12 and 16 days', () => {
  assert.deepStrictEqual([7, 8, 12, 16].map((v) => M.tierFor('workout', v)), [null, 'bronze', 'silver', 'gold']);
});
test('two workouts on one day count once', () => {
  assert.strictEqual(M.workoutDays([{ date: '2027-01-02' }, { date: '2027-01-02' }], '2027-01'), 1);
});
test('typed-in miles do not count, imported ones do', () => {
  const runs = [run('2027-01-02', 5, { source: 'manual' }), run('2027-01-03', 3, { source: 'manual', importedFrom: 'Zepp' }), run('2027-01-04', 2)];
  assert.ok(Math.abs(M.runMiles(runs, '2027-01') - 5) < 1e-9);
});
test('each month starts fresh and keeps earlier medals', () => {
  const earned = M.newMedals([], [run('2027-01-05', 26), run('2027-02-01', 11)], []);
  assert.deepStrictEqual(earned.map((m) => `${m.month} ${m.tier}`), ['2027-01 silver', '2027-02 bronze']);
});
test('nothing before January 2027', () => {
  assert.strictEqual(M.newMedals([], [run('2026-12-05', 60)], days('2026-12', 20)).length, 0);
});
test('a medal upgrades but is never awarded twice', () => {
  const have = [{ kind: 'workout', month: '2027-01', tier: 'bronze' }];
  assert.strictEqual(M.newMedals(have, [], days('2027-01', 9)).length, 0);
  assert.strictEqual(M.newMedals(have, [], days('2027-01', 12))[0].tier, 'silver');
});

console.log(`[monthly-tests] ${passed} passed${process.exitCode ? ', with failures' : ''}`);
