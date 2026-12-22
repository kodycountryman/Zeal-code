// Plan science checks: every custom run, hybrid and Hyrox plan, and the weights and injury swaps
// in library lifting days. Run: npm run audit:plans
const { require: req } = require('./harness.js');
const E = req('services/planEngine.ts');
const C = req('services/planConstants.ts');
const eng = req('services/workoutEngine.ts');
const lib = req('services/planLibrary/index.ts');
const conv = req('services/planLibrary/toSchedule.ts');
const load = req('services/planLoad.ts');
const sug = req('services/loadSuggestion.ts');
const safety = req('services/safety.ts');
const paces = req('services/runPaces.ts');
const ev = req('services/eventPlans.ts');
const reps = req('services/planReps.ts');
const { canDoWith, normalizeEquipment } = req('services/equipment.ts');
const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
const DB = new Map(req('mocks/exerciseDatabase.ts').getZealExerciseDatabase().map((e) => [e.id, e]));

const problems = [];
let checks = 0;
const check = (ok, what) => { checks += 1; if (!ok) problems.push(what); };
const START = '2026-12-07';
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const HARD = new Set(['tempo', 'threshold', 'interval', 'fartlek', 'hill_repeats', 'progression', 'race_pace']);
const runsOf = (w) => w.days.filter((d) => d.activity_type === 'run');
const milesOf = (w) => runsOf(w).filter((d) => d.run_type !== 'race').reduce((n, d) => n + d.target_distance_miles, 0);
const easy = (w) => w.is_deload || w.phase === 'taper';

/** Rules every plan with running in it must keep. */
function checkMileage(name, weeks, race) {
  let long = 0; let total = 0; let peakLong = 0; let peakWeek = 0;
  weeks.forEach((w, i) => {
    const at = `${name} week ${i + 1}`;
    const runs = runsOf(w);
    const longRun = runs.find((d) => d.run_type === 'long_run');
    const raceDay = race && i === weeks.length - 1;
    for (const d of runs) {
      check(d.target_distance_miles >= 2 && Number.isFinite(d.target_distance_miles), `${at}: ${d.run_type} is ${d.target_distance_miles} mi`);
      if (longRun && d !== longRun) check(d.target_distance_miles <= longRun.target_distance_miles, `${at}: ${d.run_type} ${d.target_distance_miles} mi is longer than the long run`);
    }
    if (raceDay) {
      check(runs[runs.length - 1].run_type === 'race' && runs.filter((d) => d.run_type === 'race').length === 1, `${at}: the race is the last run`);
      check(!HARD.has(runs[runs.length - 2]?.run_type), `${at}: hard run right before the race`);
      check(milesOf(w) <= peakWeek * 0.75, `${at}: ${milesOf(w)} mi around the race, peak ${peakWeek}`);
      return;
    }
    check(!!longRun, `${at}: has a long run`);
    if (!longRun) return;
    const l = longRun.target_distance_miles; const t = milesOf(w);
    if (w.is_deload) {
      check(l < long || long <= 3.5, `${at}: recovery long run ${l} mi, was ${long}`);
      check(t <= total, `${at}: recovery week ${t} mi, was ${total}`);
      check(!runs.some((d) => HARD.has(d.run_type)), `${at}: hard run in a recovery week`);
      return;
    }
    if (long) check(l <= Math.max(long * 1.1, long + 1) + 0.01, `${at}: long run jumps ${long} to ${l} mi`);
    if (total) check(t <= Math.max(total * 1.2, total + 2.5) + 0.01, `${at}: week jumps ${total} to ${t} mi`);
    if (!easy(w)) { long = Math.max(long, l); total = Math.max(total, t); }
    peakLong = Math.max(peakLong, l); peakWeek = Math.max(peakWeek, t);
  });
  return { peakLong, peakWeek };
}

const params = (day, extra = {}) => ({
  style: day.style, split: day.session_type, targetDuration: 60, restSlider: 0.5, availableEquipment: gym,
  fitnessLevel: 'intermediate', sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: false,
  coolDown: false, recovery: false, addCardio: false, specificMuscles: [], bodyweightLbs: 180, ...extra,
});

// ── Run plans ───────────────────────────────────────────
for (const cfg of Object.values(C.RUN_PLAN_CONFIGS)) for (const level of LEVELS) for (const days of [3, 4, 5, 6]) {
  const name = `${cfg.id} ${level} ${days}d`;
  const s = E.generateRunPlanSchedule({
    goal: cfg.id, style: 'Running', event: cfg.event ? [cfg.event] : [], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: level, planLength: cfg.defaultWeeks, startDate: START, trainingSplit: 'Running',
  });
  check(s.weeks.length === cfg.defaultWeeks, `${name}: ${s.weeks.length} weeks, should be ${cfg.defaultWeeks}`);
  check(s.weeks.every((w) => runsOf(w).length === days), `${name}: ${days} runs every week`);
  const { peakLong, peakWeek } = checkMileage(name, s.weeks, cfg.raceDistanceMiles !== null);
  const quoted = E.runPlanMiles(cfg, level, days);
  check(Math.abs(quoted.peak - peakWeek) <= 0.5 && quoted.long === peakLong, `${name}: builder quotes ${quoted.peak} mi, plan peaks at ${peakWeek}`);
  if (days >= 4) check(peakWeek >= cfg.peakWeeklyMilesByLevel[level] * 0.7, `${name}: peaks at only ${peakWeek} mi`);
  if (cfg.id === 'run_marathon' && level !== 'beginner' && days >= 4) check(peakLong >= 18, `${name}: longest run is only ${peakLong} mi`);
}

// ── Hybrid plans ────────────────────────────────────────
for (const level of LEVELS) for (const days of [2, 3, 4, 5, 6, 7]) for (const length of C.PLAN_LENGTHS) {
  for (const split of ['Full Body', 'Upper / Lower', 'Push / Pull / Legs']) {
    const name = `hybrid ${level} ${days}d ${length}w ${split}`;
    const s = E.generateBuilderSchedule({
      goal: 'hybrid_lift_run', style: 'Hybrid', event: [], daysPerWeek: days, sessionDuration: 60,
      experienceLevel: level, planLength: length, startDate: START, trainingSplit: split,
    });
    check(s.weeks.length === length, `${name}: ${s.weeks.length} weeks`);
    check(s.weeks.every((w) => w.days.filter((d) => !d.is_rest).length === days), `${name}: ${days} sessions every week`);
    checkMileage(name, s.weeks, false);
    if (split === 'Full Body') continue;
    const lifts = s.weeks.flatMap((w) => w.days.filter((d) => d.activity_type === 'strength').map((d) => d.session_type));
    const firstThree = s.weeks.slice(0, 3).flatMap((w) => w.days.filter((d) => d.activity_type === 'strength').map((d) => d.session_type));
    check(firstThree.some((x) => /leg|lower/i.test(x)), `${name}: no leg day in the first three weeks (${[...new Set(lifts)].join(', ')})`);
  }
}

// ── Hyrox race plans ────────────────────────────────────
for (const level of LEVELS) for (const days of [2, 3, 4, 5, 6, 7]) for (const length of C.PLAN_LENGTHS) {
  const name = `hyrox ${level} ${days}d ${length}w`;
  const s = E.generatePlanSchedule({
    goal: 'event_preparation', style: 'Hyrox', event: ['Hyrox Race'], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: level, planLength: length, startDate: START, trainingSplit: 'Push / Pull / Legs',
  });
  const types = s.weeks.map((w) => w.days.filter((d) => !d.is_rest).map((d) => d.session_type));
  check(types.flat().every((t) => /Circuit|Compromised|Station|Simulation/.test(t)), `${name}: lifting split in a race plan`);
  check(types.every((t) => t.includes('Compromised Run')), `${name}: running with stations every week`);
  types.forEach((t, i) => {
    const sims = t.filter((x) => /Simulation/.test(x)).length;
    check(sims <= 1, `${name} week ${i + 1}: ${sims} simulations`);
    if (easy(s.weeks[i])) check(sims === 0, `${name} week ${i + 1}: simulation in an easy week`);
    if (i > 0 && sims) check(!types[i - 1].some((x) => /Simulation/.test(x)), `${name} week ${i + 1}: simulations two weeks running`);
  });
  const full = types.flat().filter((x) => x === 'Full Simulation').length;
  check(full === (level !== 'beginner' && length >= 8 ? 1 : 0), `${name}: ${full} full simulations`);
}

// ── Event plans ─────────────────────────────────────────
const ALL_WEEKS = Array.from({ length: 13 }, (_, i) => i + 4);
const RACE = '2027-05-02';
const dayBefore = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
const HEAVY = /barbell_back_squat|barbell_bench_press|conventional_deadlift/;
for (const event of C.PLAN_EVENTS) {
  const plan = ev.EVENT_PLANS[event];
  if (!plan) { check(['Triathlon', 'No specific event'].includes(event), `${event}: offered with no plan`); continue; }
  for (const level of LEVELS) for (const days of plan.days) for (const length of ALL_WEEKS) for (const raceDate of [RACE, undefined]) {
    const name = `${event} ${level} ${days}d ${length}w ${raceDate ? 'dated' : 'undated'}`;
    const s = E.generateBuilderSchedule({
      goal: 'event_preparation', style: 'x', event: [event], daysPerWeek: days, sessionDuration: 60, experienceLevel: level,
      planLength: length, startDate: START, trainingSplit: 'Upper / Lower', raceDate,
    });
    const all = s.weeks.flatMap((w) => w.days);
    const trained = all.filter((d) => !d.is_rest);
    const last = all[all.length - 1];
    check(s.weeks.length === length, `${name}: ${s.weeks.length} weeks`);
    check(all.every((d, i) => i === 0 || dayBefore(d.date, 1) === all[i - 1].date), `${name}: a day is missing or doubled`);
    if (raceDate) check(last.date === RACE && last.event_milestone === event, `${name}: ends ${last.date} (${last.event_milestone}), not on race day`);
    else check(all[0].date === START && !all[0].is_rest, `${name}: doesn't start with a session today`);
    check(all.filter((d) => d.event_milestone).length === (raceDate || plan.isRace || plan.kind === 'powerlifting' ? 1 : 0), `${name}: event shown on the wrong number of days`);
    if (raceDate) {
      const near = all.slice(-3, -1).filter((d) => !d.is_rest);
      check(near.every((d) => d.activity_type === 'run' && !HARD.has(d.run_type)), `${name}: hard or lifting day right before the event`);
      check(s.weeks[length - 1].phase === 'taper', `${name}: no taper before the event`);
    }
    if (plan.kind === 'run') {
      const others = trained.filter((d) => d.activity_type !== 'run');
      check(others.length > 0 && others.every((d) => d.style === plan.otherStyle), `${name}: wrong kind of non-run days`);
      s.weeks.slice(0, -1).forEach((w) => check(runsOf(w).length === days - plan.otherDays[days], `${name} week ${w.week_number}: ${runsOf(w).length} runs`));
      if (plan.isRace) {
        checkMileage(name, s.weeks, true);
        check(last.run_type === 'race' && last.target_distance_miles === C.RUN_PLAN_CONFIGS[plan.runGoal].raceDistanceMiles, `${name}: last day isn't the race`);
      } else check(!trained.some((d) => d.run_type === 'race'), `${name}: a race that isn't the event`);
    } else if (plan.kind === 'powerlifting') {
      const lifts = trained.flatMap((d) => d.curated_exercises ?? []);
      check(trained.every((d) => d.curated_exercises?.some((l) => HEAVY.test(l.exerciseId) && l.percent)), `${name}: a day without a competition lift`);
      check(lifts.every((l) => DB.has(l.exerciseId) && DB.get(l.exerciseId).name === l.name), `${name}: unknown lift`);
      for (const id of ['barbell_back_squat', 'barbell_bench_press', 'conventional_deadlift']) {
        const tops = s.weeks.filter((w) => !easy(w)).map((w) => Math.max(0, ...w.days.flatMap((d) => (d.curated_exercises ?? []).filter((l) => l.exerciseId === id).map((l) => [].concat(l.percent)[0]))));
        check(tops.every((t, i) => t > 0 && (i === 0 || t >= tops[i - 1])), `${name}: ${id} goes ${tops.join(', ')}`);
      }
      check(trained.slice(0, -1).every((d) => d.target_duration <= 65), `${name}: a session runs over`);
    } else check(trained.every((d) => d.style === plan.style), `${name}: ${[...new Set(trained.map((d) => d.style))]} in the plan`);
  }
}
for (let ahead = 27; ahead < 260; ahead += 1) {
  const day = dayBefore(START, -ahead);
  const { weeks, startDate } = ev.raceWindow(START, day);
  check(weeks >= 4 && weeks <= 16 && startDate >= START && dayBefore(startDate, 1 - weeks * 7) === day, `race ${ahead} days out: ${weeks} weeks from ${startDate}`);
}

// ── Paces ───────────────────────────────────────────────
// Known equivalents (Daniels): a 25:00 5K is close to 51:57 for 10K, 1:54 to 1:55 for a half, about 3:58 for a marathon.
const near = (what, got, want, by) => check(Math.abs(got - want) <= by, `${what}: ${Math.round(got)} s, should be about ${want}`);
near('25:00 5K as a 10K', paces.predictRaceSeconds({ miles: 3.107, seconds: 1500 }, 6.214), 3117, 40);
near('25:00 5K as a half', paces.predictRaceSeconds({ miles: 3.107, seconds: 1500 }, 13.1), 6880, 90);
near('25:00 5K as a marathon', paces.predictRaceSeconds({ miles: 3.107, seconds: 1500 }, 26.2), 14290, 200);
for (const level of LEVELS) for (const raceMiles of [3.1, 6.2, 13.1, 26.2, null]) for (const goalPace of [undefined, 420, 600]) for (const recentRun of [undefined, { miles: 6.214, seconds: 3000 }]) {
  const t = paces.paceTable({ level, raceMiles, goalPace, recentRun });
  const at = `paces ${level} ${raceMiles} mi goal ${goalPace} recent ${!!recentRun}`;
  check(t.interval.max < t.tempo.min && t.tempo.max < t.easy.min && t.easy.max <= t.recovery.max, `${at}: out of order`);
  if (raceMiles === 13.1 && !goalPace) check((t.tempo.min + t.tempo.max) / 2 <= t.race && t.threshold.max <= t.tempo.max, `${at}: tempo slower than half marathon pace`);
  if (goalPace && raceMiles) check(t.race === goalPace, `${at}: race pace ${t.race}`);
  if (recentRun) check(t.easy.min === paces.paceTable({ level, raceMiles, recentRun }).easy.min, `${at}: the goal changed the easy pace`);
  if (raceMiles && (!goalPace || !recentRun)) check(t.race < t.easy.min, `${at}: racing slower than easy running`);
}
check(paces.parseRaceTime('1:45', 13.1) === 6300 && paces.parseRaceTime('1:45:00', 13.1) === 6300 && paces.parseRaceTime('25:00', 3.1) === 1500, 'race times read wrong');
check([['25', 3.1], ['1:75:00', 13.1], ['abc', 3.1], ['2:00', 3.1]].every(([t, m]) => { const v = paces.parseRaceTime(t, m); return v === null || v === 7200; }), 'nonsense race time accepted');

// ── Intervals build ─────────────────────────────────────
for (const cfg of Object.values(C.RUN_PLAN_CONFIGS)) for (const level of LEVELS) for (const days of [4, 5, 6]) {
  const s = E.generateRunPlanSchedule({
    goal: cfg.id, style: 'Running', event: cfg.event ? [cfg.event] : [], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: level, planLength: cfg.defaultWeeks, startDate: START, trainingSplit: 'Running',
  });
  const fast = s.weeks.filter((w) => !easy(w)).flatMap((w) => w.days.filter((d) => d.run_type === 'interval').map((d) => d.intervals.repeats[0].count * d.intervals.repeats[0].work_distance_meters));
  if (fast.length > 1) check(Math.max(...fast) > fast[0], `${cfg.id} ${level} ${days}d: intervals never build (${fast.join(', ')} m)`);
}

// ── Reps in custom lifting plans ────────────────────────
for (const [style, goal] of [['Strength', 'build_strength'], ['Bodybuilding', 'build_muscle']]) for (const level of LEVELS) for (const length of ALL_WEEKS) {
  const s = E.generateBuilderSchedule({ goal, style, event: [], daysPerWeek: 4, sessionDuration: 60, experienceLevel: level, planLength: length, startDate: START, trainingSplit: 'Upper / Lower' });
  const byWeek = s.weeks.map((w) => w.days.find((d) => d.rep_targets)?.rep_targets);
  check(byWeek.every((t) => t && t.main >= 2 && t.main <= t.second && t.second <= t.accessory), `${style} ${level} ${length}w: rep targets out of order`);
  const hard = byWeek.filter((_, i) => !easy(s.weeks[i])).map((t) => t.main);
  check(Math.min(...hard) < hard[0], `${style} ${level} ${length}w: reps never come down (${hard.join(', ')})`);
}
{
  const s = E.generateBuilderSchedule({ goal: 'build_strength', style: 'Strength', event: [], daysPerWeek: 4, sessionDuration: 60, experienceLevel: 'intermediate', planLength: 8, startDate: START, trainingSplit: 'Upper / Lower' });
  for (const w of s.weeks) for (const day of w.days.filter((d) => !d.is_rest)) {
    const main = eng.generateWorkout(params(day), day).workout[0];
    const ref = DB.get(main.exerciseRef?.id);
    if (ref?.is_compound && ref.equipment_required.some((e) => e !== 'bodyweight')) {
      const want = Math.min(6, Math.max(3, ref.rep_range_floor ?? 3, day.rep_targets.main));
      check(parseInt(main.reps, 10) === want, `Strength week ${w.week_number} ${main.name}: ${main.reps} reps, plan says ${want}`);
    }
  }
}

// Building one plan must not change the next (a 4-week event plan once rewrote the shared weeks).
const before = JSON.stringify(C.getPhaseStructure(4, 'event_preparation'));
E.generatePlanSchedule({ goal: 'event_preparation', style: 'Hyrox', event: ['Hyrox Race'], daysPerWeek: 4, sessionDuration: 60, experienceLevel: 'intermediate', planLength: 4, startDate: START });
check(JSON.stringify(C.getPhaseStructure(4, 'event_preparation')) === before, 'building an event plan changes the shared week layout');

// ── Library lifting days: weights ───────────────────────
const liftDays = lib.PLAN_LIBRARY.flatMap((p) => conv.buildCuratedSchedule(p, START).weeks
  .flatMap((w) => w.days.filter((d) => d.curated_exercises?.length).map((d) => ({ plan: p.id, week: w.week_number, day: d }))));
for (const { plan, week, day } of liftDays) {
  const built = eng.generateWorkout(params(day), day).workout;
  check(built.length === day.curated_exercises.length, `${plan} week ${week} ${day.session_type}: lifts left out`);
  if (day.is_deload_week) check(built.every((e) => (e.planLoadFactor ?? 1) <= 0.9), `${plan} week ${week} ${day.session_type}: deload isn't lighter`);
  built.forEach((e, i) => {
    const said = `${day.curated_exercises[i].note ?? ''}`.match(/(\d+)%/);
    if (said) check((e.planLoadFactor ?? 1) !== 1, `${plan} week ${week} ${e.name}: note says ${said[0]}, weight doesn't change`);
  });
  // A plan started before lifts carried weights still gets a lighter deload.
  if (day.is_deload_week) {
    const old = { ...day, curated_exercises: day.curated_exercises.map(({ load: _l, percent: _p, ...l }) => l) };
    check(eng.generateWorkout(params(old), old).workout.every((e) => e.planLoadFactor < 1), `${plan} week ${week}: saved plan's deload isn't lighter`);
  }
}

// A true 300 lb squat through every percent day, done exactly as written, stays on its percentages.
for (const planId of ['strength-wave', 'strength-upper-lower']) {
  const logs = [];
  const first = { date: '2026-12-05', weight: 300 / (1 + 7 / 30), reps: 7 };
  for (const { day } of liftDays.filter((d) => d.plan === planId && /squat/i.test(d.day.curated_exercises[0].exerciseId))) {
    const lift = day.curated_exercises[0];
    if (lift.percent === undefined) continue;
    const e = eng.generateWorkout(params(day), day).workout[0];
    const history = [first, ...logs.flatMap((l) => l.sets.map((set, i) => {
      const { factor, planned } = load.plannedFor(l, i);
      return { date: l.date, ...load.normalWeekSet(set, factor, 5, planned) };
    }))];
    const { e1rm } = sug.suggestLoad({
      targetReps: e.planReps, style: 'Strength', role: sug.roleFromExercise(e.movementType, e.equipment), step: 5,
      increment: 10, history, standards: {}, minWeight: 45, now: new Date(`${day.date}T12:00:00`),
    });
    const top = load.applyPlanLoad(load.percentBaseWeight(e1rm, e.planReps, e.planRir), e.planLoadFactor, 5);
    const sets = Array.from({ length: e.sets }, (_, i) => {
      const own = e.plannedLoads?.[Math.min(i, e.plannedLoads.length - 1)];
      return { weight: Math.round((top * (own?.share ?? 1)) / 5) * 5, reps: own?.reps ?? e.planReps };
    });
    const want = [].concat(lift.percent);
    sets.forEach((set, i) => {
      const pct = want[Math.min(i, want.length - 1)];
      check(Math.abs(set.weight / 3 - pct) <= 2.5, `${planId} week ${day.week_number} set ${i + 1}: ${set.weight} lb is ${Math.round(set.weight / 3)}%, should be ${pct}%`);
    });
    logs.push({ date: day.date, planLoadFactor: e.planLoadFactor, planReps: e.planReps, planRir: e.planRir, plannedLoads: e.plannedLoads, sets });
  }
  check(logs.length >= 8, `${planId}: only ${logs.length} percent days found`);
}

// ── Library lifting days: health settings ───────────────
const homeGym = Object.fromEntries(Object.keys(gym).map((k) => [k, ['dumbbell', 'bench', 'flat_bench', 'adjustable_bench'].includes(k) ? gym[k] || 1 : 0]));
let swapped = 0; let shortest = { n: 99, what: '' };
const seen = new Set();
const uniqueDays = liftDays.filter(({ plan, day }) => { const k = plan + day.curated_exercises.map((l) => l.exerciseId); return seen.has(k) ? false : seen.add(k); });
const profiles = [
  ...safety.BODY_AREAS.flatMap(({ id }) => [`areas:${id};avoid:${id}`, `areas:${id}`, `areas:${id};mode:lighter`].map((d) => ['injury', d])),
  ['injury', 'areas:lower_back,knee;avoid:lower_back,knee'],
];
for (const [specialLifeCase, specialLifeCaseDetail] of profiles) for (const [gearName, gear] of [['gym', gym], ['dumbbells', homeGym]]) {
  const profile = { specialLifeCase, specialLifeCaseDetail, fitnessLevel: 'intermediate' };
  for (const { plan, day } of uniqueDays) {
    if (gearName === 'dumbbells' && !/home|dumbbell/.test(plan)) continue;
    const built = eng.generateWorkout(params(day, { specialLifeCase, specialLifeCaseDetail, availableEquipment: gear }), day).workout;
    const at = `${plan} ${day.session_type} [${specialLifeCaseDetail}] ${gearName}`;
    const planned = new Set(day.curated_exercises.map((l) => l.exerciseId));
    const ids = built.map((e) => e.exerciseRef?.id);
    check(new Set(ids).size === ids.length, `${at}: the same lift twice`);
    for (const e of built) {
      const ex = DB.get(e.exerciseRef?.id);
      if (!ex) { check(false, `${at}: unknown lift ${e.name}`); continue; }
      check(safety.isExerciseSafe(ex, profile), `${at}: ${e.name} isn't safe`);
      if (safety.areasToWatch(ex, profile).length) check(!!e.safetyTip && e.planLoadFactor < 1, `${at}: ${e.name} loads a careful area at full weight`);
      if (!planned.has(ex.id)) { swapped += 1; check(canDoWith(ex, normalizeEquipment(gear)), `${at}: ${e.name} needs gear you don't have`); }
    }
    if (built.length / day.curated_exercises.length < shortest.n) shortest = { n: built.length / day.curated_exercises.length, what: `${at}: ${built.length} of ${day.curated_exercises.length}` };
  }
}
check(swapped > 0, 'injuries never swap a lift');

console.log(`${swapped} lifts swapped for injuries. Most left out: ${shortest.what}`);
if (problems.length) {
  console.log([...new Set(problems)].slice(0, 40).map((p) => `FAIL  ${p}`).join('\n'));
  console.log(`[plan-engine-check] ${problems.length} of ${checks} failed`);
  process.exit(1);
}
console.log(`[plan-engine-check] ok: ${checks} checks`);
