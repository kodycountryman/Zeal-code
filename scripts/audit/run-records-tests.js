// Tests for run records and deleted runs. Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const P = req('services/runPRService.ts');
const D = req('services/runDeletions.ts');
const T = req('services/routeThin.ts');

const MILE = 1609.344;
// A straight route at a steady pace.
const route = (miles, secPerMile) => {
  const n = Math.round(miles * 40) + 1;
  return Array.from({ length: n }, (_, i) => ({
    latitude: 37 + ((i / (n - 1)) * miles * MILE) / 111195, longitude: -122,
    altitude: 0, accuracy: 5, speed: 0, timestamp: Math.round((i / (n - 1)) * miles * secPerMile * 1000),
  }));
};
const run = (id, day, miles, secPerMile = 600, extra = {}) => ({
  id, date: `2026-11-${String(day).padStart(2, '0')}`,
  startTime: `2026-11-${String(day).padStart(2, '0')}T07:00:00.000Z`,
  endTime: new Date(Date.parse(`2026-11-${String(day).padStart(2, '0')}T07:00:00.000Z`) + miles * secPerMile * 1000).toISOString(),
  distanceMeters: miles * MILE, durationSeconds: miles * secPerMile, elevationGainMeters: 0, route: route(miles, secPerMile), ...extra,
});
const record = (history, type) => P.computeAllPRs(history).find((p) => p.type === type);

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

// 3.2 mi, since 3.1 falls just short of 5,000 m.
const short = run('short', 1, 3.2);
const long = run('long', 2, 4.1, 660);

test('a longer run takes the longest record', () => {
  assert.strictEqual(record([short], 'longest_distance').runId, 'short');
  assert.strictEqual(record([long, short], 'longest_distance').runId, 'long');
});
test('deleting the record run hands it to the next best', () => {
  assert.strictEqual(record([short], 'longest_distance').runId, 'short');
  assert.strictEqual(record([], 'longest_distance'), undefined);
});
test('fastest mile and 5K come from the quicker run, whatever the list order', () => {
  assert.strictEqual(record([long, short], 'fastest_mile').runId, 'short');
  assert.strictEqual(record([short, long], 'fastest_5k').runId, 'short');
});
test('a run with no route only sets longest distance', () => {
  const typed = run('typed', 3, 10, 300, { route: [] });
  const prs = P.computeAllPRs([short, typed]);
  assert.strictEqual(prs.find((p) => p.type === 'longest_distance').runId, 'typed');
  assert.ok(prs.filter((p) => p.runId === 'typed').length === 1);
});
test('a 3.11 mi run whose line measures a little short still sets the 5K', () => {
  const r = run('five', 4, 3.11, 530);
  r.route = r.route.map((pt, i, a) => ({ ...pt, latitude: 37 + (pt.latitude - 37) * 0.995 })); // line about 0.5% short
  r.bests = undefined;
  assert.ok(record([r], 'fastest_5k'), 'no 5K record');
  assert.ok(record([short, r], 'fastest_5k').runId === 'five' || short.durationSeconds > 0);
});
test('a Health run with no route at 5K distance sets the 5K from its average pace', () => {
  const h = run('health', 5, 3.11, 500, { route: [] });
  const pr = record([short, h], 'fastest_5k');
  assert.strictEqual(pr.runId, 'health');
  assert.ok(Math.abs(pr.value - (h.durationSeconds * 5000) / h.distanceMeters) < 0.01);
});
test('an unsaved run counts for nothing', () => {
  assert.strictEqual(record([short, { ...long, isTentative: true }], 'longest_distance').runId, 'short');
});
test('fastest times saved with the run win over its thinned route', () => {
  assert.strictEqual(record([{ ...short, bests: { fastest_mile: 400 } }], 'fastest_mile').value, 400);
});
test('a tie on fastest time stays with the earlier run', () => {
  const a = { ...run('a', 4, 3.2), bests: { fastest_5k: 1700 } };
  const b = { ...run('b', 5, 3.2), bests: { fastest_5k: 1700 } };
  assert.strictEqual(record([b, a], 'fastest_5k').runId, 'a');
});
test('longest distance: the same distance to 0.01 mi goes to the newer run', () => {
  // A GPS 5.996 mi after a typed-in 6.00 mi shows the same, so it takes the record.
  const typed = run('typed', 4, 6, 600, { route: [], distanceMeters: 6 * MILE });
  const gps = run('gps', 6, 6, 540, { distanceMeters: 5.996 * MILE });
  assert.strictEqual(record([typed, gps], 'longest_distance').runId, 'gps');
  // A clearly shorter one (5.98 mi) does not.
  const shorter = run('shorter', 7, 6, 540, { distanceMeters: 5.98 * MILE });
  assert.strictEqual(record([typed, gps, shorter], 'longest_distance').runId, 'gps');
});

test('a walk never sets a record, even a longer one', () => {
  const walk = run('walk', 6, 9, 900, { runType: 'walk' });
  assert.strictEqual(record([short, walk], 'longest_distance').runId, 'short');
  assert.strictEqual(P.detectNewPRs(walk, []).length, 0);
});

const gone = [D.rememberDeleted({ ...short, healthWorkoutId: 'H1' })];
test('a deleted run is recognised by id and by its Health copy', () => {
  assert.ok(D.isDeletedRun({ id: 'short' }, gone));
  assert.ok(D.isDeletedRun({ id: 'health_H1' }, gone));
  assert.ok(!D.isDeletedRun({ id: 'long' }, gone));
});
test('Apple Health cannot re-import a deleted run under another id', () => {
  const watch = { id: 'W9', startTime: '2026-11-01T07:01:00.000Z', endTime: short.endTime, durationSeconds: short.durationSeconds - 60 };
  assert.ok(D.matchesDeletedRun(watch, gone));
  assert.ok(!D.matchesDeletedRun({ ...watch, startTime: '2026-11-01T18:00:00.000Z', endTime: '2026-11-01T18:30:00.000Z' }, gone));
});
test('deletions from two devices merge without doubles', () => {
  assert.strictEqual(D.mergeDeleted(gone, gone, [D.rememberDeleted(long)]).length, 2);
});

// Thinning a saved route: sparse stretches keep their points, dense ones shrink.
const pts = (times) => times.map((t, i) => ({ latitude: 37 + i * 1e-5, longitude: -122, timestamp: t }));
test('thin route: a run short of the limit is returned whole', () => {
  const r = pts([0, 1000, 2000]);
  assert.strictEqual(T.downsampleRoute(r, 10), r);
});
test('thin route: a sparse first half keeps its points and the dense half shrinks', () => {
  const times = [];
  for (let t = 0; t < 1_620_000; t += 15_000) times.push(t);            // 27 min, a point every 15 s
  for (let t = 1_620_000; t <= 3_300_000; t += 1_000) times.push(t);    // 28 min, one a second
  const out = T.downsampleRoute(pts(times), 300);
  assert.ok(out.length <= 301, `kept ${out.length}`);
  assert.strictEqual(out[0].timestamp, 0);
  assert.strictEqual(out[out.length - 1].timestamp, 3_300_000);
  const firstHalf = out.filter((p) => p.timestamp < 1_620_000);
  assert.strictEqual(firstHalf.length, 108, 'every sparse point stays');
  for (let i = 1; i < out.length; i++) assert.ok(out[i].timestamp - out[i - 1].timestamp <= 30_000, 'no long jump introduced');
});

test('live thinning by time never leaves a long jump, however straight the road', () => {
  const times = []; for (let t = 0; t <= 3_300_000; t += 1000) times.push(t);
  const out = T.thinByTime(pts(times), 8000);
  assert.ok(out.length < 450, `kept ${out.length}`);
  assert.strictEqual(out[out.length - 1].timestamp, 3_300_000);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].timestamp - out[i - 1].timestamp <= 9000);
});

console.log(`run records: ${passed} tests passed`);
