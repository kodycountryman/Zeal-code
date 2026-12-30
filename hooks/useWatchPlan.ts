import { useMemo, useRef } from 'react';
import { getAgeFromDateOfBirth, useAppContext, useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { useRestTimeRemaining, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useSuggestedRun } from '@/hooks/useSuggestedRun';
import { useToday } from '@/hooks/useToday';
import { useTodayDuration } from '@/hooks/useTodayDuration';
import type { DayPrescription } from '@/services/planEngine';
import { maxHeartRateFor } from '@/services/heartSeries';
import { intervalSegments } from '@/services/intervalEngine';
import { useRunDock } from '@/services/runDock';
import { distanceText, runLine, runName, type SuggestedRun } from '@/services/runSuggestion';
import { runLabel } from '@/services/runWorkouts';
import { runStaysSmall, sideShown } from '@/services/sides';
import { arrangeToday, offTitle, type LiftState, type RunState } from '@/services/todayLayout';
import { runWalkSegments, watchSegment, watchSteps, WATCH_FORMAT, type WatchLift, type WatchPlan, type WatchRun } from '@/services/watchLink';
import { isTrainDay, nextPlannedRun, nextPlannedSession, nextTrainSession, planSession } from '@/services/workoutSession';
import { minutesLabel } from '@/utils/duration';
import { METERS_PER_MILE, type RunType, type RunUnits } from '@/types/run';

const splitOf = (name: string) => name.match(/\(([^)]+)\)/)?.[1] ?? name.trim();

/** The plan has two kinds of run that logged runs don't tell apart. */
const loggedType = (type: DayPrescription['run_type']): RunType =>
  type === 'threshold' || type === 'race_pace' ? 'tempo' : (type ?? 'easy') as RunType;

const NO_RUN: Omit<WatchRun, 'state' | 'title' | 'line' | 'small'> = {
  runType: 'free', meters: null, seconds: null, segments: [], openEnded: false, planId: null, planDayId: null,
};

function plannedRun(day: DayPrescription, units: RunUnits, planId: string | null): Omit<WatchRun, 'state'> {
  const curated = !!day.curated_kind;
  const title = day.event_milestone ?? (curated ? day.session_type : runLabel(day.run_type ?? 'easy'));
  const meters = day.target_distance_miles ? day.target_distance_miles * METERS_PER_MILE : null;
  return {
    title,
    line: [
      curated ? day.curated_distance_label : meters ? distanceText(meters, units) : undefined,
      day.target_duration ? `${day.target_duration} min` : undefined,
    ].filter(Boolean).join(' · '),
    small: `${title}${day.target_duration ? `, ${day.target_duration} min` : ''}`,
    runType: loggedType(day.run_type),
    meters,
    seconds: !meters && day.target_duration ? day.target_duration * 60 : null,
    segments: day.intervals ? intervalSegments(day.intervals).map(watchSegment) : [],
    openEnded: false,
    planId,
    planDayId: day.date,
  };
}

function suggestedRun(run: SuggestedRun, units: RunUnits): Omit<WatchRun, 'state'> {
  return {
    title: run.title,
    line: runLine(run, units),
    small: runName(run, units),
    runType: run.kind === 'long_run' || run.kind === 'tempo' ? run.kind : 'easy',
    meters: run.meters || null,
    seconds: run.walk ? run.minutes * 60 : null,
    ...(run.walk ? runWalkSegments(run.walk, units) : { segments: [], openEnded: false }),
    planId: null,
    planDayId: null,
  };
}

/**
 * Today as the watch shows it: the same day Home shows, with every set and every part of the run.
 * Home's own rules decide what leads (services/todayLayout), so the two always agree.
 */
export function useWatchPlan(acks: Record<string, number>, closed: string[]): WatchPlan {
  const ctx = useAppContext();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const { accent } = useZealTheme();
  const today = useToday();
  const minutes = useTodayDuration();
  const runLive = useRunDock((s) => s.live);
  const restRemaining = useRestTimeRemaining();
  const units = run.preferences.units;
  const side = sideShown(ctx.sides);

  const day = ctx.getTodayPrescription();
  const ownDay = ctx.getTodayRunPrescription();
  const workout = tracking.isWorkoutActive ? tracking.activeWorkout : tracking.currentGeneratedWorkout;
  const legDay = side === 'both' && /leg|lower|glute/i.test(day?.session_type ?? workout?.split ?? '');
  const suggested = useSuggestedRun(legDay);
  const doneToday = tracking.workoutHistory.find((l) => l.date === today) ?? null;
  const ranToday = run.runHistory.find((r) => r.date === today) ?? null;

  const steps = useMemo(
    () => (workout ? watchSteps(planSession(workout, tracking.previewSets, ctx.restBetweenSets, tracking.previewWarmups)) : []),
    [workout, tracking.previewSets, tracking.previewWarmups, ctx.restBetweenSets],
  );

  // Read when a rest starts, ends or is moved, not on every second of it.
  const restEnd = tracking.isRestActive && restRemaining > 0 ? Math.round(tracking.restEndsAtRef.current / 1000) : 0;
  const rest = useMemo(() => (restEnd ? { start: restEnd - Math.max(1, tracking.restTimeTotal), end: restEnd } : null), [restEnd, tracking.restTimeTotal]);
  // The clock runs from here, so it only changes when the workout starts or was paused.
  const start = useRef<number | null>(null);
  if (!tracking.isWorkoutActive) start.current = null;
  else {
    const at = Math.round(Date.now() / 1000 - tracking.workoutElapsedRef.current);
    if (start.current === null || Math.abs(at - start.current) > 3) start.current = at;
  }
  const startedAt = start.current;

  return useMemo<WatchPlan>(() => {
    // ── Lifting ──
    const planRun = day?.activity_type === 'run' ? day : null;
    const ownRun = ownDay && !ownDay.is_rest && (ownDay.activity_type === 'run' || ownDay.activity_type === 'cross_train') ? ownDay : null;
    const dueRun = ownRun ?? planRun;
    const event = !planRun ? day?.event_milestone : undefined;
    const mode: Exclude<LiftState, 'event'> = tracking.isWorkoutActive ? 'progress' : doneToday ? 'done' : day && !isTrainDay(day) ? 'rest' : 'ready';
    const nextLift = nextTrainSession(ctx.planSchedule, today);
    const name = splitOf(workout?.split ?? day?.session_type ?? '') || 'Workout';
    const count = workout?.workout.length ?? 0;
    const lift: WatchLift = {
      state: mode === 'rest' && event ? 'event' : mode,
      title: mode === 'done' && doneToday ? splitOf(doneToday.workoutName) : mode === 'rest' ? event ?? offTitle('lift', !!dueRun || !!ranToday) : name,
      line: mode === 'done' && doneToday ? `${minutesLabel(doneToday.duration)} · ${doneToday.totalSets} sets`
        : [`${minutes} min`, count ? `${count} exercises` : ''].filter(Boolean).join(' · '),
      small: mode === 'done' && doneToday ? `${splitOf(doneToday.workoutName)}, ${minutesLabel(doneToday.duration)}` : `${name}, ${minutes} min`,
      startedAt,
      steps,
      rest,
      autoRest: tracking.autoRestTimer,
    };

    // ── Running ──
    const nextRun = (ctx.activeRunPlan ? nextPlannedSession(ctx.runPlanSchedule, today) : null) ?? nextPlannedRun(ctx.planSchedule, today);
    const hasPlan = !!ctx.activeRunPlan || !!nextRun || !!planRun;
    const small = runStaysSmall(ctx.sides, run.runHistory.length > 0, hasPlan);
    const advice = !hasPlan && !small && side !== 'lift' ? suggested?.advice ?? null : null;
    const skipped = suggested?.size === 'none';
    const liftsToday = mode === 'progress' || mode === 'done' || (mode === 'ready' && !!day);
    const free = { ...NO_RUN, title: 'Free Run', line: 'As far as feels right', small: 'Start a run' };
    let runState: RunState;
    let theRun: Omit<WatchRun, 'state'>;
    if (runLive) {
      runState = 'live';
      theRun = { ...free, title: 'Run', line: 'Going on your iPhone', small: 'Going on your iPhone' };
    } else if (ranToday) {
      runState = 'done';
      const line = [ranToday.distanceMeters > 0 ? distanceText(ranToday.distanceMeters, units) : '', minutesLabel(ranToday.durationSeconds / 60)].filter(Boolean).join(' · ');
      const kind = ranToday.runType === 'tempo' || ranToday.runType === 'interval' || ranToday.runType === 'long_run' ? runLabel(ranToday.runType) : ranToday.runType === 'walk' ? 'Walk' : 'Run';
      theRun = { ...free, title: kind, line, small: `${kind}, ${line}` };
    } else if (dueRun) {
      runState = 'due';
      theRun = plannedRun(dueRun, units, (ownRun ? ctx.activeRunPlan?.id : ctx.activePlan?.id) ?? null);
    } else if (hasPlan) {
      runState = 'rest';
      theRun = { ...free, title: offTitle('run', liftsToday || !!event), line: nextRun ? `Next: ${nextRun.session_type}` : '' };
    } else if (advice && (advice.rest || skipped)) {
      runState = 'rest';
      theRun = { ...free, title: offTitle('run', skipped || liftsToday || !!event), line: `Tomorrow: ${runName(advice.rest ? advice.next : advice.run, units)}` };
    } else if (advice && !advice.rest) {
      runState = 'due';
      theRun = suggestedRun(advice.run, units);
    } else {
      runState = side === 'run' ? 'due' : 'none';
      theRun = free;
    }

    return {
      v: WATCH_FORMAT,
      sentAt: 0,
      date: today,
      side,
      accentHex: accent,
      units,
      maxHeartRate: maxHeartRateFor(getAgeFromDateOfBirth(ctx.dateOfBirth)),
      blocks: arrangeToday({ side, lift: lift.state, run: runState }),
      restLine: nextLift ? `Next: ${nextLift.session_type}, ${nextLift.target_duration} min` : theRun.line,
      lift,
      run: { ...theRun, state: runState },
      acks,
      closed: closed.slice(-20),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    day, ownDay, today, minutes, workout, steps, rest, startedAt, side, units, accent, runLive, doneToday, ranToday, suggested, acks, closed, tracking.isWorkoutActive,
    tracking.autoRestTimer, ctx.planSchedule, ctx.runPlanSchedule, ctx.activeRunPlan, ctx.activePlan, ctx.sides, ctx.dateOfBirth, run.runHistory.length,
  ]);
}
