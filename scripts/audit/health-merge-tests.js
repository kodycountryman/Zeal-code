// Tests for merging Health data into Zeal sessions. Run: node scripts/audit/health-merge-tests.js
const assert = require('assert');
const { require: req } = require('./harness.js');
const M = req('services/healthMerge.ts');

const T = (h, m = 0) => new Date(2026, 11, 1, h, m).getTime();
const D = (h, m = 0) => new Date(T(h, m));
const watch = (id, sh, sm, eh, em, extra = {}) => ({ id, startDate: D(sh, sm), endDate: D(eh, em), sourceName: 'Apple Watch', sourceId: 'com.apple.health', calories: 400, ...extra });
const every = (fromMin, toMin, stepMin, bpm = 150) => {
  const out = [];
  for (let m = fromMin; m <= toMin; m += stepMin) out.push({ t: T(6, 0) + m * 60000, bpm });
  return out;
};
const target = (extra = {}) => ({ id: 'z', start: T(6, 0), end: T(7, 0), ...extra });

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('a session just finished keeps looking for the watch, an old one does not', () => {
  assert.ok(M.awaitingWatch(target(), T(7, 5)));
  assert.ok(!M.awaitingWatch(target(), T(6) + 2 * 86400000));
  assert.ok(!M.awaitingWatch(target({ averageHeartRate: 140, healthWorkoutId: 'w', calories: 300 }), T(7, 5)));
});
test('calories come from the energy Health holds when the workout has no total', () => {
  const noTotal = { ...watch('w', 6, 0, 7, 0), calories: undefined };
  assert.strictEqual(M.mergePatch(target(), noTotal, null, undefined, 412).calories, 412);
  assert.strictEqual(M.mergePatch(target({ isManualLog: true, calories: 250 }), noTotal, null, undefined, 412).calories, undefined);
  assert.strictEqual(M.mergePatch(target(), watch('w', 6, 0, 7, 0), null, undefined, 999).calories, watch('w', 6, 0, 7, 0).calories);
});
test('needs merge: no heart rate yet', () => assert.ok(M.needsMerge(target(), T(30))));
test('needs merge: not while the session is still running', () => assert.ok(!M.needsMerge(target(), T(6, 30))));
test('needs merge: recent with heart rate but no watch workout yet', () => assert.ok(M.needsMerge(target({ averageHeartRate: 140 }), T(9))));
test('needs merge: done once old, or once a workout is attached', () => {
  assert.ok(!M.needsMerge(target({ averageHeartRate: 140 }), T(6) + 5 * 86400000));
  assert.ok(!M.needsMerge(target({ averageHeartRate: 140, healthWorkoutId: 'w', calories: 300 }), T(9)));
});

test('match: the most overlapping recorded workout wins', () => {
  const m = M.matchSession(target(), [watch('short', 6, 0, 6, 20), watch('full', 6, 1, 6, 59)]);
  assert.strictEqual(m.id, 'full');
});
test('match: never Zeal’s own, typed-in, taken or non-overlapping workouts', () => {
  assert.strictEqual(M.matchSession(target(), [
    watch('zeal', 6, 0, 7, 0, { sourceId: 'com.kodycountryman.zealplus' }),
    watch('typed', 6, 0, 7, 0, { userEntered: true }),
    watch('evening', 18, 0, 19, 0),
    watch('taken', 6, 0, 7, 0),
  ], new Set(['taken'])), null);
});

test('heart rate: average and max inside the session only', () => {
  const s = [...every(0, 60, 5, 140), { t: T(6, 30), bpm: 182 }, { t: T(9), bpm: 200 }];
  assert.deepStrictEqual(M.heartStats(s, T(6), T(7)), { avg: 143, max: 182 });
});
test('heart rate: too few readings, or bunched at one end, gives nothing', () => {
  assert.strictEqual(M.heartStats(every(0, 45, 15), T(6), T(7)), null);
  assert.strictEqual(M.heartStats(every(0, 10, 1), T(6), T(7)), null);
});

test('patch: fills heart rate, calories and source', () => {
  assert.deepStrictEqual(M.mergePatch(target({ calories: 315 }), watch('w', 6, 0, 7, 0), { avg: 150, max: 175 }), {
    averageHeartRate: 150, maxHeartRate: 175, healthWorkoutId: 'w', calories: 400, healthSource: 'Apple Watch',
  });
});
test('patch: keeps numbers the user typed', () => {
  const p = M.mergePatch(target({ isManualLog: true, calories: 250, averageHeartRate: 120 }), watch('w', 6, 0, 7, 0), { avg: 150, max: 175 });
  assert.deepStrictEqual(p, { healthWorkoutId: 'w', healthSource: 'Apple Watch' });
});
test('patch: heart rate without a workout, and nothing when there is nothing', () => {
  assert.strictEqual(M.mergePatch(target(), null, { avg: 150, max: 175 }, 'Garmin Connect').healthSource, 'Garmin Connect');
  assert.strictEqual(M.mergePatch(target({ averageHeartRate: 140, healthWorkoutId: 'w', calories: 300 }), watch('w', 6, 0, 7, 0), { avg: 1, max: 2 }), null);
  assert.strictEqual(M.mergePatch(target(), null, null), null);
});

test('splits: each split gets the average of its own stretch', () => {
  // Two 500 m splits along a straight line, 5 minutes each.
  const route = [0, 1, 2].map((i) => ({ latitude: i * 500 / 111195, longitude: 0, altitude: 0, timestamp: T(6) + i * 300000 }));
  const splits = [1, 2].map((index) => ({ index, distanceMeters: 500, averageHeartRate: null }));
  const samples = [...every(1, 4, 1, 130), ...every(6, 9, 1, 160)];
  assert.deepStrictEqual(M.splitsWithHeartRate(splits, route, samples).map((s) => s.averageHeartRate), [130, 160]);
});
test('splits: left alone without a route', () => {
  const splits = [{ index: 1, distanceMeters: 500, averageHeartRate: null }];
  assert.strictEqual(M.splitsWithHeartRate(splits, [], every(0, 10, 1)), splits);
});

// Filling holes in Zeal's route from a watch's route.
const rp = (sec, lat = 37) => ({ latitude: lat + sec * 1e-5, longitude: -122, timestamp: T(6, 0) + sec * 1000, accuracy: 5, speed: 3, pace: null });
const secs = (from, to, step) => { const o = []; for (let t = from; t <= to; t += step) o.push(t); return o; };
test('route holes: sparse Zeal points are a hole, steady ones are not', () => {
  const start = T(6, 0), end = T(6, 0) + 600000;
  assert.ok(M.routeHasHoles([rp(0), rp(120), rp(600)], start, end));
  assert.ok(!M.routeHasHoles(secs(0, 600, 10).map((s) => rp(s)), start, end));
  assert.ok(M.routeHasHoles(secs(200, 600, 10).map((s) => rp(s)), start, end), 'late start counts');
});
test('route fill: watch points land in the hole, Zeal points stay exactly as they were', () => {
  const start = T(6, 0), end = T(6, 0) + 600000;
  const zeal = [...secs(0, 100, 10), ...secs(400, 600, 10)].map((s) => rp(s));
  const watchPts = secs(0, 600, 5).map((s) => rp(s, 38));
  const out = M.mergeRouteGaps(zeal, watchPts, start, end);
  zeal.forEach((z) => assert.ok(out.includes(z), 'every Zeal point is still there, untouched'));
  const inHole = out.filter((p) => p.timestamp > T(6, 0) + 101000 && p.timestamp < T(6, 0) + 399000);
  assert.ok(inHole.length > 50 && inHole.every((p) => p.latitude > 37.5), 'the hole is filled from the watch');
  assert.strictEqual(out.length, zeal.length + inHole.length, 'nothing outside the hole is added');
  for (let i = 1; i < out.length; i++) assert.ok(out[i].timestamp >= out[i - 1].timestamp);
});
test('route fill: nothing to add when there is no hole or the watch has no points there', () => {
  const start = T(6, 0), end = T(6, 0) + 600000;
  assert.strictEqual(M.mergeRouteGaps(secs(0, 600, 10).map((s) => rp(s)), secs(0, 600, 5).map((s) => rp(s, 38)), start, end), null);
  assert.strictEqual(M.mergeRouteGaps([rp(0), rp(300), rp(600)], secs(700, 760, 5).map((s) => rp(s, 38)), start, end), null);
});

console.log(`health merge: ${passed} tests passed`);
