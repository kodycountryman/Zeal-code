// Changing a workout that is already going (Phase 46). Run: node scripts/audit/midway-tests.js
// The engine reads the clock, so the clock stands still. DAY=n tries another day.
const RealDate = Date;
const FIXED = new RealDate(2026, 10, 30, 12).getTime() + Number(process.env.DAY ?? 0) * 86400000 + Number(process.env.DAY ?? 0) * 7001;
global.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
  static now() { return FIXED; }
};
let seedValue = 1;
Math.random = () => {
  seedValue = (seedValue + 0x6d2b79f5) | 0;
  let t = Math.imul(seedValue ^ (seedValue >>> 15), 1 | seedValue);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const M = req('services/midway.ts');
const { planSession, groupWorkout } = req('services/workoutSession.ts');
const { isExerciseSafe, BODY_AREAS } = req('services/safety.ts');
const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();

let failures = 0;
const check = (ok, label, detail = '') => { if (!ok) failures += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` · ${detail}` : ''}`); };
const refOf = (e) => db.find((z) => z.id === e.exerciseRef?.id) ?? db.find((z) => z.name === e.name);
const all = (w) => [...w.workout, ...(w.coreFinisher ?? [])];
const rows = (e) => { const n = (e.reps.match(/\d+/g) ?? ['10']).slice(0, 2).map(Number); const reps = Math.round(n.reduce((a, b) => a + b, 0) / n.length); return Array.from({ length: e.sets }, (_, i) => ({ setNumber: i + 1, weight: 50, reps, done: false })); };
const build = (style, split, seed, extra = {}) => {
  seedValue = seed * 7919;
  return eng.generateWorkout({
    style, split, targetDuration: 60, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate', sex: 'female',
    specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false,
    specificMuscles: [], seedOffset: seed, bodyweightLbs: 140, ...extra,
  }, null);
};
/** The session with its first `done` steps logged. */
const session = (workout, done = 0, logs = {}) => {
  const state = {
    workout, logs: { ...logs }, restBetweenSets: 0.5, coolDown: true, cardio: workout.cardio.length > 0,
    safety: { fitnessLevel: 'intermediate' }, equipment: gym,
    setsFor: (e) => (state.logs[e.id]?.exerciseName === e.name ? state.logs[e.id].sets : rows(e)),
    warmupsFor: (e) => state.logs[e.id]?.warmups ?? Array.from({ length: e.warmupSets ?? 0 }, (_, i) => ({ setNumber: i + 1, weight: 30, reps: 5, done: false })),
  };
  for (const step of planSession(workout, state.setsFor, 0.5).remaining.slice(0, done)) logSet(state, step);
  return state;
};
function logSet(state, step) {
  const e = step.exercise;
  const log = state.logs[e.id] ?? { exerciseId: e.id, exerciseName: e.name, muscleGroup: e.muscleGroup, sets: state.setsFor(e), warmups: state.warmupsFor(e), plannedSets: e.sets, completed: false, prHit: false };
  const sets = log.sets.map((r, i) => (i === step.setIndex ? { ...r, done: true } : r));
  state.logs[e.id] = { ...log, sets, completed: sets.every((r) => r.done) };
}
const doneRows = (logs) => Object.values(logs).flatMap((l) => l.sets.filter((r) => r.done).map((r) => `${l.exerciseName}:${r.weight}x${r.reps}`)).sort().join('|');
/** Groups sit together and have two or more movements; every log belongs to a listed exercise. */
const sound = (plan) => {
  const list = all(plan.workout);
  const groups = groupWorkout(plan.workout);
  const ids = new Set(list.map((e) => e.id));
  return new Set(list.map((e) => e.id)).size === list.length
    && list.every((e) => e.sets > 0)
    && groups.every((g) => !g.groupType || g.exercises.length > 1)
    && Object.keys(plan.logs).every((id) => ids.has(id))
    && list.every((e) => !plan.logs[e.id] || plan.logs[e.id].sets.length === e.sets);
};

const show = (minutes, state, plan) => console.log(`\n?? ${state.workout.style} ${state.workout.split} asked ${minutes}, ${plan.minutesBefore} → ${plan.minutesAfter}\n   was ${all(state.workout).map((e) => `${e.name} ${state.setsFor(e).filter((r) => r.done).length}/${e.sets}x${e.reps}${e.groupType ? ` [${e.groupId.slice(-3)}]` : ''}${e.warmupSets ? ` w${e.warmupSets}` : ''}`).join(', ')}\n   ${plan.changes.map((c) => `${c.name}: ${c.detail}`).join(' | ')}`);

const DAYS = [
  ['Strength', 'Push Day'], ['Strength', 'Lower', { goal: 'Lose Weight' }], ['Strength', 'Full Body', { goal: 'Tone Up' }], ['Bodybuilding', 'Pull Day'],
  ['Bodybuilding', 'Full Body'], ['Hybrid', 'Upper', { goal: 'Tone Up' }], ['Low-Impact', 'Full Body'],
];
const cases = DAYS.flatMap(([style, split, extra]) => [1, 2, 3].flatMap((seed) => { const w = build(style, split, seed, extra); return [0, 1, 4, 9].map((done) => session(w, done)); }));

// ── Short on time
let made = 0; let off = []; let lost = 0; let broken = 0; let mainCut = 0; let undoBad = 0; let grew = 0;
for (const minutes of [10, 20, 30]) for (const state of cases) {
  const result = M.planMidway(state, { kind: 'time', minutes });
  if (!result.ok) { if (M.minutesLeft(state) > minutes * 1.1) off.push(`${state.workout.split} ${minutes}: ${result.reason}`); continue; }
  made += 1;
  const { plan } = result;
  if (process.env.SHOW && Math.abs(plan.minutesAfter - minutes) > minutes * 0.1 + 0.5) show(minutes, state, plan);
  if (Math.abs(plan.minutesAfter - minutes) > minutes * 0.1 + 0.5) off.push(`${state.workout.style} ${state.workout.split} asked ${minutes}, got ${plan.minutesAfter}`);
  if (doneRows(plan.logs) !== doneRows(state.logs)) lost += 1;
  if (!sound(plan)) broken += 1;
  if (all(plan.workout).some((e) => e.sets > state.setsFor(e).length)) grew += 1;
  // The next main lift stays unless it doesn't fit even on its own.
  const open = (w, logs) => all(w).filter((e) => M.mainLifts(w).has(e.id) && (logs[e.id]?.sets ?? rows(e)).some((r) => !r.done));
  const first = open(state.workout, state.logs)[0];
  const smallKept = all(plan.workout).some((e) => e.movementType === 'isolation' && (plan.logs[e.id]?.sets ?? rows(e)).some((r) => !r.done));
  if (first && !all(plan.workout).some((e) => e.id === first.id) && smallKept) {
    mainCut += 1;
    if (process.env.SHOW) show(minutes, state, plan);
  }
  const back = M.undoMidway(state, plan);
  if (all(back.workout).map((e) => `${e.id}${e.sets}`).join() !== all(state.workout).map((e) => `${e.id}${e.sets}`).join() || doneRows(back.logs) !== doneRows(state.logs)
    || Object.keys(state.logs).some((id) => back.logs[id].sets.length !== state.logs[id].sets.length)) undoBad += 1;
}
check(made > 150, 'short on time finds a shorter workout', `${made} built`);
check(off.length === 0, 'the new length is within 10% of the time asked for', off.slice(0, 6).join('; '));
check(lost === 0, 'short on time keeps every logged set', String(lost));
check(broken === 0, 'supersets stay whole or become single exercises', String(broken));
check(grew === 0, 'short on time never adds a set');
check(mainCut === 0, 'the next main lift is kept before small lifts', String(mainCut));
check(undoBad === 0, 'undo brings the workout back', String(undoBad));

const nearlyDone = cases.find((c) => c.workout.style === 'Strength');
const total = planSession(nearlyDone.workout, nearlyDone.setsFor, 0.5).remaining.length;
const end = session(nearlyDone.workout, total + 9 - 2);
check(!M.planMidway(end, { kind: 'time', minutes: 30 }).ok, 'nothing is cut when what is left already fits');
check(!M.planMidway(session(nearlyDone.workout, 99), { kind: 'hurts', area: 'knee' }).ok, 'a finished workout has nothing to change');

// ── Something hurts
let swaps = 0; let unsafe = []; let sorelost = 0; let sorebroken = 0; let calm = 0;
for (const area of BODY_AREAS.map((a) => a.id)) for (const state of cases) {
  const result = M.planMidway(state, { kind: 'hurts', area });
  if (!result.ok) { calm += 1; continue; }
  swaps += 1;
  const { plan } = result;
  for (const e of all(plan.workout)) {
    const left = (plan.logs[e.id]?.sets ?? rows(e)).some((r) => !r.done);
    if (left && refOf(e) && !isExerciseSafe(refOf(e), { specialLifeCase: 'injury', specialLifeCaseDetail: `areas:${area};avoid:${area}` })) unsafe.push(`${area}: ${e.name}`);
  }
  if (doneRows(plan.logs) !== doneRows(state.logs)) sorelost += 1;
  if (!sound(plan)) sorebroken += 1;
}
check(swaps > 200, 'something hurts changes what loads the area', `${swaps} changed, ${calm} had nothing to change`);
check(unsafe.length === 0, 'nothing left loads the sore area', unsafe.slice(0, 4).join('; '));
check(sorelost === 0 && sorebroken === 0, 'logged sets and supersets survive it', `${sorelost} ${sorebroken}`);

// ── Equipment is taken
let took = 0; let needs = []; let many = 0; let takenlost = 0;
for (const state of cases) for (const { id } of M.equipmentLeft(state)) {
  const result = M.planMidway(state, { kind: 'taken', equipment: id });
  if (!result.ok) { needs.push(`${id}: ${result.reason}`); continue; }
  took += 1;
  const before = new Set(all(state.workout).map((e) => e.id));
  const added = all(result.plan.workout).filter((e) => !before.has(e.id));
  if (added.some((e) => refOf(e).equipment_required.includes(id))) needs.push(`${id}: ${added.map((e) => e.name)}`);
  if (result.plan.changes.length !== 1) many += 1;
  if (doneRows(result.plan.logs) !== doneRows(state.logs) || !sound(result.plan)) takenlost += 1;
}
check(took > 200 && needs.length === 0, 'the stand-in never needs what is taken', `${took} swaps ${needs.slice(0, 3).join('; ')}`);
check(many === 0, 'only the next lift that needs it changes');
check(takenlost === 0, 'logged sets and supersets survive that too', String(takenlost));

// The sore area is remembered for later swaps in the same session, not on the profile.
let forgot = 0; let both = 0;
for (const state of cases) {
  const hurt = M.planMidway(state, { kind: 'hurts', area: 'shoulder' });
  if (!hurt.ok) continue;
  const next = session(hurt.plan.workout, 0, hurt.plan.logs);
  for (const { id } of M.equipmentLeft(next)) {
    const swap = M.planMidway(next, { kind: 'taken', equipment: id });
    if (!swap.ok) continue;
    both += 1;
    const had = new Set(all(next.workout).map((e) => e.id));
    if (all(swap.plan.workout).some((e) => !had.has(e.id) && !isExerciseSafe(refOf(e), { specialLifeCase: 'injury', specialLifeCaseDetail: 'areas:shoulder;avoid:shoulder' }))) forgot += 1;
  }
}
check(both > 50 && forgot === 0, 'a later swap still leaves the sore area alone', `${both} swaps`);

// ── Undo after more sets
{
  const state = session(build('Strength', 'Lower', 2), 5);
  const { plan } = M.planMidway(state, { kind: 'hurts', area: 'knee' });
  const later = session(plan.workout, 0, plan.logs);
  const standIn = planSession(plan.workout, later.setsFor, 0.5).remaining.find((s) => s.exercise.id.startsWith('mid_'));
  logSet(later, standIn);
  const back = M.undoMidway(state, later);
  check(doneRows(back.logs) === doneRows(later.logs) && state.workout.workout.every((e) => back.workout.workout.some((o) => o.id === e.id && o.sets === e.sets)),
    'undo after another set keeps that set too');
}

// ── Stand-ins start at a sensible weight
{
  const first = (name, who) => eng.firstWeight(db.find((z) => z.name === name), { targetReps: 10, style: 'Strength', role: 'secondary', sex: 'male', fitnessLevel: 'intermediate', bodyweightLbs: 180, ...who });
  const one = first('Single-Leg Romanian Deadlift');
  const two = first('Romanian Deadlift');
  check(one > 0 && one < two * 0.6, 'one leg starts far lighter than two', `${one} and ${two} lb`);
  check(first('Romanian Deadlift', { sex: 'female', bodyweightLbs: 140 }) < two, 'and your own size counts');
  check(first('Push-Up') === 0, 'a push-up starts with nothing added');
}

// ── Timed workouts, and 75 Hard
for (const style of ['CrossFit', 'HIIT', 'Hyrox', 'Mobility', 'Pilates']) {
  const w = build(style, 'Full Body', 1);
  const result = M.planMidway(session(w), { kind: 'time', minutes: 10 });
  check(!result.ok && /clock|rounds/.test(result.reason), `${style} says it can't be cut down`);
  const sore = M.planMidway(session(w), { kind: 'hurts', area: 'knee' });
  check(sore.ok ? sound(sore.plan) && all(sore.plan.workout).every((e) => !refOf(e) || isExerciseSafe(refOf(e), { specialLifeCase: 'injury', specialLifeCaseDetail: 'areas:knee;avoid:knee' })) : /Nothing left/.test(sore.reason), `${style} can still work around a sore knee`);
}
check(!M.planMidway(session({ ...build('Strength', 'Lower', 1), sessions75Hard: [{}] }), { kind: 'time', minutes: 10 }).ok, '75 Hard is left as it is');

console.log(failures ? `\n${failures} midway checks failed` : '\nall midway checks passed');
process.exit(failures ? 1 : 0);
