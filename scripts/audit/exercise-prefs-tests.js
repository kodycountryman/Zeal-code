// Never, More, Favorite (Phase 52). Run: node scripts/audit/exercise-prefs-tests.js
const RealDate = Date;
const FIXED = new RealDate(2026, 11, 27, 12).getTime() + Number(process.env.DAY ?? 0) * 86400000;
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
const P = req('services/exercisePrefs.ts');
const eng = req('services/workoutEngine.ts');
const M = req('services/midway.ts');
const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();

let failures = 0;
const check = (ok, label, detail = '') => { if (!ok) failures += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` · ${detail}` : ''}`); };
const byId = new Map(db.map((e) => [e.id, e]));
const idByName = new Map(db.map((e) => [e.name.toLowerCase(), e.id]));
let prefs = {};
P.registerExercisePrefs(() => prefs);

const build = (style, split, seed, extra = {}, prescription = null) => {
  seedValue = seed * 7919;
  return eng.generateWorkout({
    style, split, targetDuration: 60, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate', sex: 'female',
    specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false,
    specificMuscles: [], seedOffset: seed, bodyweightLbs: 140, exercisePreferences: prefs, ...extra,
  }, prescription);
};
const mainIds = (w) => [...w.workout, ...(w.coreFinisher ?? [])].map((e) => e.exerciseRef?.id ?? idByName.get(e.name.toLowerCase())).filter(Boolean);
const everyId = (w) => [...mainIds(w), ...[...w.warmup, ...w.cooldown].map((m) => idByName.get(m.name.toLowerCase())).filter(Boolean)];

// ── The words
check(P.PREF_CHOICES.map((c) => c.label).join() === 'Never,Normal,More,Favorite', 'the four choices, in order');
check(P.needsPro('liked') && P.needsPro('favorite') && !P.needsPro('disliked') && !P.needsPro('neutral'), 'Never and Normal are free');
const reset = P.allNormal({ a: 'liked', b: 'favorite', c: 'disliked' });
check(Object.keys(reset).length === 3 && Object.values(reset).every((v) => v === 'neutral'), 'Reset all sets every saved choice to Normal');
const cleaned = P.withoutOldDefaultDislikes({ dead_bug: 'disliked', side_plank: 'liked', barbell_bench_press: 'disliked' });
check(cleaned.dead_bug === 'neutral' && cleaned.side_plank === 'liked' && cleaned.barbell_bench_press === 'disliked', 'only the old switched-off defaults go back to Normal');
check(P.favoritesInTurn(['a', 'b', 'c'], new Map([['a', '2026-12-26'], ['b', '2026-12-01']]), 2, () => 0.5).join() === 'c,b', 'favorites: never done first, then the longest since');

// ── Never, everywhere the app chooses
const DAYS = [
  ['Strength', 'Push Day'], ['Strength', 'Lower'], ['Strength', 'Full Body'], ['Bodybuilding', 'Pull Day'], ['Hybrid', 'Upper'],
  ['Low-Impact', 'Full Body'], ['HIIT', 'Full Body'], ['CrossFit', 'Full Body'], ['Pilates', 'Full Body'], ['Mobility', 'Full Body'], ['Hyrox', 'Full Body'],
];
for (const [style, split] of DAYS) {
  prefs = {};
  // Three rounds, each switching off everything the round before picked.
  const slipped = new Set();
  let seen = 0;
  for (let round = 0; round < 3; round += 1) {
    const picked = [1, 2, 3].flatMap((seed) => everyId(build(style, split, seed)));
    for (const id of picked) if (prefs[id] === 'disliked') slipped.add(byId.get(id).name);
    seen += picked.length;
    for (const id of picked) prefs[id] = 'disliked';
  }
  check(slipped.size === 0 && seen > 0, `${style} ${split}: nothing set to Never comes back`, slipped.size ? [...slipped].slice(0, 5).join(', ') : `${Object.keys(prefs).length} switched off`);
}

prefs = {};
const core = () => eng.generateCoreFinisherFromEngine({ fitnessLevel: 'intermediate', availableEquipment: gym, specialLifeCase: 'none', specialLifeCaseDetail: '' });
const first = core().map((e) => idByName.get(e.name.toLowerCase()));
for (const id of first) prefs[id] = 'disliked';
check(core().every((e) => !first.includes(idByName.get(e.name.toLowerCase()))), 'core finisher skips Never moves');

prefs = {};
const bench = byId.get('barbell_bench_press');
const standIn = eng.safeStandIn(bench, new Set([bench.id]), { fitnessLevel: 'intermediate' }, req('services/equipment.ts').normalizeEquipment(gym));
prefs = { [standIn.id]: 'disliked' };
const second = eng.safeStandIn(bench, new Set([bench.id]), { fitnessLevel: 'intermediate' }, req('services/equipment.ts').normalizeEquipment(gym));
check(second && second.id !== standIn.id, 'a stand-in is never one you switched off', `${standIn.name} → ${second?.name}`);

// ── Plan days
const day = {
  style: 'Strength', session_type: 'Bench Day', target_duration: 60, volume_modifier: 1,
  curated_exercises: [{ exerciseId: 'barbell_bench_press', name: 'Barbell Bench Press', sets: 4, reps: '5', rest_seconds: 180 }, { exerciseId: 'push_up', name: 'Push-Up', sets: 3, reps: '10', rest_seconds: 60 }],
};
prefs = {};
check(mainIds(build('Strength', 'Push Day', 1, {}, day)).includes('barbell_bench_press'), 'a plan day keeps its lifts');
prefs = { barbell_bench_press: 'disliked' };
const planned = build('Strength', 'Push Day', 1, {}, day);
check(!mainIds(planned).includes('barbell_bench_press') && planned.workout.length === 2, 'a plan day swaps a Never lift for a similar one', planned.workout.map((e) => `${e.name} (${e.notes})`)[0]);

// ── Favorites
prefs = {};
const usual = new Set([1, 2, 3, 4, 5, 6].flatMap((seed) => mainIds(build('Strength', 'Push Day', seed))));
const rare = db.find((e) => !usual.has(e.id) && e.primary_muscles[0] === 'chest' && e.eligible_styles.includes('strength') && e.difficulty_tier !== 'advanced');
prefs = { [rare.id]: 'favorite' };
const withRare = [1, 2, 3, 4, 5, 6].filter((seed) => mainIds(build('Strength', 'Push Day', seed)).includes(rare.id)).length;
check(withRare === 6, 'a favorite is in every workout it fits', `${rare.name} ${withRare}/6`);
const legDay = [1, 2, 3].filter((seed) => mainIds(build('Strength', 'Pull Day', seed)).includes(rare.id)).length;
check(legDay === 0, "a favorite stays out of a day it doesn't fit");

const many = db.filter((e) => ['chest', 'triceps', 'front_delt', 'side_delt'].includes(e.primary_muscles[0]) && e.eligible_styles.includes('strength') && e.difficulty_tier !== 'advanced').slice(0, 14).map((e) => e.id);
prefs = Object.fromEntries(many.map((id) => [id, 'favorite']));
const one = mainIds(build('Strength', 'Push Day', 1)).filter((id) => many.includes(id));
const trainingLog = one.map((id) => ({ exerciseId: id, date: '2026-12-26', setsCompleted: 3, avgReps: 8, avgLoad: 100, muscleGroups: byId.get(id).primary_muscles }));
const two = mainIds(build('Strength', 'Push Day', 2, { trainingLog })).filter((id) => many.includes(id));
const repeats = two.filter((id) => one.includes(id));
check(one.length > 0 && two.some((id) => !one.includes(id)) && repeats.length <= Math.floor(two.length / 2), 'favorites take turns', `day one ${one.length}, next ${two.length}, repeated ${repeats.length}`);

// ── Today's workout
prefs = {};
const w = build('Strength', 'Push Day', 3);
const target = w.workout[1];
const targetId = target.exerciseRef.id;
const rows = (e) => Array.from({ length: e.sets }, (_, i) => ({ setNumber: i + 1, weight: 50, reps: 8, done: false }));
const logs = { [target.id]: { exerciseId: target.id, exerciseName: target.name, muscleGroup: target.muscleGroup, sets: rows(target).map((r, i) => ({ ...r, done: i === 0 })), warmups: [], plannedSets: target.sets, completed: false, prHit: false } };
const state = { workout: w, logs, restBetweenSets: 0.5, coolDown: true, cardio: false, safety: { fitnessLevel: 'intermediate' }, equipment: gym, setsFor: (e) => logs[e.id]?.sets ?? rows(e), warmupsFor: () => [] };
prefs = { [targetId]: 'disliked' };
const dropped = M.dropNever(state, new Set([targetId]));
const kept = dropped.ok ? dropped.plan.logs[target.id] : null;
check(dropped.ok && kept?.sets.length === 1 && kept.sets[0].done, "today's workout: sets already done stay", dropped.ok ? `${dropped.plan.changes[0].name}: ${dropped.plan.changes[0].detail}` : dropped.reason);
const fresh = M.dropNever({ ...state, logs: {}, setsFor: rows }, new Set([targetId]));
check(fresh.ok && !mainIds(fresh.plan.workout).includes(targetId) && fresh.plan.workout.workout.length === w.workout.length, "today's workout: an untouched move is swapped", fresh.ok ? fresh.plan.changes[0].detail : fresh.reason);

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
