// Advent door tests. Run: npm run audit:runs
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
const A = req('services/adventChallenge.ts');

const MILE = 1609.344;
const log = (id, day, miles) => ({ id, date: `2026-12-${String(day).padStart(2, '0')}`, distanceMeters: miles * MILE });
const now = new Date(2026, 11, 11, 12);
const state = (runs) => A.computeAdvent(now, 2026, runs);

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('a 2 mile walk and a 2 mile run on one day open the 4 mile door', () => {
  const s = state([log('walk', 10, 2), log('run', 10, 2)]);
  assert.strictEqual(s.days[9].done, true); // Dec 10 is 4 miles
  assert.strictEqual(s.totalMiles, 4);
});
test('one 2 mile activity opens nothing', () => {
  assert.strictEqual(state([log('a', 10, 2)]).daysDone, 0);
});
test('miles on different days do not combine', () => {
  assert.strictEqual(state([log('a', 9, 2), log('b', 10, 2)]).daysDone, 0);
});
test('a single run still opens its own day', () => {
  const s = state([log('a', 10, 4.05)]);
  assert.strictEqual(s.days[9].done, true);
});
test('a long day makes up an earlier missed door', () => {
  const s = state([log('a', 10, 5)]); // Dec 10 (4) opens itself; the extra mile does not carry over
  assert.strictEqual(s.daysDone, 1);
});
test('doorFilledBy names the door a new run opens', () => {
  const door = A.doorFilledBy(now, 2026, [log('walk', 10, 2)], log('run', 10, 2));
  assert.strictEqual(door && door.day, 10);
});

test('sign-up stays open through Dec 24, closed after', () => {
  const at = (d) => A.computeAdvent(new Date(2026, 11, d, 12), null, []).phase;
  assert.strictEqual(at(10), 'invite');
  assert.strictEqual(at(24), 'invite');
  assert.strictEqual(at(25), 'hidden');
});
test('a late joiner gets catch-up options in 2026: by hand and from Health', () => {
  const late = new Date(2026, 11, 15, 12);
  const s = A.computeAdvent(late, 2026, []);
  assert.deepStrictEqual(s.catchUp, { manual: true, health: true, missed: 14 });
  assert.strictEqual(A.computeAdvent(now, null, []).catchUp, null); // not joined
  assert.strictEqual(A.computeAdvent(new Date(2026, 11, 1, 12), 2026, []).catchUp, null); // nothing missed yet
});
test('hand-logged runs count in 2026 but not from 2027; Health imports always count', () => {
  const miles3 = 3.1 * MILE;
  const run = (year, extra) => ({ id: 'x', date: `${year}-12-04`, distanceMeters: miles3, ...extra });
  assert.strictEqual(A.computeAdvent(new Date(2026, 11, 10, 12), 2026, [run(2026, { source: 'manual' })]).days[3].done, true);
  const next = new Date(2027, 11, 10, 12);
  assert.strictEqual(A.computeAdvent(next, 2027, [run(2027, { source: 'manual' })]).days[3].done, false);
  assert.strictEqual(A.computeAdvent(next, 2027, [run(2027, { source: 'manual', importedFrom: 'health' })]).days[3].done, true);
  assert.strictEqual(A.computeAdvent(next, 2027, [run(2027, { source: 'gps' })]).days[3].done, true);
  assert.deepStrictEqual(A.computeAdvent(next, 2027, []).catchUp, { manual: false, health: true, missed: 9 });
});
console.log(`advent: ${passed} tests passed`);

// Intervals begun partway through a run start from that moment.
{
  const E = req('services/intervalEngine.ts');
  const W = req('services/runWalk.ts');
  const eng = E.intervalEngine;
  eng.reset();
  eng.tick(600, 1600); // ten minutes in, a mile done, no intervals
  test('no intervals before they are started', () => assert.strictEqual(eng.getSnapshot().hasIntervals, false));
  eng.startRunWalkNow(W.DEFAULT_RUN_WALK, 'imperial');
  test('intervals start from now, not from the run start', () => {
    const snap = eng.getSnapshot();
    assert.strictEqual(snap.hasIntervals, true);
    assert.strictEqual(snap.elapsedInCurrentSec, 0);
  });
  eng.tick(600 + W.DEFAULT_RUN_WALK.run.seconds + 1, 2000);
  test('the first interval ends after its own length', () => assert.strictEqual(eng.getSnapshot().currentSegmentIndex, 1));
  eng.stopIntervals();
  test('stopping returns to a normal run', () => assert.strictEqual(eng.getSnapshot().hasIntervals, false));
  console.log(`advent+engine: ${passed} tests passed`);
}
