// One reading of the equipment list for every path that suggests a movement or a weight.
// Pure (no React Native imports) so scripts/audit/equipment-check.js can run it.
import { ALL_EQUIPMENT_IDS, COMMERCIAL_EQUIPMENT_PRESET, EQUIPMENT_SETUP_OPTIONS, LEGACY_COMMERCIAL_PRESETS, type EquipmentSetupKey } from '../mocks/equipmentData';

/** Counts keyed by the app's picker ids. */
export type EquipmentSelection = Record<string, number>;

// What each picker item unlocks in the exercise database. Ids not listed here and not
// covered by the weight patterns below unlock the database id of the same name.
const UNLOCKS: Record<string, string[]> = {
  olympic_bar_45: ['barbell'], kilo_bar: ['barbell'], hex_bar: ['trap_bar'],
  safety_squat_bar: ['barbell'], swiss_grip_bar: ['barbell'], cambered_bar: ['barbell'],
  womens_bar_35: ['barbell'], ez_bar: ['ez_curl_bar'],
  cable_crossover: ['cable_machine'], functional_trainer: ['cable_machine'], dual_pulley: ['cable_machine'],
  lat_pulldown: ['lat_pulldown_machine'], seated_row: ['seated_row_machine'], row_machine: ['seated_row_machine'],
  leg_press: ['leg_press_machine'], hack_squat: ['hack_squat_machine'],
  leg_extension: ['leg_extension_machine'], lying_leg_curl: ['leg_curl_machine'], seated_leg_curl: ['leg_curl_machine'],
  standing_leg_curl: ['standing_leg_curl_machine'], pec_deck: ['pec_deck_machine'],
  hip_abduction: ['hip_abduction_machine'], hip_adduction: ['hip_adduction_machine'],
  standing_calf_raise: ['standing_calf_machine'], seated_calf_raise: ['seated_calf_machine'],
  assisted_dip_pullup: ['assisted_pullup_machine'], t_bar_row: ['t_bar_row_machine'],
  glute_ham: ['roman_chair'], back_extension: ['roman_chair'],
  half_rack: ['squat_rack'], pullup_bar: ['pull_up_bar'], monkey_bars: ['pull_up_bar'],
  dip_bar: ['dip_station'], parallel_bars: ['dip_station', 'parallettes'],
  trx: ['trx_suspension'], gym_rings: ['gym_rings', 'trx_suspension'],
  preacher_curl_bench: ['preacher_bench'], ankle_straps: ['ankle_strap'],
  sled_push: ['sled'], sled_pull: ['sled'], prowler: ['sled'],
  farmer_carry_handles: ['farmer_handles'], tire_flip: ['tire'],
  mobility_bands: ['resistance_bands'], yoga_mat: ['pilates_mat'],
};

const WEIGHT_PATTERNS: [RegExp, string][] = [
  [/^db_/, 'dumbbell'],
  [/^kb_/, 'kettlebell'],
  [/^(plate|bumper|change_plate|fractional)_/, 'weight_plates'],
  [/^med_ball_|^wall_ball_/, 'medicine_ball'],
  [/^slam_ball_/, 'slam_ball'],
];

function unlockedBy(id: string): string[] {
  return UNLOCKS[id] ?? [WEIGHT_PATTERNS.find(([pattern]) => pattern.test(id))?.[1] ?? id];
}

/**
 * The picker selection as database equipment ids.
 * Never configured (empty) means a commercial gym; everything at zero means No Equipment.
 */
export function normalizeEquipment(selection: EquipmentSelection): Record<string, number> {
  const source = Object.keys(selection).length === 0 ? COMMERCIAL_EQUIPMENT_PRESET : upgradeEquipment(selection);
  const normalized: Record<string, number> = { bodyweight: 1 };
  for (const [id, qty] of Object.entries(source)) {
    if (!(qty > 0)) continue;
    for (const dbId of unlockedBy(id)) normalized[dbId] = Math.max(normalized[dbId] ?? 0, qty);
  }
  return normalized;
}

type Equipped = { equipment_required?: readonly string[] };

export function missingEquipment(exercise: Equipped, normalized: Record<string, number>): string[] {
  return (exercise.equipment_required ?? []).filter(id => id !== 'bodyweight' && !(normalized[id] > 0));
}

export const canDoWith = (exercise: Equipped, normalized: Record<string, number>): boolean =>
  missingEquipment(exercise, normalized).length === 0;

const LABELS: Record<string, string> = {
  ez_curl_bar: 'EZ curl bar', pull_up_bar: 'pull-up bar', trx_suspension: 'TRX', roman_chair: 'Roman chair',
  ski_erg: 'SkiErg', gym_rings: 'rings', rowing_machine: 'rower', pilates_mat: 'mat',
};

export const equipmentLabel = (dbId: string): string => LABELS[dbId] ?? dbId.replace(/_/g, ' ');

/** "Needs barbell, squat rack", or null when the gear is there. */
export function equipmentCaution(exercise: Equipped, normalized: Record<string, number>): string | null {
  const missing = missingEquipment(exercise, normalized);
  return missing.length ? `Needs ${missing.map(equipmentLabel).join(', ')}` : null;
}

const KETTLEBELL_LBS: Record<string, number> = {
  kb_8kg: 18, kb_12kg: 26, kb_16kg: 35, kb_20kg: 44, kb_24kg: 53, kb_28kg: 62, kb_32kg: 70, kb_40kg: 88,
};
// A full rack or an adjustable set: no practical ceiling.
const UNCAPPED = { dumbbell: ['db_fixed_set', 'db_powerblock', 'db_nuobell'], kettlebell: ['kb_adjustable'] };

/** Heaviest single dumbbell or kettlebell owned, in lb. Null when there's no limit to apply. */
export function heaviestWeight(kind: 'dumbbell' | 'kettlebell', selection: EquipmentSelection): number | null {
  const owned = ownedIds(upgradeEquipment(selection));
  if (owned.some(id => UNCAPPED[kind].includes(id))) return null;
  const weights = owned.flatMap(id => {
    if (kind === 'kettlebell') return KETTLEBELL_LBS[id] ? [KETTLEBELL_LBS[id]] : [];
    const match = id.match(/^db_(\d+)$/);
    return match ? [Number(match[1])] : [];
  });
  return weights.length ? Math.max(...weights) : null;
}

/** The weight limit for this exercise, if its load comes from dumbbells or kettlebells. */
export function weightCapFor(exercise: Equipped, selection: EquipmentSelection): number | null {
  const required = exercise.equipment_required ?? [];
  if (required.includes('dumbbell')) return heaviestWeight('dumbbell', selection);
  if (required.includes('kettlebell')) return heaviestWeight('kettlebell', selection);
  return null;
}

export const MAX_CAPPED_REPS = 20;

/** Holds a load at what's owned and adds reps so the set stays about as hard (Epley). */
export function capLoad(load: number, reps: number, cap: number | null): { load: number; reps: number } {
  if (cap === null || load <= cap) return { load, reps };
  const matched = Math.round((load / cap) * (30 + reps) - 30);
  return { load: cap, reps: Math.max(reps, Math.min(matched, MAX_CAPPED_REPS)) };
}

function ownedIds(selection: EquipmentSelection): string[] {
  return Object.keys(selection).filter(id => selection[id] > 0);
}

/** A Commercial Gym setup nobody has edited picks up the equipment added since. */
export function upgradeEquipment(selection: EquipmentSelection): EquipmentSelection {
  const key = ownedIds(selection).sort().join();
  return LEGACY_COMMERCIAL_PRESETS.some(old => ownedIds(old).sort().join() === key) ? { ...COMMERCIAL_EQUIPMENT_PRESET } : selection;
}

/**
 * A saved gym's equipment, ready to use as the selection. A gym with nothing in it means
 * nothing owned, so it gets explicit zeros and isn't read as "never set up".
 */
export function gymSelection(equipment: EquipmentSelection): EquipmentSelection {
  if (Object.keys(equipment).length > 0) return { ...equipment };
  return Object.fromEntries(ALL_EQUIPMENT_IDS.map(id => [id, 0]));
}

/** What sign-up saves. No Equipment, or Custom with nothing ticked, means bodyweight only. */
export function signUpEquipment(key: EquipmentSetupKey | null, custom: EquipmentSelection): EquipmentSelection {
  return gymSelection(EQUIPMENT_SETUP_OPTIONS.find(o => o.key === key)?.equipment ?? custom);
}

/**
 * A plan keeps the equipment it was built with, and that list can be older than your gym.
 * Where the plan already allows dumbbells (or kettlebells), the weights you own now still count,
 * so a stale plan list never holds a load below what you have. Nothing new is unlocked.
 */
export function withOwnedWeights(plan: EquipmentSelection, own: EquipmentSelection): EquipmentSelection {
  const out = { ...plan };
  for (const prefix of ['db_', 'kb_']) {
    const planHas = Object.keys(plan).some(id => id.startsWith(prefix) && plan[id] > 0);
    if (!planHas) continue;
    for (const id of Object.keys(upgradeEquipment(own))) {
      if (id.startsWith(prefix) && own[id] > 0 && !(out[id] > 0)) out[id] = own[id];
    }
  }
  return out;
}
