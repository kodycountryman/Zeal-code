// Dumbbell weights are per dumbbell. "40 lb ea" says so for the lifts that use two of them;
// a lift with one dumbbell (goblet squat, one-arm row) just says "40 lb".

interface Lift { name: string; equipment?: string | null }

/** Library lifts, and common names for them, that are done with a single dumbbell. */
const ONE_DUMBBELL = new RegExp([
  'goblet', '(single|one)[- ]?arm', 'suitcase', 'waiter', 'overhead carry', 'concentration', 'kickback', 'pullover', '\\bhalo\\b',
  'snatch', 'swing', 'russian twist', 'side bend', 'wood ?chop', 'turkish', 'windmill',
  '(clean (&|and) press)', 'hang clean (&|and) jerk',
  'overhead (dumbbell |db )?tricep', '^(dumbbell|db) row$',
].join('|'), 'i');

/** Done with a dumbbell in each hand, so the weight shown is for each one. */
export function weightIsEach(lift: Lift | null | undefined): boolean {
  if (!lift) return false;
  const dumbbell = /dumbbell/i.test(lift.equipment ?? '') || /\b(dumbbells?|db)\b/i.test(lift.name);
  return dumbbell && !ONE_DUMBBELL.test(lift.name.trim());
}

/** "lb", or "lb ea" when each hand holds that much. */
export const lbUnit = (lift: Lift | null | undefined): string => (weightIsEach(lift) ? 'lb ea' : 'lb');
