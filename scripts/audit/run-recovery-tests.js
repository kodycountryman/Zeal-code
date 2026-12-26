// A run must survive the app closing. Run: node scripts/audit/run-recovery-tests.js
const assert = require('assert');
const Module = require('module');
const store = new Map();
let task = false;
const mocks = {
  'react-native': { Platform: { OS: 'ios' } },
  '@react-native-async-storage/async-storage': { __esModule: true, default: {
    getItem: async (k) => (store.has(k) ? store.get(k) : null), setItem: async (k, v) => { store.set(k, v); }, removeItem: async (k) => { store.delete(k); } } },
  'expo-task-manager': { isTaskDefined: () => false, defineTask: () => {} },
  'expo-location': { Accuracy: { BestForNavigation: 6 }, ActivityType: { Fitness: 3 },
    requestForegroundPermissionsAsync: async () => ({ status: 'granted' }), getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
    requestBackgroundPermissionsAsync: async () => ({ status: 'granted' }), getBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
    watchPositionAsync: async (_o, fn) => { mocks.onLocation = fn; return { remove() { mocks.onLocation = null; } }; },
    hasStartedLocationUpdatesAsync: async () => task, startLocationUpdatesAsync: async () => { task = true; }, stopLocationUpdatesAsync: async () => { task = false; } },
};
const load = Module._load;
Module._load = function (id, ...rest) { return mocks[id] ?? load.call(this, id, ...rest); };
const { require: req } = require('./harness.js');
// A clock we move by hand, set before the app loads.
let clock = Date.UTC(2026, 11, 26, 15);
Date.now = () => clock;
const { runTrackingService: T } = req('services/runTrackingService.ts');
const { appendBackgroundPoints } = req('services/runBackgroundBuffer.ts');

// A runner heading north at 3 m/s.
let metres = 0;
const at = (m) => ({ coords: { latitude: 40 + m / 111320, longitude: -100, altitude: 0, accuracy: 5, speed: 3 }, timestamp: clock });
const flat = (l) => ({ ...l.coords, timestamp: l.timestamp });
/** Run for some seconds. `live` feeds the app, `buffer` feeds the background task. */
async function go(seconds, { live = true, buffer = true } = {}) {
  const held = [];
  for (let i = 0; i < seconds; i++) { clock += 1000; metres += 3; const p = at(metres); if (live && mocks.onLocation) mocks.onLocation(p); held.push(flat(p)); }
  if (buffer) await appendBackgroundPoints(held);
}
const near = (a, b, by, msg) => assert.ok(Math.abs(a - b) <= by, `${msg}: got ${a}, want about ${b}`);
const dist = () => T.getSnapshot().totalDistanceMeters;
const fresh = async () => { await T.stopTracking(); T.reset(); store.clear(); metres = 0; await T.startTracking('imperial'); };

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('pausing, leaving the app and coming back keeps the run', async () => {
  await fresh(); await go(600); T.pauseTracking();
  const before = dist(), points = T.getRoute().length;
  const pace = T.getSnapshot().averagePaceSecondsPerMeter; let shown = pace;
  const stop = T.subscribe((x) => { shown = x.averagePaceSecondsPerMeter; });
  clock += 120000; await T.drainBackgroundBuffer(); stop();
  near(shown, pace, 0.01, 'average pace while paused');
  assert.strictEqual(T.getRoute().length >= points, true, `route went from ${points} to ${T.getRoute().length} points`);
  near(dist(), before, 10, 'distance');
  assert.ok(T.isPaused(), 'still paused');
});
/** Close the app mid-run and open it again later: only what was written to storage survives. */
async function closeAndReopen(savedState, { status = 'running', away = 3600 } = {}) {
  const saved = JSON.parse(JSON.stringify({ id: 'run_1', startTime: new Date(startedAt).toISOString(), status, runType: 'free', ...savedState }));
  mocks.onLocation = null; T.state.isWatching = false; T.state.watcher = null; T.reset();
  clock += away * 1000;
  await T.restoreRun(saved);
  return saved;
}
let startedAt = 0;
const begin = async () => { await fresh(); startedAt = clock; };

test('closing the app mid-run brings back distance, time, splits and route', async () => {
  await begin(); await go(1200);
  const was = { d: dist(), t: T.getElapsedSeconds(), s: T.getSplits().length, r: T.getRoute().length };
  await closeAndReopen(T.exportState());
  near(dist(), was.d, 1, 'distance'); near(T.getElapsedSeconds(), was.t, 1, 'time');
  assert.strictEqual(T.getSplits().length, was.s); assert.ok(was.s >= 2, 'two miles run');
  assert.strictEqual(T.getRoute().length, was.r);
  assert.ok(T.isPaused() && !T.isWatching(), 'waits, paused, with GPS off');
});
test('running recorded after the last saved copy is added from the background', async () => {
  await begin(); await go(600); const saved = T.exportState(); await go(25);
  await closeAndReopen(saved);
  near(dist(), 625 * 3, 12, 'distance'); near(T.getElapsedSeconds(), 625, 2, 'time');
});
test('GPS that iOS restarts when the app reopens is not counted', async () => {
  await begin(); await go(600); const saved = T.exportState();
  const real = metres; clock += 3600000; metres += 5000; await go(30, { live: false }); clock -= 3630000;
  await closeAndReopen(saved, { away: 3640 });
  near(dist(), real, 12, 'distance'); near(T.getElapsedSeconds(), 600, 2, 'time');
});
test('Resume turns GPS back on, and the gap counts as neither distance nor time', async () => {
  await begin(); await go(600); await closeAndReopen(T.exportState());
  metres += 4000; assert.ok(await T.restart()); T.resumeTracking();
  assert.ok(T.isWatching() && mocks.onLocation, 'GPS on');
  await go(300);
  near(dist(), 900 * 3, 20, 'distance'); near(T.getElapsedSeconds(), 900, 2, 'time');
  near(T.getPausedSeconds(), 3600, 5, 'paused');
  // Leaving and returning after that must not count the gap either.
  await T.drainBackgroundBuffer(); near(dist(), 900 * 3, 20, 'distance after another visit');
});
test('closing the app twice still adds up', async () => {
  await begin(); await go(600); await closeAndReopen(T.exportState());
  metres += 4000; await T.restart(); T.resumeTracking(); await go(300);
  await closeAndReopen(T.exportState());
  near(dist(), 900 * 3, 20, 'distance'); near(T.getElapsedSeconds(), 900, 3, 'time');
});
test('a run that was paused comes back at the same time and distance', async () => {
  await begin(); await go(600); T.pauseTracking(); const d = dist(); await go(60, { live: false }); 
  await closeAndReopen(T.exportState(), { status: 'paused' });
  near(dist(), d, 1, 'distance'); near(T.getElapsedSeconds(), 600, 1, 'time');
});
test('finishing without resuming ends the run when the app closed', async () => {
  await begin(); await go(600); const end = clock; await closeAndReopen(T.exportState(), { away: 86400 });
  near(T.getClosedAtMs(), end, 1500, 'end time');
});
test('moving about during a pause is never added', async () => {
  await fresh(); await go(300); T.pauseTracking(); await go(120, { live: false }); T.resumeTracking(); await go(300);
  await T.drainBackgroundBuffer(); near(dist(), 600 * 3, 15, 'distance');
});
test('a treadmill run comes back with its distance and speed', async () => {
  await T.stopTracking(); T.reset(); store.clear(); startedAt = clock; T.startTreadmillTracking('imperial', 3);
  for (let i = 0; i < 600; i++) { clock += 1000; T._onTreadmillTick(); }
  await closeAndReopen(T.exportState()); near(dist(), 1800, 5, 'distance'); assert.strictEqual(T.getTreadmillSpeed(), 3);
  assert.ok(await T.restart()); T.resumeTracking(); clock += 1000; T._onTreadmillTick(); near(dist(), 1803, 5, 'distance after resume'); await T.stopTracking();
});
test('a copy saved by an older version still opens', async () => {
  await begin(); await go(600); const { route, splits, splitUnit } = T.exportState();
  await closeAndReopen({ route, splits, splitUnit, pausedSeconds: 0, pauseStartedAt: null, source: 'gps' });
  near(dist(), 1800, 10, 'distance'); near(T.getElapsedSeconds(), 600, 5, 'time');
});
test('an empty copy never replaces one with a route', () => {
  const { losesTheRoute } = req('services/runRecovery.ts');
  assert.ok(losesTheRoute({ id: 'a', points: 133 }, { id: 'a', route: [] }));
  assert.ok(!losesTheRoute({ id: 'a', points: 133 }, { id: 'b', route: [] }), 'a new run may start empty');
  assert.ok(!losesTheRoute({ id: 'a', points: 0 }, { id: 'a', route: [] }));
});
test('intervals carry on from the same rep', () => {
  const { intervalEngine: I } = req('services/intervalEngine.ts');
  I.loadRunWalk({ run: { measure: 'time', seconds: 60, meters: 0 }, walk: { measure: 'time', seconds: 60, meters: 0 }, rounds: 4 }, 'imperial');
  I.tick(150, 400); const was = I.getSnapshot(); const saved = JSON.parse(JSON.stringify(I.exportState())); I.reset(); I.importState(saved);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(I.getSnapshot())), JSON.parse(JSON.stringify(was)));
  I.importState(undefined); assert.ok(!I.hasIntervals());
});

(async () => {
  let passed = 0;
  for (const [name, fn] of tests) { try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message); process.exitCode = 1; } }
  console.log(`${passed} of ${tests.length} run recovery tests passed`);
  process.exit();
})();
