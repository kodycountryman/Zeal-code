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
test('extra miles roll forward, never back to a missed door', () => {
  const s = state([log('a', 10, 5)]); // Dec 10 is 4 mi: opens, +1 rolls to Dec 11 (3.1)
  assert.strictEqual(s.daysDone, 1);
  assert.strictEqual(s.days[8].done, false); // Dec 9 stays missed
  assert.strictEqual(s.days[9].rolledOut, 1);
  assert.strictEqual(s.days[9].rolledOutTo, '2026-12-11');
  assert.strictEqual(s.days[10].progress, 1); // today, Dec 11: 1 of 3.1 banked
});
test('a split day shows both runs and the rollover', () => {
  const s = state([log('walk', 10, 2), log('run', 10, 2.6)]);
  const d = s.days[9];
  assert.strictEqual(d.activities.length, 2);
  assert.strictEqual(d.progress, 4);
  assert.ok(Math.abs(d.rolledOut - 0.6) < 1e-9);
});
test('rollover chains across days and a covered door opens on its own date', () => {
  // Dec 5 is 6 mi. 16 mi on Dec 5: Dec 5 (6) + Dec 6 (3.1) + Dec 7 (3.1) + 3.8 into Dec 8 (4).
  const on6 = A.computeAdvent(new Date(2026, 11, 6, 12), 2026, [log('long', 5, 16)]);
  assert.strictEqual(on6.days[4].done, true);
  assert.strictEqual(on6.days[5].done, true); // today, covered by Dec 5's extra
  assert.strictEqual(on6.days[5].coveredByRollover, true);
  assert.strictEqual(on6.days[6].done, false); // Dec 7 is covered but not open yet
  assert.strictEqual(on6.days[6].banked, true);
  assert.ok(Math.abs(on6.days[7].progress - 3.8) < 1e-9); // Dec 8 partly banked
  const on7 = A.computeAdvent(new Date(2026, 11, 7, 12), 2026, [log('long', 5, 16)]);
  assert.strictEqual(on7.days[6].done, true); // opens when its date comes
});
test('a short day keeps its miles and stays shut', () => {
  const s = state([log('a', 10, 2)]);
  assert.strictEqual(s.days[9].done, false);
  assert.strictEqual(s.days[9].progress, 2);
  assert.strictEqual(s.days[9].rolledOut, 0);
  assert.strictEqual(s.days[10].progress, 0); // nothing rolls out of a short day
});
test('Gold Wreath needs every door on time; one short day loses it', () => {
  const xmas = new Date(2026, 11, 25, 12);
  const all = A.ADVENT_MILES.map((m, i) => log(`d${i}`, i + 1, m));
  const full = A.computeAdvent(xmas, 2026, all);
  assert.strictEqual(full.allOnTime, true);
  assert.ok(A.earnedTiers(full).includes('wreath'));
  const short = A.computeAdvent(xmas, 2026, all.map((r, i) => (i === 3 ? { ...r, distanceMeters: 1 * MILE } : r)));
  assert.strictEqual(short.allOnTime, false);
  assert.ok(!A.earnedTiers(short).includes('wreath'));
});
test('a door covered only by rollover still counts toward the wreath', () => {
  const xmas = new Date(2026, 11, 25, 12);
  // Dec 1: 3.1 + Dec 2's 4 in one run; nothing logged on Dec 2.
  const runs = A.ADVENT_MILES.map((m, i) => log(`d${i}`, i + 1, i === 0 ? 7.1 : m)).filter((_, i) => i !== 1);
  const s = A.computeAdvent(xmas, 2026, runs);
  assert.strictEqual(s.days[1].done, true);
  assert.strictEqual(s.days[1].coveredByRollover, true);
  assert.ok(A.earnedTiers(s).includes('wreath'));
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
