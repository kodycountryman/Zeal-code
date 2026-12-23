import { paywallTargetFor, type PaywallTarget } from '@/services/paywallTarget';

export const PRO_GOLD = '#d4a93e';
export const PRO_GOLD_DIM = `${PRO_GOLD}40`;
export const PRO_LOCKED_OPACITY = 0.55;

export const PRO_STYLES = ['Bodybuilding', 'CrossFit', 'Hyrox', 'HIIT', 'Mobility', 'Pilates', 'Low-Impact', 'Hybrid'] as const;
export const PRO_STYLES_SET = new Set<string>(PRO_STYLES);

/** A locked feature was tapped: open the paywall on the page that shows it. */
export function showProGate(
  featureKey: string,
  openPaywall: (target?: PaywallTarget) => void,
  /** What was tapped, e.g. the training style's name. */
  detail?: string,
): void {
  openPaywall(paywallTargetFor(featureKey, detail));
}
