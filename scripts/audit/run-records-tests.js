// Tests for run records and deleted runs. Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const P = req('services/runPRService.ts');
const D = req('services/runDeletions.ts');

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
test('an unsaved run counts for nothing', () => {
  assert.strictEqual(record([short, { ...long, isTentative: true }], 'longest_distance').runId, 'short');
});
test('fastest times saved with the run win over its thinned route', () => {
  assert.strictEqual(record([{ ...short, bests: { fastest_mile: 400 } }], 'fastest_mile').value, 400);
});
test('a tie stays with the earlier run', () => {
  assert.strictEqual(record([run('b', 5, 3), run('a', 4, 3)], 'longest_distance').runId, 'a');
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

console.log(`run records: ${passed} tests passed`);
