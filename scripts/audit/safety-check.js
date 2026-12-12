// Safety check: health settings and level must hold on every path that suggests a movement.
// Run: npm run audit:safety
const RealDate = Date;
const FIXED = new RealDate(2026, 11, 3, 12).getTime();
global.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
  static now() { return FIXED; }
};
let _seed = 987654321;
Math.random = () => {
  _seed = (_seed + 0x6d2b79f5) | 0; // mulberry32
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const safetyLib = req('services/safety.ts');
const raw = req('mocks/exerciseSchema.json');
const DB = Array.isArray(raw) ? raw : raw.exercises;
const eqd = req('mocks/equipmentData.ts');
const SPLITS = req('theme/color.ts').TRAINING_SPLITS;
const EQUIPS = {
  commercial: eqd.COMMERCIAL_EQUIPMENT_PRESET,
  none: Object.fromEntries(eqd.ALL_EQUIPMENT_IDS.map((i) => [i, 0])),
};

const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); };

// ── 1. Named movements that must never show up (from docs/engine-audit.md) ──
const p = (specialLifeCase, specialLifeCaseDetail = '', fitnessLevel = 'intermediate') => ({ specialLifeCase, specialLifeCaseDetail, fitnessLevel });
const PROFILES = {
  'injury shoulder (typed "rotator cuff")': [p('injury', 'rotator cuff'), ['Barbell Bench Press', 'Standing Overhead Press', 'Dip']],
  'injury lower back (typed "back pain")': [p('injury', 'back pain'), ['Conventional Deadlift', 'Barbell Back Squat', 'Romanian Deadlift']],
  'injury knee (typed "torn ACL")': [p('injury', 'torn ACL'), ['Barbell Back Squat', 'Walking Lunge', 'Box Jump', 'Conventional Deadlift', 'Trap Bar Deadlift', 'Sumo Deadlift']],
  'injury elbow + wrist': [p('injury', 'areas:elbow,wrist;avoid:elbow,wrist'), ['Skull Crusher', 'Dip', 'Push-Up', 'Barbell Curl']],
  'injury hip + ankle + neck': [p('injury', 'areas:hip,ankle,neck;avoid:hip,ankle,neck'), ['Walking Lunge', 'Box Jump', 'Neck Stretch']],
  'injury careful, every area': [p('injury', 'areas:shoulder,neck,lower_back,hip,knee,ankle'), ['Barbell Bench Press', 'Box Jump', 'Power Clean']],
  'pregnant, no date': [p('pregnant'), ['Glute Bridge', 'Dead Bug', 'Lying Leg Curl', 'Push-Up', 'Star Jump', 'Chest-to-Bar Pull-Up', 'Treadmill Run', 'Barbell Hip Thrust', 'Barbell Bent-Over Row', 'Trap Bar Deadlift']],
  'pregnant, first trimester': [p('pregnant', '06/20/2027'), ['Box Jump', 'Power Clean', 'Conventional Deadlift']],
  'pregnant, second trimester': [p('pregnant', '03/20/2027'), ['Glute Bridge', 'Lying Leg Curl', 'Bicycle Crunch', 'Star Jump']],
  'pregnant, third trimester': [p('pregnant', '01/10/2027'), ['Push-Up', 'Treadmill Run', 'Dead Bug']],
  postpartum: [p('postpartum'), ['Burpee', 'Box Jump', 'Jump Squat', 'Treadmill Run', 'Outdoor Run', 'Bicycle Crunch']],
  'chronic pain, knee': [p('chronic_pain', 'areas:knee;avoid:knee'), ['Burpee', 'Barbell Back Squat', 'Treadmill Run']],
  'disability, seated only': [p('disability', 'areas:;seated:1'), ['Barbell Back Squat', 'Walking Lunge', 'Push-Up', 'Treadmill Run']],
  beginner: [p('none', '', 'beginner'), ['Power Clean', 'Clean & Jerk', 'Barbell Snatch', 'Front Squat', 'Toes-to-Bar']],
};

check(safetyLib.pregnancyTrimester('06/20/2027') === 1 && safetyLib.pregnancyTrimester('03/20/2027') === 2
  && safetyLib.pregnancyTrimester('01/10/2027') === 3 && safetyLib.pregnancyTrimester('') === null, 'due date to trimester');
const round = safetyLib.parseHealthDetail(safetyLib.formatHealthDetail({ areas: ['knee', 'shoulder'], avoid: ['knee'], mode: 'safer', seatedOnly: true, note: 'left; side' }));
check(round.areas.join() === 'shoulder,knee' && round.avoid.join() === 'knee' && round.seatedOnly && round.note === 'left; side', 'health detail round trip');
check(safetyLib.parseHealthDetail('areas:knee').avoid.length === 0, 'ticked area defaults to Be careful');
check(safetyLib.parseHealthDetail('areas:knee').mode === 'safer' && safetyLib.parseHealthDetail('areas:knee;mode:lighter').mode === 'lighter', 'mode defaults to safer exercise');
check(safetyLib.parseHealthDetail(safetyLib.formatHealthDetail({ areas: ['knee'], avoid: [], mode: 'lighter', seatedOnly: false, note: '' })).mode === 'lighter', 'mode round trip');
check(safetyLib.parseHealthDetail('torn ACL').avoid.join() === 'knee', 'typed note stays strict');

// ── 1b. Be careful keeps plain loading moves, Avoid drops them, both drop specific conditions ──
const byId = (n) => DB.find((e) => e.name === n);
const careful = p('injury', 'areas:shoulder');
const avoiding = p('injury', 'areas:shoulder;avoid:shoulder');
check(safetyLib.isExerciseSafe(byId('Push-Up'), careful) && !safetyLib.isExerciseSafe(byId('Push-Up'), avoiding), 'careful keeps push-up, avoid drops it');
check(!safetyLib.isExerciseSafe(byId('Barbell Bench Press'), careful), 'careful still drops impingement-tagged bench press');
check(safetyLib.areasToWatch(byId('Push-Up'), careful).join() === 'shoulder' && safetyLib.areasToWatch(byId('Push-Up'), avoiding).length === 0, 'areasToWatch lists careful areas only');
check(!safetyLib.isExerciseSafe(byId('Box Jump'), p('injury', 'areas:knee')), 'careful knee still drops impact');
// Lighter weight: loading moves come back lightened (12 to 15 reps, tip), Safer exercise ranks them last.
{
  const run = (detail) => eng.generateWorkout({ style: 'Strength', split: 'Push Day', targetDuration: 60, restSlider: 0.5, availableEquipment: EQUIPS.commercial, sex: 'male', ...p('injury', detail), warmUp: false, coolDown: false, recovery: false, addCardio: false, specificMuscles: [], seedOffset: 0 }, null).workout;
  const lighter = run('areas:shoulder;mode:lighter');
  const tipped = lighter.filter((e) => e.safetyTip);
  check(tipped.length > 0 && tipped.every((e) => Number(e.reps) >= 12 && Number(e.reps) <= 15), 'lighter moves are 12 to 15 reps with a tip');
  const none = run('areas:shoulder;avoid:shoulder');
  check(none.every((e) => !e.safetyTip), 'avoid never lightens, it drops');
  check(run('areas:').every((e) => !e.safetyTip), 'no areas, no tips');
}
// A Push Day with every area ticked is no longer left with a few triceps moves.
{
  const w = eng.generateWorkout({ style: 'Strength', split: 'Push Day', targetDuration: 60, restSlider: 0.5, availableEquipment: EQUIPS.commercial, sex: 'male', ...p('injury', 'areas:shoulder,neck,lower_back,hip,knee,ankle'), warmUp: false, coolDown: false, recovery: false, addCardio: false, specificMuscles: [], seedOffset: 0 }, null);
  check(w.workout.length >= 5, `careful push day with all areas has ${w.workout.length} exercises`);
  // Avoid on every area rules out all pressing, but the chosen time still gets filled.
  const strict = eng.generateWorkout({ style: 'Strength', split: 'Push Day', targetDuration: 60, restSlider: 0.5, availableEquipment: EQUIPS.commercial, sex: 'male', ...p('injury', 'areas:shoulder,neck,lower_back,hip,knee,ankle;avoid:shoulder,neck,lower_back,hip,knee,ankle'), warmUp: false, coolDown: false, recovery: false, addCardio: false, specificMuscles: [], seedOffset: 0 }, null);
  check(strict.estimatedDuration >= 51, `avoid-everything push day fills ${strict.estimatedDuration} of 60 min`);
}

// ── 2. Sweep every path ──
const byName = new Map(DB.map((e) => [e.name.toLowerCase(), e]));
for (const e of DB) for (const a of e.aliases) if (!byName.has(a.toLowerCase())) byName.set(a.toLowerCase(), e);
const dbExercise = (item) => byName.get(item.name.toLowerCase());

let runs = 0;
const thin = [];
for (const [label, [profile, banned]] of Object.entries(PROFILES)) {
  for (const name of banned) {
    check(byName.has(name.toLowerCase()), `unknown banned name ${name}`);
    check(!safetyLib.isMoveNameSafe(name, DB, profile), `${label}: filter allows ${name}`);
  }
  const bannedSet = new Set(banned.map((n) => n.toLowerCase()));
  const judge = (where, item) => {
    const name = item.name.toLowerCase();
    const ex = dbExercise(item);
    const unsafe = bannedSet.has(name) || (ex ? !safetyLib.isExerciseSafe(ex, profile) : false);
    check(!unsafe, `${label}: ${where} suggests ${item.name}`);
  };
  let small = 0;
  let total = 0;
  for (const style of Object.keys(SPLITS)) {
    for (const split of SPLITS[style]) {
      for (const [equipName, availableEquipment] of Object.entries(EQUIPS)) {
        for (let seedOffset = 0; seedOffset < 3; seedOffset++) {
          const params = {
            style, split, targetDuration: 60, restSlider: 0.5, availableEquipment, sex: 'female', ...profile,
            warmUp: true, coolDown: true, recovery: false, addCardio: true, specificMuscles: [], seedOffset,
          };
          const tag = `${style}/${split}/${equipName}`;
          const w = eng.generateWorkout(params, null);
          runs++;
          total++;
          if (w.workout.length < 3) small++;
          w.workout.forEach((i) => judge(`workout ${tag}`, i));
          w.warmup.forEach((i) => judge(`warm-up ${tag}`, i));
          w.cooldown.forEach((i) => judge(`cool-down ${tag}`, i));
          w.cardio.forEach((c) => c.format.concat(' ', c.name).match(/Battle Ropes|Jump Rope|Rowing Machine|Assault Bike|Treadmill Run|Stationary Bike|Elliptical/g)
            ?.forEach((n) => check(safetyLib.isMoveNameSafe(n, DB, profile), `${label}: cardio suggests ${n}`)));
          const extra = eng.buildWarmupCooldownRecovery(params, w.workout);
          extra.warmup.forEach((i) => judge(`rebuilt warm-up ${tag}`, i));
          extra.cooldown.forEach((i) => judge(`rebuilt cool-down ${tag}`, i));
          const saved = eng.generateWorkoutFromSavedExercises(w.workout, 0.5, 'female', profile.fitnessLevel, true, true, false, profile);
          saved.warmup.forEach((i) => judge(`saved warm-up ${tag}`, i));
          saved.cooldown.forEach((i) => judge(`saved cool-down ${tag}`, i));
        }
      }
    }
  }
  for (const availableEquipment of Object.values(EQUIPS)) {
    eng.generateCoreFinisherFromEngine({ availableEquipment, ...profile }).forEach((i) => judge('core finisher', i));
  }
  if (small) thin.push(`${label}: ${small} of ${total} workouts have fewer than 3 exercises`);
}

if (thin.length) console.log(`Short workouts (not a failure):\n  ${thin.join('\n  ')}`);
if (problems.length) {
  const unique = [...new Set(problems)];
  console.error(`[safety-check] ${unique.length} problem(s):\n  ${unique.slice(0, 40).join('\n  ')}`);
  process.exit(1);
}
console.log(`[safety-check] ok: ${runs} workouts across ${Object.keys(PROFILES).length} profiles.`);
