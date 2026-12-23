// When the free trial's reminder goes out, and whether it should still go out. Pure functions.
// Tests: scripts/audit/paywall-offer-tests.js

const DAY_MS = 86_400_000;
/** Day 5 of a 7-day trial: three days before the charge on day 8. */
const DAYS_BEFORE_CHARGE = 3;

/** The trial day the reminder lands on, or null when the trial is too short for one. */
export function reminderDay(trialDays: number): number | null {
  const day = trialDays + 1 - DAYS_BEFORE_CHARGE;
  return day > 1 ? day : null;
}

/** The parts of RevenueCat's entitlement this needs. */
interface TrialEntitlement { periodType?: string; willRenew?: boolean; expirationDate?: string | null }

/** Null when there is nothing to remind about: not a trial, already canceled, or too late. */
export function reminderDate(entitlement: unknown, now: Date = new Date()): Date | null {
  const e = entitlement as TrialEntitlement | undefined;
  if (e?.periodType?.toUpperCase() !== 'TRIAL' || !e.willRenew || !e.expirationDate) return null;
  const at = new Date(e.expirationDate).getTime() - DAYS_BEFORE_CHARGE * DAY_MS;
  return at > now.getTime() ? new Date(at) : null;
}
