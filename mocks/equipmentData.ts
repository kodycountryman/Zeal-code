export interface EquipmentItem {
  id: string;
  name: string;
}

export interface EquipmentCategory {
  id: string;
  name: string;
  items: EquipmentItem[];
}

export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  {
    id: 'barbells',
    name: 'Barbells',
    items: [
      { id: 'olympic_bar_45', name: 'Olympic Barbell (45lb)' },
      { id: 'ez_bar', name: 'EZ Bar' },
      { id: 'kilo_bar', name: 'Kilo Barbell' },
      { id: 'trap_bar', name: 'Trap Bar' },
      { id: 'hex_bar', name: 'Hex Bar' },
      { id: 'safety_squat_bar', name: 'Safety Squat Bar' },
      { id: 'swiss_grip_bar', name: 'Swiss Multi-Grip Bar' },
      { id: 'cambered_bar', name: 'Cambered Bar' },
      { id: 'womens_bar_35', name: "Women's Olympic Bar (35lb)" },
    ],
  },
  {
    id: 'plates',
    name: 'Plates',
    items: [
      { id: 'plate_45', name: '45lb Plate' },
      { id: 'plate_35', name: '35lb Plate' },
      { id: 'plate_25', name: '25lb Plate' },
      { id: 'plate_15', name: '15lb Plate' },
      { id: 'plate_10', name: '10lb Plate' },
      { id: 'plate_5', name: '5lb Plate' },
      { id: 'plate_2_5', name: '2.5lb Plate' },
      { id: 'plate_1_5', name: '1.5lb Plate' },
      { id: 'bumper_45', name: 'Bumper Plate 45lb' },
      { id: 'bumper_35', name: 'Bumper Plate 35lb' },
      { id: 'bumper_25', name: 'Bumper Plate 25lb' },
      { id: 'bumper_10', name: 'Bumper Plate 10lb' },
      { id: 'change_plate_2_5', name: 'Change Plate 2.5lb' },
      { id: 'fractional_1_25', name: 'Fractional Plate 1.25lb' },
    ],
  },
  {
    id: 'dumbbells',
    name: 'Dumbbells',
    items: [
      { id: 'db_fixed_set', name: 'Fixed Dumbbell Set (5–100lb)' },
      { id: 'db_hex_set', name: 'Hex Dumbbell Set' },
      { id: 'db_powerblock', name: 'PowerBlock Adjustable' },
      { id: 'db_nuobell', name: 'NÜOBELL Adjustable' },
      { id: 'db_5', name: '5lb Dumbbells' },
      { id: 'db_10', name: '10lb Dumbbells' },
      { id: 'db_15', name: '15lb Dumbbells' },
      { id: 'db_20', name: '20lb Dumbbells' },
      { id: 'db_25', name: '25lb Dumbbells' },
      { id: 'db_30', name: '30lb Dumbbells' },
      { id: 'db_35', name: '35lb Dumbbells' },
      { id: 'db_40', name: '40lb Dumbbells' },
      { id: 'db_45', name: '45lb Dumbbells' },
      { id: 'db_50', name: '50lb Dumbbells' },
      { id: 'db_55', name: '55lb Dumbbells' },
      { id: 'db_60', name: '60lb Dumbbells' },
      { id: 'db_65', name: '65lb Dumbbells' },
      { id: 'db_70', name: '70lb Dumbbells' },
      { id: 'db_75', name: '75lb Dumbbells' },
      { id: 'db_80', name: '80lb Dumbbells' },
      { id: 'db_85', name: '85lb Dumbbells' },
      { id: 'db_90', name: '90lb Dumbbells' },
      { id: 'db_95', name: '95lb Dumbbells' },
      { id: 'db_100', name: '100lb Dumbbells' },
    ],
  },
  {
    id: 'kettlebells',
    name: 'Kettlebells',
    items: [
      { id: 'kb_8kg', name: 'Kettlebell 8kg (18lb)' },
      { id: 'kb_12kg', name: 'Kettlebell 12kg (26lb)' },
      { id: 'kb_16kg', name: 'Kettlebell 16kg (35lb)' },
      { id: 'kb_20kg', name: 'Kettlebell 20kg (44lb)' },
      { id: 'kb_24kg', name: 'Kettlebell 24kg (53lb)' },
      { id: 'kb_28kg', name: 'Kettlebell 28kg (62lb)' },
      { id: 'kb_32kg', name: 'Kettlebell 32kg (70lb)' },
      { id: 'kb_40kg', name: 'Kettlebell 40kg (88lb)' },
      { id: 'kb_adjustable', name: 'Adjustable Kettlebell' },
    ],
  },
  {
    id: 'machines',
    name: 'Machines',
    items: [
      { id: 'cable_crossover', name: 'Cable Crossover' },
      { id: 'functional_trainer', name: 'Functional Trainer' },
      { id: 'dual_pulley', name: 'Dual Pulley Machine' },
      { id: 'lat_pulldown', name: 'Lat Pulldown Machine' },
      { id: 'seated_row', name: 'Seated Cable Row' },
      { id: 'leg_press', name: 'Leg Press' },
      { id: 'hack_squat', name: 'Hack Squat Machine' },
      { id: 'pendulum_squat', name: 'Pendulum Squat' },
      { id: 'leg_extension', name: 'Leg Extension' },
      { id: 'lying_leg_curl', name: 'Lying Leg Curl' },
      { id: 'seated_leg_curl', name: 'Seated Leg Curl' },
      { id: 'hip_abduction', name: 'Hip Abduction Machine' },
      { id: 'hip_adduction', name: 'Hip Adduction Machine' },
      { id: 'pec_deck', name: 'Pec Deck / Chest Fly' },
      { id: 'chest_press_machine', name: 'Chest Press Machine' },
      { id: 'shoulder_press_machine', name: 'Shoulder Press Machine' },
      { id: 'row_machine', name: 'Row Machine (Plate-Loaded)' },
      { id: 'smith_machine', name: 'Smith Machine' },
      { id: 'glute_ham', name: 'Glute Ham Developer (GHD)' },
      { id: 'back_extension', name: 'Back Extension / Roman Chair' },
      { id: 'standing_calf_raise', name: 'Standing Calf Raise Machine' },
      { id: 'seated_calf_raise', name: 'Seated Calf Raise Machine' },
      { id: 'reverse_hyper', name: 'Reverse Hyper' },
      { id: 'belt_squat', name: 'Belt Squat Machine' },
      { id: 'assisted_dip_pullup', name: 'Assisted Pull-Up / Dip Machine' },
      { id: 'rear_delt_machine', name: 'Rear Delt / Reverse Fly Machine' },
      { id: 't_bar_row', name: 'T-Bar Row' },
      { id: 'glute_kickback_machine', name: 'Glute Kickback Machine' },
      { id: 'lateral_raise_machine', name: 'Lateral Raise Machine' },
      { id: 'hip_thrust_machine', name: 'Hip Thrust Machine' },
      { id: 'biceps_curl_machine', name: 'Biceps Curl Machine' },
      { id: 'triceps_extension_machine', name: 'Triceps Extension Machine' },
      { id: 'ab_crunch_machine', name: 'Ab Crunch Machine' },
      { id: 'incline_press_machine', name: 'Incline Chest Press Machine' },
      { id: 'standing_leg_curl', name: 'Standing Leg Curl' },
    ],
  },
  {
    id: 'benches_attachments',
    name: 'Benches & Attachments',
    items: [
      { id: 'flat_bench', name: 'Flat Bench' },
      { id: 'adjustable_bench', name: 'Adjustable Bench' },
      { id: 'decline_bench', name: 'Decline Bench' },
      { id: 'preacher_curl_bench', name: 'Preacher Curl Bench' },
      { id: 'sit_up_bench', name: 'Sit-Up / Ab Bench' },
      { id: 'squat_rack', name: 'Squat Rack' },
      { id: 'power_rack', name: 'Power Rack / Cage' },
      { id: 'half_rack', name: 'Half Rack' },
      { id: 'pullup_bar', name: 'Pull-Up Bar' },
      { id: 'dip_bar', name: 'Dip Bar / Station' },
      { id: 'parallel_bars', name: 'Parallel Bars' },
      { id: 'gym_rings', name: 'Gymnastics Rings' },
      { id: 'trx', name: 'TRX Suspension Trainer' },
      { id: 'monkey_bars', name: 'Monkey Bars' },
      { id: 'cable_attachment_bar', name: 'Straight Bar Attachment' },
      { id: 'cable_attachment_rope', name: 'Rope Attachment' },
      { id: 'cable_attachment_v', name: 'V-Bar Attachment' },
      { id: 'dip_belt', name: 'Dip Belt' },
      { id: 'landmine', name: 'Landmine Attachment' },
      { id: 'multi_grip_bar', name: 'Multi-Grip Pulldown Bar' },
    ],
  },
  {
    id: 'conditioning',
    name: 'Conditioning',
    items: [
      { id: 'rowing_machine', name: 'Rowing Machine (Erg)' },
      { id: 'assault_bike', name: 'Assault / Air Bike' },
      { id: 'ski_erg', name: 'Ski Erg' },
      { id: 'treadmill', name: 'Treadmill' },
      { id: 'stationary_bike', name: 'Stationary Bike' },
      { id: 'stairmaster', name: 'Stairmaster / StepMill' },
      { id: 'elliptical', name: 'Elliptical' },
      { id: 'battle_ropes', name: 'Battle Ropes' },
      { id: 'jump_rope', name: 'Jump Rope' },
      { id: 'sled_push', name: 'Push Sled' },
      { id: 'sled_pull', name: 'Pull Sled / Rope Drag' },
      { id: 'prowler', name: 'Prowler' },
      { id: 'farmer_carry_handles', name: 'Farmer Carry Handles' },
      { id: 'tire_flip', name: 'Tire (Flip)' },
      { id: 'sandbag', name: 'Sandbag' },
      { id: 'plyo_box', name: 'Plyo Box' },
      { id: 'agility_ladder', name: 'Agility Ladder' },
    ],
  },
  {
    id: 'med_slam_balls',
    name: 'Med & Slam Balls',
    items: [
      { id: 'med_ball_6', name: 'Med Ball 6lb' },
      { id: 'med_ball_10', name: 'Med Ball 10lb' },
      { id: 'med_ball_14', name: 'Med Ball 14lb' },
      { id: 'med_ball_20', name: 'Med Ball 20lb' },
      { id: 'slam_ball_20', name: 'Slam Ball 20lb' },
      { id: 'slam_ball_30', name: 'Slam Ball 30lb' },
      { id: 'slam_ball_40', name: 'Slam Ball 40lb' },
      { id: 'wall_ball_14', name: 'Wall Ball 14lb' },
      { id: 'wall_ball_20', name: 'Wall Ball 20lb' },
    ],
  },
  {
    id: 'accessories',
    name: 'Accessories',
    items: [
      { id: 'ab_wheel', name: 'Ab Wheel / Ab Roller' },
      { id: 'ankle_straps', name: 'Ankle Straps (Cable)' },
      { id: 'lifting_belt', name: 'Lifting Belt' },
      { id: 'wrist_wraps', name: 'Wrist Wraps' },
      { id: 'knee_sleeves', name: 'Knee Sleeves' },
      { id: 'lifting_straps', name: 'Lifting Straps' },
      { id: 'bosu_ball', name: 'Bosu Ball' },
      { id: 'parallettes', name: 'Parallettes' },
      { id: 'mini_bands', name: 'Mini Loop Bands' },
    ],
  },
  {
    id: 'recovery',
    name: 'Recovery',
    items: [
      { id: 'foam_roller', name: 'Foam Roller' },
      { id: 'massage_gun', name: 'Massage Gun' },
      { id: 'resistance_bands', name: 'Resistance Bands (Set)' },
      { id: 'mobility_bands', name: 'Heavy Mobility Bands' },
      { id: 'lacrosse_ball', name: 'Lacrosse Ball' },
      { id: 'yoga_mat', name: 'Yoga / Exercise Mat' },
      { id: 'ice_bath', name: 'Ice Bath / Cold Plunge' },
      { id: 'stretching_strap', name: 'Stretching Strap' },
      { id: 'sauna', name: 'Sauna' },
      { id: 'infrared_sauna', name: 'Infrared Sauna' },
      { id: 'steam_room', name: 'Steam Room' },
      { id: 'compression_boots', name: 'Compression Boots (Normatec)' },
    ],
  },
];

export const ALL_EQUIPMENT_IDS: string[] = EQUIPMENT_CATEGORIES.flatMap((cat) =>
  cat.items.map((item) => item.id)
);

/**
 * Equipment presets — single source of truth.
 * Used by onboarding (initial setup) and as default saved gyms in AppContext.
 */
export const COMMERCIAL_EQUIPMENT_PRESET: Record<string, number> = {
  olympic_bar_45: 1, ez_bar: 1, trap_bar: 1,
  plate_45: 4, plate_35: 2, plate_25: 4, plate_10: 4, plate_5: 4, plate_2_5: 4,
  db_fixed_set: 1,
  kb_8kg: 1, kb_12kg: 1, kb_16kg: 1, kb_20kg: 1, kb_24kg: 1, kb_28kg: 1, kb_32kg: 1, kb_40kg: 1,
  cable_crossover: 1, functional_trainer: 1, lat_pulldown: 1, seated_row: 1,
  leg_press: 1, leg_extension: 1, lying_leg_curl: 1, seated_leg_curl: 1, standing_leg_curl: 1,
  pec_deck: 1, chest_press_machine: 1, incline_press_machine: 1, shoulder_press_machine: 1,
  lateral_raise_machine: 1, rear_delt_machine: 1, biceps_curl_machine: 1, triceps_extension_machine: 1,
  ab_crunch_machine: 1, hip_thrust_machine: 1, hip_abduction: 1, hip_adduction: 1, glute_kickback_machine: 1,
  smith_machine: 1, hack_squat: 1, belt_squat: 1,
  standing_calf_raise: 1, seated_calf_raise: 1,
  assisted_dip_pullup: 1, t_bar_row: 1, glute_ham: 1, back_extension: 1,
  flat_bench: 2, adjustable_bench: 2, decline_bench: 1, preacher_curl_bench: 1, sit_up_bench: 1,
  squat_rack: 1, power_rack: 1, half_rack: 1,
  pullup_bar: 1, dip_bar: 1, dip_belt: 1, trx: 1, landmine: 1,
  cable_attachment_bar: 1, cable_attachment_rope: 1, cable_attachment_v: 1, multi_grip_bar: 1, ankle_straps: 1,
  rowing_machine: 1, assault_bike: 1, ski_erg: 1, treadmill: 2, stationary_bike: 1,
  stairmaster: 1, elliptical: 1, battle_ropes: 1, jump_rope: 1,
  sled_push: 1, sled_pull: 1, farmer_carry_handles: 1, plyo_box: 1,
  med_ball_6: 1, med_ball_10: 1, med_ball_14: 1, med_ball_20: 1,
  slam_ball_20: 1, slam_ball_30: 1, wall_ball_14: 1, wall_ball_20: 1,
  ab_wheel: 1, mini_bands: 1,
  foam_roller: 1, resistance_bands: 1, yoga_mat: 1,
  sauna: 1,
};

/** Earlier Commercial Gym presets, so an unedited saved setup can pick up new equipment. */
export const LEGACY_COMMERCIAL_PRESETS: Record<string, number>[] = [{
  olympic_bar_45: 1, ez_bar: 1, trap_bar: 1,
  plate_45: 4, plate_35: 2, plate_25: 4, plate_10: 4, plate_5: 4, plate_2_5: 4,
  db_fixed_set: 1, kb_16kg: 1, kb_24kg: 1,
  cable_crossover: 1, lat_pulldown: 1, seated_row: 1,
  leg_press: 1, leg_extension: 1, lying_leg_curl: 1, seated_leg_curl: 1,
  pec_deck: 1, chest_press_machine: 1, shoulder_press_machine: 1,
  smith_machine: 1, hack_squat: 1,
  standing_calf_raise: 1, seated_calf_raise: 1,
  assisted_dip_pullup: 1, rear_delt_machine: 1, t_bar_row: 1,
  flat_bench: 2, adjustable_bench: 2, squat_rack: 1, power_rack: 1,
  pullup_bar: 1, dip_bar: 1,
  rowing_machine: 1, assault_bike: 1, treadmill: 2, stationary_bike: 1,
  stairmaster: 1, elliptical: 1,
  plyo_box: 1, foam_roller: 1, resistance_bands: 1, yoga_mat: 1,
  sauna: 1,
}];

export const HOME_EQUIPMENT_PRESET: Record<string, number> = {
  olympic_bar_45: 1, ez_bar: 1,
  plate_45: 1, plate_25: 1, plate_10: 1, plate_5: 1, plate_2_5: 1,
  db_hex_set: 1, db_5: 1, db_10: 1, db_15: 1, db_20: 1, db_25: 1, db_30: 1,
  kb_16kg: 1, kb_24kg: 1,
  flat_bench: 1, adjustable_bench: 1,
  squat_rack: 1,
  pullup_bar: 1, dip_bar: 1,
  resistance_bands: 1, mobility_bands: 1,
  yoga_mat: 1, foam_roller: 1,
  ab_wheel: 1,
};

export const CROSSFIT_EQUIPMENT_PRESET: Record<string, number> = {
  olympic_bar_45: 1, kilo_bar: 1,
  bumper_45: 1, bumper_35: 1, bumper_25: 1, bumper_10: 1,
  db_fixed_set: 1,
  kb_8kg: 1, kb_12kg: 1, kb_16kg: 1, kb_20kg: 1, kb_24kg: 1, kb_28kg: 1, kb_32kg: 1,
  rowing_machine: 1, assault_bike: 1, ski_erg: 1,
  flat_bench: 1, adjustable_bench: 1,
  squat_rack: 1, power_rack: 1,
  pullup_bar: 1, dip_bar: 1, gym_rings: 1, monkey_bars: 1, parallel_bars: 1,
  trx: 1,
  sled_push: 1, sled_pull: 1,
  plyo_box: 1, jump_rope: 1, battle_ropes: 1,
  med_ball_6: 1, med_ball_10: 1, med_ball_14: 1, med_ball_20: 1,
  slam_ball_20: 1, slam_ball_30: 1, slam_ball_40: 1,
  wall_ball_14: 1, wall_ball_20: 1,
  resistance_bands: 1, mobility_bands: 1,
  back_extension: 1, reverse_hyper: 1,
  farmer_carry_handles: 1, prowler: 1,
  foam_roller: 1, yoga_mat: 1,
};

/**
 * Setup options shown in onboarding ("Where do you train?").
 *
 * The gym types people start from, at sign-up and when adding a gym. One list
 * drives both, so adding, renaming or re-tuning a type is a one-place change.
 */
export type EquipmentSetupKey = 'commercial' | 'home_essentials' | 'home_loaded' | 'hotel' | 'bodyweight';

export interface EquipmentSetupOption {
  key: EquipmentSetupKey;
  label: string;
  desc: string;
  equipment: Record<string, number>;
}

export const HOME_ESSENTIALS_EQUIPMENT_PRESET: Record<string, number> = {
  db_5: 1, db_10: 1, db_15: 1, db_20: 1, db_25: 1, db_30: 1,
  adjustable_bench: 1,
  resistance_bands: 1, mobility_bands: 1,
  pullup_bar: 1,
  yoga_mat: 1, foam_roller: 1,
};

export const DUMBBELLS_TO_50: Record<string, number> = Object.fromEntries(
  Array.from({ length: 10 }, (_, i) => [`db_${(i + 1) * 5}`, 1]),
);

export const HOTEL_EQUIPMENT_PRESET: Record<string, number> = {
  ...DUMBBELLS_TO_50, adjustable_bench: 1, functional_trainer: 1, treadmill: 1, stationary_bike: 1, yoga_mat: 1,
};

export const EQUIPMENT_SETUP_OPTIONS: EquipmentSetupOption[] = [
  { key: 'commercial', label: 'Commercial gym', desc: 'Racks, cables, machines, cardio', equipment: COMMERCIAL_EQUIPMENT_PRESET },
  { key: 'home_loaded', label: 'Garage gym', desc: 'Barbell, rack, plates, dumbbells', equipment: HOME_EQUIPMENT_PRESET },
  { key: 'home_essentials', label: 'Home basics', desc: 'Dumbbells, bench, bands, pull-up bar', equipment: HOME_ESSENTIALS_EQUIPMENT_PRESET },
  { key: 'hotel', label: 'Hotel gym', desc: 'Dumbbells, cables, cardio', equipment: HOTEL_EQUIPMENT_PRESET },
  { key: 'bodyweight', label: 'No equipment', desc: 'Bodyweight only', equipment: {} },
];
