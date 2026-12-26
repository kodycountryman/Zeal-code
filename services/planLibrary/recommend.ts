// Ranks the curated plans against a few answers. Pure and deterministic.
import { PLAN_LIBRARY } from './index';
import type { CuratedPlan, PlanCategory, PlanEquipment, PlanLevel } from './types';

export type PlanGoalAnswer =
  | 'stronger'
  | 'muscle'
  | 'tone'
  | 'lose_weight'
  | 'lift_and_run'
  | 'run'
  | 'triathlon'
  | 'swim'
  | 'bike'
  | 'walk';

export interface PlanAnswers {
  goal: PlanGoalAnswer;
  level: PlanLevel;
  daysPerWeek: number;
  /** Lifting goals only. */
  equipment?: PlanEquipment;
  /** Endurance goals only: race or event distance the user picked, if any. */
  event?: string;
  /** YYYY-MM-DD, optional. */
  eventDate?: string;
}

export const GOAL_OPTIONS: { id: PlanGoalAnswer; label: string; subtitle: string }[] = [
  { id: 'stronger', label: 'Get stronger', subtitle: 'Lift heavier on the big lifts' },
  { id: 'muscle', label: 'Build muscle', subtitle: 'Size and shape' },
  { id: 'tone', label: 'Tone up', subtitle: 'Muscle plans, with some lifting and running' },
  { id: 'lose_weight', label: 'Lose weight', subtitle: 'Lift and run through the week, or build muscle' },
  { id: 'lift_and_run', label: 'Lift and run', subtitle: 'Strength and endurance together' },
  { id: 'run', label: 'Run', subtitle: 'Start running or race a distance' },
  { id: 'triathlon', label: 'Triathlon', subtitle: 'Sprint to Ironman' },
  { id: 'swim', label: 'Swim', subtitle: 'Laps, a mile, open water' },
  { id: 'bike', label: 'Ride', subtitle: 'Base, century, FTP, climbing' },
  { id: 'walk', label: 'Walk or hike', subtitle: 'Habit, 5K, half marathon, day hikes' },
];

const GOAL_CATEGORY: Record<PlanGoalAnswer, PlanCategory[]> = {
  stronger: ['strength'],
  muscle: ['bodybuilding', 'strength'],
  tone: ['bodybuilding', 'hybrid'],
  lose_weight: ['hybrid', 'bodybuilding'],
  lift_and_run: ['hybrid'],
  run: ['running', 'hybrid'],
  triathlon: ['triathlon'],
  swim: ['swim', 'triathlon'],
  bike: ['cycling'],
  walk: ['walking'],
};

export function goalNeedsEquipment(goal: PlanGoalAnswer): boolean {
  return goal === 'stronger' || goal === 'muscle' || goal === 'tone' || goal === 'lose_weight' || goal === 'lift_and_run';
}

/** The finder's answer for the goal they train to. Null when no plan type is a clear match. */
export function planGoalFor(goal: string | null | undefined): PlanGoalAnswer | null {
  return ({
    'Build Muscle': 'muscle', 'Get Stronger': 'stronger', 'Tone Up': 'tone', 'Lose Weight': 'lose_weight', 'Better Conditioning': 'lift_and_run',
  } as Record<string, PlanGoalAnswer>)[goal ?? ''] ?? null;
}

/** The race or event choices that exist for a goal (from the plans themselves). */
export function eventOptionsFor(goal: PlanGoalAnswer): string[] {
  const cats = GOAL_CATEGORY[goal];
  const seen: string[] = [];
  for (const p of PLAN_LIBRARY) {
    if (p.category === cats[0] && p.event && !seen.includes(p.event)) seen.push(p.event);
  }
  return seen;
}

const LEVEL_RANK: Record<PlanLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 };
const EQUIP_RANK: Record<PlanEquipment, number> = { none: 0, dumbbells: 1, gym: 2 };

export interface RankedPlan {
  plan: CuratedPlan;
  score: number;
  /** Short reasons for the match, best first. */
  reasons: string[];
  /** Something that does not fit, if any ("Needs 18 weeks, your race is in 12"). */
  warning?: string;
}

export function weeksUntil(dateStr: string, today = new Date()): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((target - now) / (7 * 86_400_000));
}

export function recommendPlans(answers: PlanAnswers, today = new Date()): RankedPlan[] {
  const cats = GOAL_CATEGORY[answers.goal];
  const out: RankedPlan[] = [];

  for (const plan of PLAN_LIBRARY) {
    const catIdx = cats.indexOf(plan.category);
    if (catIdx < 0) continue;
    // Equipment is a hard limit: never suggest a gym plan to someone with dumbbells.
    if (answers.equipment && EQUIP_RANK[plan.equipment] > EQUIP_RANK[answers.equipment]) continue;

    let score = 100 - catIdx * 30;
    const reasons: string[] = [];
    let warning: string | undefined;

    const levelGap = LEVEL_RANK[plan.level] - LEVEL_RANK[answers.level];
    if (levelGap === 0) { score += 25; reasons.push(`Made for ${plan.level}s`); }
    else if (levelGap > 0) score -= 30 * levelGap;
    else score -= 12 * -levelGap;

    const dayGap = Math.abs(plan.daysPerWeek - answers.daysPerWeek);
    if (dayGap === 0) { score += 20; reasons.push(`${plan.daysPerWeek} days a week`); }
    else {
      score -= dayGap * 10;
      if (plan.daysPerWeek > answers.daysPerWeek) score -= 8; // more days than they have is worse than fewer
    }

    if (answers.equipment && plan.equipment === answers.equipment) { score += 8; }

    if (answers.event) {
      if (plan.event === answers.event) { score += 40; reasons.unshift(`Builds to a ${answers.event}`); }
      else if (plan.event) score -= 15;
    } else if (!plan.event) {
      score += 5;
    }

    if (answers.eventDate && plan.event) {
      const left = weeksUntil(answers.eventDate, today) + 1;
      if (left < plan.weeks) { score -= Math.min(40, (plan.weeks - left) * 6); warning = `Needs ${plan.weeks} weeks; your event is in ${Math.max(0, left)}`; }
      else if (left - plan.weeks <= 2) { score += 10; reasons.push('Fits your event date'); }
    }

    out.push({ plan, score, reasons, warning });
  }

  return out.sort((a, b) => b.score - a.score || a.plan.weeks - b.plan.weeks);
}
