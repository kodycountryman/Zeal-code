// Tests for run/walk intervals. Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const W = req('services/runWalk.ts');
const { intervalEngine: engine } = req('services/intervalEngine.ts');

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

const step = (seconds) => ({ measure: 'time', seconds, meters: 400 });
const settings = (over = {}) => ({ run: step(60), walk: step(120), rounds: null, ...over });
const now = () => engine.getSnapshot();
const label = () => now().currentSegment?.label;
const tickTo = (from, to, speed = 2) => { for (let t = from; t <= to; t++) engine.tick(t, t * speed); };

test('open-ended alternates run and walk for as long as the run lasts', () => {
  engine.loadRunWalk(settings(), 'imperial');
  assert.strictEqual(label(), 'Run 1:00');
  tickTo(0, 59);
  assert.strictEqual(label(), 'Run 1:00');
  tickTo(60, 60);
  assert.strictEqual(label(), 'Walk 2:00');
  tickTo(61, 1800);
  assert.strictEqual(now().isComplete, false);
  assert.strictEqual(now().currentSegment.repNumber, 11);
  assert.strictEqual(now().nextSegment.name, 'Walk');
});
test('set rounds finish and stay finished', () => {
  engine.loadRunWalk(settings({ rounds: 2 }), 'imperial');
  tickTo(0, 359);
  assert.strictEqual(now().isComplete, false);
  tickTo(360, 500);
  assert.strictEqual(now().isComplete, true);
  assert.deepStrictEqual(engine.getResults(500, 1000).map(r => `${r.name} ${r.round} ${r.durationSeconds}`),
    ['Run 1 60', 'Walk 1 120', 'Run 2 60', 'Walk 2 120']);
});
test('late ticks do not push later switches back', () => {
  engine.loadRunWalk(settings(), 'imperial');
  engine.tick(63, 100);
  assert.strictEqual(label(), 'Walk 2:00');
  assert.strictEqual(now().remainingInCurrentSec, 117);
  engine.tick(200, 400);
  assert.strictEqual(label(), 'Run 1:00', 'a long gap catches up');
});
test('a distance step switches on distance, not time', () => {
  engine.loadRunWalk(settings({ run: { measure: 'distance', seconds: 60, meters: 400 } }), 'imperial');
  engine.tick(500, 399);
  assert.strictEqual(now().currentSegment.name, 'Run');
  engine.tick(501, 401);
  assert.strictEqual(now().currentSegment.name, 'Walk');
  assert.strictEqual(engine.getResults(501, 401)[0].distanceMeters, 401);
});
test('splits include the unfinished interval, unless it barely started', () => {
  engine.loadRunWalk(settings(), 'imperial');
  tickTo(0, 90);
  assert.deepStrictEqual(engine.getResults(90, 180).map(r => r.durationSeconds), [60, 30]);
  assert.strictEqual(engine.getResults(62, 124).length, 1);
});
test('reset clears the intervals', () => {
  engine.loadRunWalk(settings(), 'imperial');
  tickTo(0, 20);
  engine.reset();
  assert.strictEqual(engine.hasIntervals(), false);
  assert.strictEqual(engine.getResults(20, 40).length, 0);
});
test('spoken cues and summaries read naturally', () => {
  const s = settings({ run: { measure: 'time', seconds: 90, meters: 400 }, walk: { measure: 'distance', seconds: 60, meters: 402.336 } });
  assert.strictEqual(W.switchCue(W.runWalkSegment(s, 0, 'imperial'), 'imperial'), 'Run. 1 minute 30 seconds.');
  assert.strictEqual(W.switchCue(W.runWalkSegment(s, 1, 'imperial'), 'imperial'), 'Walk. a quarter mile.');
  assert.strictEqual(W.runWalkSummary({ ...s, rounds: 8 }, 'imperial'), 'Run 1:30 · Walk 0.25 mi · 8 rounds');
  assert.strictEqual(W.presetIndex(settings({ ...W.presetSteps(2) })), 2);
  assert.strictEqual(W.presetIndex(s), -1);
});

console.log(`run/walk: ${passed} tests passed`);

// Typed goals
{
  const G = req('services/runGoal.ts');
  const t2 = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };
  t2('typed distance goes past the slider max', () => assert.strictEqual(G.parseGoalInput('distance', '50', 'imperial'), 50));
  t2('typed pace reads m:ss and whole minutes', () => {
    assert.strictEqual(G.parseGoalInput('pace', '8:30', 'imperial'), 510);
    assert.strictEqual(G.parseGoalInput('pace', '9', 'imperial'), 540);
  });
  t2('typed time takes minutes and ignores junk', () => {
    assert.strictEqual(G.parseGoalInput('time', '240', 'metric'), 240);
    assert.strictEqual(G.parseGoalInput('time', 'abc', 'metric'), null);
    assert.strictEqual(G.parseGoalInput('distance', '0', 'metric'), null);
  });
}
