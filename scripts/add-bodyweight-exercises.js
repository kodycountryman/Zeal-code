#!/usr/bin/env node
/**
 * One-time DB patch (idempotent): adds bodyweight exercises so "No Equipment" workouts have real
 * pull, biceps, hamstring and squat options, and makes existing bodyweight movements eligible for
 * Strength / Bodybuilding. Run: node scripts/add-bodyweight-exercises.js
 */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '../mocks/exerciseSchema.json');
const raw = fs.readFileSync(file, 'utf8');
const db = JSON.parse(raw);
const byId = Object.fromEntries(db.exercises.map((e) => [e.id, e]));
const base = byId.push_up;

const ZERO_LOAD = JSON.parse(JSON.stringify(base.default_load_table));

// [id, name, pattern, tier, primary, secondary, compound, unilateral, position, joints, contra, family, strengthPop, bbPop, repFloor, repCeil, metric, tempo, subs, aliases]
const NEW = [
  ['wide_push_up', 'Wide Push-Up', 'push', 'beginner', ['chest'], ['front_delt', 'triceps'], true, false, 'prone', ['shoulder', 'elbow', 'wrist'], ['wrist_injury', 'shoulder_injury'], 'push_up_family', 38, 40, 6, 30, 'reps', 3, ['push_up', 'incline_push_up'], ['Wide Grip Push-Up']],
  ['decline_push_up', 'Decline Push-Up', 'push', 'intermediate', ['chest', 'front_delt'], ['triceps'], true, false, 'prone', ['shoulder', 'elbow', 'wrist'], ['wrist_injury', 'shoulder_injury'], 'push_up_family', 42, 45, 5, 25, 'reps', 3, ['push_up', 'pike_push_up'], ['Feet-Elevated Push-Up']],
  ['archer_push_up', 'Archer Push-Up', 'push', 'advanced', ['chest'], ['triceps', 'front_delt'], true, true, 'prone', ['shoulder', 'elbow', 'wrist'], ['wrist_injury', 'shoulder_injury'], 'push_up_family', 40, 40, 4, 16, 'reps', 4, ['push_up', 'diamond_push_up'], []],
  ['hindu_push_up', 'Hindu Push-Up', 'push', 'intermediate', ['chest', 'front_delt'], ['triceps', 'core'], true, false, 'prone', ['shoulder', 'elbow', 'wrist', 'spine'], ['wrist_injury', 'shoulder_injury', 'lower_back_injury'], 'hindu_push_up_family', 32, 36, 5, 20, 'reps', 4, ['push_up', 'pike_push_up'], ['Dive Bomber Push-Up']],
  ['bodyweight_tricep_extension', 'Bodyweight Tricep Extension', 'isolation', 'intermediate', ['triceps'], ['front_delt', 'core'], false, false, 'prone', ['elbow', 'shoulder', 'wrist'], ['elbow_injury', 'wrist_injury'], 'triceps_bw_family', 30, 42, 6, 20, 'reps', 3, ['diamond_push_up'], ['Skull Crusher Push-Up']],
  ['doorway_row', 'Doorway Row', 'pull', 'beginner', ['lats', 'upper_back'], ['biceps', 'rear_delt', 'rhomboids'], true, false, 'standing', ['shoulder', 'elbow'], ['shoulder_injury'], 'row_bw_family', 45, 50, 8, 20, 'reps', 3, ['dumbbell_row', 'seated_cable_row'], ['Door Frame Row', 'Towel Row']],
  ['prone_y_raise', 'Prone Y Raise', 'isolation', 'beginner', ['rear_delt', 'upper_back'], ['traps', 'lower_back'], false, false, 'prone', ['shoulder'], ['shoulder_impingement'], 'y_raise_family', 28, 38, 8, 20, 'reps', 3, ['face_pull'], ['Floor Y Raise']],
  ['prone_t_raise', 'Prone T Raise', 'isolation', 'beginner', ['rear_delt', 'rhomboids'], ['upper_back', 'traps'], false, false, 'prone', ['shoulder'], ['shoulder_impingement'], 't_raise_family', 28, 38, 8, 20, 'reps', 3, ['rear_delt_fly', 'face_pull'], ['Floor T Raise']],
  ['reverse_snow_angel', 'Reverse Snow Angel', 'pull', 'beginner', ['upper_back', 'rear_delt'], ['lats', 'lower_back'], false, false, 'prone', ['shoulder'], [], 'snow_angel_family', 30, 38, 8, 20, 'reps', 3, ['prone_y_raise', 'face_pull'], ['Prone Snow Angel']],
  ['prone_lat_pulldown', 'Prone Lat Pulldown', 'pull', 'beginner', ['lats'], ['rear_delt', 'upper_back'], false, false, 'prone', ['shoulder'], [], 'lat_bw_family', 32, 40, 8, 20, 'reps', 3, ['cable_lat_pulldown', 'doorway_row'], ['Floor Lat Pulldown']],
  ['isometric_towel_curl', 'Isometric Towel Curl', 'isolation', 'beginner', ['biceps'], ['forearms'], false, false, 'standing', ['elbow'], ['elbow_injury'], 'curl_iso_family', 28, 40, 1, 3, 'time_seconds', 30, ['dumbbell_curl'], ['Towel Curl']],
  ['single_leg_glute_bridge', 'Single-Leg Glute Bridge', 'hinge', 'intermediate', ['glutes'], ['hamstrings', 'core'], false, true, 'supine', ['hip', 'knee'], [], 'glute_bridge_family', 38, 42, 8, 20, 'reps', 3, ['glute_bridge', 'barbell_hip_thrust'], []],
  ['hamstring_walkout', 'Hamstring Walkout', 'hinge', 'intermediate', ['hamstrings'], ['glutes', 'core'], false, false, 'supine', ['hip', 'knee'], [], 'hamstring_bw_family', 32, 40, 5, 15, 'reps', 3, ['nordic_hamstring_curl', 'romanian_deadlift'], ['Bridge Walkout']],
  ['single_leg_rdl_bodyweight', 'Single-Leg RDL (Bodyweight)', 'hinge', 'intermediate', ['hamstrings', 'glutes'], ['core', 'lower_back'], true, true, 'standing', ['hip', 'knee', 'ankle'], ['lower_back_injury'], 'single_leg_rdl_family', 38, 42, 6, 15, 'reps', 3, ['romanian_deadlift'], ['Single-Leg Hip Hinge']],
  ['bodyweight_split_squat', 'Bodyweight Split Squat', 'lunge', 'beginner', ['quads', 'glutes'], ['adductors', 'hamstrings'], true, true, 'standing', ['hip', 'knee', 'ankle'], ['knee_injury'], 'split_squat_bw_family', 40, 44, 8, 20, 'reps', 3, ['reverse_lunge', 'walking_lunge'], ['Static Lunge']],
  ['chair_step_up', 'Chair Step-Up', 'lunge', 'beginner', ['quads', 'glutes'], ['hamstrings', 'calves'], true, true, 'standing', ['hip', 'knee', 'ankle'], ['knee_injury'], 'step_up_family', 36, 42, 8, 20, 'reps', 3, ['reverse_lunge', 'walking_lunge'], ['Step-Up']],
  ['single_leg_calf_raise', 'Single-Leg Calf Raise', 'isolation', 'intermediate', ['calves'], [], false, true, 'standing', ['ankle'], ['ankle_injury'], 'single_calf_family', 30, 40, 8, 25, 'reps', 3, ['standing_calf_raise'], []],
];

const STYLES = ['strength', 'bodybuilding', 'low_impact', 'hybrid'];
let added = 0;
for (const r of NEW) {
  const [id, name, pattern, tier, primary, secondary, compound, uni, position, joints, contra, family, sPop, bPop, floor, ceil, metric, tempo, subs, aliases] = r;
  if (byId[id]) continue;
  const e = JSON.parse(JSON.stringify(base));
  Object.assign(e, {
    id, name, aliases, movement_pattern: pattern, difficulty_tier: tier,
    eligible_styles: STYLES, primary_muscles: primary, secondary_muscles: secondary,
    joints_loaded: joints, equipment_required: ['bodyweight'], equipment_optional: [],
    is_unilateral: uni, is_compound: compound, default_tempo_seconds_per_rep: tempo, setup_time_seconds: 5,
    contraindication_tags: contra, rom_requirement: 'full', spinal_load: 'none', position,
    weight_increment: 0, rep_range_floor: floor, rep_range_ceiling: ceil, default_load_table: ZERO_LOAD,
    is_warmup_eligible: false, is_cooldown_eligible: false, warmup_for_muscles: [], cooldown_for_muscles: [],
    substitutes: subs, variation_family: family,
    style_popularity: { strength: sPop, bodybuilding: bPop, low_impact: 35, hybrid: 30 },
    tracking_metric: { primary: metric, alternates: [] }, execution_logic: uni ? 'unilateral' : 'bilateral',
    default_rest_sec: 60, standard_rx_weight: null, media_url: '',
  });
  db.exercises.push(e);
  byId[id] = e;
  added++;
}

// Existing bodyweight movements that were missing from the lifting styles.
const WIDEN = ['bodyweight_squat', 'wall_sit', 'superman_hold', 'russian_twist', 'bicycle_crunch', 'curtsy_lunge', 'seated_calf_raise'];
let widened = 0;
for (const id of WIDEN) {
  const e = byId[id];
  if (!e) continue;
  for (const s of ['strength', 'bodybuilding']) {
    if (!e.eligible_styles.includes(s)) { e.eligible_styles.push(s); widened++; }
    e.style_popularity = e.style_popularity || {};
    if (!e.style_popularity[s]) e.style_popularity[s] = 30;
  }
}

const indent = (raw.match(/^\{\n( +)"/) || [])[1] || ' ';
fs.writeFileSync(file, JSON.stringify(db, null, indent.length) + (raw.endsWith('\n') ? '\n' : ''));
console.log(`added ${added} exercises, widened eligibility ${widened}x; total ${db.exercises.length}`);
