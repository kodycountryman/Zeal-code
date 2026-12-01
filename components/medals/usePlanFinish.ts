import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useAppContext, type WorkoutPlan } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { PLAN_MEDAL_FAKE_PCT } from '@/constants/devFlags';
import { PLAN_MEDAL_TIERS, planProgress, tierForPct, tierLabel, usePlanMedalStore, type PlanMedalMode } from '@/services/planMedals';

/** Progress of a plan using the same rules the medal uses. */
export function usePlanProgressFn() {
  const ctx = useAppContext();
  const run = useRun();
  return useCallback(
    (plan: WorkoutPlan) => {
      const mode: PlanMedalMode = plan.mode === 'run' ? 'run' : plan.mode === 'hybrid' ? 'hybrid' : 'strength';
      const schedule = mode === 'run' ? ctx.runPlanSchedule : ctx.planSchedule;
      const runDates = new Set(run.runHistory.map((r) => r.date));
      let { done, total } = planProgress(mode, schedule, plan.completedDays, runDates);
      if (__DEV__ && PLAN_MEDAL_FAKE_PCT != null) {
        total = Math.max(total, 12);
        done = Math.round((PLAN_MEDAL_FAKE_PCT / 100) * total);
      }
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return { mode, done, total, pct };
    },
    [ctx.planSchedule, ctx.runPlanSchedule, run.runHistory],
  );
}

/**
 * "Finish plan": confirms, then ends the plan. At 70% or more done it awards a medal
 * (tier locked at this moment); below that the plan ends with no medal and a friendly message.
 */
export function usePlanFinish() {
  const ctx = useAppContext();
  const progressOf = usePlanProgressFn();
  const award = usePlanMedalStore((s) => s.award);

  return useCallback(
    (plan: WorkoutPlan, afterEnd?: () => void) => {
      const { mode, done, total, pct } = progressOf(plan);
      const tier = tierForPct(pct);
      const body = tier
        ? `You've done ${done} of ${total} days (${pct}%). That earns a ${tierLabel(tier)} medal.`
        : `You've done ${done} of ${total} days (${pct}%). Finish 70% next time to earn a Bronze medal.`;
      Alert.alert(tier ? 'Finish plan and claim your medal?' : 'End this plan?', body, [
        { text: 'Keep going', style: 'cancel' },
        {
          text: tier ? 'Finish plan' : 'End plan',
          onPress: () => {
            afterEnd?.();
            setTimeout(() => {
              if (tier) {
                award({
                  planId: plan.id,
                  planName: plan.name,
                  mode,
                  tier,
                  daysDone: done,
                  daysTotal: total,
                  pct,
                  finishedAt: new Date().toISOString(),
                });
              } else {
                Alert.alert('Plan ended', `Nice effort. Finish ${PLAN_MEDAL_TIERS[0].minPct}% of a plan to earn a Bronze medal.`);
              }
              // Run plans live in their own slot; saveActivePlan(null) would clear the workout plan instead.
              if (plan.mode === 'run') ctx.saveActiveRunPlan(null, null);
              else ctx.saveActivePlan(null, null);
            }, 450);
          },
        },
      ]);
    },
    [ctx, progressOf, award],
  );
}
