// Exercise database integrity check. Run: node scripts/audit/db-check.js
// Exits 1 on any error so `npm run audit:generation` stops before the sweep.
const { require: req } = require('./harness.js');
const db = req('mocks/exerciseDatabase.ts').getZealExerciseDatabase();
const mg = req('utils/muscleGroups.ts');
const ENUMS = require('../../mocks/exerciseSchema.json')._enum_definitions;

const errors = [];
const warns = [];
const err = (id, msg) => errors.push(`${id}: ${msg}`);
const warn = (id, msg) => warns.push(`${id}: ${msg}`);

const ids = new Set(db.map((e) => e.id));
if (ids.size !== db.length) errors.push('duplicate exercise ids');
const names = new Map();
const REQUIRED = ['id', 'name', 'movement_pattern', 'difficulty_tier', 'eligible_styles', 'primary_muscles', 'equipment_required',
  'default_tempo_seconds_per_rep', 'rep_range_floor', 'rep_range_ceiling', 'default_load_table', 'variation_family',
  'style_popularity', 'tracking_metric', 'default_rest_sec', 'substitutes'];
const BROAD = new Set(['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Core', 'Calves']);
const HOLD_WORDS = /\b(hold|wall sit|isometric)\b|plank$/i;
const OLYMPIC = /snatch|clean|jerk/i;
const MOVING_PLANKS = /commando/i; // moving planks are counted in reps

for (const e of db) {
  for (const k of REQUIRED) if (e[k] === undefined || e[k] === null) err(e.id, `missing ${k}`);
  const key = e.name.trim().toLowerCase();
  if (names.has(key)) err(e.id, `same name as ${names.get(key)}`); else names.set(key, e.id);

  for (const s of e.substitutes || []) if (!ids.has(s)) err(e.id, `substitute "${s}" does not exist`);
  if (!e.substitutes || e.substitutes.length === 0) err(e.id, 'no substitutes');
  if ((e.substitutes || []).includes(e.id)) err(e.id, 'lists itself as a substitute');

  for (const m of [...(e.primary_muscles || []), ...(e.secondary_muscles || [])]) {
    if (!ENUMS.muscle_groups.includes(m)) err(e.id, `unknown muscle "${m}"`);
    if (!BROAD.has(mg.normalizeMuscleGroup(m))) err(e.id, `muscle "${m}" has no broad readiness group`);
  }
  for (const q of e.equipment_required || []) if (!ENUMS.equipment_ids.includes(q)) err(e.id, `unknown equipment "${q}"`);
  for (const s of e.eligible_styles || []) if (!ENUMS.eligible_styles.includes(s)) err(e.id, `unknown style "${s}"`);
  if (!ENUMS.movement_pattern.includes(e.movement_pattern) && !['horizontal_push', 'vertical_pull'].includes(e.movement_pattern)) {
    err(e.id, `non-standard movement pattern "${e.movement_pattern}"`);
  }

  // Cool-down items are shown as holds ("Hold 30-45 seconds each side"), so only stretches qualify.
  if (e.is_cooldown_eligible && !['mobility', 'pilates'].includes(e.movement_pattern)) {
    err(e.id, `cool-down eligible but is a ${e.movement_pattern} movement`);
  }

  const metric = e.tracking_metric && e.tracking_metric.primary;
  if (!['reps', 'time_seconds', 'distance_meters', 'calories'].includes(metric)) err(e.id, `bad tracking metric "${metric}"`);
  if (e.rep_range_floor > e.rep_range_ceiling) err(e.id, 'rep range floor above ceiling');
  if (!(e.default_tempo_seconds_per_rep > 0)) err(e.id, 'tempo must be positive');
  if (metric === 'reps' && HOLD_WORDS.test(e.name) && !OLYMPIC.test(e.name) && !MOVING_PLANKS.test(e.name)) err(e.id, `"${e.name}" looks like a hold but is tracked in reps`);
  if (metric === 'distance_meters' && !['carry', 'cardio', 'pull', 'push', 'plyometric', 'lunge', 'squat', 'mobility'].includes(e.movement_pattern)) {
    warn(e.id, `distance tracking on pattern ${e.movement_pattern}`);
  }
  if (metric === 'reps' && e.rep_range_ceiling <= 4 && !OLYMPIC.test(e.name)) warn(e.id, `reps tracked but range is only ${e.rep_range_floor}-${e.rep_range_ceiling}`);
  if (!e.media_url) warn(e.id, 'no media');
}

const noMedia = warns.filter((w) => w.endsWith('no media')).length;
console.log(`exercises: ${db.length} | errors: ${errors.length} | warnings: ${warns.length} (${noMedia} without media)`);
for (const e of errors.slice(0, 40)) console.log('  ERROR', e);
for (const w of warns.filter((w) => !w.endsWith('no media')).slice(0, 20)) console.log('  warn ', w);
process.exit(errors.length ? 1 : 0);
