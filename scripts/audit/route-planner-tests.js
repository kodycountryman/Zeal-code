// Route planner tests (Phase 28). Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const R = req('services/routePlanner.ts');

let passed = 0;
const queue = [];
const test = (name, fn) => queue.push([name, fn]);

const START = { latitude: 40.7128, longitude: -74.006 };

/** A fake street grid: every leg is the straight line, `detour` times longer on the ground. */
function fakeFetcher(detour, calls) {
  return async (from, to) => {
    if (calls) calls.n++;
    const straight = R.distanceMeters(from, to);
    const points = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      points.push({ latitude: from.latitude + (to.latitude - from.latitude) * t, longitude: from.longitude + (to.longitude - from.longitude) * t });
    }
    return {
      points,
      distanceMeters: straight * detour,
      durationSec: straight * detour * 0.8,
      steps: [{ instruction: 'Head out', distanceMeters: straight * detour, startIndex: 0 }, { instruction: 'Turn left onto Main St', distanceMeters: 0, startIndex: 5 }],
    };
  };
}

test('offsetPoint is the right distance away', () => {
  const p = R.offsetPoint(START, Math.PI / 3, 1000);
  assert.ok(Math.abs(R.distanceMeters(START, p) - 1000) < 1);
});

test('buildRoute joins legs once and shifts step indexes', async () => {
  const a = START, b = R.offsetPoint(START, 0, 500), c = R.offsetPoint(b, Math.PI / 2, 500);
  const route = await R.buildRoute([a, b, c], fakeFetcher(1.2));
  assert.strictEqual(route.points.length, 21); // 11 + 11 - the shared join
  assert.strictEqual(route.steps.length, 4);
  assert.strictEqual(route.steps[2].startIndex, 10); // the second leg starts at the join
  assert.strictEqual(route.steps[3].startIndex, 15);
  assert.ok(Math.abs(route.distanceMeters - 1000 * 1.2) < 5);
});

test('buildRoute needs two waypoints and fails when a leg has no route', async () => {
  assert.strictEqual(await R.buildRoute([START], fakeFetcher(1.2)), null);
  const flaky = async (from, to) => (to.latitude > START.latitude + 0.002 ? null : fakeFetcher(1.2)(from, to));
  assert.strictEqual(await R.buildRoute([START, R.offsetPoint(START, 0, 1000)], flaky), null);
});

test('a loop lands within 5% of 5K and ends where it started', async () => {
  const route = await R.generateLoop(START, 5000, fakeFetcher(1.3), { bearingRad: 1 });
  assert.ok(Math.abs(route.distanceMeters - 5000) / 5000 <= R.LOOP_TOLERANCE, `got ${route.distanceMeters}`);
  assert.strictEqual(route.kind, 'loop');
  assert.ok(R.distanceMeters(route.points[0], route.points[route.points.length - 1]) < 1);
});

test('loops still fit when streets are much more winding than the first guess', async () => {
  for (const detour of [1.1, 1.6, 2.0]) {
    for (const target of [R.METERS_PER_MILE, 10000, 10 * R.METERS_PER_MILE]) {
      const route = await R.generateLoop(START, target, fakeFetcher(detour), { bearingRad: 2 });
      const miss = Math.abs(route.distanceMeters - target) / target;
      assert.ok(miss <= R.LOOP_TOLERANCE, `detour ${detour}, target ${target}: off by ${(miss * 100).toFixed(1)}%`);
    }
  }
});

test('loop generation stays within a small number of directions requests', async () => {
  const counted = { n: 0 };
  await R.generateLoop(START, 10000, fakeFetcher(1.7, counted), { bearingRad: 0.4 });
  assert.ok(counted.n <= 4 * 6, `used ${counted.n} requests`); // 4 legs x at most 6 tries
});

test('out and back goes out and returns to the start near the target', async () => {
  const route = await R.generateOutAndBack(START, 8000, fakeFetcher(1.25), { bearingRad: 3 });
  assert.ok(Math.abs(route.distanceMeters - 8000) / 8000 <= R.LOOP_TOLERANCE);
  assert.strictEqual(route.kind, 'out_and_back');
  assert.ok(R.distanceMeters(route.points[0], route.points[route.points.length - 1]) < 1);
});

test('when big loops have no route, it shrinks and hands back the best shorter loop', async () => {
  const base = fakeFetcher(1.3);
  const blocked = async (from, to) => (R.distanceMeters(START, to) > 1500 ? null : base(from, to));
  const route = await R.generateLoop(START, 10000, blocked, { bearingRad: 1 });
  assert.ok(route, 'expected a best-effort loop');
  assert.ok(route.distanceMeters < 10000 * (1 - R.LOOP_TOLERANCE)); // short of target; the screen says so
});

test('with nothing routable at any size it returns null, not a throw', async () => {
  assert.strictEqual(await R.generateLoop(START, 5000, async () => null, { bearingRad: 1 }), null);
});

test('markers sit at each mile or kilometer along the line', () => {
  const end = R.offsetPoint(START, 0, 5200);
  const line = [];
  for (let i = 0; i <= 52; i++) line.push(R.offsetPoint(START, 0, i * 100));
  const km = R.routeMarkers(line, 'metric');
  assert.deepStrictEqual(km.map((m) => m.label), ['1', '2', '3', '4', '5']);
  assert.ok(Math.abs(R.distanceMeters(START, km[2]) - 3000) < 5);
  const mi = R.routeMarkers(line, 'imperial');
  assert.strictEqual(mi.length, 3); // 5.2 km is 3.2 mi
  assert.ok(end && Math.abs(mi[0].distanceMeters - R.METERS_PER_MILE) < 1e-6);
});

test('time uses the runner pace, with a default', () => {
  assert.strictEqual(R.estimateDurationSec(5000, 0.3), 1500);
  assert.strictEqual(R.estimateDurationSec(R.METERS_PER_MILE, null), 9 * 60 + 30);
  assert.strictEqual(R.estimateDurationSec(1000, 0), Math.round(1000 * R.DEFAULT_PACE_SEC_PER_METER));
});

test('distance and time wording follows the unit', () => {
  assert.strictEqual(R.formatRouteDistance(R.METERS_PER_MILE * 3.1, 'imperial'), '3.10 mi');
  assert.strictEqual(R.formatRouteDistance(5000, 'metric'), '5.00 km');
  assert.strictEqual(R.formatRouteDistance(16093.44, 'imperial'), '10.0 mi');
  assert.strictEqual(R.formatRouteDuration(28 * 60), '28 min');
  assert.strictEqual(R.formatRouteDuration(65 * 60), '1 h 05 min');
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; }
  }
  console.log(process.exitCode ? `route planner tests: ${passed}/${queue.length} passed` : `route planner tests: all ${passed} passed`);
})();
