// The words on the member card in the profile drawer. Pure, so scripts/audit can run it.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 2026", from the earliest date anything is known about this person (YYYY-MM-DD or ISO); today if nothing is. */
export function memberSince(dates: readonly (string | null | undefined)[], today: string): string {
  let first = today;
  for (const d of dates) {
    const day = d?.slice(0, 10);
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day < first) first = day;
  }
  return `${MONTHS[Number(first.slice(5, 7)) - 1]} ${first.slice(0, 4)}`;
}

/** All distance logged, in miles or kilometres: one decimal under ten, whole after that. */
export function totalDistance(runs: readonly { distanceMeters?: number }[], units: 'imperial' | 'metric'): { value: string; label: string } {
  const meters = runs.reduce((n, r) => n + (r.distanceMeters ?? 0), 0);
  const amount = meters / (units === 'metric' ? 1000 : 1609.344);
  const value = amount >= 10 || amount === 0 ? String(Math.round(amount)) : String(Math.round(amount * 10) / 10);
  return { value, label: units === 'metric' ? 'km' : 'miles' };
}
