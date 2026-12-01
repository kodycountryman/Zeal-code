#!/usr/bin/env node
/**
 * Roadmap Phase 1 data fixes (idempotent). Run: node scripts/fix-exercise-data.js
 *  - Sled Push / Sled Pull tracked in distance (meters)
 *  - Wall Sit / Superman Hold tracked in seconds
 *  - substitutes that pointed at exercises that don't exist
 *  - exercises that had no substitutes
 */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '../mocks/exerciseSchema.json');
const raw = fs.readFileSync(file, 'utf8');
const db = JSON.parse(raw);
const byId = Object.fromEntries(db.exercises.map((e) => [e.id, e]));
let changes = 0;
const set = (e, k, v) => { if (JSON.stringify(e[k]) !== JSON.stringify(v)) { e[k] = v; changes++; } };

// Sleds: distance, short (Hyrox stations are 50 m).
for (const id of ['sled_push', 'sled_pull']) {
  const e = byId[id];
  set(e, 'tracking_metric', { primary: 'distance_meters', alternates: [] });
  set(e, 'rep_range_floor', 20);
  set(e, 'rep_range_ceiling', 60);
  set(e, 'default_tempo_seconds_per_rep', 30);
}

// Holds are timed.
for (const [id, tempo] of [['wall_sit', 30], ['superman_hold', 20]]) {
  const e = byId[id];
  set(e, 'tracking_metric', { primary: 'time_seconds', alternates: [] });
  set(e, 'rep_range_floor', 1);
  set(e, 'rep_range_ceiling', 3);
  set(e, 'default_tempo_seconds_per_rep', tempo);
}

// Broken substitutes -> real exercises.
const REMAP = {
  copenhagen_plank: { hip_adduction_machine: 'lateral_lunge', side_plank: 'plank' },
  dumbbell_tricep_kickback: { band_tricep_pushdown: 'cable_tricep_pushdown' },
  overhead_dumbbell_tricep_extension: { band_overhead_tricep_extension: 'overhead_tricep_extension' },
  dumbbell_rear_delt_fly: { band_face_pull: 'rear_delt_fly' },
  band_bent_over_row: { band_seated_row: 'cable_seated_row' },
  cable_glute_kickback: { band_glute_kickback: 'cable_kickback' },
  dumbbell_romanian_deadlift: { band_good_morning: 'dumbbell_rdl' },
  seated_cable_row: { doorway_row: 'cable_seated_row' },
  barbell_hip_thrust: { single_leg_glute_bridge: 'hip_thrust' },
};
for (const [bad, owners] of Object.entries(REMAP)) {
  for (const [ownerId, good] of Object.entries(owners)) {
    const e = byId[ownerId];
    if (!e || !byId[good]) { console.warn('skip', ownerId, bad, good); continue; }
    const next = [...new Set(e.substitutes.map((s) => (s === bad ? good : s)).filter((s) => s !== ownerId))];
    set(e, 'substitutes', next);
  }
}

// Exercises with no substitutes.
const FILL = {
  neck_stretch: ['cross_body_shoulder_stretch', 'cat_cow'],
  wrist_circles: ['arm_circles', 'cross_body_shoulder_stretch'],
  tricep_stretch: ['cross_body_shoulder_stretch', 'bicep_stretch'],
};
for (const [id, subs] of Object.entries(FILL)) {
  const e = byId[id];
  if (e && (!e.substitutes || e.substitutes.length === 0)) set(e, 'substitutes', subs.filter((s) => byId[s]));
}

// Muscle names that aren't in the muscle enum (the engine silently ignored them).
const MUSCLE_FIX = { rotator_cuff: 'rear_delt', hip_abductors: 'abductors' };
for (const e of db.exercises) {
  for (const key of ['primary_muscles', 'secondary_muscles']) {
    const next = [...new Set((e[key] || []).map((m) => MUSCLE_FIX[m] || m))];
    set(e, key, next);
  }
}

// Dumbbell chest presses started about 20% lighter than the barbell bench implies; scale their load tables up once.
for (const id of ['dumbbell_bench_press', 'incline_dumbbell_bench']) {
  const e = byId[id];
  if (!e || e.load_table_scale) continue;
  for (const entry of Object.values(e.default_load_table)) {
    entry.multiplier = Math.round(entry.multiplier * 1.2 * 1000) / 1000;
    entry.absolute_fallback_lbs = Math.round(entry.absolute_fallback_lbs * 1.2);
  }
  e.load_table_scale = 1.2; // marker so this runs once
  changes++;
}

const indent = (raw.match(/^\{\n( +)"/) || [])[1] || ' ';
fs.writeFileSync(file, JSON.stringify(db, null, indent.length) + (raw.endsWith('\n') ? '\n' : ''));
console.log(`applied ${changes} change(s)`);
