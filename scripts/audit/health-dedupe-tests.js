// Tests for the smart Apple Health pull. Run: node scripts/audit/health-dedupe-tests.js
const assert = require('assert');
const { require: req } = require('./harness.js');
const D = req('services/healthDedupe.ts');

const T = (h, m = 0) => new Date(2026, 11, 1, h, m).getTime();
const span = (sh, sm, eh, em) => ({ start: T(sh, sm), end: T(eh, em) });

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

test('same session: watch and Zeal start a minute apart', () => assert.ok(D.isSameSession(span(6, 0, 7, 0), span(6, 1, 6, 58))));
test('same session: watch recorded the whole hour, Zeal only the last 40 minutes', () => assert.ok(D.isSameSession(span(6, 0, 7, 0), span(6, 20, 7, 0))));
test('same session: starts within 10 minutes even with little overlap', () => assert.ok(D.isSameSession(span(6, 0, 6, 30), span(6, 8, 6, 12))));
test('different sessions: morning run vs evening lift', () => assert.ok(!D.isSameSession(span(6, 0, 6, 45), span(18, 0, 19, 0))));
test('different sessions: back to back, no overlap', () => assert.ok(!D.isSameSession(span(6, 0, 6, 45), span(7, 0, 7, 40))));
test('different sessions: a short walk after a long lift only touches the end', () => assert.ok(!D.isSameSession(span(6, 0, 7, 0), span(6, 55, 7, 30))));
test('zero-length spans never match', () => assert.ok(!D.isSameSession({ start: 5, end: 5 }, span(6, 0, 7, 0))));

test('Zeal-written workouts are recognised by bundle id and name', () => {
  assert.ok(D.isZealSource('com.kodycountryman.zealplus', 'Zeal+'));
  assert.ok(D.isZealSource('com.kodycountryman.zealplus.LiveActivity', null));
  assert.ok(D.isZealSource(null, 'Zeal+'));
  assert.ok(!D.isZealSource('com.apple.health', 'Kody’s Apple Watch'));
  assert.ok(!D.isZealSource('com.garmin.connect.mobile', 'Connect'));
});

test('runs need a distance; a running workout with none is just a workout', () => {
  assert.strictEqual(D.importKind('Running', 5000), 'run');
  assert.strictEqual(D.importKind('Running', 0), 'workout');
  assert.strictEqual(D.importKind('Running', undefined), 'workout');
  assert.strictEqual(D.importKind('Walking', 3000), 'workout');
  assert.strictEqual(D.importKind('TraditionalStrengthTraining', undefined), 'workout');
});

test('trivial: under 5 minutes, and walks under 15', () => {
  assert.ok(D.isTrivial('Running', 3));
  assert.ok(D.isTrivial('Walking', 12));
  assert.ok(!D.isTrivial('Walking', 20));
  assert.ok(!D.isTrivial('Yoga', 10));
});

test('undated Zeal logs: same day and similar length match', () => {
  assert.ok(D.matchesUndatedLog('2026-12-01', 45, '2026-12-01', 50));
  assert.ok(!D.matchesUndatedLog('2026-12-01', 45, '2026-12-02', 45));
  assert.ok(!D.matchesUndatedLog('2026-12-01', 20, '2026-12-01', 60));
});

console.log(`health dedupe: ${passed} tests passed`);
