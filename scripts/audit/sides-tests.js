// Lift, run or both: the saved pick, what Home shows for each, and the run it suggests with no plan.
const { require: req } = require('./harness.js');
const { SIDES, RUNNING_GOAL_KEYS, RUNS_NOW } = req('constants/sides.ts');
const { NO_SIDES, readSides, sideShown, runStaysSmall, pickAfterPlan, gymStillToAsk, goalMayAsk, sidesStillToAsk } = req('services/sides.ts');
const { arrangeToday, offTitle } = req('services/todayLayout.ts');
const { suggestRun, resizeRun, tempoMiddle, runLine, runName, dayAfter, daysBetween, paceText } = req('services/runSuggestion.ts');
let fails = 0;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) fails++; };

// ── The pick ──
check(sideShown(readSides(undefined)) === 'both', 'People already here start on Both');
check(readSides({ pick: 'swim', runningGoal: 'Fly', runsNow: 7, askGym: 'yes' }).pick === null, 'A damaged pick reads as none');
check(JSON.stringify(readSides({ pick: 'run', runningGoal: 'Get Faster', runsNow: 'often', askGym: true, asked: true, askedOn: '2026-12-29' })) === JSON.stringify({ pick: 'run', runningGoal: 'Get Faster', runsNow: 'often', askGym: true, asked: true, askedOn: '2026-12-29' }), 'A saved pick reads back whole');
check(runStaysSmall(NO_SIDES, false, false) && !runStaysSmall(NO_SIDES, true, false) && !runStaysSmall(NO_SIDES, false, true), 'No pick: the run is one line until the first run or run plan');
check(!runStaysSmall({ ...NO_SIDES, pick: 'both' }, false, false), 'Picking Both makes the run full size with no history');
check(pickAfterPlan('lift', 'run') === 'both' && pickAfterPlan('run', 'strength') === 'both' && pickAfterPlan('run', undefined) === 'both', 'A plan for the other side moves the switch to Both');
check(pickAfterPlan('lift', 'strength') === null && pickAfterPlan('run', 'run') === null && pickAfterPlan('both', 'run') === null && pickAfterPlan(null, 'run') === null, 'A plan for the same side, or with no pick, leaves it alone');
check(pickAfterPlan('run', 'hybrid') === 'both' && pickAfterPlan('lift', 'hybrid') === 'both', 'A hybrid plan is both');
const runner = { ...NO_SIDES, pick: 'run', askGym: true };
check(gymStillToAsk(runner, false, false) && !gymStillToAsk(NO_SIDES, false, false), 'Only someone who signed up as a runner is asked where they train');
check(!gymStillToAsk(runner, true, false) && !gymStillToAsk(runner, false, true) && !gymStillToAsk({ ...runner, askGym: false }, false, false), 'Not once they have equipment, on a plan, or after answering');

// The goal question never takes the place of this one.
const closed = { ...NO_SIDES, asked: true, askedOn: '2026-12-29' };
check(sidesStillToAsk(NO_SIDES) && !goalMayAsk(NO_SIDES, '2026-12-29'), 'Only one question at a time, this one first');
check(!sidesStillToAsk(closed) && !goalMayAsk(closed, '2026-12-29') && !goalMayAsk({ ...closed, pick: 'lift' }, '2026-12-29'), 'Closing or answering it brings nothing else up that day');
check(goalMayAsk(closed, '2026-12-30') && goalMayAsk({ ...closed, pick: 'both' }, '2026-12-30'), 'The goal question comes back the next day');
check(!goalMayAsk({ ...closed, pick: 'run' }, '2026-12-30'), 'A runner is not asked for a lifting goal');

// ── What Home shows ──
const home = (side, lift, run) => arrangeToday({ side, lift, run }).map((b) => (b.full ? b.what.toUpperCase() : b.what)).join(' ');
check(home('both', 'ready', 'due') === 'LIFT RUN', 'Both: same size, lifting on top');
check(home('both', 'done', 'due') === 'LIFT RUN' && home('both', 'ready', 'done') === 'LIFT RUN', 'Both: a finished side keeps its place and size');
check(home('both', 'rest', 'due') === 'RUN lift', 'Both on a run-only day: the run leads');
check(home('both', 'ready', 'rest') === 'LIFT run', 'Both on a lift-only day: the run is one line');
check(home('both', 'rest', 'rest') === 'REST', 'Both resting: one rest day');
check(home('both', 'rest', 'none') === 'LIFT run', 'Resting with no run to come still offers one');
check(home('both', 'ready', 'none') === 'LIFT run', 'Already here and never ran: as before');
check(home('lift', 'ready', 'none') === 'LIFT run' && home('lift', 'rest', 'due') === 'LIFT run' && home('lift', 'done', 'done') === 'LIFT run', 'Lift: the run is always one line');
check(home('run', 'ready', 'due') === 'RUN lift' && home('run', 'done', 'rest') === 'RUN lift' && home('run', 'rest', 'done') === 'RUN lift', 'Run: lifting is always one line');
check(home('run', 'progress', 'due') === 'LIFT RUN' && home('lift', 'ready', 'live') === 'RUN LIFT' && home('both', 'ready', 'live') === 'RUN LIFT', 'A session that is going comes first, whatever the pick');
let whole = true;
for (const side of SIDES) for (const lift of ['ready', 'progress', 'done', 'rest', 'event']) for (const run of ['due', 'live', 'done', 'rest', 'none']) {
  const b = arrangeToday({ side, lift, run });
  if (!b[0].full || b.length > 2 || (b[0].what !== 'rest' && new Set(b.map((x) => x.what)).size !== 2)) whole = false;
}
check(whole, 'Every pick and day has one full block on top and both sides on the card');

check(offTitle('run', true) === 'No run today' && offTitle('lift', true) === 'No lifting today', 'With something on the other side today, only this side is off');
check(offTitle('run', false) === 'Rest day' && offTitle('lift', false) === 'Rest day', 'With nothing on either side it is a rest day');

// ── The suggested run ──
const today = '2026-12-29';
const back = (n) => new Date(Date.UTC(2026, 11, 29) - n * 86400000).toISOString().slice(0, 10);
const MI = 1609.344;
const ran = (n, miles = 3, pace = 635, more = {}) => ({ date: back(n), distanceMeters: miles * MI, durationSeconds: miles * pace, runType: 'free', ...more });
const ask = (runs, more = {}) => suggestRun({ today, runs, level: 'intermediate', goal: null, runsNow: null, units: 'imperial', ...more });
const is = (a, kind, miles) => !a.rest && a.run.kind === kind && (miles === undefined || Math.abs(a.run.meters / MI - miles) < 0.01);
const walkRuns = (n) => Array.from({ length: n }, (_, i) => ran(2 + i * 2, 1.5, 900, { intervalSplits: [{ name: 'Run' }, { name: 'Walk' }] }));

const first = ask([], { level: 'beginner', runsNow: 'none' });
check(is(first, 'run_walk') && first.run.minutes === 24 && first.run.walk.rounds === 8 && first.run.walk.run.seconds === 60 && first.run.walk.walk.seconds === 120, 'New to running: 24 min, run 1 min, walk 2 min, eight times');
check(is(ask([], { level: 'advanced', runsNow: 'none' }), 'run_walk'), 'Saying "Not yet" outranks lifting experience');
check(is(ask([], { runsNow: 'some' }), 'easy', 2) && is(ask([], { runsNow: 'often' }), 'easy', 3), 'Runs already: 2 or 3 miles from the sign-up answer');
check(ask([], { runsNow: 'often', units: 'metric' }).run.meters === 5000, 'In kilometers the first run is a whole number too');
check(is(ask([], { level: 'beginner' }), 'run_walk') && is(ask([], {}), 'easy', 2) && is(ask([], { level: 'advanced' }), 'easy', 2), 'Both with no runs: run and walk for a beginner, 2 miles for the rest');

const usual = ask([ran(2, 3.1), ran(12, 3), ran(20, 2.9)]);
check(is(usual, 'easy', 3) && usual.run.minutes === 32, 'Recent runs: the usual distance, timed from their own pace');
check(usual.why.lastRun.date === back(2) && Math.abs(usual.why.usualMeters - 3 * MI) < 1, 'The sheet can say why');
check(is(ask([ran(2), ran(5), ran(9)]), 'long_run', 3.3), 'Three runs in two weeks and none long: up to a tenth past the longest');
check(is(ask([ran(2), ran(5, 3.3, 635, { runType: 'long_run' }), ran(9)]), 'easy', 3) && is(ask([ran(2), ran(5, 3.6), ran(9)]), 'easy', 3), 'A long run this week: back to easy');
check(is(ask([ran(2), ran(5), ran(9)], { legDay: true }), 'easy', 3), 'A leg day keeps it easy');
const fast = [ran(3), ran(5, 3.6), ran(9)];
check(is(ask(fast, { goal: 'Get Faster' }), 'tempo', 3), 'Get Faster: one tempo a week');
check(is(ask(fast, { goal: 'Get Faster', level: 'beginner' }), 'easy'), 'No tempo for a beginner');
check(is(ask([ran(2, 3, 600, { runType: 'tempo' }), ...fast], { goal: 'Get Faster' }), 'easy'), 'Not twice in a week');
check(is(ask([ran(1, 3.6), ran(5), ran(9)], { goal: 'Get Faster' }), 'easy'), 'Never the day after a long run');
const mid = tempoMiddle(ask(fast, { goal: 'Get Faster' }).run);
check(Math.abs(mid.meters - MI) < 1 && Math.abs(mid.paceSecondsPerMeter * MI - 571.5) < 1, 'The middle third of a tempo is a tenth quicker');
check(ask([ran(1)], { level: 'beginner' }).rest, 'A beginner who ran yesterday rests');
check(!ask([ran(1)]).rest && ask([ran(1), ran(2)]).rest, 'Everyone else rests after two days in a row');
check(!!ask([ran(1), ran(2)]).next, "A rest day names tomorrow's run");
check(is(ask([ran(18), ran(22), ran(26)]), 'easy', 2), 'Two to four weeks off: about two thirds');
check(is(ask([ran(40, 8), ran(45, 8)]), 'easy', 2) && is(ask([ran(40)], { level: 'beginner' }), 'run_walk') && is(ask([ran(40)], { level: 'advanced' }), 'easy', 3), 'Over four weeks off: starts over at their level');
check(ask(walkRuns(5), { level: 'beginner' }).run.walk.run.seconds === 60 && ask(walkRuns(8), { level: 'beginner' }).run.walk.run.seconds === 120, 'Run and walk: more running after six');
check(is(ask([ran(2, 2, 800), ...walkRuns(3).slice(1)], { level: 'beginner' }), 'easy'), 'Running one straight through ends run and walk');
check(is(ask([ran(1, 3, 1200, { runType: 'walk' }), ran(2, 3, 1200, { runType: 'walk' })], { runsNow: 'some' }), 'easy', 2), 'Walks are not runs');
check(!ask([ran(0)]).rest, 'Only days before today count');
check(ask([ran(2), ran(16, 3, 30), ran(20)]).run.minutes === 32, 'A car ride does not set the pace');

// ── Changing it ──
const easy = usual.run;
check(runLine(easy, 'imperial') === '32 min · 3.0 mi' && runLine(first.run, 'imperial') === '24 min · run 1 min, walk 2 min', 'The line under the title');
check(runLine(resizeRun(easy, 'shorter', 'imperial'), 'imperial') === '21 min · 2.0 mi' && runLine(resizeRun(easy, 'longer', 'imperial'), 'imperial') === '42 min · 4.0 mi', 'Shorter and longer, as drawn');
check(resizeRun(first.run, 'shorter', 'imperial').walk.rounds === 5 && resizeRun(first.run, 'longer', 'imperial').walk.rounds === 10, 'Run and walk changes by rounds');
check(resizeRun(easy, 'none', 'imperial') === easy, 'No run today keeps the run for later');
check(paceText(635 / MI, 'imperial') === '10:35 /mi' && runName(easy, 'metric') === 'Easy Run, 4.8 km', 'Pace and distance in either unit');
check(dayAfter('2026-12-31') === '2027-01-01' && daysBetween('2026-10-31', '2026-11-02') === 2, 'Days are counted across a year and a clock change');

// ── An unfinished workout keeps its own name ──
const { homeWorkoutTitle } = req('services/workoutTitle.ts');
const push = { style: 'Strength', split: 'Push' };
const named = (more) => homeWorkoutTitle({ unfinished: null, isRest: false, title: '', planned: 'Pull', ...more });
check(named({ unfinished: push, isRest: true, title: 'Cantilever (Push)' }) === 'Cantilever (Push)' && named({ unfinished: push, isRest: true }) === 'Push', 'Unfinished on a rest day: its own name, not Rest Day');
check(named({ unfinished: { ...push, fixedTitle: 'Upper A' }, isRest: true, title: 'Cantilever (Push)' }) === 'Upper A', 'A plan session keeps the name the plan gave it');
check(named({ unfinished: { style: 'Freestyle', split: 'Live Session' }, title: 'Cantilever (Push)' }) === 'Live Session', "Track Live goes by its own name, not today's workout's");
check(named({ isRest: true, title: 'Cantilever (Push)' }) === 'Rest Day' && named({ title: 'Cantilever (Push)' }) === 'Cantilever (Push)' && named({}) === 'Pull', 'With nothing unfinished, the title is as before');
check(['lift', 'run', 'both'].every((side) => ['due', 'done', 'rest', 'none'].every((run) => home(side, 'progress', run).startsWith('LIFT'))), 'Lift, Run or Both: the unfinished workout is on top at full size');

// Nothing odd comes out of any mix.
let sane = true;
for (const level of ['beginner', 'intermediate', 'advanced']) for (const goal of [null, ...RUNNING_GOAL_KEYS]) for (const runsNow of [null, ...RUNS_NOW]) for (const units of ['imperial', 'metric']) for (const legDay of [true, false]) for (let mask = 0; mask < 64; mask++) {
  const runs = [1, 2, 4, 8, 16, 35].filter((_, i) => mask & (1 << i)).map((n) => ran(n, 1 + (n % 5), 600));
  const a = suggestRun({ today, runs, level, goal, runsNow, units, legDay });
  const r = a.rest ? a.next : a.run;
  for (const size of ['usual', 'shorter', 'longer']) {
    const s = resizeRun(r, size, units);
    if (!(s.minutes >= 1 && s.minutes < 240) || (!s.walk && !(s.meters > 0)) || /NaN|undefined/.test(runLine(s, units))) sane = false;
  }
}
check(sane, 'Every mix of level, goal, unit and history gives a real run');

console.log(fails ? `\n${fails} FAILED` : '\nAll sides tests pass');
process.exit(fails ? 1 : 0);
