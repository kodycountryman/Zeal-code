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
          check(l.rest >= 30 && l.rest <= 300, `${p.id} ${s.title} ${l.id}: rest ${l.rest}`);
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
check(rec.recommendPlans({ goal: 'muscle', level: 'beginner', daysPerWeek: 4, equipment: 'none' }).every((r) => r.plan.equipment === 'none'), 'no equipment -> no gym or dumbbell plans');
const tight = rec.recommendPlans({ goal: 'run', level: 'beginner', daysPerWeek: 4, event: 'Marathon', eventDate: '2027-02-01' }, new Date('2026-12-15T12:00:00'));
check(!!tight.find((r) => r.plan.id === 'run-marathon-beginner')?.warning, 'marathon 7 weeks away -> warning on an 18-week plan');

const total = lib.PLAN_LIBRARY.length;
console.log(`\n${total} plans: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('All plan library checks passed');
