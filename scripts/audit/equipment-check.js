// Equipment check: every picker item unlocks something, nothing suggested needs gear that
// isn't owned, and no dumbbell or kettlebell weight is above what's owned.
// Run: npm run audit:equipment
let _seed = 246813579;
Math.random = () => {
  _seed = (_seed + 0x6d2b79f5) | 0; // mulberry32
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const equipment = req('services/equipment.ts');
const eqd = req('mocks/equipmentData.ts');
const DB = req('mocks/exerciseSchema.json').exercises;
const SPLITS = req('theme/color.ts').TRAINING_SPLITS;

const problems = new Map();
const fail = (what, example) => { const p = problems.get(what) ?? { n: 0, example }; p.n++; problems.set(what, p); };
const pick = (...ids) => ({ ...Object.fromEntries(eqd.ALL_EQUIPMENT_IDS.map((i) => [i, 0])), ...Object.fromEntries(ids.map((i) => [i, 1])) });

// ── 1. Every picker item matters ──
// Worn, recovery and cable-end items change nothing about which movements are possible.
const NO_MOVES_NEEDED = new Set([
  'lifting_belt', 'wrist_wraps', 'knee_sleeves', 'lifting_straps', 'cable_attachment_bar', 'cable_attachment_rope', 'cable_attachment_v',
  'massage_gun', 'lacrosse_ball', 'ice_bath', 'stretching_strap', 'sauna', 'infrared_sauna', 'steam_room', 'compression_boots',
]);
const used = new Set(DB.flatMap((e) => e.equipment_required));
for (const id of eqd.ALL_EQUIPMENT_IDS) {
  if (NO_MOVES_NEEDED.has(id)) continue;
  const unlocked = Object.keys(equipment.normalizeEquipment(pick(id))).filter((d) => d !== 'bodyweight');
  if (!unlocked.some((d) => used.has(d))) fail(`picker item unlocks nothing: ${id}`, unlocked.join());
}
// Moves that nothing in the picker can unlock.
const everything = equipment.normalizeEquipment(Object.fromEntries(eqd.ALL_EQUIPMENT_IDS.map((i) => [i, 1])));
for (const e of DB) if (!equipment.canDoWith(e, everything)) fail('move no equipment selection allows', `${e.name} needs ${e.equipment_required}`);

// ── 2. Generated sessions stay within the equipment ──
const SETUPS = {
  commercial: eqd.COMMERCIAL_EQUIPMENT_PRESET,
  iron_den: eqd.HOME_EQUIPMENT_PRESET,
  essentials: eqd.HOME_ESSENTIALS_EQUIPMENT_PRESET,
  crossfit: eqd.CROSSFIT_EQUIPMENT_PRESET,
  none: pick(),
  heavy_only: pick('db_45', 'db_55', 'db_100', 'flat_bench'),
};
const byName = new Map(DB.map((e) => [e.name, e]));
const CARDIO_GEAR = { 'Battle Ropes': 'battle_ropes', 'Jump Rope': 'jump_rope', 'Rowing Machine': 'rowing_machine', 'Assault Bike': 'assault_bike', 'Treadmill Run': 'treadmill', 'Stationary Bike': 'stationary_bike', Elliptical: 'elliptical' };
let runs = 0;
for (const [setup, availableEquipment] of Object.entries(SETUPS)) {
  const gear = equipment.normalizeEquipment(availableEquipment);
  const judge = (where, name) => {
    const ex = byName.get(name);
    if (ex && !equipment.canDoWith(ex, gear)) fail(`${setup}: ${where} needs gear that isn't owned`, `${name} needs ${ex.equipment_required}`);
  };
  const base = { restSlider: 0.5, availableEquipment, sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: true, specificMuscles: [] };
  for (const [style, splits] of Object.entries(SPLITS)) {
    for (const split of splits.filter((s) => !/Simulation/.test(s))) { // race simulations are fixed (Phase 23F)
      for (const fitnessLevel of ['beginner', 'advanced']) {
        for (let seedOffset = 0; seedOffset < 4; seedOffset++) {
          const params = { ...base, style, split, fitnessLevel, targetDuration: 60, seedOffset };
          const w = eng.generateWorkout(params, null);
          runs++;
          const tag = `${style}/${split}`;
          for (const x of w.workout) {
            judge(`workout (${tag})`, x.name);
            const ex = byName.get(x.name);
            const cap = ex && equipment.weightCapFor(ex, availableEquipment);
            const lbs = parseFloat(x.suggestedWeight);
            if (cap != null && lbs > cap) fail(`${setup}: weight above the heaviest owned (${cap} lb)`, `${x.name} ${x.suggestedWeight}`);
          }
          const extra = eng.buildWarmupCooldownRecovery(params, w.workout);
          const saved = eng.generateWorkoutFromSavedExercises(w.workout, 0.5, 'male', fitnessLevel, true, true, false, params, availableEquipment);
          for (const source of [w, extra, saved]) {
            source.warmup.forEach((i) => judge(`warm-up (${tag})`, i.name));
            source.cooldown.forEach((i) => judge(`cool-down (${tag})`, i.name));
          }
          for (const c of w.cardio) {
            for (const [label, id] of Object.entries(CARDIO_GEAR)) {
              if (`${c.name} ${c.format}`.includes(label) && !gear[id]) fail(`${setup}: cardio needs gear that isn't owned`, c.name);
            }
          }
        }
      }
    }
  }
  const finisher = eng.generateCoreFinisherFromEngine({ availableEquipment, fitnessLevel: 'advanced', specialLifeCase: 'none', specialLifeCaseDetail: '' });
  finisher.forEach((i) => judge('core finisher', i.name));
}

// ── 3. Saved setups ──
const [old] = eqd.LEGACY_COMMERCIAL_PRESETS;
if (equipment.upgradeEquipment(old).ski_erg !== 1) fail('unedited old Commercial Gym is not upgraded', '');
if (equipment.upgradeEquipment({ ...old, sauna: 0 }).ski_erg) fail('an edited setup was changed', '');
if (Object.keys(equipment.normalizeEquipment(equipment.gymSelection({}))).join() !== 'bodyweight') fail('an empty saved gym is not bodyweight only', '');
for (const key of ['bodyweight', 'commercial']) {
  const gear = Object.keys(equipment.normalizeEquipment(equipment.signUpEquipment(key, {}))).join();
  if (gear !== 'bodyweight') fail(`sign-up "${key}" with nothing owned is not bodyweight only`, gear);
}
if (equipment.signUpEquipment('commercial', { flat_bench: 1 }).flat_bench !== 1
  || Object.keys(equipment.signUpEquipment('commercial', { flat_bench: 1 })).length !== 1) fail('sign-up dropped what was ticked', '');
if (equipment.signUpEquipment('bodyweight', { flat_bench: 1 }).flat_bench) fail('No equipment kept a ticked item', '');

// The equipment list: rows, gym choices and the starter gyms that are dropped.
const gyms = req('services/gyms.ts');
const data = req('mocks/equipmentData.ts');
const inRows = gyms.TILES.flatMap((t) => t.items);
if (new Set(inRows).size !== inRows.length) fail('an item sits in two equipment rows', '');
for (const t of gyms.TILES) {
  for (const id of [...t.items, ...t.add]) if (!data.ALL_EQUIPMENT_IDS.includes(id)) fail('a row names an unknown item', id);
  if (!t.add.every((id) => t.items.includes(id))) fail('a row adds an item it does not list', t.id);
  const on = gyms.toggleTile(equipment.gymSelection({}), t);
  if (!gyms.tileOn(on, t) || gyms.tileOn(gyms.toggleTile(on, t), t)) fail('a row does not tick and untick', t.id);
}
const own = [{ id: 'g1', name: 'Garage gym', equipment: data.HOME_EQUIPMENT_PRESET }];
const same = (a, b) => { if (a !== b) fail(`gym choice should be ${b}`, a); };
same(gyms.currentChoice({}, own), 'commercial');
same(gyms.currentChoice(data.HOME_EQUIPMENT_PRESET, own), 'g1');
same(gyms.currentChoice(equipment.gymSelection({}), own), 'no_equipment');
same(gyms.currentChoice({ flat_bench: 1 }, own), 'current');
same(gyms.gymChoices({}, own).map((c) => c.id).join(), 'g1,commercial,no_equipment');
const starters = [
  { id: 'default_home', name: 'Home Gym', equipment: {} },
  { id: 'default_crossfit', name: 'CrossFit Gym', equipment: data.CROSSFIT_EQUIPMENT_PRESET },
];
if (gyms.ownGyms(starters).length !== 0) fail('an untouched starter gym is kept', '');
if (gyms.ownGyms([{ ...starters[0], equipment: { flat_bench: 1 } }, { ...starters[1], name: 'My box' }]).length !== 2) fail('an edited starter gym is dropped', '');

if (problems.size) {
  console.error(`[equipment-check] ${problems.size} problem(s):`);
  for (const [what, { n, example }] of problems) console.error(`  ${what} (${n}x)${example ? `\n    e.g. ${example}` : ''}`);
  process.exit(1);
}
console.log(`[equipment-check] ok: ${runs} workouts across ${Object.keys(SETUPS).length} setups.`);
