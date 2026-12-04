// Split structure check: required movements per split, main vs second lifts, no deadlift on
// Pull or Upper, and no superset that includes a main lift or two compounds.
// Run: npm run audit:splits
let _seed = 123456789;
Math.random = () => {
  _seed = (_seed + 0x6d2b79f5) | 0; // mulberry32
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const split = req('services/splitStructure.ts');
const eqd = req('mocks/equipmentData.ts');
const { weightCapFor } = req('services/equipment.ts');

const EQUIPS = {
  commercial: eqd.COMMERCIAL_EQUIPMENT_PRESET,
  essentials: eqd.HOME_ESSENTIALS_EQUIPMENT_PRESET,
  none: Object.fromEntries(eqd.ALL_EQUIPMENT_IDS.map((i) => [i, 0])),
};
const SPLITS = ['Push Day', 'Pull Day', 'Leg Day', 'Upper', 'Lower', 'Full Body'];
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const DURATIONS = [30, 45, 60, 90];
const SEEDS = 8;
const MAIN_REPS = { beginner: [5, 8], intermediate: [3, 6], advanced: [2, 6] };
const SECOND_REPS = { beginner: [8, 10], intermediate: [6, 10], advanced: [6, 10] };

const problems = new Map();
const fail = (what, example) => { const p = problems.get(what) ?? { n: 0, example }; p.n++; problems.set(what, p); };
const missing = {};
let runs = 0;

const matches = (slot, ex) => slot.matches(ex) || !!slot.fallback?.(ex);

for (const style of ['strength', 'bodybuilding']) {
  for (const splitName of SPLITS) {
    for (const [equipName, availableEquipment] of Object.entries(EQUIPS)) {
      for (const fitnessLevel of LEVELS) {
        for (const targetDuration of DURATIONS) {
          // Every movement the engine could ever pick here, to know whether a slot can be filled at all.
          const seen = [];
          const results = [];
          for (let seedOffset = 0; seedOffset < SEEDS; seedOffset++) {
            const r = eng.runEngine({
              style, split: splitName, targetDuration, restSlider: 0.5, availableEquipment, fitnessLevel,
              sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: false, coolDown: false,
              recovery: false, addCardio: false, specificMuscles: [], seedOffset,
            });
            results.push(r);
            seen.push(...r.exercises.map((e) => e.exerciseRef));
            runs++;
          }
          const slots = split.requiredSlots(splitName);
          for (const r of results) {
            const where = `${style}/${splitName}/${equipName}/${fitnessLevel}/${targetDuration}`;
            const list = r.exercises;
            const names = list.map((e) => e.exerciseRef.name).join(', ');

            for (const slot of slots) {
              if (list.some((e) => matches(slot, e.exerciseRef))) continue;
              const possible = seen.some((ex) => matches(slot, ex));
              if (possible || equipName === 'commercial') fail(`${style}/${splitName}/${equipName}: no ${slot.id}`, `${where}: ${names}`);
              else missing[`${splitName} with ${equipName}: no ${slot.id} movement exists`] = true;
            }
            if (/Pull|Upper/.test(splitName) && list.some((e) => /deadlift/i.test(e.exerciseRef.name))) fail(`deadlift on ${splitName}`, `${where}: ${names}`);

            const mains = list.filter((e) => e.role === 'primary');
            const expected = slots.filter((s) => s.main).length;
            if (mains.length > expected) fail(`${splitName}: more than ${expected} main lift(s)`, `${where}: ${mains.map((e) => e.exerciseRef.name)}`);
            if (equipName === 'commercial' && mains.length !== expected) fail(`${splitName}: ${expected} main lift(s) expected`, `${where}: ${names}`);
            if (list.some((e) => e.exerciseRef.is_compound && e.role === 'accessory')) fail('compound labelled accessory', `${where}: ${names}`);

            const groups = new Map();
            for (const e of list) if (e.groupType === 'superset') groups.set(e.groupId, [...(groups.get(e.groupId) ?? []), e]);
            for (const pair of groups.values()) {
              if (pair.some((e) => e.role === 'primary') || pair.every((e) => e.exerciseRef.is_compound)) {
                fail(`${style}: superset with a main lift or two compounds`, `${where}: ${pair.map((e) => e.exerciseRef.name).join(' + ')}`);
              }
            }

            if (style !== 'strength') continue;
            for (const e of list) {
              const z = e.exerciseRef;
              if (!z.is_compound || (z.tracking_metric?.primary ?? 'reps') !== 'reps') continue;
              // Held at the heaviest weight owned, so reps go up instead (see equipment-check).
              const cap = weightCapFor(z, availableEquipment);
              if (cap !== null && e.loadLbs >= cap) continue;
              const heavy = e.role === 'primary' && z.equipment_required.some((x) => x !== 'bodyweight');
              const [lo, hi] = (heavy ? MAIN_REPS : SECOND_REPS)[fitnessLevel];
              // A movement's own limits win when they don't overlap the range (e.g. 20+ rep sled work).
              if (z.rep_range_floor > hi || z.rep_range_ceiling < lo) continue;
              if (e.reps < lo || e.reps > hi) fail(`strength ${heavy ? 'main' : 'second'} lift reps out of ${lo}-${hi}`, `${where}: ${z.name} ${e.reps}`);
            }
          }
        }
      }
    }
  }
}

if (Object.keys(missing).length) console.log(`Not possible with the equipment (not a failure):\n  ${Object.keys(missing).join('\n  ')}`);
if (problems.size) {
  console.error(`[split-check] ${problems.size} problem(s) in ${runs} workouts:`);
  for (const [what, { n, example }] of problems) console.error(`  ${what} (${n}x)\n    e.g. ${example}`);
  process.exit(1);
}
console.log(`[split-check] ok: ${runs} workouts.`);
