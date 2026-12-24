import React, { useMemo } from 'react';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useAppContext, useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import type { DayPrescription } from '@/services/planEngine';
import { PHASE_DISPLAY_NAMES } from '@/services/planConstants';
import type { PlanPhase } from '@/services/planConstants';
import { formatPace } from '@/services/runTrackingService';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';
import { SEMANTIC } from '@/theme/color';
import PlanPhotoHero from '@/components/plan/PlanPhotoHero';
import { planPhoto } from '@/components/plan/planPhotos';
import { TravelRow } from '@/components/drawers/TravelDrawer';
import { usePlanFinish } from '@/components/medals/usePlanFinish';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelectDay: (day: DayPrescription) => void;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toTitle(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatDistance(miles: number | undefined, units: 'imperial' | 'metric'): string | null {
  if (!miles || miles <= 0) return null;
  if (units === 'metric') return `${((miles * METERS_PER_MILE) / METERS_PER_KM).toFixed(1)} km`;
  return `${miles.toFixed(miles >= 10 && Number.isInteger(miles) ? 0 : 1)} mi`;
}

function formatPaceRange(day: DayPrescription, units: 'imperial' | 'metric'): string | null {
  if (!day.target_pace_min_sec_per_mile || !day.target_pace_max_sec_per_mile) return null;
  if (units === 'metric') {
    const min = day.target_pace_min_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    const max = day.target_pace_max_sec_per_mile * (METERS_PER_KM / METERS_PER_MILE);
    return min === max ? `${formatPace(min)}/km` : `${formatPace(min)}-${formatPace(max)}/km`;
  }
  if (day.target_pace_min_sec_per_mile === day.target_pace_max_sec_per_mile) return `${formatPace(day.target_pace_min_sec_per_mile)}/mi`;
  return `${formatPace(day.target_pace_min_sec_per_mile)}-${formatPace(day.target_pace_max_sec_per_mile)}/mi`;
}

export default function RunActivePlanDrawer({ visible, onClose, onSelectDay }: Props) {
  const { colors } = useZealTheme();
  const ctx = useAppContext();
  const run = useRun();
  const plan = ctx.activeRunPlan;
  const finishPlan = usePlanFinish();
  const schedule = ctx.runPlanSchedule;
  const today = useMemo(() => todayStr(), []);

  const runDays = useMemo(
    () => (schedule?.weeks ?? []).flatMap(week => week.days).filter(day => day.activity_type === 'run' && !day.is_rest),
    [schedule],
  );

  const completedRunDates = useMemo(() => new Set(run.runHistory.map(log => log.date)), [run.runHistory]);
  const completedPlanRunCount = runDays.filter(day => completedRunDates.has(day.date)).length;
  const nextRun = runDays.find(day => day.date >= today && !completedRunDates.has(day.date)) ?? runDays[0] ?? null;

  if (!plan || !schedule) {
    return (
      <Drawer visible={visible} onClose={onClose} title="Run Plan" stackBehavior="push" groupedBackground>
        <EmptyState icon="figure-run" title="No active run plan found." />
      </Drawer>
    );
  }

  return (
    <Drawer visible={visible} onClose={onClose} title={plan.curatedPlanId && plan.style !== 'Running' ? 'Plan' : 'Run Plan'} stackBehavior="push" groupedBackground>
      <PlanPhotoHero source={planPhoto(plan)} title={plan.name ?? 'Active running schedule'} />
      <GroupedSection>
        <ListRow label="Runs done" value={`${completedPlanRunCount} of ${runDays.length}`} />
        <ListRow
          label="Next run"
          value={nextRun ? formatDistance(nextRun.target_distance_miles, run.preferences.units) ?? '--' : '--'}
        />
      </GroupedSection>

      <GroupedSection>
        {plan.pausedAt || plan.is75Hard || plan.endDate < today ? null : <TravelRow />}
        <ListRow
          label="Finish Plan"
          icon="trophy"
          iconColor={SEMANTIC.success}
          onPress={() => finishPlan(plan, onClose)}
          testID="run-plan-finish-button"
        />
      </GroupedSection>

      {schedule.weeks.map((week) => {
        const phaseLabel = PHASE_DISPLAY_NAMES[week.phase as PlanPhase] ?? week.phase;
        return (
          <GroupedSection key={week.week_number} title={`Week ${week.week_number} · ${phaseLabel}`}>
            {week.days.map((day) => {
              const isRun = day.activity_type === 'run' && !day.is_rest;
              // Curated endurance plans also have swim, bike and walk days.
              const isOther = !day.is_rest && day.activity_type === 'cross_train';
              // A run logged on a rest day doesn't turn the rest day into a finished session.
              const isComplete = isRun && completedRunDates.has(day.date);
              const distance = isOther ? day.curated_distance_label : formatDistance(day.target_distance_miles, run.preferences.units);
              const pace = formatPaceRange(day, run.preferences.units);
              return (
                <ListRow
                  key={day.date}
                  icon={isComplete ? 'check' : isRun ? 'person-standing' : isOther ? 'activity' : 'moon'}
                  iconColor={isComplete ? SEMANTIC.success : isRun || isOther ? SEMANTIC.info : colors.textMuted}
                  label={isRun
                    ? day.run_description || `${toTitle(day.run_type ?? 'easy')} Run`
                    : isOther ? `${day.session_type}: ${day.run_description ?? ''}`
                    : day.rest_suggestion || 'Rest Day'}
                  subtitle={[formatDateLabel(day.date), distance, pace].filter(Boolean).join(' • ')}
                  value={day.date === today ? 'Today' : undefined}
                  chevron={isRun}
                  onPress={isRun ? () => onSelectDay(day) : undefined}
                />
              );
            })}
          </GroupedSection>
        );
      })}
    </Drawer>
  );
}
