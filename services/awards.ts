// The one list of awards. Athlete Profile and Insights > Awards both read it, so their counts
// and items always match. Always computed from the full history: earned awards never disappear.
import type { PersonalRecord, WorkoutLog } from '@/context/WorkoutTrackingContext';
import { calcCurrentStreak, computeMilestoneProgress } from '@/services/milestonesData';
import { computeBadges, type Badge } from '@/services/insightsEngine';

export type AwardGroup = 'milestones' | Badge['category'];

export interface Award {
  id: string;
  group: AwardGroup;
  icon: string;
  name: string;
  description: string;
  current: number;
  target: number;
  earned: boolean;
}

export const AWARD_GROUP_LABELS: Record<AwardGroup, string> = {
  milestones: 'Milestones',
  volume: 'Volume',
  duration: 'Duration',
  style: 'Style explorer',
  strength: 'Strength',
  consistency: 'Consistency',
  pattern: 'Patterns',
  progression: 'Progression',
  endurance: 'Endurance',
};

const GROUP_ORDER: AwardGroup[] = ['milestones', 'volume', 'duration', 'style', 'strength', 'consistency', 'pattern', 'progression', 'endurance'];

export function computeAwards(history: WorkoutLog[], prHistory: PersonalRecord[], bodyweightLbs: number) {
  const streak = calcCurrentStreak(history.map((l) => l.date));
  const milestones: Award[] = computeMilestoneProgress(history.length, prHistory.length, streak).map((m) => ({
    id: m.id, group: 'milestones', icon: m.icon, name: m.name, description: m.description,
    current: m.current, target: m.target, earned: m.completed,
  }));
  const badges: Award[] = computeBadges(history, prHistory, bodyweightLbs || 160).map((b) => ({
    id: b.id, group: b.category, icon: b.icon, name: b.name, description: b.description,
    current: b.current, target: b.target, earned: b.earned,
  }));
  const all = [...milestones, ...badges];
  const groups = GROUP_ORDER.map((key) => ({ key, label: AWARD_GROUP_LABELS[key], items: all.filter((a) => a.group === key) }))
    .filter((g) => g.items.length > 0);

  const share = (a: Award) => (a.target > 0 ? Math.min(1, a.current / a.target) : 0);
  /** Earned first, then the closest to being earned. */
  const closest = [...all].sort((a, b) => (a.earned !== b.earned ? (a.earned ? -1 : 1) : share(b) - share(a)));

  return { all, groups, closest, earned: all.filter((a) => a.earned).length, total: all.length };
}
