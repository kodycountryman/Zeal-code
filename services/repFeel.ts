// Which lifts the watch can count by feel. It counts where the hand travels with the weight; everywhere else the set
// screen stays as it was and the reps are set by hand. Pure, so scripts/audit/rep-count-tests.js can run it.
//
//   turn     the forearm swings (curls, raises, flies): the watch reads which way is down
//   travel   the hand goes out and back (presses, rows, pulldowns): the watch reads how fast it moves

export type RepFeel = 'turn' | 'travel';

export interface FeelLift {
  name: string;
  equipment?: string | null;
  muscleGroup?: string | null;
  metric: string;
}

/** The hand is planted, holds a fixed handle or bar while the body moves, or steadies a weight that isn't lifted with it. */
const STILL = new RegExp([
  'push[- ]?ups?', 'pull[- ]?ups?', 'chin[- ]?ups?', 'muscle[- ]?ups?', '\\bdips?\\b', 'inverted row', 'trx', 'suspension', '\\brings?\\b', 'burpee', 'plank', 'climber', 'crawl',
  'squat', 'lunge', 'dead ?lift', '\\brdl\\b', 'good ?morning', 'step[- ]?ups?', 'leg ', 'legs?\\b', 'calf', 'calves', 'hip ', 'glute', 'hamstring', 'nordic', 'bridge', 'thrust(?!er)', 'pull[- ]?through',
  'back extension', 'hyper ?ext', 'renegade', 'pallof', 'machine', 'smith', 'pec deck', 'sled', 'carry', 'walk', 'hold', 'crunch', 'sit[- ]?up', 'roll[- ]?out', 'twist', 'shrug', 'wrist', 'jump', 'bike', 'erg\\b', 'rope slam', 'battle',
].join('|'), 'i');
const TURN = /curl|raise|\bfl(y|ye|ies|yes)\b|kick ?back|push ?down|press ?down|extension|skull|pull ?over|halo|pull ?apart/i;
const TRAVEL = /press|\brows?\b|pull ?down|face pull|high pull|thruster|clean|snatch|swing|jammer/i;
const LEGS = /quad|hamstring|glute|calf|calves|adductor|abductor|hip/i;
const FIXED = /machine|sled|bike|erg|treadmill|bodyweight|suspension|\brings?\b/i;
/** Cable stacks are called machines too, but the handle moves freely. */
const FREE_CABLE = /cable|pulldown/i;

export function repFeel({ name, equipment, muscleGroup, metric }: FeelLift): RepFeel | null {
  if (metric !== 'reps' || STILL.test(name) || LEGS.test(muscleGroup ?? '')) return null;
  const gear = (equipment ?? '').replace(/_/g, ' ');
  if (FIXED.test(gear) && !FREE_CABLE.test(gear)) return null;
  if (TURN.test(name)) return 'turn';
  return TRAVEL.test(name) ? 'travel' : null;
}
