// Curated plan library: every hand-built plan, in browse order.
import { BODYBUILDING_PLANS } from './bodybuilding';
import { CYCLING_PLANS, SWIM_PLANS, TRIATHLON_PLANS, WALKING_PLANS } from './endurance';
import { HYBRID_PLANS } from './hybrid';
import { RUNNING_PLANS } from './running';
import { STRENGTH_PLANS } from './strength';
import { CATEGORY_ORDER, type CuratedPlan, type PlanCategory } from './types';

export * from './types';

export const PLAN_LIBRARY: CuratedPlan[] = [
  ...STRENGTH_PLANS,
  ...BODYBUILDING_PLANS,
  ...HYBRID_PLANS,
  ...RUNNING_PLANS,
  ...TRIATHLON_PLANS,
  ...SWIM_PLANS,
  ...CYCLING_PLANS,
  ...WALKING_PLANS,
];

const BY_ID = new Map(PLAN_LIBRARY.map((p) => [p.id, p]));

export function getCuratedPlan(id: string | undefined | null): CuratedPlan | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function plansByCategory(): { category: PlanCategory; plans: CuratedPlan[] }[] {
  return CATEGORY_ORDER.map((category) => ({ category, plans: PLAN_LIBRARY.filter((p) => p.category === category) }));
}

/** Free users can start only the plans marked free. */
export function canStartPlan(plan: CuratedPlan, hasPro: boolean): boolean {
  return hasPro || !!plan.free;
}

/** "Beginner · 12 wk · 3 days/wk" */
export function planMeta(plan: CuratedPlan): string {
  const level = plan.level.charAt(0).toUpperCase() + plan.level.slice(1);
  return `${level} · ${plan.weeks} wk · ${plan.daysPerWeek} days/wk`;
}
