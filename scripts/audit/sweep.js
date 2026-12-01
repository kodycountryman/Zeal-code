// Generation audit: sweeps every style x split x equipment x duration x level and flags bad output.
// Run: node scripts/audit/sweep.js
// The generator is seeded by the calendar day, so results (and the numbers below) would shift every day.
// Pin "today" so the audit is repeatable.
const RealDate = Date;
const FIXED = new RealDate(2026, 10, 30, 12).getTime();
global.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(FIXED); else super(...args); }
  static now() { return FIXED; }
};
// The engine also mixes in Math.random() per call (for variety); replace it with a fixed-seed generator.
let _seed = 123456789;
Math.random = () => {
  _seed = (_seed + 0x6d2b79f5) | 0; // mulberry32
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const { require: req } = require('./harness.js');
const eng = req('services/workoutEngine.ts');
const colors = req('constants/colors.ts');
const SPLITS = colors.TRAINING_SPLITS;
const COMM = { barbell:1, ez_curl_bar:1, trap_bar:1, weight_plates:1, dumbbell:1, kettlebell:1, cable_machine:1, lat_pulldown_machine:1, seated_row_machine:1, leg_press_machine:1, hack_squat_machine:1, leg_extension_machine:1, leg_curl_machine:1, pec_deck_machine:1, chest_press_machine:1, shoulder_press_machine:1, lateral_raise_machine:1, roman_chair:1, smith_machine:1, flat_bench:1, adjustable_bench:1, squat_rack:1, power_rack:1, pull_up_bar:1, dip_station:1, treadmill:1, stationary_bike:1, rowing_machine:1, assault_bike:1, ski_erg:1, plyo_box:1, battle_ropes:1, jump_rope:1, medicine_ball:1, slam_ball:1, sled:1, ab_wheel:1, resistance_bands:1, foam_roller:1 };
const ALL_IDS = req('mocks/equipmentData.ts').ALL_EQUIPMENT_IDS;
const NONE = Object.fromEntries(ALL_IDS.map((i) => [i, 0])); // what the app sends for "No Equipment"
const EQUIPS = { commercial: COMM, none: NONE, dumbbells: { dumbbell:1, flat_bench:1, adjustable_bench:1 } };
const DURS = [20, 30, 45, 60, 75, 90];
const LEVELS = ['beginner','intermediate','advanced'];
const rows = []; const errors = {};
function note(k, d) { (errors[k] = errors[k] || []).push(d); }
let runs = 0;
for (const style of Object.keys(SPLITS)) {
  for (const split of SPLITS[style]) {
    for (const [en, eq] of Object.entries(EQUIPS)) {
      for (const dur of DURS) {
        const level = LEVELS[(dur / 15) % 3 | 0];
        const tag = `${style}|${split}|${en}|${dur}|${level}`;
        runs++;
        let w;
        try {
          // Total time (with warm-up and cool-down) vs the slider. NOTE: with those off, lifting styles land 15-20% under; see ROADMAP parking lot.
          w = eng.generateWorkout({ style, split, targetDuration: dur, restSlider: 0.5, availableEquipment: eq, fitnessLevel: level, sex: 'male', specialLifeCase: 'none', specialLifeCaseDetail: '', warmUp: true, coolDown: true, recovery: false, addCardio: false, specificMuscles: [] }, null);
        } catch (e) { note('THROW', tag + ' :: ' + String(e.message).slice(0, 80)); continue; }
        const ex = w.workout || [];
        if (ex.length === 0) { note('EMPTY', tag); continue; }
        const est = w.estimatedDuration;
        // Some styles cap the working time on purpose (see STYLE_DURATION_OVERRIDES): judge against the cap.
        const CAPS = { HIIT: 30, Mobility: 45, Pilates: 50 };
        const target = CAPS[style] ? Math.min(dur, CAPS[style]) : dur;
        const ratio = est / target;
        // Hyrox simulations follow the real race format, so the duration slider doesn't apply to them.
        if ((ratio < 0.75 || ratio > 1.3) && !/Simulation/.test(split)) note('DURATION_OFF', `${tag} est=${est} ratio=${ratio.toFixed(2)} n=${ex.length}`);
        if (ex.length < 3 && dur >= 45) note('TOO_FEW', `${tag} n=${ex.length}`);
        if (ex.length > 14 && !/Simulation/.test(split) && !['Mobility', 'Pilates'].includes(style)) note('TOO_MANY', `${tag} n=${ex.length}`);
        const names = ex.map(e => e.name); if (new Set(names).size !== names.length) note('DUPES', tag);
        for (const e of ex) { if (!(e.sets >= 1 && e.sets <= 8)) note('SETS_RANGE', `${tag} ${e.name} sets=${e.sets}`); if (!e.reps || /NaN|undefined/.test(String(e.reps))) note('REPS_BAD', `${tag} ${e.name} reps=${e.reps}`); }
        if (style === 'Strength') {
          const g = ex.filter(e => e.groupType);
          if (g.some(e => e.groupType !== 'superset')) note('STRENGTH_BAD_GROUP', tag);
          if (g.some(e => e.role === 'primary')) note('STRENGTH_PRIMARY_SUPERSET', tag);
          const ids = {}; g.forEach(e => { ids[e.groupId] = (ids[e.groupId] || 0) + 1; });
          if (Object.values(ids).some(c => c !== 2)) note('STRENGTH_GROUP_SIZE', tag);
        }
        rows.push({ tag, n: ex.length, est, dur: target, style, split, en });
      }
    }
  }
}
console.log('runs', runs, 'ok', rows.length);
for (const [k, v] of Object.entries(errors)) { console.log(`\n## ${k}: ${v.length}`); console.log(v.slice(0, 8).join('\n')); }
// duration accuracy by style
const by = {}; for (const r of rows) { (by[r.style] = by[r.style] || []).push(r.est / r.dur); }
console.log('\nmean est/target by style:'); for (const [s, a] of Object.entries(by)) console.log(s.padEnd(13), (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), 'min', Math.min(...a).toFixed(2), 'max', Math.max(...a).toFixed(2));
