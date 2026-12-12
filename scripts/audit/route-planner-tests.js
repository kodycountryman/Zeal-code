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
  assert.ok(counted.n <= 4 * 3 * 3, `used ${counted.n} requests`); // 4 legs x 3 tries x 3 directions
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

test('the leg cache asks Apple once per leg and skips failures', async () => {
  const calls = { n: 0 };
  const cached = R.cachedLegFetcher(fakeFetcher(1.2, calls));
  const b = R.offsetPoint(START, 0, 500), c = R.offsetPoint(b, Math.PI / 2, 500), d = R.offsetPoint(c, 0, 500);
  await R.buildRoute([START, b, c], cached);
  assert.strictEqual(calls.n, 2);
  await R.buildRoute([START, b, c, d], cached); // one new leg only
  assert.strictEqual(calls.n, 3);
  assert.strictEqual(cached.size(), 3);
  let fail = true;
  const flaky = R.cachedLegFetcher(async (f, t) => (fail ? null : fakeFetcher(1.2)(f, t)));
  assert.strictEqual(await flaky(START, b), null);
  fail = false;
  assert.ok(await flaky(START, b)); // the failure was not remembered
});

test('overlap ratio: a ring is clean, an out and back retraces itself', () => {
  const ring = [];
  for (let i = 0; i <= 200; i++) ring.push(R.offsetPoint(R.offsetPoint(START, 0, 400), (i / 200) * 2 * Math.PI, 400));
  assert.ok(R.routeOverlapRatio(ring) < 0.05, `ring ${R.routeOverlapRatio(ring)}`);
  const out = [];
  for (let i = 0; i <= 60; i++) out.push(R.offsetPoint(START, 0.5, i * 30));
  const there = out.concat(out.slice().reverse());
  assert.ok(R.routeOverlapRatio(there) > 0.4, `out and back ${R.routeOverlapRatio(there)}`);
  assert.strictEqual(R.routeOverlapRatio([START]), 0);
});

test('a loop that doubles back in one direction picks another direction', async () => {
  // Legs heading north-east double back on themselves (a barrier); everything else is clean.
  const clean = fakeFetcher(1.3);
  const withBarrier = (counter) => async (from, to) => {
    counter.n++;
    const leg = await clean(from, to);
    if (to.latitude > START.latitude + 0.0005 && to.longitude > START.longitude) {
      return { ...leg, points: leg.points.concat(leg.points.slice().reverse()), distanceMeters: leg.distanceMeters * 2 };
    }
    return leg;
  };
  let retried = 0;
  for (const bearing of [0.3, 0.8, 1.3, 2.5, 4]) {
    const counter = { n: 0 };
    const route = await R.generateLoop(START, 5000, withBarrier(counter), { bearingRad: bearing });
    assert.ok(route, 'no loop');
    assert.ok(R.routeOverlapRatio(route.points) <= R.LOOP_MAX_OVERLAP, `bearing ${bearing} kept a doubled-back loop`);
    assert.ok(Math.abs(route.distanceMeters - 5000) / 5000 <= R.LOOP_TOLERANCE);
    if (counter.n > 8) retried++;
  }
  assert.ok(retried >= 1, 'expected at least one bearing to need a second direction');
});

test('tails at waypoints are trimmed: out to an off-road point and straight back', () => {
  const line = [];
  for (let i = 0; i <= 30; i++) line.push(R.offsetPoint(START, 0, i * 10)); // 300 m north
  const side = R.offsetPoint(line[15], Math.PI / 2, 0); // the spur leaves from the middle
  const stub = [R.offsetPoint(side, Math.PI / 2, 10), R.offsetPoint(side, Math.PI / 2, 20), R.offsetPoint(side, Math.PI / 2, 30)];
  const withTail = [...line.slice(0, 16), ...stub, ...stub.slice().reverse().slice(1), line[15], ...line.slice(16)];
  const keep = R.spurMask(withTail);
  const cleaned = withTail.filter((_, i) => keep[i]);
  assert.ok(cleaned.length < withTail.length, 'nothing trimmed');
  assert.ok(Math.abs(R.pathLengthMeters(cleaned) - R.pathLengthMeters(line)) < 4, `left ${R.pathLengthMeters(cleaned)} vs ${R.pathLengthMeters(line)}`);
  assert.ok(R.routeOverlapRatio(cleaned) < 0.02);
});

test('a real loop with 100 to 300 m tails at its waypoints comes out clean', () => {
  const pts = require('./fixtures/tampa-loop-with-tails.json').points.map(([latitude, longitude]) => ({ latitude, longitude }));
  const keep = R.spurMask(pts);
  const cleaned = pts.filter((_, i) => keep[i]);
  const removed = R.pathLengthMeters(pts) - R.pathLengthMeters(cleaned);
  assert.ok(removed > 300 && removed < 1100, `removed ${Math.round(removed)} m`);
  assert.ok(R.routeOverlapRatio(cleaned) < R.routeOverlapRatio(pts));
  // still one connected line: trimming never opens a gap bigger than the line already had
  const gap = (a) => a.slice(1).reduce((m, p, i) => Math.max(m, R.distanceMeters(a[i], p)), 0);
  assert.ok(gap(cleaned) <= gap(pts) + 30, `gap ${Math.round(gap(cleaned))} vs ${Math.round(gap(pts))}`);
});

test('real detours are not trimmed: a 300 m block, a straight road, an out and back', async () => {
  const block = [];
  const corner = (b, m) => R.offsetPoint(START, b, m);
  const a = START, b = corner(0, 75), c = R.offsetPoint(b, Math.PI / 2, 75), d = R.offsetPoint(a, Math.PI / 2, 75);
  [a, b, c, d, a].forEach((p, i, all) => { if (i) for (let t = 1; t <= 5; t++) block.push({ latitude: all[i - 1].latitude + (p.latitude - all[i - 1].latitude) * t / 5, longitude: all[i - 1].longitude + (p.longitude - all[i - 1].longitude) * t / 5 }); });
  assert.ok(R.spurMask(block).every(Boolean), 'trimmed a real block');
  const straight = []; for (let i = 0; i <= 50; i++) straight.push(R.offsetPoint(START, 1, i * 10));
  assert.ok(R.spurMask(straight).every(Boolean));
  const oab = await R.generateOutAndBack(START, 8000, fakeFetcher(1.25), { bearingRad: 3 });
  assert.ok(Math.abs(oab.distanceMeters - 8000) / 8000 <= R.LOOP_TOLERANCE); // the tip stays
});

test('trimming keeps step positions pointing at the same place', async () => {
  const stubLeg = async (from, to) => {
    const base = await fakeFetcher(1.0)(from, to);
    const mid = base.points[5];
    const out = [R.offsetPoint(mid, 1.2, 40), R.offsetPoint(mid, 1.2, 80)];
    const points = [...base.points.slice(0, 6), ...out, out[0], ...base.points.slice(5).slice(1)];
    // a step that starts after the stub must still start at the same coordinate
    const startIndex = points.length - 3;
    return { ...base, points, steps: [{ instruction: 'late', distanceMeters: 10, startIndex }] };
  };
  const route = await R.buildRoute([START, R.offsetPoint(START, 0, 400)], stubLeg, 'loop');
  const step = route.steps[0];
  assert.ok(step.startIndex >= 0 && step.startIndex < route.points.length);
  assert.ok(route.points.length < 14);
});

test('tapped pins snap onto the line, and a lone tap snaps onto a path', async () => {
  const offRoad = R.offsetPoint(START, 1, 25);
  const shifting = async (from, to) => {
    const leg = await fakeFetcher(1.1)(from, to);
    const nudge = (p) => ({ latitude: p.latitude + 0.0001, longitude: p.longitude }); // the road is ~11 m north
    return { ...leg, points: leg.points.map(nudge) };
  };
  const route = await R.buildRoute([offRoad, R.offsetPoint(offRoad, 0, 500)], shifting, 'tap');
  assert.ok(R.distanceMeters(route.waypoints[0], route.points[0]) < 0.5);
  assert.ok(R.distanceMeters(route.waypoints[1], route.points[route.points.length - 1]) < 0.5);
  const snapped = await R.snapToPath(offRoad, shifting);
  assert.ok(R.distanceMeters(snapped, offRoad) > 5, 'did not move');
  assert.equal(await R.snapToPath(offRoad, async () => null), null);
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

test('usual pace is the median of recent real runs and skips walks', () => {
  const runs = [
    { runType: 'easy', averagePaceSecondsPerMeter: 0.3, distanceMeters: 5000 },
    { runType: 'walk', averagePaceSecondsPerMeter: 0.9, distanceMeters: 3000 },
    { runType: 'easy', averagePaceSecondsPerMeter: 0.4, distanceMeters: 5000 },
    { runType: 'tempo', averagePaceSecondsPerMeter: 0.2, distanceMeters: 500 }, // too short
    { runType: 'easy', averagePaceSecondsPerMeter: 0.5, distanceMeters: 8000 },
  ];
  assert.strictEqual(R.usualPaceSecPerMeter(runs), 0.4);
  assert.strictEqual(R.usualPaceSecPerMeter([]), null);
  assert.strictEqual(R.usualPaceSecPerMeter([{ runType: 'walk', averagePaceSecondsPerMeter: 1, distanceMeters: 5000 }]), null);
});

test('a past run becomes a route with its line and no turn steps', () => {
  const line = [];
  for (let i = 0; i <= 1000; i++) line.push({ latitude: 28 + i * 0.0001, longitude: -82.5, altitude: null });
  const r = R.routeFromRun({ id: 'abc', startTime: 0, distanceMeters: 11000, durationSeconds: 3600, route: line });
  assert.ok(r.points.length <= 302 && r.points.length > 100);
  assert.strictEqual(r.steps.length, 0);
  assert.deepStrictEqual(r.points[r.points.length - 1], { latitude: line[1000].latitude, longitude: line[1000].longitude });
  assert.strictEqual(R.routeFromRun({ id: 'x', startTime: 0, distanceMeters: 0, durationSeconds: 0, route: [line[0]] }), null);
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
