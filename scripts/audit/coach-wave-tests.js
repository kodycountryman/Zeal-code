// The Coach's travel, new paces and Sunday recap rules, over every library plan and custom plans.
// Run: npm run audit:coach
const { require: req } = require('./harness.js');
const coach = req('services/planCoach.ts');
const trip = req('services/planTrip.ts');
const pace = req('services/paceCheck.ts');
const recap = req('services/weekRecap.ts');
const lib = req('services/planLibrary/index.ts');
const conv = req('services/planLibrary/toSchedule.ts');
const E = req('services/planEngine.ts');
const C = req('services/planConstants.ts');
const eng = req('services/workoutEngine.ts');
const eq2 = req('services/equipment.ts');
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();

const problems = new Map(); let checks = 0;
const check = (ok, rule, where = '') => { checks += 1; if (!ok) { const p = problems.get(rule) ?? { n: 0, first: typeof where === 'function' ? where() : where }; p.n += 1; problems.set(rule, p); } };
const eq = (got, want, rule) => check(JSON.stringify(got) === JSON.stringify(want), rule, () => `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
const START = '2027-01-04'; // A Monday.
const { addDays, daysOf } = coach;
const miles = (w) => w.days.filter((d) => d.activity_type === 'run').reduce((n, d) => n + (d.target_distance_miles ?? 0), 0);

const plans = lib.PLAN_LIBRARY.map((p) => ({ name: p.id, schedule: conv.buildCuratedSchedule(p, START) }));
const runPlan = (id, days, extra = {}) => { const cfg = C.RUN_PLAN_CONFIGS[id]; return E.generateRunPlanSchedule({ goal: id, style: 'Running', event: cfg.event ? [cfg.event] : [], daysPerWeek: days, sessionDuration: 60, experienceLevel: 'intermediate', planLength: cfg.defaultWeeks, startDate: START, trainingSplit: 'Running', ...extra }); };
for (const id of Object.keys(C.RUN_PLAN_CONFIGS)) for (const days of [3, 4, 5, 6]) plans.push({ name: `${id} ${days}d`, schedule: runPlan(id, days) });
for (const days of [3, 4, 5, 6]) for (const split of ['Full Body', 'Upper / Lower', 'Push / Pull / Legs']) {
  plans.push({ name: `lift ${days}d ${split}`, schedule: E.generateBuilderSchedule({ goal: 'build_muscle', style: 'Strength', event: [], daysPerWeek: days, sessionDuration: 60, experienceLevel: 'intermediate', planLength: 8, startDate: START, trainingSplit: split }) });
  plans.push({ name: `hybrid ${days}d ${split}`, schedule: E.generateBuilderSchedule({ goal: 'hybrid_lift_run', style: 'Hybrid', event: [], daysPerWeek: days, sessionDuration: 60, experienceLevel: 'intermediate', planLength: 12, startDate: START, trainingSplit: split }) });
}

// ── Travel: days off ────────────────────────────────────
let moves = 0; let skips = 0;
for (const { name, schedule } of plans) {
  const days = daysOf(schedule); const before = JSON.stringify(schedule);
  for (let at = 0; at < days.length; at += 2) for (const span of [1, 3]) {
    const today = days[Math.max(0, at - 1)].date;
    const daysOff = days.slice(at, at + span).map((d) => d.date);
    const done = new Set(days.filter((d) => !d.is_rest && d.date < today).map((d) => d.date));
    const r = trip.clearDaysOff({ schedule, today, daysOff, done });
    const where = () => `${name}, off ${daysOff.join()}`;
    const next = daysOf(r.schedule);
    check(JSON.stringify(schedule) === before, 'travel never changes the plan passed in', where);
    check(next.length === days.length && next.every((d, i) => d.date === days[i].date), 'travel keeps every date', where);
    check(next.every((d) => !daysOff.includes(d.date) || d.is_rest || coach.isEventDay(d)), 'a day off has no session', where);
    check(next.every((d, i) => d.date >= today || d === days[i]), 'travel never touches the past', where);
    check(days.every((d, i) => !coach.isEventDay(d) || next[i] === d), 'travel never moves a race', where);
    check(r.schedule.weeks.every((w, i) => miles(w) <= miles(schedule.weeks[i]) + 0.001), 'travel never adds miles to a week', where);
    check(coach.longestStreak(next.map((d) => !d.is_rest)) <= Math.max(2, coach.longestStreak(days.map((d) => !d.is_rest))), 'travel adds no longer streak', where);
    r.changes.forEach((c) => { if (c.to) moves += 1; else skips += 1; });
    const back = trip.undoTripMoves(r.schedule, { moves: r.moves }, today, done);
    check(JSON.stringify(daysOf(back.schedule)) === JSON.stringify(days), 'ending the trip straight away restores the plan', where);
  }
}
check(moves > skips / 4, 'travel finds room for a fair share of sessions', `${moves} moved, ${skips} skipped`);
{
  const { schedule } = plans.find((p) => p.name === 'lift 4d Upper / Lower');
  const first = daysOf(schedule).find((d) => !d.is_rest);
  const r = trip.clearDaysOff({ schedule, today: first.date, daysOff: [first.date], done: new Set() });
  if (r.moves[0]?.now[1]) {
    const back = trip.undoTripMoves(r.schedule, { moves: r.moves }, first.date, new Set([r.moves[0].now[1].date]));
    check(back.schedule === r.schedule, 'a moved session already done is not put back');
  }
  const plan = { trip: { from: '2027-01-05', until: '2027-01-08', equipment: { db_50: 1 } }, equipment: { olympic_bar_45: 1 } };
  eq([trip.planGear(plan, {}, '2027-01-04').travel, trip.planGear(plan, {}, '2027-01-05').travel, trip.planGear(plan, {}, '2027-01-08').travel, trip.planGear(plan, {}, '2027-01-09').travel], [false, true, true, false], 'the trip starts and ends by itself');
  eq(trip.planGear({ ...plan, pausedAt: 'x' }, {}, '2027-01-06').travel, false, 'a paused plan is not traveling');
}

// ── Travel: what gets built ─────────────────────────────
const base = { restSlider: 0.5, fitnessLevel: 'intermediate', sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false, specificMuscles: [], bodyweightLbs: 180 };
let built = 0; let kept = 0; let asked = 0;
for (const { name, schedule } of plans) {
  const seen = new Set();
  for (const day of daysOf(schedule)) {
    if (!trip.usesGear(day) || day.activity_type === 'cross_train' || seen.has(day.session_type) || seen.size >= 4) continue;
    seen.add(day.session_type);
    for (const gear of trip.TRIP_GEAR) {
      const w = eng.generateWorkout({ ...base, style: day.style, split: day.session_type, targetDuration: day.target_duration, availableEquipment: gear.equipment, travel: true }, day);
      const have = eq2.normalizeEquipment(gear.equipment);
      const where = () => `${name}, ${day.session_type}, ${gear.name}`;
      built += 1;
      for (const ex of w.workout) {
        const ref = ex.exerciseRef ?? db.find((z) => z.name === ex.name);
        check(!ref?.equipment_required || eq2.canDoWith(ref, have), 'a travel workout only uses the trip\'s equipment', () => `${where()}: ${ex.name} needs ${eq2.missingEquipment(ref, have)}`);
      }
      check(w.workout.length >= 2, 'a travel workout has at least two exercises', () => `${where()}: ${w.workout.length}`);
      if (day.curated_exercises) { asked += day.curated_exercises.length; kept += w.workout.length; }
      check(new Set(w.workout.map((e) => e.name)).size === w.workout.length, 'a travel workout has no repeats', where);
    }
  }
}

// ── New paces ───────────────────────────────────────────
const MI = 1609.344;
const splitRun = (day, ratio) => {
  const hard = parseFloat(day.run_description.match(/with ([\d.]+) mi/)?.[1] ?? '0');
  const target = (day.target_pace_min_sec_per_mile + day.target_pace_max_sec_per_mile) / 2;
  const mile = (sec, share = 1) => ({ index: 1, unit: 'imperial', distanceMeters: MI * share, durationSeconds: sec * share, paceSecondsPerMeter: sec / MI });
  const splits = [mile(640)]; for (let left = hard; left > 0; left -= 1) splits.push(mile(target * ratio, Math.min(1, left))); splits.push(mile(650));
  const rep = day.intervals?.repeats[0];
  const intervalSplits = day.run_type === 'interval' ? Array.from({ length: rep.count }, () => ({ name: 'Work', distanceMeters: rep.work_distance_meters, durationSeconds: (rep.work_distance_meters / MI) * rep.target_pace_sec_per_mile * ratio })) : undefined;
  return { date: day.date, source: 'gps', runType: day.run_type, splits, intervalSplits, distanceMeters: day.target_distance_miles * MI, durationSeconds: 3000 };
};
for (const [id, extra] of [['run_10k', {}], ['run_10k', { targetPaceSecPerMile: 480 }], ['run_5k', { targetPaceSecPerMile: 440 }], ['run_half_marathon', {}], ['run_general', {}]]) {
  const schedule = runPlan(id, 5, extra); const days = daysOf(schedule);
  const hard = days.filter((d) => ['interval', 'tempo', 'threshold'].includes(d.run_type) && !d.is_deload_week && d.phase !== 'taper');
  const plan = { endDate: days.at(-1).date, planLength: schedule.weeks.length, ...extra };
  const today = hard[3].date; const soFar = hard.slice(0, 4);
  const ask = (runs, more = {}) => pace.paceSuggestion({ plan: { ...plan, ...more }, schedule, today, runs, raceMiles: C.RUN_PLAN_CONFIGS[id].raceDistanceMiles });
  const where = `${id} ${JSON.stringify(extra)}`;
  eq(ask(soFar.map((d) => splitRun(d, 1))), null, 'runs on target change nothing');
  eq(ask(soFar.slice(0, 1).map((d) => splitRun(d, 0.9))), null, 'one fast run is never enough');
  eq(ask(soFar.map((d, i) => splitRun(d, i % 2 ? 0.94 : 1.05))), null, 'runs that disagree change nothing');
  const easy = days.filter((d) => d.run_type === 'easy' && d.date <= today);
  eq(ask(easy.map((d) => ({ ...splitRun({ ...d, run_description: 'with 2 mi' }, 0.8), runType: 'easy' }))), null, 'fast easy runs change nothing');
  for (const ratio of [0.96, 0.85, 1.05, 1.15]) {
    const s = ask(soFar.map((d) => splitRun(d, ratio)));
    check(!!s, 'three clear runs get a suggestion', `${where} at ${ratio}`); if (!s) continue;
    if (id === 'run_10k' && (ratio === 0.96 || ratio === 1.05)) console.log(`   ${s.title}: ${s.reason}`);
    check(s.ratio >= 0.95 && s.ratio <= 1.05 && (s.ratio < 1) === (ratio < 1), 'a change is capped and goes the right way', where);
    check(!/undefined|NaN|null|\bAI\b/.test(s.title + s.reason) && s.title.length < 60, 'pace wording is complete', s.reason);
    const next = daysOf(s.result.schedule);
    check(next.every((d, i) => d.date > today || JSON.stringify(d) === JSON.stringify(days[i])), 'paces up to today stay', where);
    next.forEach((d, i) => {
      const was = days[i]; if (d.date <= today || d.activity_type !== 'run') return;
      const goalRun = ['race', 'race_pace'].includes(d.run_type) || /goal pace/.test(was.run_description);
      if (goalRun && extra.targetPaceSecPerMile) check(JSON.stringify(d) === JSON.stringify(was), 'the race goal is left alone', where);
      else check(ratio < 1 ? d.target_pace_max_sec_per_mile < was.target_pace_max_sec_per_mile : d.target_pace_max_sec_per_mile > was.target_pace_max_sec_per_mile, 'every training run changes', () => `${where} ${d.date} ${d.run_type}`);
      check(d.target_distance_miles === was.target_distance_miles, 'distances stay', where);
      const said = d.run_description.match(/(\d+):(\d\d)\/mi/);
      if (said && d.run_type !== 'race') check(Math.abs(+said[1] * 60 + +said[2] - (d.target_pace_min_sec_per_mile + d.target_pace_max_sec_per_mile) / 2) <= 1, 'the wording matches the pace', () => `${where} ${d.run_description}`);
    });
  }
  const fast = soFar.map((d) => splitRun(d, 0.94));
  eq(ask(fast, { pacesAnsweredOn: today }), null, 'an answered card needs new runs');
  eq(ask(fast, { pausedAt: today }), null, 'a paused plan keeps its paces');
  eq(ask(fast.map((r) => ({ ...r, source: 'manual' }))), null, 'typed-in runs do not count');
  if (C.RUN_PLAN_CONFIGS[id].raceDistanceMiles) {
    const late = days.at(-8).date;
    eq(pace.paceSuggestion({ plan, schedule, today: late, runs: hard.map((d) => splitRun(d, 0.94)) }), null, 'nothing changes close to the race');
  }
}

// ── Sunday recap ────────────────────────────────────────
eq([recap.recapSunday(new Date(2027, 0, 10, 16)), recap.recapSunday(new Date(2027, 0, 10, 17)), recap.recapSunday(new Date(2027, 0, 11, 9)), recap.recapSunday(new Date(2027, 0, 12, 9))], [null, '2027-01-10', '2027-01-10', null], 'the recap runs from Sunday 5 pm through Monday');
{
  const { schedule } = plans.find((p) => p.name === 'lift 4d Upper / Lower');
  const week = schedule.weeks[0].days.filter((d) => !d.is_rest);
  const make = (completedDays, extra = {}) => recap.weekRecap({ plans: [{ schedule, completedDays, ...extra }], sunday: '2027-01-10', runDates: new Set(), workoutDates: new Set(), distance: '6.2 mi' });
  eq(make(week.map((d) => d.date)).title, 'You did all 4 sessions', 'a full week says so');
  const r = make([week[0].date], { coachLog: [{ date: '2027-01-06', title: 'Upper moved to Thursday' }, { date: '2027-01-02', title: 'Old' }] });
  eq([r.title, r.changed], ['1 of 4 sessions done', ['Upper moved to Thursday']], 'a part week counts, with this week\'s changes only');
  console.log(`   ${r.done} | ${r.next}`);
  eq(make([], { pausedAt: 'x' }), null, 'a paused plan has no recap');
  for (const { name, schedule: s } of plans) for (let i = 1; i <= s.weeks.length + 1; i++) {
    const x = recap.weekRecap({ plans: [{ schedule: s, completedDays: [] }], sunday: addDays(START, i * 7 - 1), runDates: new Set(), workoutDates: new Set() });
    if (x) check(!/undefined|NaN|null/.test(JSON.stringify([x.title, x.done, x.next])), 'recap wording is complete', () => `${name}: ${JSON.stringify(x)}`);
  }
}
console.log(`coach waves: ${checks} checks, days off: ${moves} moved ${skips} skipped, ${built} travel workouts (library lifts kept ${kept} of ${asked})`);
for (const [rule, p] of problems) console.log(`FAIL  ${rule}  x${p.n}\n      ${p.first}`);
process.exit(problems.size ? 1 : 0);
