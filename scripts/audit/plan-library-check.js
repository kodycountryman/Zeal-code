// Curated plan library (Phase 41): every plan is well formed, uses real
// exercises, and its active-plan schedule lands on the right dates.
const { require: req } = require('./harness.js');
const lib = req('services/planLibrary/index.ts');
const rec = req('services/planLibrary/recommend.ts');
const conv = req('services/planLibrary/toSchedule.ts');
const db = req('mocks/exerciseDatabase.ts');

let failures = 0;
const check = (ok, label) => {
  if (!ok) { failures += 1; console.log(`FAIL  ${label}`); }
};

const ids = new Set(db.getZealExerciseDatabase().map((e) => e.id));
const seenIds = new Set();
const counts = {};

for (const p of lib.PLAN_LIBRARY) {
  counts[p.category] = (counts[p.category] || 0) + 1;
  check(!seenIds.has(p.id), `${p.id}: unique id`);
  seenIds.add(p.id);
  check(p.schedule.length === p.weeks, `${p.id}: ${p.schedule.length} weeks written, says ${p.weeks}`);
  check(p.whoFor.length >= 2 && p.summary.length > 40, `${p.id}: has a summary and who it's for`);
  p.schedule.forEach((w, wi) => {
    check(w.days.length === 7, `${p.id} week ${wi + 1}: 7 days`);
    const sessions = w.days.filter(Boolean);
    const isLast = wi === p.schedule.length - 1;
    // Test, race and deload weeks may be lighter; normal weeks match the plan's days per week.
    if (!isLast && w.phase !== 'Test') check(sessions.length === p.daysPerWeek, `${p.id} week ${wi + 1}: ${sessions.length} sessions, plan says ${p.daysPerWeek}`);
    else check(sessions.length >= 2 && sessions.length <= p.daysPerWeek, `${p.id} week ${wi + 1}: ${sessions.length} sessions in its last/test week`);
    if (wi === 0) check(!!w.days[0], `${p.id}: Day 1 is a session (so day 1 shows on Home)`);
    for (const s of sessions) {
      check(s.minutes > 0 && Number.isFinite(s.minutes), `${p.id} week ${wi + 1} ${s.title}: minutes ${s.minutes}`);
      check(typeof s.detail === 'string' && s.detail.length > 5 && !/NaN|undefined/.test(s.detail), `${p.id} week ${wi + 1} ${s.title}: detail "${s.detail}"`);
      if (s.kind === 'lift') {
        check(Array.isArray(s.lifts) && s.lifts.length >= 3, `${p.id} week ${wi + 1} ${s.title}: has lifts`);
        for (const l of s.lifts || []) {
          check(ids.has(l.id), `${p.id} ${s.title}: exercise id "${l.id}" exists`);
          check(l.sets >= 1 && l.sets <= 8, `${p.id} ${s.title} ${l.id}: sets ${l.sets}`);
          check(l.rest >= (s.circuit ? 15 : 30) && l.rest <= 300, `${p.id} ${s.title} ${l.id}: rest ${l.rest}`);
        }
      } else {
        check(!s.lifts, `${p.id} ${s.title}: only lifting days list exercises`);
      }
      if (s.distance !== undefined) check(s.distance > 0, `${p.id} ${s.title}: distance ${s.distance}`);
    }
    // Strength plans never put the same lifting day twice in a row.
    for (let d = 1; d < 7; d++) {
      const a = w.days[d - 1], b = w.days[d];
      if (a && b && a.kind === 'lift' && b.kind === 'lift') check(a.title !== b.title, `${p.id} week ${wi + 1}: ${a.title} two days running`);
    }
  });
}

// ── The training itself (Phase 27, Wave 3) ──────────────
const DB = new Map(db.getZealExerciseDatabase().map((e) => [e.id, e]));
const setsIn = (w) => w.days.reduce((t, s) => t + (s?.lifts ?? []).reduce((a, l) => a + l.sets, 0), 0);
const isEvent = (s) => s.effort === 'Race' || /^Race day|^Century ride|^Gran fondo|^Open water swim/.test(s.title);
const minutesIn = (w) => w.days.filter((s) => s && !isEvent(s)).reduce((t, s) => t + s.minutes, 0);
const HARD = new Set(['Base', 'Build', 'Peak']);
for (const p of lib.PLAN_LIBRARY) {
  const weeks = p.schedule;
  const lifting = p.category === 'strength' || p.category === 'bodybuilding';
  // Hard weeks add work gradually. An easy week in between is compared past, not with.
  let lastHard = null;
  for (const [i, w] of weeks.entries()) {
    if (!HARD.has(w.phase)) continue;
    const sets = setsIn(w);
    if (lastHard && sets) check(sets <= lastHard * 1.21, `${p.id} week ${i + 1}: ${lastHard} to ${sets} sets`);
    if (sets) lastHard = sets;
  }
  if (p.category === 'bodybuilding') {
    const hard = weeks.filter((w) => HARD.has(w.phase)).map(setsIn);
    check(Math.max(...hard) <= hard[0] * 1.26, `${p.id}: hardest week is ${Math.round((Math.max(...hard) / hard[0] - 1) * 100)}% above week 1`);
    weeks.forEach((w, i) => { if (i && HARD.has(w.phase) && HARD.has(weeks[i - 1].phase)) check(setsIn(w) <= setsIn(weeks[i - 1]) * 1.13, `${p.id} week ${i + 1}: jumps from ${setsIn(weeks[i - 1])} to ${setsIn(w)} sets`); });
    check(weeks[weeks.length - 1].phase === 'Deload', `${p.id}: ends on an easy week`);
  }
  // A taper really cuts the work, and is never the biggest week.
  const raceWeek = weeks.findIndex((w) => w.phase === 'Race');
  const peak = Math.max(...weeks.filter((w) => HARD.has(w.phase)).map(minutesIn));
  weeks.forEach((w, i) => {
    if (w.phase === 'Taper') check(minutesIn(w) <= peak * 0.8, `${p.id} week ${i + 1}: taper is ${Math.round((minutesIn(w) / peak) * 100)}% of the biggest week`);
  });
  if (raceWeek > 0 && weeks.length >= 8 && p.id !== 'run-couch-to-5k') check(minutesIn(weeks[raceWeek]) <= peak * 0.7, `${p.id}: race week is ${Math.round((minutesIn(weeks[raceWeek]) / peak) * 100)}% of the biggest week before the race`);
  // Running miles climb gradually from one hard week to the biggest so far.
  if (p.category === 'running' || p.category === 'hybrid') {
    let most = 0;
    weeks.forEach((w, i) => {
      const miles = w.days.filter((s) => s?.kind === 'run' && !isEvent(s)).reduce((t, s) => t + (s.distance ?? 0), 0);
      if (!HARD.has(w.phase) || !miles) return;
      if (most) check(miles <= Math.max(most * 1.13, most + 2.5), `${p.id} week ${i + 1}: ${most} to ${miles} miles`);
      most = Math.max(most, miles);
    });
  }
  // The length on the card is the length of a normal day.
  const usual = weeks.filter((w) => HARD.has(w.phase)).flatMap((w) => w.days.filter(Boolean).map((s) => s.minutes)).sort((a, b) => a - b);
  const mid = usual[Math.floor(usual.length / 2)];
  check(Math.abs(mid - p.sessionMinutes) <= 7, `${p.id}: says ${p.sessionMinutes} min, a normal day is ${mid}`);
  if (lifting) check(usual[usual.length - 1] <= p.sessionMinutes + 10, `${p.id}: says ${p.sessionMinutes} min, longest day is ${usual[usual.length - 1]}`);
  check(/^About \d+ min(, up to .+)?$/.test(lib.sessionLengthLabel(p)), `${p.id}: "${lib.sessionLengthLabel(p)}"`);
  // Dumbbell plans train the back about as much as the chest.
  if (p.equipment === 'dumbbells') {
    const week = weeks.filter((w) => HARD.has(w.phase)).slice(0, 2);
    const count = (test) => week.reduce((t, w) => t + w.days.flatMap((s) => s?.lifts ?? []).filter((l) => DB.get(l.id).primary_muscles.some(test)).reduce((a, l) => a + l.sets, 0), 0);
    const back = count((m) => /upper_back|lats/.test(m)); const chest = count((m) => /chest/.test(m));
    check(back >= chest * 0.75 && back >= 10, `${p.id}: ${back} back sets to ${chest} chest sets over two weeks`);
  }
  // Circuits: the same number of rounds everywhere, and a longer rest after each round.
  for (const s of weeks.flatMap((w) => w.days).filter((d) => d?.circuit)) {
    check(new Set(s.lifts.map((l) => l.sets)).size === 1, `${p.id} ${s.title}: rounds match`);
    check(s.lifts[s.lifts.length - 1].rest > s.lifts[0].rest, `${p.id} ${s.title}: rests between rounds`);
  }
}
// Hybrid Race Prep: an easy run every week, and it plays as a circuit in the app.
{
  const p = lib.PLAN_LIBRARY.find((x) => x.id === 'hybrid-race-prep');
  check(p.schedule.every((w) => w.days.some((s) => s?.title === 'Easy run')), 'Race Prep: an easy run every week');
  check(p.schedule.slice(0, 9).every((w) => w.days.some((s) => s?.circuit)), 'Race Prep: a stations circuit every week before race week');
  const eng = req('services/workoutEngine.ts');
  const session = req('services/workoutSession.ts');
  const day = conv.buildCuratedSchedule(p, '2026-12-15').weeks[0].days.find((d) => d.curated_circuit);
  const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
  const w = eng.generateWorkout({ style: day.style, split: day.session_type, targetDuration: day.target_duration, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate', sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false, specificMuscles: [], seedOffset: 1 }, day);
  check(w.workout.every((ex) => !ex.warmupSets), 'Race Prep: no lighter sets inside a circuit');
  const lift = conv.buildCuratedSchedule(lib.getCuratedPlan('strength-wave'), '2026-12-15').weeks[0].days[0];
  const squat = eng.generateWorkout({ style: 'Strength', split: '', targetDuration: 45, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate', sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false, specificMuscles: [], seedOffset: 1 }, lift).workout;
  check(squat[0].warmupSets === 3 && squat[1].warmupSets === 1 && !squat[2].warmupSets, 'Wave Strength: lighter sets lead into the first two lifts');
  const sets = (ex) => Array.from({ length: ex.sets }, (_, i) => ({ setNumber: i + 1, weight: 0, reps: 10, done: false }));
  const steps = session.planSession(w, sets, 1).allSteps;
  const n = w.workout.length;
  check(steps.slice(0, n).every((s, i) => s.round === 0 && s.exercise === w.workout[i]) && steps[n].round === 1 && steps[n].exercise === w.workout[0], 'Race Prep: the walk-through goes station to station, then round again');
  check(steps[0].restAfterSec === 20 && steps[n - 1].restAfterSec === 120, `Race Prep: ${steps[0].restAfterSec} sec between stations, ${steps[n - 1].restAfterSec} between rounds`);
}

// The set wheels can show every distance a plan asks for (they snap to the nearest value they have).
{
  const { DISTANCE_VALUES_METERS } = req('services/workoutSession.ts');
  for (const p of lib.PLAN_LIBRARY) for (const l of p.schedule.flatMap((w) => w.days).flatMap((s) => s?.lifts ?? [])) {
    const m = /^(\d+) m$/.exec(l.reps);
    if (m) check(DISTANCE_VALUES_METERS.includes(+m[1]), `${p.id} ${l.id}: the wheel has ${l.reps}`);
  }
}

// Free plans: exactly 2 Strength and 1 Run (owner, 2026-12-15).
const free = lib.PLAN_LIBRARY.filter((p) => p.free);
check(free.filter((p) => p.category === 'strength').length === 2, 'two free Strength plans');
check(free.filter((p) => p.category === 'running').length === 1, 'one free Run plan');
check(free.length === 3, 'no other free plans');

// Every type ships 4 to 8 plans.
for (const c of lib.CATEGORY_ORDER) check((counts[c] || 0) >= 4, `${c}: ${counts[c] || 0} plans`);

// Schedule conversion: Day 1 lands on the start date, dates are consecutive, lifting days carry their exercises.
for (const p of lib.PLAN_LIBRARY) {
  const { plan, schedule } = conv.buildCuratedActivePlan(p, '2026-12-15', 'intermediate');
  const days = schedule.weeks.flatMap((w) => w.days);
  check(days.length === p.weeks * 7, `${p.id}: ${days.length} scheduled days`);
  check(days[0].date === '2026-12-15', `${p.id}: day 1 is the start date`);
  check(days[days.length - 1].date === plan.endDate, `${p.id}: last day is the end date`);
  check(!days[0].is_rest, `${p.id}: day 1 is not a rest day`);
  for (const d of days) {
    if (d.curated_kind === 'lift') check((d.curated_exercises || []).length >= 3 && d.activity_type === 'strength', `${p.id} ${d.date}: lifting day carries its exercises`);
    if (d.curated_kind === 'run') check(d.activity_type === 'run' && !!d.run_description, `${p.id} ${d.date}: run day has a description`);
  }
  check(plan.mode === conv.planMode(p) && plan.curatedPlanId === p.id, `${p.id}: plan slot and id`);
}

// Recommender: sensible answers give sensible first picks.
const top = (a) => rec.recommendPlans(a, new Date('2026-12-15T12:00:00'))[0]?.plan.id;
check(top({ goal: 'stronger', level: 'beginner', daysPerWeek: 3, equipment: 'gym' }) === 'strength-beginner-barbell', 'beginner, 3 days, gym -> Beginner Barbell');
check(top({ goal: 'stronger', level: 'beginner', daysPerWeek: 3, equipment: 'dumbbells' }) === 'strength-home-dumbbell', 'beginner, 3 days, dumbbells -> Dumbbell at Home');
check(top({ goal: 'run', level: 'beginner', daysPerWeek: 3, event: '5K' }) === 'run-couch-to-5k', 'beginner runner, 5K -> Couch to 5K');
check(top({ goal: 'run', level: 'intermediate', daysPerWeek: 5, event: 'Marathon' }) === 'run-marathon-intermediate', 'intermediate, 5 days, marathon -> Marathon Intermediate');
check(top({ goal: 'triathlon', level: 'advanced', daysPerWeek: 6, event: 'Ironman' }) === 'tri-ironman', 'advanced triathlete, Ironman -> Full Ironman');
check(top({ goal: 'muscle', level: 'advanced', daysPerWeek: 6, equipment: 'gym' }) === 'bb-ppl', 'advanced, 6 days, muscle -> PPL');
for (const [goal, cats] of [['tone', ['bodybuilding', 'hybrid']], ['lose_weight', ['hybrid', 'bodybuilding']]]) for (const level of ['beginner', 'intermediate', 'advanced']) {
  const list = rec.recommendPlans({ goal, level, daysPerWeek: 4, equipment: 'gym' });
  check(list.length >= 3 && list.every((r) => cats.includes(r.plan.category)), `${goal}, ${level}: ${list.slice(0, 2).map((r) => r.plan.id).join(', ')}`);
}
check(rec.recommendPlans({ goal: 'muscle', level: 'beginner', daysPerWeek: 4, equipment: 'none' }).every((r) => r.plan.equipment === 'none'), 'no equipment -> no gym or dumbbell plans');
const tight = rec.recommendPlans({ goal: 'run', level: 'beginner', daysPerWeek: 4, event: 'Marathon', eventDate: '2027-02-01' }, new Date('2026-12-15T12:00:00'));
check(!!tight.find((r) => r.plan.id === 'run-marathon-beginner')?.warning, 'marathon 7 weeks away -> warning on an 18-week plan');

const total = lib.PLAN_LIBRARY.length;
console.log(`\n${total} plans: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('All plan library checks passed');
