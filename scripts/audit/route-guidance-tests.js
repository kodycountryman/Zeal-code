// Route guidance tests (Phase 28 wave 3). Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const R = req('services/routePlanner.ts');
const G = req('services/routeGuidance.ts');

let passed = 0;
const queue = [];
const test = (name, fn) => queue.push([name, fn]);

const START = { latitude: 40.7128, longitude: -74.006 };

/** North 500 m, then east 500 m; points every 10 m. Turn right onto Oak St at 500 m, arrive at 1000 m. */
function lRoute() {
  const points = [];
  for (let i = 0; i <= 50; i++) points.push(R.offsetPoint(START, 0, i * 10));
  const corner = points[50];
  for (let i = 1; i <= 50; i++) points.push(R.offsetPoint(corner, Math.PI / 2, i * 10));
  return {
    id: 'r1', name: 'L', points, distanceMeters: 1000,
    steps: [
      { instruction: 'Head north', distanceMeters: 500, startIndex: 0 },
      { instruction: 'Turn right onto Oak St', distanceMeters: 500, startIndex: 50 },
      { instruction: 'Arrive at destination', distanceMeters: 0, startIndex: 100 },
    ],
  };
}

function setup(route = lRoute(), units = 'imperial') {
  const cum = G.cumulativeMeters(route.points);
  const turns = G.routeTurns(route, cum);
  let state = G.createGuidance();
  const step = (position) => {
    const u = G.updateGuidance({ route, cum, turns, state, position, units });
    state = u.state;
    return u;
  };
  return { route, cum, turns, step, get state() { return state; } };
}

test('step text becomes turns; heading steps and arrivals are not turns', () => {
  assert.deepStrictEqual(G.parseStep('Turn left onto Main St'), { kind: 'left', street: 'Main St' });
  assert.deepStrictEqual(G.parseStep('Take a right'), { kind: 'right', street: null });
  assert.strictEqual(G.parseStep('Bear right onto Elm Ave').kind, 'slight_right');
  assert.strictEqual(G.parseStep('Make a U-turn').kind, 'u_turn');
  assert.strictEqual(G.parseStep('Head north on Pine Rd'), null);
  assert.strictEqual(G.parseStep('Continue on Pine Rd'), null);
  assert.strictEqual(G.parseStep('Arrive at destination').kind, 'arrive');
  const { turns } = setup();
  assert.strictEqual(turns.length, 1);
  assert.strictEqual(turns[0].kind, 'right');
  assert.ok(Math.abs(turns[0].atMeters - 500) < 2);
});

test('a "turn" in the first few meters is only the way to set off', () => {
  const route = lRoute();
  route.steps.unshift({ instruction: 'Take a left', distanceMeters: 0, startIndex: 0 });
  const cum = G.cumulativeMeters(route.points);
  const turns = G.routeTurns(route, cum);
  assert.strictEqual(turns.length, 1);
  assert.strictEqual(turns[0].kind, 'right');
});

test('a heads-up then a "now", each said once, in order', () => {
  const t = setup();
  const said = [];
  for (let m = 0; m <= 520; m += 10) {
    const u = t.step(R.offsetPoint(START, 0, m));
    for (const s of u.speak) said.push([m, s]);
  }
  assert.strictEqual(said.length, 2, JSON.stringify(said));
  assert.ok(/^In (400|350|450) feet, turn right on Oak Street$/.test(said[0][1]), said[0][1]);
  assert.ok(said[0][0] >= 370 && said[0][0] <= 390, 'heads-up around 120 m out, got ' + said[0][0]);
  assert.strictEqual(said[1][1], 'Turn right');
  assert.ok(said[1][0] >= 470, 'now close to the corner, got ' + said[1][0]);
});

test('metric says meters, and the banner label follows the unit', () => {
  const t = setup(lRoute(), 'metric');
  let heads = null;
  for (let m = 0; m <= 520 && !heads; m += 10) {
    const u = t.step(R.offsetPoint(START, 0, m));
    if (u.speak.length) heads = u.speak[0];
  }
  assert.ok(/^In \d+0 meters, turn right on Oak Street$/.test(heads), heads);
  assert.strictEqual(G.turnDistanceLabel(200, 'imperial'), '650 ft');
  assert.strictEqual(G.turnDistanceLabel(1700, 'imperial'), '1.1 mi');
  assert.strictEqual(G.turnDistanceLabel(120, 'metric'), '120 m');
  assert.strictEqual(G.turnDistanceLabel(1500, 'metric'), '1.5 km');
  assert.strictEqual(G.turnDistanceLabel(10, 'imperial'), 'Now');
});

test('the next turn and the finish are tracked along the route', () => {
  const t = setup();
  let u = t.step(R.offsetPoint(START, 0, 200));
  assert.strictEqual(u.status, 'on');
  assert.strictEqual(u.next.turn.kind, 'right');
  assert.ok(Math.abs(u.next.distanceMeters - 300) < 5);
  assert.strictEqual(G.turnLabel(u.next.turn), 'Right on Oak St');
  // Past the corner there is no next turn.
  u = t.step(R.offsetPoint(R.offsetPoint(START, 0, 500), Math.PI / 2, 100));
  assert.strictEqual(u.next, null);
  // The end.
  const end = t.route.points[t.route.points.length - 1];
  u = t.step(end);
  assert.strictEqual(u.status, 'finished');
  assert.deepStrictEqual(u.speak, ['You have reached the end of the route.']);
  assert.strictEqual(t.step(end).speak.length, 0);
});

test('off route needs two fixes past 100 m, warns once, and says when back', () => {
  const t = setup();
  t.step(R.offsetPoint(START, 0, 100));
  const away = R.offsetPoint(R.offsetPoint(START, 0, 120), -Math.PI / 2, 150);
  let u = t.step(away);
  assert.strictEqual(u.status, 'on', 'one bad fix is not enough');
  u = t.step(away);
  assert.strictEqual(u.status, 'off');
  assert.strictEqual(u.offRouteEvent, 'warn');
  assert.ok(Math.abs(u.offRouteMeters - 150) < 8);
  u = t.step(away);
  assert.strictEqual(u.offRouteEvent, null, 'only warns once');
  assert.strictEqual(u.speak.length, 0, 'turn prompts stay quiet while off route');
  u = t.step(R.offsetPoint(START, 0, 130));
  assert.strictEqual(u.status, 'on');
  assert.strictEqual(u.offRouteEvent, 'back');
});

test('ignoring the warning stays quiet until the runner is 300 m off', () => {
  const t = setup();
  t.step(R.offsetPoint(START, 0, 100));
  const away = R.offsetPoint(R.offsetPoint(START, 0, 120), -Math.PI / 2, 150);
  t.step(away); t.step(away);
  t.state.ignored = true;
  assert.strictEqual(t.step(away).offRouteEvent, null);
  const far = R.offsetPoint(R.offsetPoint(START, 0, 120), -Math.PI / 2, 350);
  const u = t.step(far);
  assert.strictEqual(u.offRouteEvent, 'warn');
});

test('before reaching the line the runner is approaching, not off route', () => {
  const t = setup();
  const away = R.offsetPoint(START, Math.PI, 400);
  for (let i = 0; i < 4; i++) {
    const u = t.step(away);
    assert.strictEqual(u.status, 'approach');
    assert.strictEqual(u.offRouteEvent, null);
    assert.strictEqual(u.speak.length, 0);
  }
  assert.strictEqual(t.step(START).status, 'on');
});

test('an out and back does not jump to the way home', () => {
  const out = [];
  for (let i = 0; i <= 50; i++) out.push(R.offsetPoint(START, 0, i * 10));
  const back = out.slice(0, -1).reverse();
  const points = [...out, ...back];
  const route = {
    id: 'ob', name: 'OB', points, distanceMeters: 1000,
    steps: [
      { instruction: 'Head north', distanceMeters: 500, startIndex: 0 },
      { instruction: 'Make a U-turn', distanceMeters: 500, startIndex: 50 },
    ],
  };
  const t = setup(route);
  let u;
  for (let m = 0; m <= 300; m += 10) u = t.step(R.offsetPoint(START, 0, m));
  assert.ok(u.alongMeters < 320, 'outbound progress, not return leg: ' + u.alongMeters);
  assert.strictEqual(u.next.turn.kind, 'u_turn');
});

test('GPS jitter never moves progress backwards', () => {
  const t = setup();
  t.step(R.offsetPoint(START, 0, 200));
  const u = t.step(R.offsetPoint(START, 0, 190));
  assert.ok(u.alongMeters >= 199, String(u.alongMeters));
});

test('rejoin: a leg back to the line, then the rest of the route with its turns', async () => {
  const route = lRoute();
  const pos = R.offsetPoint(R.offsetPoint(START, 0, 150), -Math.PI / 2, 200);
  const fetchLeg = async (from, to) => ({
    points: [from, to], distanceMeters: R.distanceMeters(from, to), durationSec: 100,
    steps: [{ instruction: 'Head east', distanceMeters: 200, startIndex: 0 }, { instruction: 'Arrive at destination', distanceMeters: 0, startIndex: 1 }],
  });
  const re = await G.buildRejoinRoute(route, 100, pos, fetchLeg);
  assert.ok(re);
  assert.ok(R.distanceMeters(re.points[0], pos) < 1, 'starts where the runner is');
  assert.ok(R.distanceMeters(re.points[re.points.length - 1], route.points[route.points.length - 1]) < 1, 'ends at the original end');
  const cum = G.cumulativeMeters(re.points);
  const turns = G.routeTurns(re, cum);
  assert.strictEqual(turns.length, 1);
  assert.strictEqual(turns[0].kind, 'right');
  assert.ok(Math.abs(turns[0].atMeters - (200 + 350)) < 15, String(turns[0].atMeters));
  assert.strictEqual(await G.buildRejoinRoute(route, 100, pos, async () => null), null);
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; }
  }
  console.log(process.exitCode ? `route guidance tests: ${passed}/${queue.length} passed` : `route guidance tests: all ${passed} passed`);
})();
