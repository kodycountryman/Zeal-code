// The iPhone and Apple Watch link: the plan sent down, the logs sent back, and what happens when messages are late,
// repeated, out of order or damaged. Run: npm run audit:watch
const fs = require('fs');
const path = require('path');
const { require: req, ROOT } = require('./harness.js');
const L = req('services/watchLink.ts');
let fails = 0;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── A small workout: rows with a warm-up, then a superset ──
const ex = (id, name, equipment, group) => ({ id, name, equipment, muscleGroup: 'Back', groupId: group ?? null });
const row = ex('row', 'Barbell Row', 'Barbell');
const curl = ex('curl', 'Hammer Curl', 'Dumbbell', 'g');
const push = ex('push', 'Rope Pushdown', 'Cable', 'g');
const alone = { key: 'row', groupType: null, exercises: [row] };
const pair = { key: 'g-g', groupType: 'superset', exercises: [curl, push] };
const step = (exercise, group, setIndex, more = {}) => ({ key: `${exercise.id}:${setIndex}`, exercise, setIndex, setCount: 2, weight: 100, reps: 8, showWeight: true, metric: 'reps', restAfterSec: 120, group, round: setIndex, done: false, ...more });
const allSteps = [
  step(row, alone, -1, { key: 'row:w0', warmup: true, setCount: 1, done: true }),
  step(row, alone, 0), step(row, alone, 1),
  step(curl, pair, 0, { restAfterSec: 0 }), step(push, pair, 0, { restAfterSec: 90 }),
];
const steps = L.watchSteps({ groups: [alone, pair], allSteps, remaining: [], doneCount: 0, totalCount: 4 });
check(steps.length === 5 && steps[0].warmup && steps[0].done && !steps[1].done, 'Every set goes down, done or not, warm-ups marked');
check(steps[1].weightStep === 5 && steps[3].weightStep === 2.5, 'One click is 5 lb, or 2.5 for a dumbbell');
check(steps[1].letter === null && steps[3].letter === 'A' && steps[4].letter === 'B' && steps[3].partner === 'Rope Pushdown' && steps[4].partner === 'Hammer Curl', 'A superset names its letter and partner');
check(steps[3].unit === 'lb ea' && steps[1].unit === 'lb', 'Dumbbells say each');
const hold = L.watchSteps({ allSteps: [step(row, alone, 0, { showWeight: false, metric: 'hold', reps: 45 })] })[0];
check(hold.unit === null && hold.repsStep === 5, 'A hold has no weight and moves in 5 seconds');

// ── Running parts ──
const time = (seconds) => ({ measure: 'time', seconds, meters: 400 });
const rw = L.runWalkSegments({ run: time(60), walk: time(120), rounds: 8 }, 'imperial');
check(rw.segments.length === 16 && !rw.openEnded && rw.segments[0].name === 'Run' && rw.segments[1].name === 'Walk' && rw.segments[15].rep === 8, 'Run and walk sends all its rounds');
const open = L.runWalkSegments({ run: time(60), walk: time(120), rounds: null }, 'imperial');
check(open.segments.length === 2 && open.openEnded && open.segments[0].reps === null, 'With no end it sends one round to repeat');
const rep = L.watchSegment({ index: 1, type: 'work', mode: 'distance', distanceMeters: 400, repNumber: 1, totalReps: 6, label: '', targetPaceSecPerMile: 475 });
check(rep.meters === 400 && rep.seconds === null && Math.abs(rep.targetPace * 1609.344 - 475) < 0.001, 'A repeat carries its distance and target pace');

// ── Reading what the watch sends ──
const mark = (rev, exercise, setIndex, more = {}) => ({ rev, key: `${exercise.id}:${setIndex}`, exerciseId: exercise.id, setIndex, name: exercise.name, muscleGroup: 'Back', done: true, weight: 185, reps: 8, at: 1000 + rev, ...more });
const lift = (more = {}) => ({ v: 1, id: 'a', kind: 'lift', title: 'Pull', date: '2026-12-29', startedAt: 1000, endedAt: null, ending: null, rev: 3, pausedSeconds: 0, marks: [mark(1, row, 0), mark(2, row, 1)], rest: { start: 1002, end: 1122 }, heartAverage: 121, heartMax: 150, calories: 300, inHealth: true, run: null, ...more });
const read = (v) => L.readWatchLog(JSON.parse(JSON.stringify(v)));
check(same(read(lift()), lift()), 'A log reads back whole');
check([null, 7, 'x', [], {}, lift({ v: 2 }), lift({ id: '' }), lift({ kind: 'swim' }), lift({ date: 'today' }), lift({ rev: 'x' })].every((v) => L.readWatchLog(v) === null), 'Damaged, or from a newer app: left alone');
check(read(lift({ marks: [mark(1, row, 0), { rev: 2 }, 'x', mark(3, row, 1, { done: 'yes' })] })).marks.length === 1, 'One damaged set doesn’t lose the others');
check(read(lift({ marks: [mark(5, row, 1), mark(2, row, 0)] })).marks.map((m) => m.rev).join() === '2,5', 'Sets are put back in order');
check(read(lift({ marks: [mark(1, row, 0, { weight: -5, reps: NaN })] })).marks[0].weight === 0, 'No negative weight');
check(read(lift({ rest: { start: 9, end: 3 } })).rest === null && read(lift({ endedAt: 5 })).endedAt === null, 'A rest or an end that runs backwards is dropped');

// ── Which sets are new ──
const again = read(lift({ marks: [mark(1, row, 0), mark(4, row, 0, { done: false }), mark(6, row, 0, { weight: 190 }), mark(5, row, 1)] }));
check(same(L.newMarks(again, 0).map((m) => [m.setIndex, m.rev, m.done, m.weight]), [[1, 5, true, 185], [0, 6, true, 190]]), 'Undone and logged again: only the last word counts');
check(L.newMarks(again, 6).length === 0, 'The same log twice changes nothing');
check(L.newMarks(again, 5).length === 1 && L.newMarks(again, 5)[0].rev === 6, 'Only what came after the last one taken in');

// ── Where a log goes ──
const workout = { workout: [row, curl, push], coreFinisher: null };
const swapped = { workout: [{ ...row, name: 'Lat Pulldown' }, curl, push] };
const phone = (more = {}) => ({ today: '2026-12-29', active: null, boundTo: null, ready: workout, closed: [], ...more });
const go = (log, p) => L.placeLift(read(log), phone(p));
check(go(lift(), { active: workout }) === 'apply', 'Open on the iPhone: the set lands on it');
check(go(lift(), {}) === 'start', 'Started on the watch: the iPhone opens the same workout');
check(go(lift({ marks: [] }), {}) === 'ignore', 'Nothing logged yet: the iPhone waits');
check(go(lift(), { active: swapped }) === 'ignore', 'A swapped exercise: a row never lands on the pulldown');
check(go(lift({ ending: 'finished', endedAt: 4000 }), { active: swapped }) === 'save', 'Once finished, those sets are saved on their own');
check(go(lift(), { ready: swapped }) === 'ignore' && go(lift({ date: '2026-12-28' }), {}) === 'ignore', 'A different workout or day is not opened');
check(go(lift({ ending: 'finished', endedAt: 4000 }), {}) === 'save', 'Finished away from the iPhone: saved when it is back');
check(go(lift({ ending: 'finished', endedAt: 4000 }), { active: workout, boundTo: 'a' }) === 'apply', 'Finished with the iPhone open: applied, then finished there');
check(go(lift({ ending: 'finished', endedAt: 4000 }), { active: workout, boundTo: 'b' }) === 'save', 'Another watch session has this workout: kept apart');
check(go(lift({ ending: 'discarded', endedAt: 4000 }), { active: workout, boundTo: 'a' }) === 'close' && go(lift({ ending: 'finished', endedAt: 4000, marks: [] }), {}) === 'close', 'Thrown away, or empty: closed without saving');
check(go(lift(), { active: workout, boundTo: 'a', closed: ['a'] }) === 'ignore' && go(lift({ ending: 'finished', endedAt: 4000 }), { closed: ['a'] }) === 'ignore', 'A late copy of a closed session is never saved twice');
check(go(lift({ marks: [mark(1, row, 0, { done: false })] }), {}) === 'ignore' && go(lift({ ending: 'finished', endedAt: 9000, marks: [mark(1, row, 0, { done: false })] }), {}) === 'close', 'Every set undone counts as nothing logged');

// Any order, any repeats: the workout ends up the same.
const history = [
  lift({ rev: 1, marks: [mark(1, row, 0)] }),
  lift({ rev: 2, marks: [mark(1, row, 0), mark(2, row, 1)] }),
  lift({ rev: 3, marks: [mark(2, row, 1), mark(3, row, 0, { done: false })] }),
  lift({ rev: 4, marks: [mark(2, row, 1), mark(4, row, 0, { weight: 195 })] }),
].map(read);
const play = (order) => {
  const sets = {}; let applied = 0;
  for (const i of order) {
    for (const m of L.newMarks(history[i], applied)) sets[m.setIndex] = m.done ? m.weight : null;
    applied = Math.max(applied, history[i].rev);
  }
  return JSON.stringify([sets[0], sets[1]]);
};
const orders = [[0, 1, 2, 3], [3], [3, 0, 1, 2], [1, 3, 3, 2, 0], [2, 1, 3], [0, 2, 0, 3, 1]];
check(orders.every((o) => play(o) === '[195,185]'), 'Late, repeated and out of order messages all end the same');

// ── Saving one that ended without the iPhone ──
const saved = L.setsByExercise(read(lift({ marks: [mark(1, row, -2, { weight: 135 }), mark(2, row, -1, { weight: 95 }), mark(3, row, 1), mark(4, row, 0, { weight: 175 }), mark(5, curl, 0), mark(6, push, 0, { done: false })] })));
check(saved.map((e) => e.name).join() === 'Barbell Row,Hammer Curl', 'By exercise in the order lifted, undone sets left out');
check(same(saved[0].sets.map((s) => [s.weight, s.warmup]), [[95, true], [135, true], [175, false], [185, false]]), 'Warm-ups first, then sets in order');
check(L.activeSeconds(read(lift({ endedAt: 4600, pausedSeconds: 600 })), 0) === 3000, 'Time leaves the pauses out');

// ── A run ──
const run = (more = {}, r = {}) => lift({ id: 'r', kind: 'run', title: 'Easy Run', marks: [], rest: null, startedAt: 1798500000, endedAt: 1798501926, ending: 'finished', run: { runType: 'easy', indoor: false, meters: 4844, splits: [{ meters: 1609.344, seconds: 644, heartRate: 140 }, { meters: 1609.344, seconds: 636, heartRate: 147 }, { meters: 25, seconds: 6, heartRate: null }], segments: [], route: [[27.9, -82.5, 3, 1798500000, 5], [1, 2]], climb: 12, drop: 10, planId: null, planDayId: null, ...r }, ...more });
const kept = L.runFromWatch(read(run()), 'imperial');
check(kept.id === 'watch_r' && kept.durationSeconds === 1926 && kept.source === 'gps' && kept.averageHeartRate === 121 && kept.splits.length === 3, 'A run keeps its time, distance, heart rate and miles');
check(Math.round(kept.bestPaceSecondsPerMeter * 1609.344) === 636, 'The best pace comes from a full mile, never the last few steps');
check(kept.route.length === 1 && kept.route[0].timestamp === 1798500000000, 'A damaged point on the route is dropped');
check(L.runFromWatch(read(run({}, { indoor: true, route: [] })), 'metric').source === 'treadmill', 'A treadmill run says so');
check(L.runFromWatch(read(run({ ending: null, endedAt: null })), 'imperial') === null, 'A run that is still going is not saved');
check(read(run({ run: null })) === null, 'A finished run with no result is left alone');
check(L.placeLift(read(run()), phone()) === 'ignore', 'A run is never treated as a workout');
check(!!req('services/healthDedupe.ts').isZealSource('com.kodycountryman.zealplus.watchkitapp', 'Zeal+'), 'What the watch saves to Apple Health is known as ours, so it isn’t imported again');

// ── Small things ──
const plan = { v: 1, sentAt: 1, date: '2026-12-29', acks: {} };
check(L.planFingerprint(plan) === L.planFingerprint({ ...plan, sentAt: 99 }) && L.planFingerprint(plan) !== L.planFingerprint({ ...plan, acks: { a: 2 } }), 'Sent again only when something changed');
let closed = [];
for (let i = 0; i < 100; i++) closed = L.withClosed(closed, `s${i}`);
check(closed.length === L.CLOSED_KEPT && closed.includes('s99') && L.withClosed(['x', 'y'], 'x').join() === 'y,x', 'Closed sessions are remembered, the oldest dropped first');

// ── The Swift side has the same names ──
const swift = fs.readFileSync(path.join(ROOT, 'targets/watch/Link/WatchFormats.swift'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'services/watchLink.ts'), 'utf8');
for (const name of ['WatchStep', 'WatchLift', 'WatchSegment', 'WatchRun', 'WatchPlan', 'WatchMark', 'WatchRunResult', 'WatchLog']) {
  const ts = [...source.match(new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`))[1].matchAll(/^ {2}(\w+)\??:/gm)].map((m) => m[1]).sort();
  const body = swift.match(new RegExp(`struct ${name}: [^{]*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  const sw = [...body.matchAll(/^ {4}(?:var|let) (\w+): [^{\n]*$/gm)].map((m) => m[1]).sort();
  check(same(ts, sw), `${name}: same fields in Swift${same(ts, sw) ? '' : ` · only here: ${ts.filter((x) => !sw.includes(x))} · only there: ${sw.filter((x) => !ts.includes(x))}`}`);
}
process.exit(fails ? 1 : 0);
