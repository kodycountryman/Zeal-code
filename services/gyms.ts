// Gyms and the equipment list behind the Equipment drawer, the gym menu and sign-up.
// Pure (no React Native imports) so scripts/audit/equipment-check.js can run it.
import { getZealExerciseDatabase } from '../mocks/exerciseDatabase';
import {
  ALL_EQUIPMENT_IDS, COMMERCIAL_EQUIPMENT_PRESET, CROSSFIT_EQUIPMENT_PRESET, EQUIPMENT_CATEGORIES,
} from '../mocks/equipmentData';
import { canDoWith, gymSelection, heaviestWeight, normalizeEquipment, type EquipmentSelection } from './equipment';

export interface Gym { id: string; name: string; equipment: EquipmentSelection }

/** One row of the list: it stands for several picker items. */
export interface EquipmentTile {
  id: string;
  name: string;
  /** Every picker item behind the row. Unticking clears them all. */
  items: string[];
  /** What ticking the row adds. */
  add: string[];
  /** One thing under two names: no detail line and nothing to open. */
  single?: boolean;
}

const category = (id: string): string[] => EQUIPMENT_CATEGORIES.find(c => c.id === id)!.items.map(i => i.id);
const tile = (id: string, name: string, items: string[], add: string[] = items): EquipmentTile => ({ id, name, items, add });

const PLATES = ['plate_45', 'plate_35', 'plate_25', 'plate_10', 'plate_5', 'plate_2_5'];
const BARS = ['olympic_bar_45', 'kilo_bar', 'safety_squat_bar', 'swiss_grip_bar', 'cambered_bar', 'womens_bar_35'];
const CABLE_ENDS = ['cable_attachment_bar', 'cable_attachment_rope', 'cable_attachment_v', 'ankle_straps'];

export const TILE_GROUPS: { name: string; tiles: EquipmentTile[] }[] = [
  { name: 'Free weights', tiles: [
    tile('dumbbells', 'Dumbbells', category('dumbbells'), ['db_fixed_set']),
    tile('barbell', 'Barbell and plates', [...BARS, ...category('plates'), 'landmine'], ['olympic_bar_45', ...PLATES]),
    tile('kettlebells', 'Kettlebells', category('kettlebells'), category('kettlebells').filter(id => id !== 'kb_adjustable')),
    tile('ezbar', 'EZ bar', ['ez_bar']),
    { ...tile('trapbar', 'Trap bar', ['trap_bar', 'hex_bar'], ['trap_bar']), single: true },
  ] },
  { name: 'Racks and benches', tiles: [
    tile('bench', 'Bench', ['flat_bench', 'adjustable_bench', 'decline_bench', 'sit_up_bench'], ['flat_bench', 'adjustable_bench']),
    tile('rack', 'Squat rack', ['squat_rack', 'power_rack', 'half_rack'], ['squat_rack']),
    tile('pullup', 'Pull-up bar', ['pullup_bar', 'monkey_bars'], ['pullup_bar']),
    tile('dips', 'Dip station', ['dip_bar', 'parallel_bars', 'dip_belt'], ['dip_bar']),
  ] },
  { name: 'Machines', tiles: [
    tile('cables', 'Cables', ['cable_crossover', 'functional_trainer', 'dual_pulley', ...CABLE_ENDS], ['cable_crossover', 'functional_trainer', ...CABLE_ENDS]),
    tile('pulldown', 'Pulldown and row', ['lat_pulldown', 'seated_row', 't_bar_row', 'row_machine', 'multi_grip_bar'], ['lat_pulldown', 'seated_row']),
    tile('legpress', 'Leg press and squat', ['leg_press', 'hack_squat', 'pendulum_squat', 'belt_squat'], ['leg_press', 'hack_squat']),
    tile('legmachines', 'Leg machines', ['leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'standing_leg_curl', 'hip_abduction', 'hip_adduction', 'standing_calf_raise', 'seated_calf_raise', 'glute_kickback_machine', 'hip_thrust_machine']),
    tile('press', 'Chest and shoulder machines', ['chest_press_machine', 'incline_press_machine', 'shoulder_press_machine', 'pec_deck', 'rear_delt_machine', 'lateral_raise_machine']),
    tile('arms', 'Arm and ab machines', ['preacher_curl_bench', 'biceps_curl_machine', 'triceps_extension_machine', 'ab_crunch_machine']),
    tile('smith', 'Smith machine', ['smith_machine']),
    tile('back', 'Back and assisted machines', ['assisted_dip_pullup', 'back_extension', 'glute_ham', 'reverse_hyper'], ['assisted_dip_pullup', 'back_extension']),
  ] },
  { name: 'Cardio and conditioning', tiles: [
    tile('treadmill', 'Treadmill', ['treadmill']),
    tile('bike', 'Bike', ['stationary_bike', 'assault_bike']),
    tile('rower', 'Rower and SkiErg', ['rowing_machine', 'ski_erg']),
    tile('stairs', 'Stair climber and elliptical', ['stairmaster', 'elliptical']),
    tile('sled', 'Sled and carries', ['sled_push', 'sled_pull', 'prowler', 'farmer_carry_handles', 'sandbag', 'tire_flip'], ['sled_push', 'sled_pull', 'farmer_carry_handles']),
    tile('box', 'Plyo box and ladder', ['plyo_box', 'agility_ladder'], ['plyo_box']),
    tile('balls', 'Medicine and slam balls', category('med_slam_balls'), ['med_ball_14', 'slam_ball_20', 'wall_ball_14']),
    tile('ropes', 'Battle and jump ropes', ['battle_ropes', 'jump_rope']),
  ] },
  { name: 'Extras', tiles: [
    tile('bands', 'Bands', ['resistance_bands', 'mobility_bands', 'mini_bands'], ['resistance_bands', 'mini_bands']),
    tile('rings', 'Rings and TRX', ['trx', 'gym_rings']),
    tile('mat', 'Mat and floor', ['yoga_mat', 'foam_roller', 'ab_wheel', 'bosu_ball', 'parallettes'], ['yoga_mat', 'foam_roller', 'ab_wheel']),
  ] },
];

export const TILES: EquipmentTile[] = TILE_GROUPS.flatMap(g => g.tiles);

const NAMES: Record<string, string> = Object.fromEntries(EQUIPMENT_CATEGORIES.flatMap(c => c.items.map(i => [i.id, i.name])));
export const itemName = (id: string): string => NAMES[id] ?? id;

/** Recovery tools and worn gear: kept, but they change no workout, so they get no row of their own. */
export const OTHER_ITEMS: string[] = ALL_EQUIPMENT_IDS.filter(id => !TILES.some(t => t.items.includes(id)));

const owns = (selection: EquipmentSelection, id: string) => (selection[id] ?? 0) > 0;
export const ownedCount = (selection: EquipmentSelection, ids: readonly string[] = ALL_EQUIPMENT_IDS): number =>
  ids.filter(id => owns(selection, id)).length;

/** A selection the list can edit: never set up reads as a commercial gym. */
export const editableSelection = (selection: EquipmentSelection): EquipmentSelection =>
  Object.keys(selection).length === 0 ? { ...COMMERCIAL_EQUIPMENT_PRESET } : { ...selection };

export function setItems(selection: EquipmentSelection, ids: readonly string[], on: boolean): EquipmentSelection {
  const next = { ...selection };
  for (const id of ids) next[id] = on ? (next[id] > 0 ? next[id] : COMMERCIAL_EQUIPMENT_PRESET[id] ?? 1) : 0;
  return next;
}

export const tileOn = (selection: EquipmentSelection, t: EquipmentTile): boolean => t.items.some(id => owns(selection, id));
export const toggleTile = (selection: EquipmentSelection, t: EquipmentTile): EquipmentSelection =>
  tileOn(selection, t) ? setItems(selection, t.items, false) : setItems(selection, t.add, true);

/** The small line under a ticked row. Empty when there is nothing to add. */
export function tileDetail(selection: EquipmentSelection, t: EquipmentTile): string {
  if (!tileOn(selection, t) || t.items.length === 1 || t.single) return '';
  if (t.id === 'dumbbells') {
    const kind = dumbbellKind(selection);
    if (kind === 'rack') return 'Full rack';
    if (kind === 'adjustable') return 'Adjustable';
    const max = heaviestWeight('dumbbell', selection);
    return max ? `Up to ${max} lb` : itemName(t.items.find(id => owns(selection, id))!);
  }
  if (t.id === 'kettlebells') {
    if (t.add.every(id => owns(selection, id))) return 'Full set';
    if (owns(selection, 'kb_adjustable')) return 'Adjustable';
    const max = heaviestWeight('kettlebell', selection);
    return max ? `Up to ${max} lb` : '';
  }
  const have = t.items.filter(id => owns(selection, id));
  // The one thing the row stands for says nothing: "Squat Rack" under "Squat rack".
  if (have.length === 1 && t.add.length === 1 && have[0] === t.add[0]) return '';
  if (have.length <= 2) return have.map(itemName).join(', ');
  return have.length === t.items.length ? `All ${have.length}` : `${have.length} of ${t.items.length}`;
}

export type DumbbellKind = 'rack' | 'adjustable' | 'pairs';
export const DUMBBELL_WEIGHTS: number[] = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);

export function dumbbellKind(selection: EquipmentSelection): DumbbellKind | null {
  if (owns(selection, 'db_fixed_set')) return 'rack';
  if (owns(selection, 'db_powerblock') || owns(selection, 'db_nuobell')) return 'adjustable';
  return category('dumbbells').some(id => owns(selection, id)) ? 'pairs' : null;
}

/** Sets the dumbbells to one kind. `max` is the heaviest pair, used by 'pairs' only. */
export function withDumbbells(selection: EquipmentSelection, kind: DumbbellKind, max = 50): EquipmentSelection {
  const cleared = setItems(selection, category('dumbbells'), false);
  if (kind === 'rack') return setItems(cleared, ['db_fixed_set'], true);
  if (kind === 'adjustable') return setItems(cleared, ['db_powerblock'], true);
  return setItems(cleared, DUMBBELL_WEIGHTS.filter(w => w <= max).map(w => `db_${w}`), true);
}

/** How many of the exercises this equipment allows. */
export function exerciseCount(selection: EquipmentSelection): { can: number; total: number } {
  const all = getZealExerciseDatabase();
  const gear = normalizeEquipment(selection);
  return { can: all.filter(e => canDoWith(e, gear)).length, total: all.length };
}

// ── Saved gyms ──

const key = (selection: EquipmentSelection): string => Object.keys(selection).filter(id => selection[id] > 0).sort().join();
const COMMERCIAL_KEYS = [key(COMMERCIAL_EQUIPMENT_PRESET), [...ALL_EQUIPMENT_IDS].sort().join()];

/** The two gyms every profile used to start with, when nobody ever changed them. */
export const isStarterGym = (gym: Gym): boolean =>
  (gym.id === 'default_home' && Object.keys(gym.equipment).length === 0)
  || (gym.id === 'default_crossfit' && gym.name === 'CrossFit Gym' && key(gym.equipment) === key(CROSSFIT_EQUIPMENT_PRESET));

export const ownGyms = <T extends Gym>(gyms: T[]): T[] => gyms.filter(g => !isStarterGym(g));

/** The choices that are not saved gyms. 'current' is equipment that matches no gym. */
export const COMMERCIAL_CHOICE = 'commercial';
export const NONE_CHOICE = 'no_equipment';
export const CURRENT_CHOICE = 'current';

/** Which choice the selection is. `prefer` breaks a tie between gyms with the same equipment. */
export function currentChoice(selection: EquipmentSelection, gyms: Gym[], prefer?: string | null): string {
  const mine = key(editableSelection(selection));
  const same = gyms.filter(g => key(gymSelection(g.equipment)) === mine);
  if (same.length) return same.find(g => g.id === prefer)?.id ?? same[0].id;
  if (mine === '') return NONE_CHOICE;
  return COMMERCIAL_KEYS.includes(mine) ? COMMERCIAL_CHOICE : CURRENT_CHOICE;
}

/** Everything a gym menu offers: your gyms, then the built-in ones. */
export function gymChoices(selection: EquipmentSelection, gyms: Gym[]): { id: string; name: string }[] {
  const hasCommercial = gyms.some(g => key(gymSelection(g.equipment)) === COMMERCIAL_KEYS[0] || g.name.toLowerCase() === 'commercial gym');
  return [
    ...(currentChoice(selection, gyms) === CURRENT_CHOICE ? [{ id: CURRENT_CHOICE, name: 'My equipment' }] : []),
    ...gyms.map(g => ({ id: g.id, name: g.name })),
    ...(hasCommercial ? [] : [{ id: COMMERCIAL_CHOICE, name: 'Commercial gym' }]),
    { id: NONE_CHOICE, name: 'No equipment' },
  ];
}

/** The equipment a choice stands for. 'current', or a gym since deleted, leaves the selection alone. */
export function choiceEquipment(id: string, gyms: Gym[], selection: EquipmentSelection): EquipmentSelection {
  if (id === COMMERCIAL_CHOICE) return { ...COMMERCIAL_EQUIPMENT_PRESET };
  if (id === NONE_CHOICE) return gymSelection({});
  const gym = gyms.find(g => g.id === id);
  return gym ? gymSelection(gym.equipment) : selection;
}

/** "Garage gym", then "Garage gym 2". */
export function freeGymName(wanted: string, gyms: Gym[]): string {
  const taken = new Set(gyms.map(g => g.name.toLowerCase()));
  if (!taken.has(wanted.toLowerCase())) return wanted;
  let n = 2;
  while (taken.has(`${wanted} ${n}`.toLowerCase())) n++;
  return `${wanted} ${n}`;
}
