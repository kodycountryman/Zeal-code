// Tests for the voice: which voice, what is said and when. Run: npm run audit:runs
const assert = require('assert');
const { require: req } = require('./harness.js');
const W = req('services/voiceWording.ts');
const P = req('services/voicePick.ts');

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } };

const MILE = 1609.344;
const prefs = (over = {}) => ({
  audioCueSplits: true, audioCueHalf: false, audioCueQuarter: false, audioCueEveryMinute: false,
  audioCueCurrentPace: false, audioCueRemaining: false, ...over,
});
const input = (over = {}) => ({
  meters: 0, seconds: 0, units: 'imperial', goalMeters: null, currentPaceSecondsPerMeter: null,
  split: null, prefs: prefs(), ...over,
});
/** Run at 10:00 per mile and collect everything said. */
const run = (miles, over = {}) => {
  let state = W.NEW_RUN_CUE_STATE;
  let splits = 0;
  const said = [];
  for (let s = 1; s <= miles * 600; s++) {
    const meters = (s / 600) * MILE + 0.001;
    const done = Math.floor(meters / MILE);
    const split = done > splits ? { index: done, paceSecondsPerMeter: 600 / MILE } : null;
    splits = done;
    const out = W.runCallout(state, input({ meters, seconds: s, split, ...over }));
    state = out.state;
    if (out.text) said.push(out.text);
  }
  return said;
};

test('durations read naturally', () => {
  assert.strictEqual(W.spokenDuration(495), '8 minutes 15 seconds');
  assert.strictEqual(W.spokenDuration(60), '1 minute');
  assert.strictEqual(W.spokenDuration(3720), '1 hour 2 minutes');
  assert.strictEqual(W.spokenDuration(0), '0 seconds');
});
test('essentials say only the miles', () => {
  assert.deepStrictEqual(run(2), ['Mile 1. Pace, 10 minutes.', 'Mile 2. Pace, 10 minutes.']);
});
test('half marks fill in between miles', () => {
  assert.deepStrictEqual(run(2, { prefs: prefs({ audioCueHalf: true }) }),
    ['Half a mile.', 'Mile 1. Pace, 10 minutes.', '1 and a half miles.', 'Mile 2. Pace, 10 minutes.']);
});
test('quarters include halves, and each mark is said once', () => {
  assert.deepStrictEqual(run(1, { prefs: prefs({ audioCueQuarter: true }) }),
    ['A quarter mile.', 'Half a mile.', 'Three quarters of a mile.', 'Mile 1. Pace, 10 minutes.']);
});
test('with miles off, half marks cover the whole miles', () => {
  assert.deepStrictEqual(run(1, { prefs: prefs({ audioCueSplits: false, audioCueHalf: true }) }),
    ['Half a mile.', '1 mile.']);
});
test('every minute stays quiet when a distance mark lands on it', () => {
  const said = run(1, { prefs: prefs({ audioCueEveryMinute: true }) });
  assert.strictEqual(said.length, 10);
  assert.strictEqual(said[0], '1 minute. 0.1 miles.');
  assert.strictEqual(said[9], 'Mile 1. Pace, 10 minutes.');
});
test('pace and distance left are added to a callout', () => {
  const said = run(1, { goalMeters: 3 * MILE, currentPaceSecondsPerMeter: 540 / MILE,
    prefs: prefs({ audioCueCurrentPace: true, audioCueRemaining: true }) });
  assert.strictEqual(said[0], 'Mile 1. Pace, 10 minutes. Current pace, 9 minutes per mile. 2 miles to go.');
});
test('run summary', () => {
  assert.strictEqual(W.runSummaryLine(2 * MILE, 1200, 'imperial'),
    'Run complete. 2 miles in 20 minutes. Average pace, 10 minutes per mile. Nice work.');
  assert.strictEqual(W.runSummaryLine(0, 30, 'metric'), 'Run complete. 0 kilometers in 30 seconds. Nice work.');
});

const order = [{ id: 'a', name: 'Bench Press' }, { id: 'b', name: 'Pull-Up' }];
const p = (done, total = 3, completed = false) => ({ done, total, completed });
test('a set, then the next exercise after the last one', () => {
  assert.deepStrictEqual(W.workoutProgressCues({ a: p(0), b: p(0) }, { a: p(1), b: p(0) }, order),
    { setDone: 'Set 1 of 3 done.', nextExercise: null });
  assert.deepStrictEqual(W.workoutProgressCues({ a: p(2), b: p(0) }, { a: p(3), b: p(0) }, order),
    { setDone: 'Set 3 of 3 done.', nextExercise: 'Next up, Pull-Up.' });
});
test('unticking, a whole block logged and the last exercise stay quiet', () => {
  const quiet = { setDone: null, nextExercise: null };
  assert.deepStrictEqual(W.workoutProgressCues({ a: p(2) }, { a: p(1) }, order), quiet);
  assert.deepStrictEqual(W.workoutProgressCues({ a: p(0), b: p(0) }, { a: p(3), b: p(3) }, order), quiet);
  assert.strictEqual(W.workoutProgressCues({ a: p(3), b: p(2) }, { a: p(3), b: p(3) }, order).nextExercise, null);
});
test('workout summary', () => {
  assert.strictEqual(W.workoutSummaryLine(2880, 22), 'Workout complete. 48 minutes, 22 sets. Nice work.');
});

const v = (identifier, name, language = 'en-US', quality = 'Default') => ({ identifier, name, language, quality });
test('premium beats enhanced beats standard; robots are never offered', () => {
  const voices = [
    v('com.apple.voice.compact.en-US.Samantha', 'Samantha'),
    v('com.apple.voice.enhanced.en-US.Evan', 'Evan', 'en-US', 'Enhanced'),
    v('com.apple.voice.premium.en-GB.Serena', 'Serena', 'en-GB', 'Enhanced'),
    v('com.apple.speech.synthesis.voice.Zarvox', 'Zarvox'),
    v('com.apple.voice.premium.fr-FR.Amelie', 'Amelie', 'fr-FR'),
  ];
  assert.deepStrictEqual(P.usableVoices(voices).map(x => x.name), ['Serena', 'Evan', 'Samantha']);
  assert.strictEqual(P.bestVoice(voices).name, 'Serena');
  assert.strictEqual(P.bestVoice([voices[0]]), null, 'only standard voices: leave it to the system');
});

console.log(`voice: ${passed} tests passed`);
