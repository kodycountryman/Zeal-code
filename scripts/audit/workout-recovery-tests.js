// A lifting workout must survive the app closing. Run: node scripts/audit/workout-recovery-tests.js
// The app's own tracker (context/WorkoutTrackingContext) and Lock Screen link run here on a stand-in for the phone:
// closing drops everything in memory, and only what was written to storage is there when it opens again.
const assert = require('assert');
// The same workouts every time. SEED=n tries others.
let seed = Number(process.env.SEED ?? 1);
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const P = require('./app-stand-in.js');
const eng = P.req('services/workoutEngine.ts');
const gym = P.req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
const R = () => P.req('services/workoutRecovery.ts');
const HISTORY = '@zeal_workout_history_v1', DAILY = '@zeal_daily_generated_workout_v1', SESSION = '@zeal_active_workout_v1', CLOCK = '@zeal_active_workout_clock_v1';
P.world.gym = gym;
P.world.build = (seed, split = 'Push') => eng.generateWorkout({
  style: 'Strength', split, targetDuration: 60, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate', sex: 'male',
  specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false,
  specificMuscles: [], seedOffset: seed, bodyweightLbs: 170,
}, null);

const START = new Date(2026, 11, 30, 17).getTime();
const history = () => JSON.parse(P.store.get(HISTORY) ?? '[]');
const plain = (v) => JSON.parse(JSON.stringify(v));
const done = (logs = P.app.exerciseLogs) => Object.values(logs).reduce((n, l) => n + l.sets.filter((s) => s.done).length, 0);
const HOUR = 3600;

/** A phone with nothing on it, the app open and today's workout built. */
async function fresh() {
  if (P.running) P.close();
  P.running = true;
  P.store.clear(); P.at(START);
  Object.assign(P.world, { user: 'user-a', title: '', planSchedule: null, activePlan: null, daysDone: [], targetDone: 0, health: [], resetToken: 0, built: 0 });
  Object.assign(P.lockScreen, { queue: null, pending: [], ended: 0, published: 0 });
  P.storage.full = false; P.said.length = 0;
  await P.open(); await P.app.ensureTodayWorkoutGenerated(); await P.pass(300);
}
const reopen = async (away = HOUR) => { P.close(away); await P.open(); await P.app.ensureTodayWorkoutGenerated(); await P.pass(300); };
const moves = () => P.app.activeWorkout.workout;
/** Log a set the way the screens do: weight and reps first, then the tick. */
async function log(move, set, weight, reps, rest = 0) {
  P.app.initExerciseLog(move); await P.settle();
  P.app.updateSetLog(move.id, set, 'weight', weight); P.app.updateSetLog(move.id, set, 'reps', reps); await P.settle();
  P.app.markSetDone(move.id, set, rest); await P.settle();
}
/** Start, then ten minutes in, five sets over two moves. */
async function tenMinutes() {
  await fresh();
  P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.pass(1000);
  const [a, b] = moves();
  for (const [i, w] of [185, 190, 195].entries()) { await log(a, i, w, 5); await P.pass(100_000); }
  for (const [i, w] of [95, 100].entries()) { await log(b, i, w, 8); await P.pass(100_000); }
  await P.pass(99_000);
  return { a, b };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('every logged set comes back with its weight and reps', async () => {
  const { a, b } = await tenMinutes(); const was = plain(P.app.exerciseLogs);
  for (const l of Object.values(was)) l.completed = l.sets.every((s) => s.done); // the screen marks it a moment after
  await reopen();
  assert.ok(P.app.isWorkoutActive, 'Home offers Resume Workout');
  assert.deepStrictEqual(plain(P.app.exerciseLogs), was);
  assert.deepStrictEqual(P.app.exerciseLogs[a.id].sets.slice(0, 3).map((s) => [s.weight, s.reps, s.done]), [[185, 5, true], [190, 5, true], [195, 5, true]]);
  assert.strictEqual(P.app.exerciseLogs[b.id].sets.filter((s) => s.done).length, 2);
  assert.strictEqual(done(), 5);
});
test('a set is safe the moment it is logged', async () => {
  await fresh(); P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.pass(5000);
  await log(moves()[0], 0, 200, 3); // no time goes by
  await reopen(1);
  assert.strictEqual(done(), 1); assert.strictEqual(P.app.exerciseLogs[moves()[0].id].sets[0].weight, 200);
});
test('closed right after Start, with nothing logged', async () => {
  await fresh(); P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.settle();
  await reopen(60); assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 0);
});
test('time while the app was closed is not counted, and the clock waits until it is opened', async () => {
  await tenMinutes(); await reopen(2 * HOUR);
  assert.ok(Math.abs(P.app.workoutElapsedRef.current - 600) <= 1, `clock at ${P.app.workoutElapsedRef.current}`);
  await P.pass(60_000);
  assert.ok(Math.abs(P.app.workoutElapsedRef.current - 600) <= 1, 'still waiting on Home');
  P.app.resumeBroughtBack(); await P.pass(60_000);
  assert.ok(Math.abs(P.app.workoutElapsedRef.current - 660) <= 1, `carries on: ${P.app.workoutElapsedRef.current}`);
});
test('the clock is at most ten seconds behind when it closes with no warning', async () => {
  await tenMinutes(); await P.pass(247_000); await reopen();
  const s = P.app.workoutElapsedRef.current; assert.ok(s >= 836 && s <= 848, `clock at ${s}, want about 847`);
});
test('going to the Home screen saves everything at once', async () => {
  const { b } = await tenMinutes(); P.app.updateSetLog(b.id, 2, 'weight', 105); P.app.updateSetLog(b.id, 2, 'reps', 7); await P.settle();
  await P.leave(); await reopen(); await P.back();
  assert.deepStrictEqual([P.app.exerciseLogs[b.id].sets[2].weight, P.app.exerciseLogs[b.id].sets[2].reps], [105, 7]);
});
test('swaps, added moves and a new order come back', async () => {
  const { a } = await tenMinutes();
  const w = P.app.currentGeneratedWorkout; const other = P.world.build(9, 'Pull').workout;
  const edited = { ...w, workout: [w.workout[2], a, { ...other[0], id: w.workout[1].id }, ...w.workout.slice(3), { ...other[1], id: 'added_1' }] };
  P.app.setCurrentGeneratedWorkout(edited); P.app.clearExerciseLog(w.workout[1].id); P.screen.keepPlace({ workout: edited }); await P.pass(500);
  await log(edited.workout[2], 0, 135, 6); await reopen();
  assert.deepStrictEqual(moves().map((e) => e.name), edited.workout.map((e) => e.name));
  assert.deepStrictEqual(P.app.currentGeneratedWorkout.workout.map((e) => e.id), edited.workout.map((e) => e.id), 'Home and Train show the same');
  assert.strictEqual(P.app.exerciseLogs[edited.workout[2].id].exerciseName, other[0].name);
});
test('added and removed sets, warm-up sets, notes and finished moves come back', async () => {
  const { a, b } = await tenMinutes();
  P.app.addSet(a.id); P.app.removeSet(b.id, 3); P.app.updateExerciseResult(a.id, 'notes', 'Narrow grip'); P.app.markExerciseComplete(a.id); await P.settle();
  const c = { ...moves()[2], warmupSets: 2 }; P.app.initExerciseLog(c); await P.settle(); P.app.markSetDone(c.id, -1, 0); await P.pass(500);
  const was = plain(P.app.exerciseLogs); assert.ok(was[c.id].warmups[0].done, 'warm-up set logged');
  await reopen();
  const now = plain(P.app.exerciseLogs);
  // The added set isn't done, so the move is as it was marked.
  assert.deepStrictEqual(now, was);
});
test('a move is complete when its last set was the last thing logged', async () => {
  await fresh(); P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.settle(); const a = moves()[0];
  for (let i = 0; i < a.sets; i++) await log(a, i, 100, 5);
  await reopen(5); assert.ok(P.app.exerciseLogs[a.id].completed); assert.ok(P.app.broughtBack.place.tracked.includes(a.id));
});
test('records beaten so far still count when it is finished', async () => {
  await fresh(); P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.settle(); await log(moves()[0], 0, 100, 5); P.app.beginPostWorkout(); await P.pass(1000);
  P.app.startWorkout(P.app.currentGeneratedWorkout, false); await P.settle(); await log(moves()[0], 0, 120, 5);
  const prs = P.app.sessionPRs.length; assert.ok(prs > 0);
  await reopen(); assert.strictEqual(P.app.sessionPRs.length, prs);
  P.app.beginPostWorkout(); await P.pass(1000); assert.ok(history()[0].prsHit > 0);
});
test('ticked warm-ups, the open row and Focus mode come back where they were', async () => {
  await tenMinutes();
  P.screen.keepPlace({ warmupTicks: [0, 2], cooldownTicks: [1], tracked: ['x'], done: ['y'], open: 'z', focus: true, focusOn: 'g-1', prep: 'warmup', prepMove: 3, coolOffered: true });
  await P.pass(500); await reopen(); const { place } = P.app.broughtBack;
  assert.deepStrictEqual([place.warmupTicks, place.cooldownTicks, place.done, place.open, place.focus, place.focusOn, place.prep, place.prepMove, place.coolOffered],
    [[0, 2], [1], ['y'], 'z', true, 'g-1', 'warmup', 3, true]);
  assert.ok(place.tracked.includes('x'));
});
test('a rest still running carries on, and one that ran out is over', async () => {
  const { b } = await tenMinutes(); await log(b, 2, 100, 8, 180);
  await reopen(60); assert.ok(P.app.isRestActive); assert.ok(Math.abs(P.app.restTimeRemainingRef.current - 120) <= 1, `${P.app.restTimeRemainingRef.current}`);
  assert.strictEqual(P.app.restTimeTotal, 180); await P.pass(121_000); assert.ok(!P.app.isRestActive);
  await log(b, 3, 100, 8, 180); P.partner.getState().startRest(210); await P.settle();
  P.app.resumeBroughtBack(); await P.pass(500); await reopen(200);
  assert.ok(!P.app.isRestActive, 'rest is over'); assert.ok(P.partner.getState().rest, "the partner's isn't");
});
test("Adjust's way back comes with it", async () => {
  await tenMinutes(); const w = P.app.activeWorkout;
  P.undo.getState().remember({ workout: w, logs: P.app.exerciseLogs }); P.app.replaceSession({ ...w, workout: w.workout.slice(0, 3) }, P.app.exerciseLogs);
  P.screen.keepPlace({ workout: { ...w, workout: w.workout.slice(0, 3) } }); await P.pass(500);
  await reopen(); assert.strictEqual(moves().length, 3);
  assert.strictEqual(P.undo.getState().before.workout.workout.length, w.workout.length); assert.strictEqual(P.undo.getState().original.workout.length, w.workout.length);
});
test("nothing is built over it, and today's title stays its own", async () => {
  await tenMinutes(); const title = P.world.title; const built = P.world.built; assert.ok(title);
  P.world.title = ''; await reopen();
  assert.strictEqual(P.world.built, built, 'no second workout built'); assert.strictEqual(P.world.title, title);
});
test('nothing is spoken when it comes back', async () => {
  await tenMinutes(); P.said.length = 0; await reopen(); await P.pass(2000); assert.deepStrictEqual(P.said, []);
});
test('closing the app twice still adds up', async () => {
  const { b } = await tenMinutes(); await reopen(); P.app.resumeBroughtBack(); await P.pass(120_000); await log(b, 2, 105, 8); await P.pass(60_000);
  await reopen(); assert.strictEqual(done(), 6); assert.ok(Math.abs(P.app.workoutElapsedRef.current - 780) <= 10, `${P.app.workoutElapsedRef.current}`);
});

// ── Ending it ──
test('finishing saves it once, and the copy goes', async () => {
  await tenMinutes(); await reopen(); P.app.resumeBroughtBack(); await log(moves()[2], 0, 50, 10); await P.pass(60_000);
  P.app.beginPostWorkout(); await P.pass(1000);
  assert.strictEqual(history().length, 1); assert.strictEqual(history()[0].totalSets, 6); assert.strictEqual(history()[0].duration, 11);
  assert.ok(new Date(history()[0].startTime).getTime() - START < 1000, 'starts when it really started');
  assert.ok(!P.store.has(SESSION) && !P.store.has(CLOCK));
  await reopen(); assert.ok(!P.app.isWorkoutActive); assert.strictEqual(history().length, 1);
});
test('discarding throws it away for good', async () => {
  await tenMinutes(); P.app.resetWorkout(); await P.pass(1000); assert.ok(!P.store.has(SESSION));
  await reopen(); assert.ok(!P.app.isWorkoutActive); assert.strictEqual(history().length, 0);
  await tenMinutes(); await reopen(); P.app.resetWorkout(); await P.pass(1000); await reopen(); assert.ok(!P.app.isWorkoutActive);
});
test('a late save never brings a finished workout back', async () => {
  const { b } = await tenMinutes(); P.app.updateSetLog(b.id, 2, 'weight', 120); await P.settle(); // a save is waiting
  P.app.beginPostWorkout(); await P.pass(5000); assert.ok(!P.store.has(SESSION)); await reopen(); assert.ok(!P.app.isWorkoutActive);
});
test('closed between saving it and dropping the copy: it is not offered again', async () => {
  await tenMinutes(); const copy = P.store.get(SESSION); P.app.beginPostWorkout(); await P.pass(1000); P.store.set(SESSION, copy);
  await reopen(); assert.ok(!P.app.isWorkoutActive); assert.strictEqual(history().length, 1); assert.ok(!P.store.has(SESSION));
});
test('if the finished workout could not be saved, the copy stays and comes back', async () => {
  await tenMinutes(); P.storage.full = (k) => k === HISTORY; const warn = console.warn; console.warn = () => {};
  P.app.beginPostWorkout(); await P.pass(1000); console.warn = warn; P.storage.full = false;
  assert.strictEqual(history().length, 0); await reopen(); assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 5);
});
test('starting another right after finishing keeps the new one', async () => {
  await tenMinutes(); P.app.beginPostWorkout(); await P.settle(); P.app.startWorkout(P.world.build(3), false); await P.pass(2000);
  await log(moves()[0], 0, 77, 7); await reopen(); assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 1); assert.strictEqual(history().length, 1);
});

// ── Left for a while ──
const plan = (day) => { P.world.activePlan = { id: 'p' }; P.world.planSchedule = { weeks: [{ days: day }] }; };
const training = (date, split) => ({ date, style: 'Strength', session_type: split, target_duration: 60, is_rest: false });
test('left overnight: it waits, and finishing it saves it on the day it was done', async () => {
  await tenMinutes(); plan([training('2026-12-30', 'Push'), training('2026-12-31', 'Pull')]);
  P.close(14 * HOUR); await P.open(); await P.app.ensureTodayWorkoutGenerated(); await P.pass(1000);
  assert.strictEqual(P.world.today(), '2026-12-31'); assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 5);
  assert.ok(!P.store.has(DAILY), "yesterday's is not kept as today's");
  P.app.resumeBroughtBack(); await P.pass(30_000); P.app.beginPostWorkout(); await P.pass(3000);
  const [l] = history();
  assert.strictEqual(l.date, '2026-12-30'); assert.strictEqual(l.duration, 10); assert.strictEqual(l.totalSets, 5);
  assert.ok(Math.abs(new Date(l.endTime).getTime() - (START + 600_300)) < 12_000, `ended ${l.endTime}`);
  assert.deepStrictEqual(P.world.daysDone, ['2026-12-30'], 'the day it was done is ticked off, not today');
  assert.ok(new Date(P.world.health[0].endDate).getTime() < START + 700_000, 'Apple Health gets the real time');
  assert.ok(P.toasts.current?.title === 'Logged');
});
test("then today's workout takes its place, with nothing ticked", async () => {
  assert.strictEqual(P.world.built, 2); assert.ok(P.app.currentGeneratedWorkout); assert.ok(!P.app.isWorkoutActive); assert.strictEqual(done(), 0);
  assert.strictEqual(JSON.parse(P.store.get(DAILY)).date, '2026-12-31');
});
test('left for days and discarded: today starts clean', async () => {
  await tenMinutes(); P.close(3 * 24 * HOUR); await P.open(); await P.app.ensureTodayWorkoutGenerated(); await P.pass(1000); assert.ok(P.app.isWorkoutActive);
  P.app.resetWorkout(); await P.pass(3000); assert.strictEqual(history().length, 0); assert.strictEqual(P.world.built, 2); assert.strictEqual(done(), 0);
  assert.strictEqual(JSON.parse(P.store.get(DAILY)).date, '2027-01-02');
});
test('picked up again the next day with more sets, it ends now', async () => {
  await tenMinutes(); P.close(14 * HOUR); await P.open(); P.app.resumeBroughtBack(); await P.pass(60_000); await log(moves()[2], 0, 60, 8); P.app.beginPostWorkout(); await P.pass(1000);
  assert.strictEqual(history()[0].date, '2026-12-31'); assert.strictEqual(history()[0].duration, 11);
});
test('a look at it and closing again does not move when it ended', async () => {
  await tenMinutes(); await reopen(14 * HOUR); P.app.resumeBroughtBack(); await P.pass(40_000); await reopen(8 * HOUR); P.app.resumeBroughtBack(); await P.pass(5000);
  P.app.beginPostWorkout(); await P.pass(1000); assert.strictEqual(history()[0].date, '2026-12-30'); assert.strictEqual(history()[0].duration, 10);
});

// ── The Lock Screen ──
test('sets logged on the Lock Screen while the app was closed are added, with their time', async () => {
  await tenMinutes(); await P.pass(500); const q = P.lockScreen.queue; const t = P.now();
  P.close(0); const tap = (i, min) => ({ key: q[i].key, exerciseId: q[i].exerciseId, setIndex: q[i].setIndex, weight: q[i].weight, reps: q[i].reps, loggedAt: (t + min * 60_000) / 1000 });
  P.lockScreen.pending = [tap(0, 3), tap(1, 6)]; P.at(t + 2 * HOUR * 1000); await P.open(); await P.pass(6000);
  assert.strictEqual(done(), 7); assert.strictEqual(P.lockScreen.pending.length, 0); assert.strictEqual(P.lockScreen.ended, 0, 'the activity stays');
  assert.ok(Math.abs(P.app.workoutElapsedRef.current - 960) <= 11, `${P.app.workoutElapsedRef.current}, want about 960`);
  P.app.beginPostWorkout(); await P.pass(1000); assert.ok(Math.abs(new Date(history()[0].endTime).getTime() - (t + 360_000)) < 2000, 'ends at the last of them');
});
test('opening the app days later puts nothing on the Lock Screen until it is opened', async () => {
  await tenMinutes(); P.close(3 * 24 * HOUR); P.lockScreen.published = 0; await P.open(); await P.pass(6000); assert.strictEqual(P.lockScreen.published, 0);
  P.app.resumeBroughtBack(); await P.pass(500); assert.ok(P.lockScreen.published > 0);
});

// ── Whose it is ──
test('signing out and into another account never shows it', async () => {
  await tenMinutes(); P.close(60); P.world.user = 'user-b'; await P.open(); await P.pass(1000);
  assert.ok(!P.app.isWorkoutActive); assert.strictEqual(done(), 0); assert.ok(!P.store.has(SESSION));
});
test('the same account, or signing in for the first time, keeps it', async () => {
  await tenMinutes(); P.close(60); P.world.user = null; await P.open(); await P.pass(500); assert.ok(P.app.isWorkoutActive, 'before the sign-in is known');
  P.close(1); P.world.user = 'user-a'; await P.open(); await P.pass(500); assert.ok(P.app.isWorkoutActive);
  await fresh(); P.world.user = null; await reopen(1); P.app.startWorkout(P.app.currentGeneratedWorkout, true); await P.settle(); await log(moves()[0], 0, 90, 5);
  P.close(1); P.world.user = 'user-c'; await P.open(); await P.pass(500); assert.strictEqual(done(), 1); assert.strictEqual(JSON.parse(P.store.get(SESSION)).owner, 'user-c');
});
test('starting over as a new user clears it', async () => {
  await tenMinutes(); P.store.clear(); P.world.resetToken = 1; await P.app.setExpandedExercise('x'); await P.pass(15_000); assert.ok(!P.app.isWorkoutActive); assert.ok(!P.store.has(SESSION) && !P.store.has(CLOCK));
});

// ── Track Live ──
test('a Track Live workout comes back beside today\'s', async () => {
  await fresh(); const today = P.app.currentGeneratedWorkout; const [x, y, z] = P.world.build(5, 'Pull').workout;
  P.app.startWorkout({ warmup: [], workout: [], cardio: [], cooldown: [], recovery: [], estimatedDuration: 60, style: 'Freestyle', split: 'Wed Evening Workout', metconFormat: null, metconTimeCap: null, metconRounds: null });
  for (const e of [x, y, z]) { P.app.addExerciseToActiveWorkout(e); P.app.initExerciseLog(e); } await P.settle();
  P.screen.keepPlace({ workout: { ...P.app.activeWorkout, workout: [x, z] } }); P.app.clearExerciseLog(y.id); await log(x, 0, 135, 5); await P.pass(500);
  await reopen(); assert.strictEqual(P.app.activeWorkout.style, 'Freestyle'); assert.deepStrictEqual(moves().map((e) => e.name), [x.name, z.name], 'a move taken out stays out');
  assert.strictEqual(done(), 1); assert.deepStrictEqual(P.app.currentGeneratedWorkout.workout.map((e) => e.id), today.workout.map((e) => e.id));
});

// ── Copies that are not right ──
const copyWith = async (change) => { await tenMinutes(); await P.leave(); const raw = P.store.get(SESSION); P.close(60); P.store.set(SESSION, typeof change === 'function' ? change(JSON.parse(raw)) : change); await P.open(); await P.back(); await P.app.ensureTodayWorkoutGenerated(); await P.pass(300); };
test('a damaged copy is dropped and the app opens as usual', async () => {
  for (const bad of ['{"v":1,"id":"a","wor', 'null', '[]', '{"id":5}', '{"id":"a","workout":{}}', '{"id":"a","workout":{"workout":[]},"logs":{}}']) {
    await copyWith(bad); assert.ok(!P.app.isWorkoutActive, bad); assert.ok(P.app.currentGeneratedWorkout, "today's workout is there"); assert.ok(!P.store.has(SESSION));
  }
});
test('one bad piece does not cost the rest', async () => {
  await copyWith((v) => { const ids = Object.keys(v.logs); v.logs[ids[1]].sets = 'x'; v.logs[ids[0]].sets[1].weight = null; v.rest = 7; v.place = 'gone'; v.undo = null; v.prs = {}; v.workout.workout.push(null); v.elapsed = 'long'; return JSON.stringify(v); });
  assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 3); assert.ok(P.app.activeWorkout.workout.every(Boolean));
});
test('a copy from another version of the app still opens', async () => {
  await copyWith((v) => JSON.stringify({ v: 2, id: v.id, workout: v.workout, logs: v.logs, somethingNew: { a: 1 } }));
  assert.ok(P.app.isWorkoutActive); assert.strictEqual(done(), 5); assert.ok(P.app.exerciseLogs);
});
test('a clock that belongs to another workout, or runs backwards, is ignored', () => {
  const { readSession } = R(); const raw = JSON.stringify({ id: 'a', workout: { workout: [{ id: 'm', name: 'Row' }] }, logs: {}, startedAt: 1000, lastActive: 601_000, elapsed: 600 });
  const read = (c) => readSession(raw, JSON.stringify(c), 9_000_000);
  assert.strictEqual(read({ id: 'a', at: 700_000, elapsed: 699 }).elapsed, 699); assert.strictEqual(read({ id: 'b', at: 700_000, elapsed: 699 }).elapsed, 600);
  assert.strictEqual(read({ id: 'a', at: 700_000, elapsed: 3 }).elapsed, 600); assert.strictEqual(read({ id: 'a', at: 99_000_000, elapsed: 9999 }).elapsed, 600, 'a clock from the future');
});
test('an empty copy never replaces one with sets', async () => {
  const { losesTheSets, SessionKeeper, readSession } = R(); const w = { workout: [{ id: 'm', name: 'Row' }] }; const stored = { id: 'a', sets: { m: 'Row' } };
  assert.ok(losesTheSets(stored, { id: 'a', logs: {}, workout: w })); assert.ok(!losesTheSets(stored, { id: 'b', logs: {}, workout: w }), 'a new workout may start empty');
  assert.ok(!losesTheSets(stored, { id: 'a', logs: {}, workout: { workout: [{ id: 'n', name: 'Curl' }] } }), 'the move itself was taken out');
  assert.ok(!losesTheSets({ id: 'a', sets: {} }, { id: 'a', logs: {}, workout: w }));
  await tenMinutes(); await P.leave(); const raw = P.store.get(SESSION); const saved = readSession(raw, null, P.now()); const k = new SessionKeeper(); k.begin(saved.id, saved);
  await k.now(() => ({ ...saved, logs: {} })); assert.strictEqual(P.store.get(SESSION), raw); await P.back();
});
test('Lock Screen time: rests count, hours away do not', () => {
  const { trainedWhileClosed } = R(); const m = 60_000;
  assert.deepStrictEqual(trainedWhileClosed(0, [6 * m, 3 * m]), { seconds: 360, until: 6 * m }); assert.deepStrictEqual(trainedWhileClosed(0, [3 * m, 200 * m, 203 * m]), { seconds: 360, until: 203 * m });
  assert.deepStrictEqual(trainedWhileClosed(5 * m, [3 * m]), { seconds: 0, until: 5 * m });
});

(async () => {
  let passed = 0;
  for (const [name, fn] of tests) { try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n  ', e.message.split('\n').slice(0, 12).join('\n   ')); process.exitCode = 1; } }
  console.log(`${passed} of ${tests.length} workout recovery tests passed`);
  process.exit();
})();
