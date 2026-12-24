// Flyover data tests. Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const F = req('services/flyover.ts');

const MILE = 1609.344;
let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

// A run along `shape(meters) -> [east, north]` in meters, at `paceAt(meters)` seconds per meter.
function run({ meters = 5000, shape = (m) => [m, 0], paceAt = () => 0.3, altAt = (m) => 20 + 10 * Math.sin(m / 400), every = 10, pauseAt = null, pause = 0, extra = {} } = {}) {
  const lat0 = 40, lon0 = -100, t0 = new Date(2026, 11, 20, 6, 45).getTime();
  const route = [];
  let t = 0, paused = 0;
  for (let m = 0; m <= meters; m += every) {
    if (pauseAt !== null && m >= pauseAt && !paused) paused = pause;
    const [e, n] = shape(m);
    route.push({ latitude: lat0 + n / 111195, longitude: lon0 + e / (111195 * Math.cos((lat0 * Math.PI) / 180)), altitude: altAt(m), timestamp: t0 + (t + paused) * 1000, accuracy: 5, speed: null, pace: null });
    t += every * paceAt(m);
  }
  const duration = t - every * paceAt(meters);
  const splits = [];
  for (let i = 1; i * MILE <= meters; i++) {
    let s = 0; for (let m = (i - 1) * MILE; m < i * MILE; m += 1) s += paceAt(m);
    splits.push({ index: i, unit: 'imperial', distanceMeters: MILE, durationSeconds: s, paceSecondsPerMeter: s / MILE, elevationChangeMeters: 0, averageHeartRate: null });
  }
  return { id: 'x', date: '2026-12-20', startTime: new Date(t0).toISOString(), endTime: new Date(t0 + (t + pause) * 1000).toISOString(), durationSeconds: duration, pausedSeconds: pause, distanceMeters: meters, averagePaceSecondsPerMeter: duration / meters, bestPaceSecondsPerMeter: 0.25, elevationGainMeters: 60, elevationLossMeters: 60, route, splits, splitUnit: 'imperial', calories: 400, averageHeartRate: 150, maxHeartRate: 170, runType: 'free', source: 'gps', rating: null, feelingLevel: null, notes: '', ...extra };
}
const loop = (r) => (m) => [r * Math.sin(m / r), r * (1 - Math.cos(m / r))];

test('the counters end on the run\'s own distance and time', () => {
  const log = run({ extra: { distanceMeters: 5120 } });
  const p = F.buildFlyover(log).points;
  assert.ok(Math.abs(p[p.length - 1].d - 5120) < 0.5);
  assert.ok(Math.abs(p[p.length - 1].t - log.durationSeconds) < 0.5);
  assert.strictEqual(p[0].d, 0);
});
test('distance and time never go backward', () => {
  const p = F.buildFlyover(run({ shape: loop(800), paceAt: (m) => 0.3 + 0.08 * Math.sin(m / 300) })).points;
  for (let i = 1; i < p.length; i++) { assert.ok(p[i].d > p[i - 1].d); assert.ok(p[i].t >= p[i - 1].t); }
});
test('a pause is left out and does not show as a slow stretch', () => {
  const p = F.buildFlyover(run({ pauseAt: 2500, pause: 600 })).points;
  assert.ok(p.every((x) => Math.abs(x.heat - 0.5) < 0.15), 'steady run stays near the middle color');
  assert.ok(Math.abs(p[p.length - 1].t - 1500) < 2);
});
test('fast parts are hot and slow parts are cool', () => {
  const p = F.buildFlyover(run({ paceAt: (m) => (m < 2500 ? 0.36 : 0.26) })).points;
  assert.ok(p[Math.floor(p.length * 0.25)].heat < 0.2);
  assert.ok(p[Math.floor(p.length * 0.75)].heat > 0.8);
});
test('mile marks match the splits, with one fastest', () => {
  const s = F.buildFlyover(run({ meters: 5000, paceAt: (m) => (m > MILE && m < 2 * MILE ? 0.27 : 0.32) }));
  assert.deepStrictEqual(s.marks.map((m) => m.title), ['Mile 1', 'Mile 2', 'Mile 3']);
  assert.deepStrictEqual(s.marks.map((m) => m.best), [false, true, false]);
  assert.strictEqual(s.marks[1].detail, '7:15');
});
test('a leftover split is not a mile', () => {
  const log = run({ meters: 2000 });
  log.splits.push({ index: 2, unit: 'imperial', distanceMeters: 390, durationSeconds: 90, paceSecondsPerMeter: 0.2, elevationChangeMeters: 0, averageHeartRate: null });
  assert.strictEqual(F.buildFlyover(log).marks.length, 1);
});
test('hidden ends stay outside the circle around the start and the finish', () => {
  for (const shape of [(m) => [m, 0], loop(800), (m) => [m < 2500 ? m : 5000 - m, 0]]) {
    const log = run({ shape });
    const all = F.buildFlyover(log).points;
    const cut = F.buildFlyover(log, { hideEnds: true }).points;
    for (const end of [all[0], all[all.length - 1]]) for (const p of cut) assert.ok(F.metersBetween(end, p) > F.HIDE_RADIUS_M);
    assert.ok(cut[0].d > 150, 'the distance starts where the video starts');
  }
});
test('laps that keep passing the start cannot be hidden', () => {
  assert.strictEqual(F.buildFlyover(run({ shape: loop(400), meters: 10000 }), { hideEnds: true }), null);
  assert.strictEqual(F.buildFlyover(run({ shape: loop(64), meters: 5000 }), { hideEnds: true }), null);
});
test('no flyover without a route', () => {
  assert.strictEqual(F.canFlyover({ route: [], distanceMeters: 5000 }), false);
  assert.strictEqual(F.buildFlyover(run({ meters: 100 })), null);
  // Standing still while the distance came from a treadmill.
  assert.strictEqual(F.buildFlyover(run({ shape: () => [0, 0] })), null);
});
test('missing heights and broken times still work', () => {
  const log = run();
  log.route.forEach((p) => { p.altitude = null; p.timestamp = 0; });
  const s = F.buildFlyover(log);
  assert.ok(s.points.every((p) => p.alt === null && p.heat === 0.5 && Number.isFinite(p.t)));
  assert.ok(!s.stats.some((x) => x.label === 'Climb'));
});
test('long runs stay light and every number is real', () => {
  const s = F.buildFlyover(run({ meters: 42195, shape: loop(5000), every: 21 }));
  assert.ok(s.points.length <= 1200);
  assert.ok(s.points.every((p) => [p.lat, p.lon, p.alt, p.d, p.t, p.pace, p.heat].every(Number.isFinite)));
  assert.strictEqual(s.marks.length, 26);
});
test('titles, sky hour and record line', () => {
  const s = F.buildFlyover(run(), { record: 'Fastest 5K' });
  assert.strictEqual(s.title, 'Morning run');
  assert.strictEqual(s.startHour, 6.75);
  assert.strictEqual(s.badge, 'New record: Fastest 5K');
  assert.strictEqual(F.buildFlyover(run({ extra: { runType: 'walk' } })).title, 'Walk');
});

console.log(`flyover: ${passed} passed`);
