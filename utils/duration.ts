/** Label for a logged session's length. Short sessions are never "0 min". */
export function minutesLabel(minutes: number): string {
  return minutes >= 1 ? `${Math.round(minutes)} min` : 'Under 1 min';
}
