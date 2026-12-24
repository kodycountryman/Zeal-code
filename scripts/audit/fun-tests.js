// Fun Mode: the lifter never shows the wrong lift, the bar never shows the wrong weight. Run: npm run audit:fun
const fs = require('fs');
const path = require('path');
const { require: req } = require('./harness.js');
const L = req('services/funLifter.ts');
let bad = 0, n = 0;
const ok = (c, m) => { n += 1; if (!c) { bad += 1; console.log('  FAIL', m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const root = path.join(__dirname, '../..');

// Plates: each side adds up to the weight, heaviest first, and never more than asked for.
same(L.platesFor(285), [45, 45, 25, 5], '285');
same(L.platesFor(45), [], 'empty bar');
same(L.platesFor(0), [], 'no weight');
same(L.platesFor(47), [], 'less than a plate each side');
same(L.platesFor(137.5), [45], '137.5 loads the lighter side');
for (let w = 45; w <= 720; w += 5) {
  const p = L.platesFor(w);
  ok(45 + 2 * p.reduce((a, b) => a + b, 0) === w, `${w} lb adds up`);
  ok(p.every((x, i) => i === 0 || x <= p[i - 1]), `${w} lb heaviest first`);
}
same(L.plannedLb({ suggestedWeight: '1,005 lb' }), 1005, 'comma');
same(L.plannedLb({ suggestedWeight: 'BW' }), 0, 'body weight');
same(L.plannedLb({ suggestedWeight: '' }), 0, 'nothing');

// Every exercise in the library: only the four approved lifts move, every one lights something.
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();
const files = new Set(fs.readdirSync(path.join(root, 'modules/zeal-fun/ios/Assets')).map((f) => f.replace('.bin', '')));
const moving = [], dark = [];
for (const e of db) {
  const ex = { id: 'x', name: e.name, sets: 3, reps: '10', muscleGroup: e.primary_muscles.join(', '), suggestedWeight: '135 lb' };
  const s = L.lifterFor(ex, { primary: e.primary_muscles, secondary: e.secondary_muscles });
  if (s.motion) { moving.push(e.name); ok(files.has(s.motion), `${e.name}: motion file is in the app`); }
  if (!Object.keys(s.heat).length) dark.push(`${e.name} [${e.primary_muscles}]`);
  ok(!s.plates.length || s.motion, `${e.name}: plates only on a bar`);
}
same(moving.sort(), ['Barbell Back Squat', 'Barbell Bench Press', 'Conventional Deadlift', 'Dumbbell Curl'], 'lifts that move');
ok(files.size === moving.length + 1, 'no unapproved motion ships');
ok(dark.length === 0, `exercises with no muscle lit: ${dark.length} (${dark.slice(0, 5).join('; ')})`);

const row = db.find((e) => e.primary_muscles.includes('lats'));
ok(L.lifterFor({ name: row.name, muscleGroup: '', suggestedWeight: '' }, { primary: ['lats'], secondary: ['biceps'] }).back, 'back muscles turn the lifter round');
ok(!L.lifterFor({ name: 'x', muscleGroup: 'Chest, Front Delt', suggestedWeight: '' }, null).back, 'chest faces front');
ok(L.lifterFor({ name: 'x', muscleGroup: 'Chest', suggestedWeight: '' }, null, 0, 0.5).heat.chest === 0.5, 'warms with the sets done');

// What to load is only said when real plates make the weight exactly.
same(L.barLoad({ equipment: 'Barbell' }, 285), 'Load 45 + 45 + 25 + 5 on each side', 'load 285');
same(L.barLoad({ equipment: 'Barbell' }, 45), 'Just the bar', 'load 45');
same(L.barLoad({ equipment: 'Barbell' }, 137), null, 'load 137 cannot be made');
same(L.barLoad({ equipment: 'Dumbbells' }, 100), null, 'no plates on dumbbells');

// The scenes: Home's ridges, the week's road, the run's road.
const S = req('services/funScenes.ts');
const TODAY = '2026-12-24', MI = 1609.344;
same(S.mondayOf(TODAY), '2026-12-21', 'Monday');
same(S.mondayOf('2026-12-27'), '2026-12-21', 'Sunday belongs to the week before it');
same(S.lineDays(TODAY).map((d) => d.num), [21, 22, 23, 24, 25, 26, 27], 'the days on the line');
same(S.lineDays('2027-01-01').map((d) => d.num), [29, 30, 31, 1, 2, 3, 4], 'over New Year');
const mins = S.minutesByDay([{ date: '2026-12-22', minutes: 30 }, { date: '2026-12-22', minutes: 20 }, { date: '2026-12-10', minutes: 200 }, { date: '2026-12-23', minutes: 0 }]);
same(mins['2026-12-22'], 50, 'two sessions in a day add up');
const weeks = S.homeWeeks(TODAY, mins, new Set(['2026-12-20', '2026-12-24', '2026-12-26']));
ok(weeks.length === S.RIDGE_WEEKS + 1 && weeks.every((w) => w.length === 7), 'every week is seven days');
same(weeks[0].map((d) => (d.ahead ? 'plan' : d.effort > 0 ? 'done' : '-')), ['-', 'done', 'done', '-', '-', 'plan', '-'], 'this week: trained days, and planned days still to come');
ok(weeks[0][2].effort >= 0.3, 'a session with no length still shows');
same(weeks[2][3].effort, 1, 'the longest day tops out');
same(weeks.flat().filter((d) => d.effort > 0 && !d.ahead).length, 3, 'no beat for a day that was not trained');
ok(S.homeWeeks(TODAY, {}, new Set()).flat().every((d) => d.effort === 0), 'a new user has a flat line');

let r = S.weekRoad(9 * MI, 15 * MI, [{ date: '2026-12-27', miles: 3 }, { date: '2026-12-24', miles: 3 }, { date: '2026-12-22', miles: 5 }, { date: '2026-12-29', miles: 4 }], TODAY, 'imperial');
ok(Math.abs(r.done - 0.6) < 1e-6, 'lit as far as you have run');
same(r.marks.map((m) => `${m.title} ${m.text} ${m.at.toFixed(2)}`), ['Today 3 mi 0.80', 'Sun 3 mi 1.00'], 'stops: only runs still to come this week, in order');
r = S.weekRoad(20 * MI, 15 * MI, [], TODAY, 'imperial'); same([r.done, r.marks.length], [1, 0], 'past the goal');
r = S.weekRoad(0, 0, [], TODAY, 'metric'); same([r.done, r.marks.length], [0, 0], 'no goal, no runs');
same(S.weekRoad(0, 0, [{ date: TODAY, miles: 3.107 }], TODAY, 'metric').marks[0].text, '5 km', 'kilometres');

const runOf = (meters, stepM = 3) => Array.from({ length: Math.floor(meters / stepM) + 1 }, (_, i) => ({ latitude: 10 + (i * stepM) / 111320, longitude: 20, timestamp: i * 1000, speed: stepM, altitude: null, accuracy: 5, pace: null }));
const base = { treadmill: false, splits: [{ index: 1, durationSeconds: 536 }], units: 'imperial', goalMeters: 3 * MI, finish: '27:10' };
let v = S.liveRoad({ ...base, route: runOf(2800), distanceMeters: 2800 });
ok(v.route.length === v.heat.length * 2 && v.heat.length <= 720, 'one heat for each point, and not too many');
ok(Math.abs(v.route[v.route.length - 1] - 2800) < 10, 'the road is as long as the run');
ok(v.heat.slice(1).every((h) => Math.abs(h - 0.45) < 0.05), 'a steady run keeps one color');
same(v.marks.map((m) => `${m.title} ${m.text}`), ['Mile 1 8:56', 'Finish about 27:10'], 'splits and the finish');
ok(Math.abs(v.marks[0].at - MI) < 20, 'the mile stands at a mile');
ok(Math.abs(v.left - (3 * MI - 2800)) < 1, 'what is left');
v = S.liveRoad({ ...base, route: runOf(5000), distanceMeters: 5000 }); same([v.left, v.marks.some((m) => m.kind === 'finish')], [-1, false], 'past the goal there is no finish ahead');
v = S.liveRoad({ ...base, route: [], distanceMeters: 0, splits: [], goalMeters: null, finish: null }); same([v.route.length, v.marks.length, v.left], [0, 0, -1], 'waiting for GPS');
v = S.liveRoad({ ...base, treadmill: true, route: [], distanceMeters: 42195 }); ok(v.heat.length <= 720 && v.route.every(Number.isFinite) && v.ahead.length === 0, 'a treadmill marathon');
v = S.liveRoad({ ...base, treadmill: true, route: [], distanceMeters: 0, splits: [] }); ok(v.route.every(Number.isFinite) && v.heat.every(Number.isFinite), 'a treadmill run that has not moved');
ok(S.paceHeat(4, 3) > S.paceHeat(3, 3) && S.paceHeat(3, 3) > S.paceHeat(2, 3), 'faster is hotter');
same([S.clock(59.6), S.clock(3600), S.clock(-5)], ['1:00', '1:00:00', '0:00'], 'clock');

console.log(bad ? `Fun Mode: ${bad} of ${n} checks FAILED` : `Fun Mode: ${n} checks passed`);
process.exit(bad ? 1 : 0);
