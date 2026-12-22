// Turns a curated plan into the app's active-plan shapes (WorkoutPlan +
// GeneratedPlanSchedule), so Home, the Workout tab and the Run tab read it
// like any other plan. Day 1 of the plan lands on the start date.
import type { WorkoutPlan } from '@/context/AppContext';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import type { DayPrescription, GeneratedPlanSchedule, WeekSchedule } from '@/services/planEngine';
import type { PlanGoal, PlanPhase } from '@/services/planConstants';
import type { CuratedPlan, PlanSession, WeekPhase } from './types';

const PHASE: Record<WeekPhase, PlanPhase> = {
  Base: 'foundation', Build: 'build', Peak: 'peak', Deload: 'deload', Taper: 'taper', Race: 'test', Test: 'test',
};

const REST_NOTE = 'Rest day: walk, stretch or take it easy';

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const r = new Date(Date.UTC(y, m - 1, d) + days * 86_400_000);
  return `${r.getUTCFullYear()}-${String(r.getUTCMonth() + 1).padStart(2, '0')}-${String(r.getUTCDate()).padStart(2, '0')}`;
}

function dayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Which active-plan slot a plan goes in. Endurance plans share the run slot. */
export function planMode(plan: CuratedPlan): 'strength' | 'hybrid' | 'run' {
  if (plan.category === 'strength' || plan.category === 'bodybuilding') return 'strength';
  if (plan.category === 'hybrid') return 'hybrid';
  return 'run';
}

function styleFor(plan: CuratedPlan, s: PlanSession | null): string {
  if (!s) return '';
  if (s.kind === 'lift') return plan.category === 'bodybuilding' ? 'Bodybuilding' : 'Strength';
  if (s.kind === 'run') return 'Running';
  if (s.kind === 'swim') return 'Swim';
  if (s.kind === 'bike') return 'Cycling';
  if (s.kind === 'walk') return 'Walk';
  return plan.category === 'triathlon' ? 'Triathlon' : 'Cardio';
}

function runGoalFor(event: string | undefined): PlanGoal {
  if (event === '5K') return 'run_5k';
  if (event === '10K') return 'run_10k';
  if (event === 'Half Marathon') return 'run_half_marathon';
  if (event === 'Marathon') return 'run_marathon';
  return 'run_general';
}

function goalIdFor(plan: CuratedPlan): PlanGoal {
  switch (plan.category) {
    case 'strength': return 'build_strength';
    case 'bodybuilding': return 'build_muscle';
    case 'hybrid': return 'hybrid_lift_run';
    case 'running': return runGoalFor(plan.event);
    default: return 'improve_endurance';
  }
}

let nameCache: Map<string, string> | null = null;
export function exerciseName(id: string): string {
  if (!nameCache) nameCache = new Map(getZealExerciseDatabase().map((e) => [e.id, e.name]));
  return nameCache.get(id) ?? id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function toPrescription(plan: CuratedPlan, s: PlanSession | null, weekNumber: number, phase: WeekPhase, date: string, weekNote?: string): DayPrescription {
  const base: DayPrescription = {
    day_of_week: dayOfWeek(date),
    week_number: weekNumber,
    date,
    phase: PHASE[phase],
    style: styleFor(plan, s),
    session_type: s?.title ?? '',
    target_duration: s?.minutes ?? 0,
    session_minutes: s?.minutes ?? 0,
    volume_modifier: 1,
    intensity_modifier: 1,
    is_rest: !s,
    rest_suggestion: s ? '' : REST_NOTE,
    notes: s ? s.detail : (weekNote ?? ''),
    is_deload_week: phase === 'Deload',
    activity_type: !s ? 'rest' : s.kind === 'lift' ? 'strength' : s.kind === 'run' ? 'run' : 'cross_train',
    curated_kind: s?.kind,
  };
  if (!s) return base;
  if (s.kind === 'lift' && s.lifts) {
    base.curated_exercises = s.lifts.map((l) => ({
      exerciseId: l.id, name: exerciseName(l.id), sets: l.sets, reps: l.reps, rest_seconds: l.rest, ...(l.note ? { note: l.note } : {}),
      ...(l.percent !== undefined ? { percent: l.percent } : {}), ...(l.load !== undefined ? { load: l.load } : {}),
    }));
  }
  if (s.circuit) base.curated_circuit = true;
  if (s.kind === 'run') {
    base.run_type = s.runType ?? 'easy';
    if (s.distance !== undefined) base.target_distance_miles = s.distance;
    base.run_description = s.detail;
    if (s.intervals) {
      base.intervals = {
        warmup_minutes: s.intervals.warmupMinutes,
        cooldown_minutes: s.intervals.cooldownMinutes,
        repeats: s.intervals.sets.map((r) => ({
          count: r.count,
          work_seconds: r.workSeconds,
          work_distance_meters: r.workMeters,
          recovery_seconds: r.recoverSeconds,
          description: r.description,
        })),
      };
    }
  } else if (s.kind !== 'lift') {
    base.run_description = s.detail;
  }
  if (s.effort) base.curated_effort = s.effort;
  if (s.distance !== undefined && s.kind === 'swim') base.curated_distance_label = `${s.distance} yd`;
  else if (s.distance !== undefined) base.curated_distance_label = `${Number.isInteger(s.distance) ? s.distance : s.distance.toFixed(1)} mi`;
  return base;
}

export function buildCuratedSchedule(plan: CuratedPlan, startDate: string): GeneratedPlanSchedule {
  const weeks: WeekSchedule[] = plan.schedule.map((w, wi) => ({
    week_number: wi + 1,
    phase: PHASE[w.phase],
    phase_week: {
      week_number: wi + 1, phase: PHASE[w.phase], volume_level: w.phase === 'Deload' || w.phase === 'Taper' ? 'deload' : 'moderate',
      intensity_rpe: 7, volume_modifier: 1, intensity_modifier: 1, is_deload: w.phase === 'Deload', notes: w.note ?? '',
    },
    days: w.days.map((s, di) => toPrescription(plan, s, wi + 1, w.phase, addDays(startDate, wi * 7 + di), w.note)),
    is_deload: w.phase === 'Deload',
    notes: w.note ?? '',
  }));
  const all = weeks.flatMap((w) => w.days);
  return {
    weeks,
    total_training_days: all.filter((d) => !d.is_rest).length,
    total_rest_days: all.filter((d) => d.is_rest).length,
    phases_used: [...new Set(weeks.map((w) => w.phase))],
  };
}

export function buildCuratedActivePlan(plan: CuratedPlan, startDate: string, experienceLevel: string): { plan: WorkoutPlan; schedule: GeneratedPlanSchedule } {
  const schedule = buildCuratedSchedule(plan, startDate);
  const mode = planMode(plan);
  const liftStyle = plan.category === 'bodybuilding' ? 'Bodybuilding' : 'Strength';
  const active: WorkoutPlan = {
    id: `curated_${plan.id}_${Date.now()}`,
    name: plan.name,
    goal: plan.goal,
    goalId: goalIdFor(plan),
    style: mode === 'run' ? 'Running' : mode === 'hybrid' ? 'Hybrid' : liftStyle,
    event: plan.event ? [plan.event] : [],
    daysPerWeek: plan.daysPerWeek,
    sessionDuration: plan.sessionMinutes,
    trainingSplit: plan.name,
    experienceLevel,
    planLength: plan.weeks,
    startDate,
    endDate: addDays(startDate, plan.weeks * 7 - 1),
    createdAt: new Date().toISOString(),
    active: true,
    schedule,
    missedDays: [],
    completedDays: [],
    mode,
    curatedPlanId: plan.id,
    ...(mode === 'hybrid' ? { runGoalId: runGoalFor(plan.event), strengthStyle: 'Strength', strengthSplit: plan.name } : {}),
  };
  return { plan: active, schedule };
}
