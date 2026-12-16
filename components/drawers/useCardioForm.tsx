import React, { useCallback, useEffect, useState } from 'react';
import { DateRow, FieldRow, GroupedSection, MenuRow, NotesRow } from '@/components/drawers/GroupedList';
import { notice, toast } from '@/components/ui';
import { useRun } from '@/context/RunContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { activityDef, type ActivityKind } from '@/services/activityKinds';
import { METERS_PER_KM, METERS_PER_MILE, type RunLog, type RunType } from '@/types/run';

// The cardio half of "Log Activity": run, walk, cycling, swimming, rowing and the rest.
// Run and walk are saved like a tracked run (history, weekly mileage, PRs, badges, Health).
// The others are saved as workout logs with a distance, so calendar, streak and score count them.

const RUN_TYPES: { value: RunType; label: string }[] = [
  { value: 'free', label: 'Free Run' },
  { value: 'easy', label: 'Easy Run' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'recovery', label: 'Recovery' },
  { value: 'race', label: 'Race' },
];

type Effort = 'easy' | 'good' | 'hard';
const EFFORTS: { key: Effort; label: string }[] = [
  { key: 'easy', label: 'Easy' },
  { key: 'good', label: 'Good' },
  { key: 'hard', label: 'Hard' },
];

const YARDS_TO_METERS = 0.9144;

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const atMidday = (d: Date) => { const o = new Date(d); o.setHours(12, 0, 0, 0); return o; };

/** "45:30", "1:05:10" or a plain number of minutes -> seconds (0 if it can't be read). */
function parseDuration(s: string): number {
  const t = s.trim();
  if (!t) return 0;
  if (!t.includes(':')) {
    const m = Number(t);
    return Number.isFinite(m) && m > 0 ? Math.round(m * 60) : 0;
  }
  const parts = t.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0) || parts.length > 3) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

function fmtClock(sec: number): string {
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const numberOrUndef = (s: string): number | undefined => {
  const n = Number(s.replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * State and fields for one cardio kind. `reset` clears the form (call when the drawer closes);
 * `save` returns true when it saved, so the drawer can close.
 */
export function useCardioForm(kind: ActivityKind, visible: boolean) {
  const run = useRun();
  const tracking = useWorkoutTracking();
  const def = activityDef(kind);

  const [distanceStr, setDistanceStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [date, setDate] = useState<Date>(() => new Date());
  const [runType, setRunType] = useState<RunType>('free');
  const [effort, setEffort] = useState<Effort | null>(null);
  const [caloriesStr, setCaloriesStr] = useState('');
  const [otherName, setOtherName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      setDistanceStr(''); setTimeStr(''); setDate(new Date()); setRunType('free'); setEffort(null);
      setCaloriesStr(''); setOtherName(''); setNotes(''); setSaving(false);
    }
  }, [visible]);

  // A different kind keeps the date, time and notes, but not a distance in another unit.
  useEffect(() => { setDistanceStr(''); }, [kind]);

  const imperial = run.preferences.units !== 'metric';
  const unit = def.distanceUnit === 'pool' ? (imperial ? 'yd' : 'm')
    : def.distanceUnit === 'row' ? 'm'
    : imperial ? 'mi' : 'km';
  const metersPerUnit = def.distanceUnit === 'pool' ? (imperial ? YARDS_TO_METERS : 1)
    : def.distanceUnit === 'row' ? 1
    : imperial ? METERS_PER_MILE : METERS_PER_KM;

  const distanceVal = numberOrUndef(distanceStr);
  const distanceMeters = distanceVal ? distanceVal * metersPerUnit : 0;
  const durationSeconds = parseDuration(timeStr);
  const isRun = kind === 'run' || kind === 'walk';

  // Runs and walks need a distance; the rest just need a time.
  const canSave = durationSeconds > 0 && (!isRun || distanceMeters > 0) && !saving;

  const pace = isRun && distanceMeters > 0 && durationSeconds > 0 ? durationSeconds / (distanceMeters / (imperial ? METERS_PER_MILE : METERS_PER_KM)) : 0;
  const footer = pace > 0
    ? `Average pace ${fmtClock(pace)} /${imperial ? 'mi' : 'km'}`
    : 'Enter your time like 28:45 or 1:05:10, or just minutes.';

  const save = useCallback(async (): Promise<boolean> => {
    if (!canSave) return false;
    // Today: it just ended. Another day: assume a midday start.
    const isToday = toYmd(date) === toYmd(new Date());
    const end = isToday ? new Date() : new Date(atMidday(date).getTime() + durationSeconds * 1000);
    const start = new Date(end.getTime() - durationSeconds * 1000);

    if (isRun) {
      if (run.status !== 'idle') {
        void notice('Finish your current run first', 'You have a run in progress. End it, then log this one.');
        return false;
      }
      setSaving(true);
      try {
        const paceMps = durationSeconds / distanceMeters;
        const log: RunLog = {
          id: `manual_${Date.now()}`,
          date: toYmd(start),
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          durationSeconds,
          pausedSeconds: 0,
          distanceMeters,
          averagePaceSecondsPerMeter: paceMps,
          bestPaceSecondsPerMeter: paceMps,
          elevationGainMeters: 0,
          elevationLossMeters: 0,
          route: [],
          splits: [],
          splitUnit: run.preferences.units,
          calories: numberOrUndef(caloriesStr) ?? null,
          averageHeartRate: null,
          maxHeartRate: null,
          runType: kind === 'walk' ? 'walk' : runType,
          source: 'manual',
          rating: null,
          feelingLevel: null,
          notes: notes.trim(),
          isManualLog: true,
        };
        const result = await run.saveRun(log);
        toast.success(
          result.newPRs.length > 0 ? 'Run logged: new PR' : kind === 'walk' ? 'Walk logged' : 'Run logged',
          `${(distanceMeters / (imperial ? METERS_PER_MILE : METERS_PER_KM)).toFixed(2)} ${imperial ? 'mi' : 'km'} · ${fmtClock(durationSeconds)}`,
        );
        return true;
      } finally {
        setSaving(false);
      }
    }

    const style = kind === 'other' ? (otherName.trim() || def.style || 'Cardio') : (def.style ?? 'Cardio');
    tracking.logPreviousWorkout({
      date: toYmd(start),
      style,
      duration: Math.max(1, Math.round(durationSeconds / 60)),
      effort: effort ?? undefined,
      calories: numberOrUndef(caloriesStr),
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      distanceMeters: distanceMeters > 0 ? distanceMeters : undefined,
      notes: notes.trim() || undefined,
      healthSport: def.health,
    });
    return true;
  }, [canSave, date, durationSeconds, isRun, run, distanceMeters, caloriesStr, kind, runType, notes, imperial, otherName, def, tracking, effort]);

  const content = (
    <>
      <GroupedSection title={def.label} footer={footer}>
        {kind === 'other' ? (
          <FieldRow label="Name" value={otherName} onChangeText={setOtherName} placeholder="Skiing, pickleball…" returnKeyType="done" />
        ) : null}
        {def.distance ? (
          <FieldRow
            label="Distance"
            unit={unit}
            value={distanceStr}
            onChangeText={setDistanceStr}
            placeholder="0.0"
            keyboardType="decimal-pad"
            returnKeyType="done"
          />
        ) : null}
        <FieldRow
          label={isRun ? 'Time' : 'Duration'}
          value={timeStr}
          onChangeText={setTimeStr}
          placeholder={isRun ? 'mm:ss' : 'minutes'}
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
        />
      </GroupedSection>

      <GroupedSection title="Details">
        <DateRow label="Date" value={date} onChange={setDate} maximumDate={new Date()} testID="log-activity-date" />
        {kind === 'run' ? (
          <MenuRow
            label="Type"
            options={RUN_TYPES.map((t) => ({ title: t.label }))}
            selectedIndex={RUN_TYPES.findIndex((t) => t.value === runType)}
            onSelect={(i) => setRunType(RUN_TYPES[i].value)}
            testID="log-run-type"
          />
        ) : null}
        {isRun ? null : (
          <MenuRow
            label="How it felt"
            placeholder="Optional"
            options={EFFORTS.map((e) => ({ title: e.label }))}
            selectedIndex={effort ? EFFORTS.findIndex((e) => e.key === effort) : -1}
            onSelect={(i) => setEffort(EFFORTS[i].key)}
          />
        )}
        <FieldRow label="Calories" unit="kcal" value={caloriesStr} onChangeText={setCaloriesStr} placeholder="Optional" keyboardType="number-pad" returnKeyType="done" />
      </GroupedSection>

      <GroupedSection title="Notes">
        <NotesRow value={notes} onChangeText={setNotes} placeholder="How did it go? (optional)" />
      </GroupedSection>
    </>
  );

  return { canSave, save, content };
}
