// Training plans: weights, easy weeks, body-part days, rotation and add-ons (Phase 23D).
const fs = require('fs');
const path = require('path');
const { require: req, ROOT } = require('./harness.js');
const plan = req('services/planEngine.ts');
const eng = req('services/workoutEngine.ts');
const load = req('services/planLoad.ts');

function seed(n) {
  let a = n >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let failures = 0;
const check = (ok, label) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
};

const fullGym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;

const base = {
  goal: 'strength', style: 'Strength', event: [], daysPerWeek: 4, sessionDuration: 60,
  experienceLevel: 'intermediate', planLength: 8, startDate: '2026-12-07',
};
const params = (day, extra = {}) => ({
  style: day.style, split: day.session_type, targetDuration: day.target_duration, restSlider: 0.5,
  availableEquipment: fullGym, fitnessLevel: 'intermediate', sex: 'male', specialLifeCase: 'none',
  specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false,
  specificMuscles: [], bodyweightLbs: 180, ...extra,
});
const build = (day, s, extra) => { seed(s); return eng.generateWorkout(params(day, { seedOffset: s, ...extra }), day); };

// ── Weights ─────────────────────────────────────────────
const day = (phase, deload = false) => ({
  day_of_week: 1, week_number: 1, date: base.startDate, phase, style: 'Strength', session_type: 'Push',
  target_duration: deload ? 42 : 60, session_minutes: 60, volume_modifier: deload ? 0.6 : 1,
  intensity_modifier: deload ? 0.7 : 0.8, is_rest: false, rest_suggestion: '', notes: '', is_deload_week: deload,
});
const weights = (w) => new Map(w.workout.map((e) => [e.name, parseFloat(e.suggestedWeight) || 0]));
const compare = (phase, deload) => {
  const ratios = [];
  for (let s = 1; s <= 12; s++) {
    seed(s);
    const plain = eng.generateWorkout(params(day('build'), { seedOffset: s, split: 'Push' }));
    const planned = weights(build(day(phase, deload), s));
    for (const [name, lb] of weights(plain)) {
      if (lb >= 40 && planned.get(name) > 0) ratios.push(planned.get(name) / lb);
    }
  }
  return ratios.reduce((a, b) => a + b, 0) / Math.max(ratios.length, 1);
};
const rBase = compare('foundation'); const rBuild = compare('build');
const rHard = compare('intensify'); const rDeload = compare('deload', true); const rTaper = compare('taper');
check(Math.abs(rBase - 1) < 0.02, `week 1 uses your usual weight (${rBase.toFixed(2)}x)`);
check(Math.abs(rBuild - 1) < 0.02, `week 2 uses your usual weight (${rBuild.toFixed(2)}x)`);
check(rHard > 1.02 && rHard < 1.1, `hard weeks go a bit heavier (${rHard.toFixed(2)}x)`);
check(rDeload > 0.84 && rDeload < 0.95, `deloads go a little lighter (${rDeload.toFixed(2)}x)`);
check(rTaper > 0.84 && rTaper < 0.95, `tapers go a little lighter (${rTaper.toFixed(2)}x)`);
const planned = build(day('intensify'), 1);
check(planned.workout.every((e) => e.planLoadFactor === load.HARD_WEEK_LOAD), 'hard-week exercises carry the factor for the on-screen weight');
check(build(day('build'), 1).workout.every((e) => e.planLoadFactor === undefined), 'normal-week exercises carry no factor');
check(load.applyPlanLoad(140, 1.05, 5) === 145 && load.normalWeekWeight(145, 1.05, 5) === 140, 'a logged hard-week weight reads back as the normal one (no ratchet)');
check(load.applyPlanLoad(140, 0.9, 5) === 125 && load.normalWeekWeight(125, 0.9, 5) === 140, 'a logged deload weight does not pull the normal one down');

// ── Easy weeks ──────────────────────────────────────────
const setsIn = (w) => w.workout.reduce((n, e) => n + e.sets, 0);
const average = (style, split, phase, deload) => {
  let sets = 0; let minutes = 0;
  for (let s = 1; s <= 16; s++) {
    const w = build({ ...day(phase, deload), style, session_type: split, volume_modifier: deload ? 0.6 : phase === 'taper' ? 0.55 : 1 }, s);
    sets += setsIn(w); minutes += w.estimatedDuration;
  }
  return { sets: sets / 16, minutes: minutes / 16 };
};
for (const [style, split] of [['Strength', 'Push'], ['Strength', 'Lower'], ['Bodybuilding', 'Pull'], ['Hybrid', 'Upper']]) {
  const normal = average(style, split, 'build', false);
  for (const [phase, deload] of [['deload', true], ['taper', false]]) {
    const easy = average(style, split, phase, deload);
    const cut = 1 - easy.sets / normal.sets;
    check(cut >= 0.3 && cut <= 0.5, `${style} ${split} ${phase}: ${Math.round(cut * 100)}% fewer sets (${easy.sets.toFixed(1)} vs ${normal.sets.toFixed(1)})`);
    check(easy.minutes < normal.minutes * 0.85, `${style} ${split} ${phase}: shorter (${Math.round(easy.minutes)} vs ${Math.round(normal.minutes)} min)`);
  }
}
for (const [style, split] of [['CrossFit', 'Auto'], ['HIIT', 'Full Body HIIT'], ['Hyrox', 'Strength Circuit'], ['Mobility', 'Auto'], ['Pilates', 'Auto'], ['Low-Impact', 'Auto']]) {
  const normal = average(style, split, 'build', false);
  const easy = average(style, split, 'deload', true);
  const cut = 1 - easy.sets / normal.sets;
  check(cut >= 0.2 && cut <= 0.55 && easy.minutes < normal.minutes * 0.85, `${style}: easy week ${Math.round(cut * 100)}% fewer sets, ${Math.round(easy.minutes)} vs ${Math.round(normal.minutes)} min`);
}
const sim = build({ ...day('taper'), style: 'Hyrox', session_type: 'Full Simulation' }, 1);
check(sim.split === 'Half Simulation' && sim.workout.length === 8, `a Hyrox taper never asks for a full race (${sim.split})`);
const tapered = plan.generatePlanSchedule({ ...base, goal: 'event', event: ['Marathon'] }).weeks.flatMap((w) => w.days).filter((d) => d.phase === 'taper' && !d.is_rest);
check(tapered.every((d) => d.target_duration === 42 && d.session_minutes === 60), `taper days are listed shorter (${tapered.length} days)`);
const old = { target_duration: 42, is_deload_week: true };
check(load.sessionMinutes(old) === 60, 'a deload day saved earlier still builds from the full session');

// ── Body-part days ──────────────────────────────────────
const MUSCLES = {
  Chest: ['chest', 'upper_chest', 'lower_chest', 'triceps', 'front_delt'],
  Back: ['lats', 'upper_back', 'lower_back', 'traps', 'rhomboids', 'rear_delt', 'biceps', 'forearms'],
  Shoulders: ['front_delt', 'side_delt', 'rear_delt', 'traps'],
  Arms: ['biceps', 'triceps', 'forearms'],
  Legs: ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'hip_flexors'],
};
const MAIN = { Chest: ['chest', 'upper_chest', 'lower_chest'], Back: ['lats', 'upper_back', 'rhomboids'], Shoulders: ['front_delt', 'side_delt'], Arms: ['biceps', 'triceps'], Legs: ['quads', 'hamstrings', 'glutes'] };
for (const style of ['strength', 'bodybuilding']) {
  for (const [split, allowed] of Object.entries(MUSCLES)) {
    for (const equipment of [fullGym, { dumbbell: 1, bench: 1 }]) {
      let outside = 0; let total = 0; let mainMissing = 0; const names = new Set();
      for (let s = 1; s <= 10; s++) {
        seed(s);
        const r = eng.runEngine({ ...params({ style, session_type: split, target_duration: 45 }), availableEquipment: equipment, warmUp: false, coolDown: false, seedOffset: s });
        total += r.exercises.length;
        outside += r.exercises.filter((e) => !allowed.includes(e.exerciseRef.primary_muscles[0])).length;
        if (!r.exercises.some((e) => MAIN[split].includes(e.exerciseRef.primary_muscles[0]))) mainMissing += 1;
        r.exercises.forEach((e) => names.add(e.exerciseRef.name));
      }
      const where = equipment === fullGym ? 'gym' : 'dumbbells';
      check(outside / total <= 0.15 && mainMissing === 0, `${style} ${split} day (${where}): ${Math.round(100 * (1 - outside / total))}% on target, ${(total / 10).toFixed(1)} exercises`);
    }
  }
}

// ── Rotation ────────────────────────────────────────────
const sessions = (input) => plan.generatePlanSchedule({ ...base, ...input }).weeks.flatMap((w) => w.days).filter((d) => !d.is_rest).map((d) => d.session_type);
for (const [split, cycle] of [
  ['Push / Pull / Legs', ['Push', 'Pull', 'Legs']],
  ['Upper / Lower / Full', ['Upper', 'Lower', 'Full Body']],
  ['Body Part Split', ['Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Full Body']],
]) {
  for (const daysPerWeek of [3, 4, 5]) {
    const got = sessions({ trainingSplit: split, daysPerWeek });
    check(got.every((s, i) => s === cycle[i % cycle.length]), `${split}, ${daysPerWeek} days: carries on into the next week`);
  }
}
const hard75 = sessions({ is75Hard: true, planLength: 12, trainingSplit: 'Push / Pull / Legs' });
check(hard75.length > 0, `75 Hard still builds (${hard75.length} sessions)`);

// ── Add-ons follow Settings ─────────────────────────────
for (const file of ['components/drawers/WorkoutPlanDrawer.tsx', 'components/drawers/ActivePlanDrawer.tsx', 'components/drawers/PlanDayPreviewDrawer.tsx']) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  check(!/(warmUp|coolDown|recovery|addCardio): (true|false),/.test(src), `${path.basename(file)}: add-ons come from Settings`);
}
const bare = build(day('build'), 1, { warmUp: false, coolDown: false });
check(bare.warmup.length === 0 && bare.cooldown.length === 0 && bare.cardio.length === 0 && bare.recovery.length === 0, 'with every add-on off a plan day is just the lifting');
check(bare.estimatedDuration <= 66, `a 60 minute plan day fits (${bare.estimatedDuration} min)`);

console.log(failures ? `\n${failures} FAILED` : '\nall plan checks passed');
process.exit(failures ? 1 : 0);
