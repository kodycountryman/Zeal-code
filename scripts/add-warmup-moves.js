#!/usr/bin/env node
/**
 * One-time DB patch (idempotent): warm-up and cool-down moves for muscles that had none or only one
 * (lats, triceps, side delts, biceps, forearms, adductors). Run: node scripts/add-warmup-moves.js
 */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '../mocks/exerciseSchema.json');
const raw = fs.readFileSync(file, 'utf8');
const db = JSON.parse(raw);
const byId = Object.fromEntries(db.exercises.map((e) => [e.id, e]));
const base = byId.arm_circles;

// [id, name, pattern, muscles, joints, contraindications, unilateral, metric, kind, substitute]
const NEW = [
  ['standing_lat_reach', 'Standing Lat Reach', 'mobility', ['lats', 'obliques'], ['shoulder', 'spine'], ['shoulder_injury'], true, 'reps', 'warmup', 'childs_pose'],
  ['elbow_circles', 'Elbow Circles', 'mobility', ['triceps', 'biceps', 'forearms'], ['elbow'], ['elbow_injury'], false, 'reps', 'warmup', 'arm_circles'],
  ['wall_slide', 'Wall Slide', 'mobility', ['side_delt', 'front_delt', 'upper_back'], ['shoulder'], ['shoulder_injury', 'shoulder_impingement', 'overhead_restricted'], false, 'reps', 'warmup', 'arm_circles'],
  ['slow_lateral_arm_raise', 'Slow Lateral Arm Raise', 'isolation', ['side_delt', 'front_delt'], ['shoulder'], ['shoulder_injury'], false, 'reps', 'warmup', 'arm_circles'],
  ['wrist_flexor_stretch', 'Wrist Flexor Stretch', 'mobility', ['forearms'], ['wrist'], ['wrist_injury', 'carpal_tunnel'], true, 'time_seconds', 'cooldown', 'wrist_circles'],
  ['butterfly_stretch', 'Butterfly Stretch', 'mobility', ['adductors'], ['hip'], ['hip_injury', 'hip_replacement'], false, 'time_seconds', 'cooldown', 'hip_90_90_stretch'],
];

let added = 0;
for (const [id, name, pattern, muscles, joints, contra, uni, metric, kind, sub] of NEW) {
  if (byId[id]) continue;
  const substitute = byId[sub] ? sub : base.id;
  const e = JSON.parse(JSON.stringify(base));
  Object.assign(e, {
    id, name, aliases: [], movement_pattern: pattern, difficulty_tier: 'beginner', eligible_styles: ['mobility'],
    primary_muscles: muscles.slice(0, 1), secondary_muscles: muscles.slice(1), joints_loaded: joints,
    equipment_required: ['bodyweight'], equipment_optional: [], is_unilateral: uni, is_compound: false,
    default_tempo_seconds_per_rep: metric === 'time_seconds' ? 30 : 3,
    contraindication_tags: contra, spinal_load: 'none', position: id === 'butterfly_stretch' ? 'seated' : 'standing',
    rep_range_floor: metric === 'time_seconds' ? 1 : 8, rep_range_ceiling: metric === 'time_seconds' ? 3 : 15,
    is_warmup_eligible: kind === 'warmup', is_cooldown_eligible: kind === 'cooldown',
    warmup_for_muscles: kind === 'warmup' ? muscles : [], cooldown_for_muscles: kind === 'cooldown' ? muscles : [],
    substitutes: [substitute], variation_family: `${id}_family`,
    tracking_metric: { primary: metric, alternates: [] }, execution_logic: uni ? 'per_side' : 'bilateral', media_url: '',
  });
  db.exercises.push(e);
  byId[id] = e;
  added++;
}

// Existing moves that also warm or stretch muscles they weren't tagged for.
const WARM = {
  arm_circles: ['side_delt'], shoulder_pass_through: ['chest', 'side_delt'], downward_dog: ['lats'],
  prone_lat_pulldown: ['lats', 'upper_back', 'rear_delt'], doorway_row: ['lats', 'upper_back', 'biceps'],
  reverse_snow_angel: ['upper_back', 'rear_delt', 'lats'], prone_y_raise: ['rear_delt', 'upper_back', 'traps'],
};
const COOL = { cross_body_shoulder_stretch: ['side_delt'], pigeon_stretch: ['abductors'], seated_figure_four: ['abductors'] };
let tagged = 0;
for (const [map, flag, key] of [[WARM, 'is_warmup_eligible', 'warmup_for_muscles'], [COOL, 'is_cooldown_eligible', 'cooldown_for_muscles']]) {
  for (const [id, muscles] of Object.entries(map)) {
    const e = byId[id];
    if (!e) { console.warn('not found:', id); continue; }
    const next = [...new Set([...(e[key] || []), ...muscles])];
    if (!e[flag] || next.length !== (e[key] || []).length) tagged++;
    e[flag] = true;
    e[key] = next;
  }
}

const indent = raw.match(/\n( +)"/)?.[1].length ?? 2;
fs.writeFileSync(file, JSON.stringify(db, null, indent) + (raw.endsWith('\n') ? '\n' : ''));
console.log(`added ${added}, tagged ${tagged}, total ${db.exercises.length}`);
