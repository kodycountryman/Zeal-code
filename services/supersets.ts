/** The parts of an exercise that grouping reads and writes. */
interface Groupable {
  id: string;
  groupId?: string | null;
  groupType?: 'superset' | 'circuit' | 'rounds' | null;
}

/** Drops one exercise onto another that stands alone: they sit together as a new superset, the one dropped on first. */
export function pairUp<T extends Groupable>(list: T[], movingId: string, targetId: string, groupId: string): T[] {
  const moving = list.find((e) => e.id === movingId);
  const target = list.find((e) => e.id === targetId);
  if (!moving || !target || moving === target || target.groupId) return list;
  const pair = [target, moving].map((e) => ({ ...e, groupId, groupType: 'superset' as const }));
  return dissolveLone(list.filter((e) => e.id !== movingId).flatMap((e) => (e.id === targetId ? pair : [e])));
}

/** A group left with one exercise is no group. */
export function dissolveLone<T extends Groupable>(list: T[]): T[] {
  const counts = new Map<string, number>();
  for (const e of list) if (e.groupId) counts.set(e.groupId, (counts.get(e.groupId) ?? 0) + 1);
  return list.map((e) => (e.groupId && (counts.get(e.groupId) ?? 0) < 2 ? { ...e, groupId: null, groupType: null } : e));
}

/** The same exercises in the same order and the same groups, whatever else about them was refreshed. */
export function sameLayout(a: Groupable[], b: Groupable[]): boolean {
  return a.length === b.length && a.every((e, i) => e.id === b[i].id && (e.groupId ?? null) === (b[i].groupId ?? null));
}

/** How much of a row, from its middle, makes a superset. Nearer the top or bottom edge is a plain move. */
const PAIR_ZONE = 0.5;

/** True when the finger is over the middle of a row, so letting go pairs the two. */
export function overMiddle(pageY: number, row: { top: number; height: number }): boolean {
  return Math.abs(pageY - (row.top + row.height / 2)) <= (row.height * PAIR_ZONE) / 2;
}
