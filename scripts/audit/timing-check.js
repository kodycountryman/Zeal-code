// Timing and rest: the chosen time is the whole session, and one rest value (Phase 23E).
const fs = require('fs');
const path = require('path');
const { require: req, ROOT } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const { parseRest, liftingRest } = req('services/restRules.ts');
const gym = req('mocks/equipmentData.ts').COMMERCIAL_EQUIPMENT_PRESET;

let seedValue = 1;
Math.random = () => {
  seedValue = (seedValue + 0x6d2b79f5) | 0;
  let t = Math.imul(seedValue ^ (seedValue >>> 15), 1 | seedValue);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let failures = 0;
const check = (ok, label) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
};

const build = (style, split, minutes, s, extra = {}) => {
  seedValue = s * 7919;
  return eng.generateWorkout({
    style, split, targetDuration: minutes, restSlider: 0.5, availableEquipment: gym, fitnessLevel: 'intermediate',
    sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false,
    addCardio: false, specificMuscles: [], seedOffset: s, bodyweightLbs: 180, ...extra,
  }, null);
};

// ── Rest labels ─────────────────────────────────────────
check(parseRest('1m 30s') === 90 && parseRest('2m') === 120 && parseRest('90 sec') === 90 && parseRest('30s') === 30 && parseRest('None') === 0, 'rest labels read back correctly');
check(liftingRest('strength', { isMain: true, isCompound: true }, 1) === 150, 'a main Strength lift rests 2:30');
check(liftingRest('strength', { isMain: false, isCompound: true }, 1) === 120 && liftingRest('bodybuilding', { isMain: false, isCompound: true }, 1) === 90, 'other big lifts rest 1:30 to 2:00');
check(liftingRest('strength', { isMain: false, isCompound: false }, 1) === 60, 'small moves rest 1:00');
check(liftingRest('strength', { isMain: true, isCompound: true }, 0.5) < 150 && liftingRest('strength', { isMain: true, isCompound: true }, 1.5) > 150, 'the rest slider moves it both ways');

// ── What the card says is what the timer counts ─────────
let mismatched = 0; let mains = 0; let mainRests = new Set();
for (let s = 1; s <= 12; s++) {
  const w = build('Strength', 'Push Day', 60, s);
  for (const e of w.workout) if (parseRest(e.rest) === null) mismatched += 1;
  const first = w.workout[0];
  mains += 1; mainRests.add(first.rest);
}
check(mismatched === 0, 'every exercise has a rest the timer can read');
check(mainRests.size === 1 && mainRests.has('2m 30s'), `the first Strength lift shows 2:30 (${[...mainRests].join(', ')} over ${mains})`);
const session = fs.readFileSync(path.join(ROOT, 'services/workoutSession.ts'), 'utf8');
const screen = fs.readFileSync(path.join(ROOT, 'app/(tabs)/workout.tsx'), 'utf8');
check(/parseRest/.test(session) && !/calculateRest\(/.test(screen), 'timer, walk-through and list all read the rest on the exercise');
check(!/ex\.rest\.match/.test(screen), 'the HIIT total no longer reads "1m 30s" as 1 second');

// ── The chosen time is the whole session ────────────────
for (const [style, split] of [['Strength', 'Push Day'], ['Strength', 'Full Body'], ['Bodybuilding', 'Pull Day'], ['Hybrid', 'Upper'], ['CrossFit', 'Auto'], ['Low-Impact', 'Auto']]) {
  for (const minutes of [30, 45, 60, 75]) {
    for (const addOns of [true, false]) {
      const ratios = [];
      for (let s = 1; s <= 16; s++) ratios.push(build(style, split, minutes, s, { warmUp: addOns, coolDown: addOns }).estimatedDuration / minutes);
      const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
      const close = ratios.filter((r) => r >= 0.88 && r <= 1.12).length / ratios.length;
      check(mean >= 0.92 && mean <= 1.08 && close >= 0.8, `${style} ${split} ${minutes} min${addOns ? '' : ' (no add-ons)'}: averages ${(mean * minutes).toFixed(0)} min, ${Math.round(close * 100)}% close`);
    }
  }
}
const withCardio = build('Strength', 'Push Day', 60, 3, { addCardio: true, recovery: true });
check(withCardio.estimatedDuration >= 53 && withCardio.estimatedDuration <= 67, `cardio and recovery come out of the hour too (${withCardio.estimatedDuration} min)`);

// ── Lighter sets before the main lifts ──────────────────
const warm = req('services/warmupSets.ts');
const bar = { step: 5, minWeight: 45, dumbbell: false };
const shape = (rows) => rows.map((r) => `${r.weight}x${r.reps}`).join(' ');
check(shape(warm.warmupRows(2, 200, bar)) === '100x8 140x5', `two lighter sets climb to 200 (${shape(warm.warmupRows(2, 200, bar))})`);
check(shape(warm.warmupRows(3, 300, bar)) === '120x8 180x5 240x3', 'heavy work gets three');
check(shape(warm.warmupRows(1, 100, bar)) === '60x6', 'a second lift gets one');
check(shape(warm.warmupRows(2, 75, bar)) === '45x8 55x5', 'never lighter than the empty bar');
check(warm.warmupRows(2, 45, bar).length === 0, 'no lighter sets when the bar is already the working weight');
check(warm.warmupRows(3, 60, bar).every((r, i, all) => r.weight < 60 && (i === 0 || r.weight > all[i - 1].weight)), 'weights only ever rise, and stay under the working weight');
check([0, 1, 2].every((k) => warm.isWarmupIndex(warm.warmupSetIndex(k)) && warm.warmupSlot(warm.warmupSetIndex(k)) === k) && !warm.isWarmupIndex(0), 'lighter sets are never mistaken for working sets');
const planned = warm.warmupRows(2, 200, bar).map((r) => ({ ...r, done: false }));
check(shape(warm.retargetWarmups(planned, 200, 240, bar)) === '120x8 170x5', 'lighter sets follow a heavier working weight');
check(shape(warm.retargetWarmups([{ ...planned[0], done: true }, planned[1]], 200, 240, bar)) === '100x8 140x5', 'once one is ticked they stay put');
check(shape(warm.retargetWarmups([{ ...planned[0], weight: 95, share: undefined }, planned[1]], 200, 240, bar)) === '95x8 170x5', 'a weight set by hand is left alone');
for (const [style, split] of [['Strength', 'Lower'], ['Bodybuilding', 'Push Day']]) {
  let bad = 0;
  for (let s = 1; s <= 12; s++) {
    const w = build(style, split, 60, s);
    const ramped = w.workout.filter((e) => e.warmupSets);
    if (ramped.length < 1 || ramped.length > 2 || w.workout.indexOf(ramped[0]) !== 0 || ramped[0].warmupSets < 2) bad += 1;
  }
  check(bad === 0, `${style} ${split}: the main lift gets lighter sets first`);
}
check(build('Mobility', 'Auto', 30, 1).workout.every((e) => !e.warmupSets), 'no lighter sets outside lifting styles');
const tracking = fs.readFileSync(path.join(ROOT, 'context/WorkoutTrackingContext.tsx'), 'utf8');
check(/warmups\?: WarmupLog\[\]/.test(tracking) && !/log\.sets, \.\.\.log\.warmups|\.\.\.warmups, \.\.\./.test(tracking), 'lighter sets are stored apart, so records and volume never see them');

// ── Nothing loses its rest; history never leaves the hour half empty ──
let noRest = 0;
for (const style of ['Strength', 'Bodybuilding']) {
  for (const minutes of [30, 45, 60]) {
    for (let s = 1; s <= 24; s++) noRest += build(style, 'Upper', minutes, s, { addCardio: s % 2 === 0 }).workout.filter((e) => !(parseRest(e.rest) > 0)).length;
  }
}
check(noRest === 0, `every lifting exercise keeps a rest, paired or not (${noRest} without)`);
const meanMinutes = (extra) => {
  let sum = 0;
  for (let s = 1; s <= 24; s++) sum += build('Strength', 'Upper', 60, s, extra).estimatedDuration;
  return sum / 24;
};
const sessionsAt = (rpe) => ({ recentSessions: [1, 2, 3, 4, 5].map((i) => ({ date: `2026-11-2${i}`, rpe, completionRate: 1 })) });
const hard = meanMinutes({ feedbackData: sessionsAt(9.5) });
const easy = meanMinutes({ feedbackData: sessionsAt(2) });
check(hard >= 49 && hard <= 59, `after hard weeks the hour is a bit lighter, not half empty (${hard.toFixed(0)} min)`);
check(easy >= 55 && easy <= 65, `after easy weeks it still fits the hour (${easy.toFixed(0)} min)`);
eng.registerWeeklyVolumeProvider(() => Object.fromEntries(['Chest', 'Back', 'Lats', 'Shoulders', 'Rear Delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes'].map((m) => [m, 30])));
const busy = meanMinutes({});
eng.registerWeeklyVolumeProvider(null);
check(busy >= 54, `a heavy training week does not leave the hour half empty (${busy.toFixed(0)} min)`);

// ── Pair, then trim ─────────────────────────────────────
let pairedMain = 0; let underSets = 0;
for (const style of ['Strength', 'Bodybuilding']) {
  for (let s = 1; s <= 24; s++) {
    const w = build(style, 'Push Day', 30, s);
    if (w.workout[0].groupType === 'superset') pairedMain += 1;
    if (parseRest(w.workout[0].rest) < 120) underSets += 1;
  }
}
check(pairedMain === 0 && underSets === 0, `short sessions keep the main lift unpaired with full rest (${pairedMain} paired, ${underSets} shortened)`);

console.log(failures ? `\n${failures} FAILED` : '\nall timing checks passed');
process.exit(failures ? 1 : 0);
