const test = require('node:test');
const assert = require('node:assert/strict');
const { require: load } = require('./harness.js');
const { journalEntries, journalWeek, upcomingSession } = load('services/communityJournal.ts');

const monday = '2026-12-14';
const lift = { id: 'x', date: monday, workoutName: 'Upper', duration: 35, notes: 'private', partnerName: 'Pat' };
const run = { id: 'x', date: monday, startTime: monday + 'T11:00:00Z', durationSeconds: 900, distanceMeters: 2600, route: [1, 2] };

test('empty and run-only histories are valid and omit sensitive fields', () => {
  assert.deepEqual(journalWeek(journalEntries([], []), monday), { count: 0, minutes: 0, days: 0 });
  assert.deepEqual(journalEntries([], [run]), [{ id: 'x', date: monday, sport: 'run', title: 'Run', minutes: 15, meters: 2600 }]);
  assert.deepEqual(journalEntries([lift], [])[0], { id: 'x', date: monday, sport: 'workout', title: 'Upper', minutes: 35 });
});

test('duplicate imports and repeated sync do not erase distinct same-day activities', () => {
  const imported = { ...run, healthWorkoutId: 'h' };
  const entries = journalEntries([lift, lift], [imported, { ...imported, id: 'y' }]);
  assert.deepEqual(entries.map(e => e.sport), ['run', 'workout']);
  assert.deepEqual(journalWeek(entries, monday), { count: 2, minutes: 50, days: 1 });
});

test('uses local calendar weeks and excludes future records', () => {
  const rows = journalEntries([lift, { ...lift, id: 's', date: '2026-12-13' }, { ...lift, id: 'f', date: '2026-12-21' }], []);
  assert.deepEqual(journalWeek(rows, '2026-12-20'), { count: 1, minutes: 35, days: 1 });
  assert.equal(journalWeek(rows, '2026-12-21').count, 1);
});

test('long histories sort newest first without changing the originals', () => {
  const runs = Array.from({ length: 3000 }, (_, i) => ({ ...run, id: String(i), date: new Date(2017, 0, 1 + i, 12).toISOString().slice(0, 10) }));
  const result = journalEntries([], runs);
  assert.equal(result[0].id, '2999');
  assert.equal(result.length, 3000);
  assert.equal(runs[0].id, '0');
});

test('next planned session respects rest days and manual schedule priority', () => {
  const plan = { weeks: [{ days: [
    { date: monday, session_type: 'Today' },
    { date: '2026-12-15', is_rest: true },
    { date: '2026-12-16', activity_type: 'run', session_type: 'Easy run' },
  ] }] };
  assert.equal(upcomingSession(monday, [], [null]), null);
  assert.equal(upcomingSession(monday, [], [plan]).sport, 'run');
  assert.equal(upcomingSession(monday, [{ date: '2026-12-16', split: 'Push' }], [plan]).title, 'Push');
});

test('Run has its own destination with Community off and on', () => {
  const { dockDestinations, destinationKey } = load('components/dock/destinations.ts');
  const keys = (...args) => dockDestinations(...args).map(tab => tab.key);
  assert.deepEqual(keys(false, false, false), ['home', 'train', 'run']);
  assert.deepEqual(keys(true, false, false), ['home', 'community', 'train', 'run']);
  assert.deepEqual(keys(true, true, false), ['home', 'train']);
  // A live run hides Train, unless a workout is going too or Train is on screen.
  assert.deepEqual(keys(true, false, true), ['home', 'run']);
  assert.deepEqual(keys(false, false, true), ['home', 'run']);
  assert.deepEqual(keys(false, true, true), ['home', 'train', 'run']);
  assert.deepEqual(keys(false, false, true, true), ['home', 'train', 'run']);
  assert.equal(destinationKey('/workout'), 'train');
  assert.equal(destinationKey('/run'), 'run');
});
