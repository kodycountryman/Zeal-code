import type { WorkoutExercise } from '@/services/workoutEngine';

// ─────────────────────────────────────────────────────────────────
// How an exercise is logged: weight + reps, reps only, a timed hold, calories,
// or distance. Shared by the workout list, the walk-through and the Live
// Activity so all three show the same fields for the same exercise.
// ─────────────────────────────────────────────────────────────────

export interface ExerciseTrackingType {
  isRepsOnly: boolean;
  isHoldForTime: boolean;
  isCaloriesMovement: boolean;
  isDistanceOnly: boolean;
  isWeightDistance: boolean;
}

// All equipment IDs in the exercise DB that require a numeric weight to be logged.
// Checked against exerciseRef.equipment_required for reliable detection regardless
// of how the display string gets formatted.
const WEIGHTED_EQUIPMENT_IDS = new Set([
  // Bars
  'barbell', 'ez_curl_bar', 'trap_bar',
  // Handheld
  'dumbbell', 'kettlebell', 'medicine_ball', 'slam_ball', 'weight_plates',
  // Cable / smith
  'cable_machine', 'smith_machine',
  // Plate-loaded & selectorized machines
  'lat_pulldown_machine', 'leg_press_machine', 'leg_curl_machine',
  'leg_extension_machine', 'pec_deck_machine', 'chest_press_machine',
  'hack_squat_machine', 'lateral_raise_machine', 'seated_row_machine',
  'shoulder_press_machine',
  // Loadable stations (hold plate/DB or built-in loading)
  'roman_chair', 'belt_squat',
]);

export function getExerciseTrackingType(ex: WorkoutExercise): ExerciseTrackingType {
  const name = (ex.name ?? '').toLowerCase();
  const equipment = (ex.equipment ?? '').toLowerCase();
  const repsStr = (ex.reps ?? '').trim();
  const ref = ex.exerciseRef;
  const pattern = (ref?.movement_pattern ?? '').toLowerCase();
  const req = (ref?.equipment_required ?? []).map(r => r.toLowerCase());

  // v1.5: Use trackingMetric as primary source when available
  const metric = (ex as any).trackingMetric as string | undefined;
  if (metric === 'time_seconds') {
    return { isRepsOnly: false, isHoldForTime: true, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: false };
  }
  if (metric === 'calories') {
    return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: true, isDistanceOnly: false, isWeightDistance: false };
  }
  if (metric === 'distance_meters') {
    // Sleds and loaded carries show weight + distance
    const hasLoad = equipment.includes('barbell') || equipment.includes('dumbbell') ||
      equipment.includes('kettlebell') || name.includes('sled') || req.includes('sled');
    if (hasLoad) {
      return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: true };
    }
    return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: true, isWeightDistance: false };
  }

  // Fallback: regex-based detection for exercises without trackingMetric (e.g. AI core finisher)
  const prescribedTime = /s$|sec|min/i.test(repsStr) || repsStr.includes(':');
  const prescribedCals = /\bcal\b/i.test(repsStr);
  const prescribedDistance = /\bm$/.test(repsStr.toLowerCase());

  // Equipment presence — primary check via exact equipment_required IDs, with
  // display-string patterns as fallback for exercises where exerciseRef is absent.
  const hasExternalLoad =
    req.some(r => WEIGHTED_EQUIPMENT_IDS.has(r)) ||
    equipment.includes('barbell') || equipment.includes('dumbbell') ||
    equipment.includes('kettlebell') || equipment.includes('machine') ||
    equipment.includes('cable') || equipment.includes('ez') ||
    equipment.includes('trap bar') || equipment.includes('smith') ||
    equipment.includes('slam') || equipment.includes('medicine') ||
    name.includes('barbell') || name.includes('dumbbell') ||
    name.includes('kettlebell') || name.includes('cable') ||
    name.includes('ez bar') || name.includes('ez curl') ||
    name.includes('pulldown') || name.includes('pull-down') ||
    name.includes('machine') || name.includes('medicine ball') ||
    name.includes('slam') || name.includes('ball slam') ||
    name.includes('leg press') || name.includes('hack squat') ||
    name.includes('leg curl') || name.includes('leg extension') ||
    name.includes('pec deck') || name.includes('chest press') ||
    name.includes('shoulder press') || name.includes('seated row') ||
    name.includes('lat pull');

  const isBodyweightEquipment =
    equipment === 'bodyweight' || equipment.includes('body weight') ||
    req.length === 0 || (req.length === 1 && req[0] === 'bodyweight');

  // Movement pattern from exercise DB
  const isCardioPattern = pattern === 'cardio';
  const isMobilityPattern = pattern === 'mobility' || pattern === 'pilates';
  const isPlyoPattern = pattern === 'plyometric';
  const isCarryPattern = pattern === 'carry' || name.includes('carry');
  const isSledPattern = name.includes('sled push') || name.includes('sled pull') || req.includes('sled');

  // Named exercise overrides
  const isHoldByName =
    name.includes('plank') || name.includes(' hold') || name.includes('hollow') ||
    name.includes('dead hang') || name.includes('wall sit') || name.includes('l-sit') ||
    name.includes('isometric');

  const isCardioByName =
    name.includes('row') || name.includes('assault bike') || name.includes('echo bike') ||
    name.includes('bike erg') || name.includes('ski erg') || name.includes('run') ||
    name.includes('sprint') || name.includes('jog');

  const isWeightedVariant = name.includes('weighted');

  // --- Sled / weighted carry: weight + distance ---
  if (isSledPattern || (isCarryPattern && hasExternalLoad)) {
    return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: true };
  }

  // --- Cardio machines: read prescribed metric ---
  if (isCardioPattern || (isCardioByName && !hasExternalLoad)) {
    if (prescribedCals) {
      return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: true, isDistanceOnly: false, isWeightDistance: false };
    }
    return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: true, isWeightDistance: false };
  }

  // --- Timed holds / mobility ---
  if (prescribedTime || isMobilityPattern || isHoldByName) {
    return { isRepsOnly: false, isHoldForTime: true, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: false };
  }

  // --- Distance prescribed but not cardio (e.g. farmer carry without sled) ---
  if (prescribedDistance) {
    return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: true, isWeightDistance: false };
  }

  // Loadable-by-default signals: explicit weight_increment, or a weighted
  // equipment_optional (e.g. glute bridge with optional DB, standing calf
  // raise with weight_increment=5). Without this check these exercises get
  // locked to reps-only even though users commonly load them.
  const opt = ((ref as any)?.equipment_optional ?? []).map((r: string) => r.toLowerCase());
  const hasWeightedOptional = opt.some((r: string) => WEIGHTED_EQUIPMENT_IDS.has(r));
  const hasWeightIncrement = ((ref as any)?.weight_increment ?? 0) > 0;
  const isLoadable = hasWeightedOptional || hasWeightIncrement;

  // --- Bodyweight / plyometric: reps only ---
  const isBodyweight = (isBodyweightEquipment || isPlyoPattern) && !hasExternalLoad && !isWeightedVariant && !isLoadable;
  if (isBodyweight) {
    return { isRepsOnly: true, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: false };
  }

  // --- Default: weight + reps ---
  return { isRepsOnly: false, isHoldForTime: false, isCaloriesMovement: false, isDistanceOnly: false, isWeightDistance: false };
}
