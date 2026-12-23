// Which page the paywall opens on, so it leads with what the person tried to open.

export const PAYWALL_PAGES = ['week', 'styles', 'plans', 'insights', 'more'] as const;
export type PaywallPage = (typeof PAYWALL_PAGES)[number];

export interface PaywallTarget {
  page: PaywallPage;
  /** The training style tapped, or the gate key of a row on the last page. */
  detail?: string;
}

const PAGE_FOR_GATE: Record<string, PaywallPage> = {
  workoutStyle: 'week',
  supersets: 'week',
  planBuilder: 'plans',
  runPlans: 'plans',
  run_plan: 'plans',
  insights: 'insights',
  history: 'insights',
  training_load: 'insights',
  routePlanner: 'more',
  runAudioCoaching: 'more',
  runAdvancedAnalytics: 'insights',
  healthSync: 'more',
  equipment: 'more',
  savedWorkouts: 'more',
  exercisePrefs: 'more',
  aboutMe: 'more',
  achievements: 'more',
  '75hard': 'more',
};

/** `undefined` (the first page) for gates with no page of their own. */
export function paywallTargetFor(gate: string, detail?: string): PaywallTarget | undefined {
  const page = PAGE_FOR_GATE[gate];
  return page ? { page, detail: detail ?? gate } : undefined;
}

/** `openPaywall` is often handed straight to `onPress`, so ignore anything that isn't a target. */
export function asPaywallTarget(value: unknown): PaywallTarget | null {
  const page = (value as PaywallTarget | undefined)?.page;
  return page && PAYWALL_PAGES.includes(page) ? (value as PaywallTarget) : null;
}
