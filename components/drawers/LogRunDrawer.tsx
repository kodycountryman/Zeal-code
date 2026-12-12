import React, { useCallback, useEffect, useState } from 'react';
import { DateRow, FieldRow, GroupedSection, MenuRow, NotesRow } from '@/components/drawers/GroupedList';
import { Drawer, notice, toast } from '@/components/ui';
import { useRun } from '@/context/RunContext';
import { METERS_PER_KM, METERS_PER_MILE, type RunLog, type RunType } from '@/types/run';

// "Log a Run": add a run you did without Zeal (no GPS route). It goes through the same save path as a tracked run,
// so history, weekly totals, PRs, badges and Apple Health all pick it up.

interface Props {
  visible: boolean;
  onClose: () => void;
}

const RUN_TYPES: { value: RunType; label: string }[] = [
  { value: 'free', label: 'Free Run' },
  { value: 'easy', label: 'Easy Run' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'recovery', label: 'Recovery' },
  { value: 'race', label: 'Race' },
  { value: 'walk', label: 'Walk' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function atMidday(d: Date): Date {
  const out = new Date(d);
  out.setHours(12, 0, 0, 0);
  return out;
}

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

export default function LogRunDrawer({ visible, onClose }: Props) {
  const run = useRun();

  const [distanceStr, setDistanceStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [date, setDate] = useState<Date>(() => new Date());
  const [runType, setRunType] = useState<RunType>('free');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Fresh form each time the sheet closes.
  useEffect(() => {
    if (!visible) {
      setDistanceStr('');
      setTimeStr('');
      setDate(new Date());
      setRunType('free');
      setNotes('');
      setSaving(false);
    }
  }, [visible]);

  const units = run.preferences.units;
  const unitLabel = units === 'metric' ? 'km' : 'mi';
  const metersPerUnit = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;

  const distanceVal = Number(distanceStr.replace(',', '.'));
  const distanceMeters = Number.isFinite(distanceVal) && distanceVal > 0 ? distanceVal * metersPerUnit : 0;
  const durationSeconds = parseDuration(timeStr);
  const canSave = distanceMeters > 0 && durationSeconds > 0 && !saving;
  const pace = distanceMeters > 0 && durationSeconds > 0 ? durationSeconds / (distanceMeters / metersPerUnit) : 0;

  const handleSave = useCallback(async () => {
    if (!canSave) return;
    if (run.status !== 'idle') {
      void notice('Finish your current run first', 'You have a run in progress. End it, then log this one.');
      return;
    }
    setSaving(true);
    try {
      // Today: the run just ended. Other days: assume a midday start.
      const isToday = toYmd(date) === toYmd(new Date());
      const end = isToday ? new Date() : new Date(atMidday(date).getTime() + durationSeconds * 1000);
      const start = new Date(end.getTime() - durationSeconds * 1000);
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
        splitUnit: units,
        calories: null,
        averageHeartRate: null,
        maxHeartRate: null,
        runType,
        source: 'manual',
        rating: null,
        feelingLevel: null,
        notes: notes.trim(),
        isManualLog: true,
      };
      const result = await run.saveRun(log);
      toast.success(
        result.newPRs.length > 0 ? 'Run logged: new PR' : 'Run logged',
        `${(distanceMeters / metersPerUnit).toFixed(2)} ${unitLabel} · ${fmtClock(durationSeconds)}`,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }, [canSave, run, date, durationSeconds, distanceMeters, units, runType, notes, metersPerUnit, unitLabel, onClose]);

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title="Log a Run"
      resizable
      hasTextInput
      onDone={handleSave}
      doneDisabled={!canSave}
      doneTestID="log-run-save"
    >
      <GroupedSection
        title="Run"
        footer={pace > 0 ? `Average pace ${fmtClock(pace)} /${unitLabel}` : `Enter the distance and your time (like 28:45 or 1:05:10).`}
      >
        <FieldRow
          label="Distance"
          unit={unitLabel}
          value={distanceStr}
          onChangeText={setDistanceStr}
          placeholder="0.0"
          keyboardType="decimal-pad"
          returnKeyType="done"
        />
        <FieldRow
          label="Time"
          value={timeStr}
          onChangeText={setTimeStr}
          placeholder="mm:ss"
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
        />
      </GroupedSection>

      <GroupedSection title="Details">
        <DateRow label="Date" value={date} onChange={setDate} maximumDate={new Date()} testID="log-run-date" />
        <MenuRow
          label="Type"
          options={RUN_TYPES.map((t) => ({ title: t.label }))}
          selectedIndex={RUN_TYPES.findIndex((t) => t.value === runType)}
          onSelect={(i) => setRunType(RUN_TYPES[i].value)}
          testID="log-run-type"
        />
      </GroupedSection>

      <GroupedSection title="Notes">
        <NotesRow value={notes} onChangeText={setNotes} placeholder="How did it go? (optional)" />
      </GroupedSection>
    </Drawer>
  );
}
