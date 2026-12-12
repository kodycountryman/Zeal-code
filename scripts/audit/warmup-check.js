// Warm-up and cool-down check: every kind of session warms its main muscles, stretches its main
// muscles, and leaves out moves for muscles it doesn't use. Run: npm run audit:warmup
let _seed = 987654321;
Math.random = () => {
  _seed = (_seed + 0x6d2b79f5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const prep = req('services/warmupCooldown.ts');
const cues = req('mocks/warmupCues.ts');
const eqd = req('mocks/equipmentData.ts');
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();
const byName = new Map(db.map((e) => [e.name, e]));

const EQUIPS = {
  commercial: eqd.COMMERCIAL_EQUIPMENT_PRESET,
  essentials: eqd.HOME_ESSENTIALS_EQUIPMENT_PRESET,
  none: Object.fromEntries(eqd.ALL_EQUIPMENT_IDS.map((i) => [i, 0])),
};
const CASES = {
  strength: ['Push Day', 'Pull Day', 'Leg Day', 'Upper', 'Lower', 'Full Body'],
  bodybuilding: ['Push Day', 'Pull Day', 'Leg Day', 'Chest', 'Back', 'Shoulders', 'Arms'],
  crossfit: ['Full Body'], hiit: ['Full Body'], hyrox: ['Full Body'], hybrid: ['Full Body'],
  pilates: ['Full Body'], mobility: ['Full Body'], low_impact: ['Full Body'],
};
const SEEDS = 12;

const problems = new Map();
const fail = (what, example) => { const p = problems.get(what) ?? { n: 0, example }; p.n++; problems.set(what, p); };

// Every move that can appear has its own instructions.
for (const e of db) {
  if (e.is_warmup_eligible && (e.movement_pattern !== 'cardio') && !cues.WARMUP_CUES[e.name]) fail('warm-up move without instructions', e.name);
  if (e.is_cooldown_eligible && !cues.COOLDOWN_CUES[e.name]) fail('cool-down move without instructions', e.name);
}

let runs = 0;
let cooldownSlots = 0;
let cooldownMisses = 0;
for (const [style, splits] of Object.entries(CASES)) {
  for (const split of splits) {
    for (const [equipName, availableEquipment] of Object.entries(EQUIPS)) {
      for (const targetDuration of [30, 45, 60]) {
        for (let seedOffset = 0; seedOffset < SEEDS; seedOffset++) {
          const r = eng.runEngine({
            style, split, targetDuration, restSlider: 0.5, availableEquipment, fitnessLevel: 'intermediate',
            sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true,
            recovery: false, addCardio: false, specificMuscles: [], seedOffset,
          });
          if (!r.exercises.length) continue;
          runs++;
          const where = `${style}/${split}/${equipName}/${targetDuration}`;
          const focus = prep.sessionFocus(r.exercises.map((e) => ({
            name: e.exerciseRef.name, primary: e.exerciseRef.primary_muscles, secondary: e.exerciseRef.secondary_muscles, sets: e.sets,
          })));
          const areasOf = (list, key) => new Set(list.flatMap((i) => (byName.get(i.name)?.[key] ?? []).map(prep.muscleArea)));

          const warm = areasOf(r.warmup, 'warmup_for_muscles');
          for (const m of focus.main) if (!warm.has(m)) fail(`main muscle not warmed: ${m}`, `${where}: ${r.warmup.map((w) => w.name).join(', ')}`);
          for (const w of r.warmup) {
            const tags = (byName.get(w.name)?.warmup_for_muscles ?? []).map(prep.muscleArea);
            if (!tags.some((t) => focus.worked.has(t))) fail('warm-up move for muscles not used', `${where}: ${w.name}`);
          }
          if (r.warmup.length < 3) fail('warm-up shorter than 3 moves', where);

          // A short cool-down has two stretches, so it answers for the two biggest muscles.
          const stretched = areasOf(r.cooldown, 'cooldown_for_muscles');
          const owed = targetDuration <= 30 ? focus.main.slice(0, 2) : focus.main;
          for (const m of owed) {
            cooldownSlots++;
            if (!stretched.has(m)) { cooldownMisses++; fail(`main muscle not stretched: ${m}`, `${where}: ${r.cooldown.map((c) => c.name).join(', ')}`); }
          }
        }
      }
    }
  }
}

console.log(`warm-up check: ${runs} workouts, ${cooldownSlots - cooldownMisses}/${cooldownSlots} main muscles stretched`);
if (problems.size) {
  for (const [what, p] of [...problems].sort((a, b) => b[1].n - a[1].n)) console.log(`  FAIL ${p.n}x ${what}\n       e.g. ${p.example}`);
  process.exit(1);
}
console.log('warm-up check passed');
