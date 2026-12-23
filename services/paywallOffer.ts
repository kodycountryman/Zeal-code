// What the store will really charge this person: their price, and a free trial only if they can still get one.
// Pure functions: no React, no store calls. Tests: scripts/audit/paywall-offer-tests.js
import type { PurchasesOfferings, PurchasesPackage } from '@/services/purchases';

export interface PaywallOffer {
  /** In the person's own currency, formatted by the store: "$5.99", "6,99 €". */
  price: string;
  /** Free days this person can start today; 0 means they pay right away. */
  trialDays: number;
}

/** `loading` and `failed` have no price, so the paywall must not sell anything yet. */
export type OfferState = { status: 'loading' } | { status: 'failed' } | ({ status: 'ready' } & PaywallOffer);

/** RevenueCat's INTRO_ELIGIBILITY_STATUS_ELIGIBLE. Unknown counts as "no trial", as RevenueCat advises. */
const ELIGIBLE = 2;

const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** The package the paywall shows and buys. One place, so the price shown is the price charged. */
export function paywallPackage(offerings: PurchasesOfferings | null | undefined): PurchasesPackage | null {
  return offerings?.current?.monthly ?? offerings?.current?.availablePackages?.[0] ?? null;
}

const daysIn = (unit: unknown, count: unknown) => (UNIT_DAYS[String(unit)] ?? 0) * (Number(count) || 0);

/** `eligibility` is Apple's answer for this product. Google only lists a free phase when the person can have it. */
export function offerFrom(pkg: PurchasesPackage | null, os: string, eligibility?: number): PaywallOffer | null {
  const product = pkg?.product;
  if (!product) return null;
  if (os === 'android') {
    const option = product.defaultOption;
    const price = option?.fullPricePhase?.price?.formatted ?? product.priceString;
    const free = option?.freePhase?.billingPeriod;
    return price ? { price, trialDays: free ? daysIn(free.unit, free.value) : 0 } : null;
  }
  if (!product.priceString) return null;
  const intro = product.introPrice;
  const free = eligibility === ELIGIBLE && intro?.price === 0;
  return {
    price: product.priceString,
    trialDays: free ? daysIn(intro.periodUnit, intro.periodNumberOfUnits) * (intro.cycles || 1) : 0,
  };
}

/** Every line on the paywall that talks about money. */
export function offerCopy(offer: OfferState): { headline: string; sub: string; cta: string } {
  if (offer.status === 'loading') return { headline: 'Checking the price…', sub: 'One moment.', cta: 'One moment' };
  if (offer.status === 'failed') {
    return { headline: "Couldn't load the price", sub: 'Check your connection and try again.', cta: 'Try Again' };
  }
  if (offer.trialDays > 0) {
    return {
      headline: `${offer.trialDays} ${offer.trialDays === 1 ? 'day' : 'days'} free, then ${offer.price}/month`,
      sub: `No charge until Day ${offer.trialDays + 1}. Auto-renews monthly until canceled.`,
      cta: `Start ${offer.trialDays}-Day Free Trial`,
    };
  }
  return {
    headline: `${offer.price}/month`,
    sub: 'Charged today. Auto-renews monthly until canceled.',
    cta: 'Unlock Zeal Pro',
  };
}
