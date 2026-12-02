import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { ExpandRow, FieldRow, GroupedSection, NotesRow, OptionRow } from '@/components/drawers/GroupedList';
import { Drawer, notice, toast } from '@/components/ui';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { METERS_PER_KM, METERS_PER_MILE, type RunLog, type RunType } from '@/types/run';
import { ON_ACCENT, radius, text } from '@/theme';

// "Log a Run": add a run you did without Zeal (no GPS route). It goes through the same save path as a tracked run,
// so history, weekly totals, PRs, badges and Apple Health all pick it up.

interface Props {
  visible: boolean;
  onClose: () => void;
}

type DateMode = 'today' | 'yesterday' | 'custom';
type OpenRow = 'date' | 'type' | null;

const RUN_TYPES: { value: RunType; label: string }[] = [
  { value: 'free', label: 'Free Run' },
  { value: 'easy', label: 'Easy Run' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Intervals' },
  { value: 'recovery', label: 'Recovery' },
  { value: 'race', label: 'Race' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}
function formatDate(mode: DateMode, d: Date): string {
  if (mode === 'today') return 'Today';
  if (mode === 'yesterday') return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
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
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export default function LogRunDrawer({ visible, onClose }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const run = useRun();

  const [open, setOpen] = useState<OpenRow>(null);
  const [distanceStr, setDistanceStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [dateMode, setDateMode] = useState<DateMode>('today');
  const [customDate, setCustomDate] = useState<Date>(() => new Date());
  const [runType, setRunType] = useState<RunType>('free');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Fresh form each time the sheet closes.
  useEffect(() => {
    if (!visible) {
      setOpen(null);
      setDistanceStr('');
      setTimeStr('');
      setDateMode('today');
      setCustomDate(new Date());
      setRunType('free');
      setNotes('');
      setSaving(false);
    }
  }, [visible]);

  const units = run.preferences.units;
  const unitLabel = units === 'metric' ? 'km' : 'mi';
  const metersPerUnit = units === 'metric' ? METERS_PER_KM : METERS_PER_MILE;

  const date = useMemo(
    () => (dateMode === 'today' ? daysAgo(0) : dateMode === 'yesterday' ? daysAgo(1) : customDate),
    [dateMode, customDate],
  );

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
      const end = dateMode === 'today' ? new Date() : new Date(date.getTime() + durationSeconds * 1000);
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
  }, [canSave, run, dateMode, date, durationSeconds, distanceMeters, units, runType, notes, metersPerUnit, unitLabel, onClose]);

  const saveButton = (
    <DrawerHeaderButton title="Log it" kind="primary" tint={accent} onPress={handleSave} disabled={!canSave} testID="log-run-save">
      <TouchableOpacity
        onPress={handleSave}
        disabled={!canSave}
        activeOpacity={0.8}
        style={[styles.fallbackAction, { backgroundColor: accent, opacity: canSave ? 1 : 0.4 }]}
      >
        <Text style={[text.subhead, styles.fallbackText]}>Log it</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  const toggle = (row: Exclude<OpenRow, null>) => setOpen((cur) => (cur === row ? null : row));
  const typeLabel = RUN_TYPES.find((t) => t.value === runType)?.label ?? 'Free Run';

  return (
    <Drawer visible={visible} onClose={onClose} title="Log a Run" rightContent={saveButton} hasTextInput expand groupedBackground>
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
        <ExpandRow label="Date" value={formatDate(dateMode, customDate)} expanded={open === 'date'} onToggle={() => toggle('date')}>
          <OptionRow label="Today" selected={dateMode === 'today'} onPress={() => { setDateMode('today'); setOpen(null); }} />
          <OptionRow label="Yesterday" selected={dateMode === 'yesterday'} onPress={() => { setDateMode('yesterday'); setOpen(null); }} />
          <OptionRow label="Choose a date…" selected={dateMode === 'custom'} onPress={() => setDateMode('custom')} />
          {dateMode === 'custom' && (
            <View style={styles.pickerWrap}>
              <DateTimePicker
                value={customDate}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                maximumDate={new Date()}
                accentColor={accent}
                themeVariant={isDark ? 'dark' : 'light'}
                onChange={(_e, d) => { if (d) setCustomDate(d); }}
              />
            </View>
          )}
        </ExpandRow>
        <ExpandRow label="Type" value={typeLabel} expanded={open === 'type'} onToggle={() => toggle('type')}>
          {RUN_TYPES.map((t) => (
            <OptionRow key={t.value} label={t.label} selected={runType === t.value} onPress={() => { setRunType(t.value); setOpen(null); }} />
          ))}
        </ExpandRow>
      </GroupedSection>

      <GroupedSection title="Notes">
        <NotesRow value={notes} onChangeText={setNotes} placeholder="How did it go? (optional)" />
      </GroupedSection>
    </Drawer>
  );
}

const styles = StyleSheet.create({
  pickerWrap: { paddingHorizontal: 8, paddingBottom: 8, alignItems: 'center' },
  fallbackAction: { height: 32, paddingHorizontal: 14, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  fallbackText: { color: ON_ACCENT, fontWeight: '600' },
});
