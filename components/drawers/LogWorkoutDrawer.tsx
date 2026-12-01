import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Pressable, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { PlatformIcon } from '@/components/PlatformIcon';
import {
  GroupedSection,
  ListRow,
  ExpandRow,
  OptionRow,
  FieldRow,
  NotesRow,
} from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { WORKOUT_STYLE_KEYS, MUSCLE_GROUPS } from '@/constants/workoutStyles';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { FONT, IOS_TEXT } from '@/constants/typography';

// ─────────────────────────────────────────────────────────────────
// "Log a Workout" — add a workout you did outside Zeal.
//
// Required: activity + duration. Everything else is optional: how it felt,
// exercises (counts toward volume/PRs), and a "More details" group (muscles,
// times, distance, calories, heart rate, notes). One screen, grouped-list
// layout; exercises open as a second step inside the same sheet.
// ─────────────────────────────────────────────────────────────────

interface Props {
  visible: boolean;
  onClose: () => void;
}

type View_ = 'main' | 'exercises' | 'pick';
type Effort = 'easy' | 'good' | 'hard';
type DateMode = 'today' | 'yesterday' | 'custom';
type OpenRow = 'activity' | 'date' | 'duration' | 'muscles' | 'start' | 'end' | null;

interface SetEntry { weight: string; reps: string }
interface ExerciseEntry { key: string; name: string; muscle: string; sets: SetEntry[] }

const QUICK_DURATIONS = [20, 30, 45, 60, 90];
const EFFORTS: { key: Effort; label: string; detail: string }[] = [
  { key: 'easy', label: 'Easy', detail: 'Could have done more' },
  { key: 'good', label: 'Good', detail: 'A solid session' },
  { key: 'hard', label: 'Hard', detail: 'Pushed to the limit' },
];

/** YYYY-MM-DD for a given Date, in local time. */
function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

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

function formatTime(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

function parseNumberOrUndef(s: string): number | undefined {
  if (s.trim() === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Exercise-database muscle id → the broad names the rest of the app uses. */
function broadMuscle(id: string | undefined): string {
  switch (id) {
    case 'chest': case 'upper_chest': case 'lower_chest': return 'Chest';
    case 'front_delt': case 'side_delt': return 'Shoulders';
    case 'rear_delt': return 'Rear Delts';
    case 'lats': return 'Lats';
    case 'upper_back': case 'lower_back': case 'rhomboids': return 'Back';
    case 'traps': return 'Traps';
    case 'biceps': return 'Biceps';
    case 'triceps': return 'Triceps';
    case 'forearms': return 'Forearms';
    case 'core': case 'obliques': case 'transverse_abdominis': return 'Core';
    case 'quads': return 'Quads';
    case 'hamstrings': return 'Hamstrings';
    case 'glutes': return 'Glutes';
    case 'calves': return 'Calves';
    default: return id ? id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ') : 'Full body';
  }
}

export default function LogWorkoutDrawer({ visible, onClose }: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const tracking = useWorkoutTracking();
  const run = useRun();

  const [view, setView] = useState<View_>('main');
  const [open, setOpen] = useState<OpenRow>(null);
  const [showMore, setShowMore] = useState(false);

  const [style, setStyle] = useState<string | null>(null);
  const [dateMode, setDateMode] = useState<DateMode>('today');
  const [customDate, setCustomDate] = useState<Date>(() => new Date());
  const [durationMin, setDurationMin] = useState<number>(45);
  const [effort, setEffort] = useState<Effort | null>(null);
  const [exercises, setExercises] = useState<ExerciseEntry[]>([]);
  const [search, setSearch] = useState('');

  const [muscles, setMuscles] = useState<string[]>([]);
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState<Date | null>(null);
  const [distanceStr, setDistanceStr] = useState('');
  const [caloriesStr, setCaloriesStr] = useState('');
  const [avgHrStr, setAvgHrStr] = useState('');
  const [maxHrStr, setMaxHrStr] = useState('');
  const [notes, setNotes] = useState('');

  // Fresh form each time the sheet opens.
  useEffect(() => {
    if (!visible) {
      setView('main');
      setOpen(null);
      setShowMore(false);
      setStyle(null);
      setDateMode('today');
      setCustomDate(new Date());
      setDurationMin(45);
      setEffort(null);
      setExercises([]);
      setSearch('');
      setMuscles([]);
      setStartTime(null);
      setEndTime(null);
      setDistanceStr('');
      setCaloriesStr('');
      setAvgHrStr('');
      setMaxHrStr('');
      setNotes('');
    }
  }, [visible]);

  const date = useMemo(
    () => (dateMode === 'today' ? daysAgo(0) : dateMode === 'yesterday' ? daysAgo(1) : customDate),
    [dateMode, customDate],
  );

  const distanceUnit: 'mi' | 'km' = run.preferences.units === 'metric' ? 'km' : 'mi';
  const metersPerUnit = distanceUnit === 'km' ? METERS_PER_KM : METERS_PER_MILE;

  const canSave = !!style && durationMin > 0;
  const toggleOpen = useCallback((row: Exclude<OpenRow, null>) => {
    setOpen((cur) => (cur === row ? null : row));
  }, []);

  const handleSave = useCallback(() => {
    if (!canSave || !style) return;

    // Combine the chosen date with any picked start/end clock times.
    const buildIso = (t: Date | null): string | undefined => {
      if (!t) return undefined;
      const combined = new Date(date);
      combined.setHours(t.getHours(), t.getMinutes(), 0, 0);
      return combined.toISOString();
    };
    const distanceVal = parseNumberOrUndef(distanceStr);

    tracking.logPreviousWorkout({
      date: toYmd(date),
      style,
      duration: durationMin,
      effort: effort ?? undefined,
      muscleGroups: muscles,
      exercises: exercises
        .map((e) => ({
          name: e.name,
          muscleGroup: e.muscle,
          sets: e.sets
            .map((st) => ({ weight: parseNumberOrUndef(st.weight) ?? 0, reps: parseNumberOrUndef(st.reps) ?? 0 }))
            .filter((st) => st.reps > 0),
        }))
        .filter((e) => e.sets.length > 0),
      calories: parseNumberOrUndef(caloriesStr),
      startTime: buildIso(startTime),
      endTime: buildIso(endTime),
      averageHeartRate: parseNumberOrUndef(avgHrStr),
      maxHeartRate: parseNumberOrUndef(maxHrStr),
      distanceMeters: distanceVal !== undefined ? distanceVal * metersPerUnit : undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  }, [
    canSave, style, date, durationMin, effort, muscles, exercises, distanceStr, metersPerUnit,
    caloriesStr, startTime, endTime, avgHrStr, maxHrStr, notes, tracking, onClose,
  ]);

  // ── Exercises step helpers ──
  const updateSet = (key: string, i: number, patch: Partial<SetEntry>) =>
    setExercises((list) =>
      list.map((e) => (e.key === key ? { ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : e)),
    );
  const addSet = (key: string) =>
    setExercises((list) =>
      list.map((e) => {
        if (e.key !== key) return e;
        const last = e.sets[e.sets.length - 1];
        return { ...e, sets: [...e.sets, { weight: last?.weight ?? '', reps: last?.reps ?? '' }] };
      }),
    );
  const removeExercise = (key: string) => setExercises((list) => list.filter((e) => e.key !== key));

  const searchResults = useMemo(() => {
    if (view !== 'pick') return [];
    const q = search.trim().toLowerCase();
    const db = getZealExerciseDatabase();
    const picked = new Set(exercises.map((e) => e.name));
    return db
      .filter((e) => !picked.has(e.name) && (q === '' || e.name.toLowerCase().includes(q)))
      .slice(0, 40);
  }, [view, search, exercises]);

  const exerciseSummary = exercises.length === 0
    ? 'Optional'
    : `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'}`;

  // ── Header ──
  const saveButton = (
    <DrawerHeaderButton title="Log it" kind="primary" tint={accent} onPress={handleSave} disabled={!canSave} testID="log-workout-save">
      <TouchableOpacity
        onPress={handleSave}
        disabled={!canSave}
        activeOpacity={0.8}
        style={[styles.fallbackAction, { backgroundColor: accent, opacity: canSave ? 1 : 0.4 }]}
      >
        <Text style={styles.fallbackActionText}>Log it</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  );
  const doneButton = (
    <DrawerHeaderButton title="Done" kind="primary" tint={accent} onPress={() => setView('main')}>
      <TouchableOpacity onPress={() => setView('main')} activeOpacity={0.8} style={[styles.fallbackAction, { backgroundColor: accent }]}>
        <Text style={styles.fallbackActionText}>Done</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  const header =
    view === 'main' ? (
      <DrawerHeader title="Log a Workout" onClose={onClose} rightContent={saveButton} />
    ) : view === 'exercises' ? (
      <DrawerHeader title="Exercises" onBack={() => setView('main')} rightContent={doneButton} />
    ) : (
      <DrawerHeader title="Add Exercise" onBack={() => { setSearch(''); setView('exercises'); }} />
    );

  const pickerTheme = isDark ? 'dark' : 'light';

  return (
    <BaseDrawer visible={visible} onClose={onClose} header={header} hasTextInput expand backgroundColor={colors.background}>
      <View style={styles.content}>
        {view === 'main' && (
          <>
            <GroupedSection
              title="Workout"
              footer={!style ? 'Choose an activity to log this workout.' : undefined}
            >
              <ExpandRow
                label="Activity"
                value={style ?? 'Choose'}
                expanded={open === 'activity'}
                onToggle={() => toggleOpen('activity')}
                testID="log-workout-activity"
              >
                {WORKOUT_STYLE_KEYS.map((s) => (
                  <OptionRow
                    key={s}
                    label={s}
                    selected={style === s}
                    onPress={() => { setStyle(s); setOpen(null); }}
                  />
                ))}
              </ExpandRow>

              <ExpandRow
                label="Date"
                value={formatDate(dateMode, customDate)}
                expanded={open === 'date'}
                onToggle={() => toggleOpen('date')}
              >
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
                      themeVariant={pickerTheme}
                      onChange={(_e, d) => { if (d) setCustomDate(d); }}
                    />
                  </View>
                )}
              </ExpandRow>

              <ExpandRow
                label="Duration"
                value={formatDuration(durationMin)}
                expanded={open === 'duration'}
                onToggle={() => toggleOpen('duration')}
                testID="log-workout-duration"
              >
                <View style={styles.quickRow}>
                  {QUICK_DURATIONS.map((m) => {
                    const on = durationMin === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setDurationMin(m)}
                        style={[styles.quickPill, { backgroundColor: on ? accent : colors.cardSecondary }]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                      >
                        <Text style={[styles.quickPillText, { color: on ? '#fff' : colors.text }]}>{m}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.pickerWrap}>
                  <DateTimePicker
                    value={new Date(2000, 0, 1, Math.floor(durationMin / 60), durationMin % 60)}
                    mode="countdown"
                    minuteInterval={5}
                    themeVariant={pickerTheme}
                    onChange={(_e, d) => {
                      if (!d) return;
                      const total = d.getHours() * 60 + d.getMinutes();
                      if (total > 0) setDurationMin(total);
                    }}
                  />
                </View>
              </ExpandRow>
            </GroupedSection>

            <GroupedSection title="How it felt" footer="Optional. Used for your training score.">
              {EFFORTS.map((e) => (
                <OptionRow
                  key={e.key}
                  label={e.label}
                  detail={e.detail}
                  selected={effort === e.key}
                  onPress={() => setEffort((cur) => (cur === e.key ? null : e.key))}
                />
              ))}
            </GroupedSection>

            <GroupedSection
              footer="Add exercises, sets and weights to count this toward your volume and PRs."
            >
              <ListRow label="Exercises" value={exerciseSummary} chevron onPress={() => setView('exercises')} testID="log-workout-exercises" />
            </GroupedSection>

            <GroupedSection>
              <ListRow
                label="More details"
                chevron={showMore ? 'up' : 'down'}
                onPress={() => setShowMore((v) => !v)}
              />
            </GroupedSection>

            {showMore && (
              <>
                <GroupedSection title="Muscles trained">
                  <ExpandRow
                    label="Muscles"
                    value={muscles.length === 0 ? 'None' : muscles.length <= 2 ? muscles.join(', ') : `${muscles.length} selected`}
                    expanded={open === 'muscles'}
                    onToggle={() => toggleOpen('muscles')}
                  >
                    {MUSCLE_GROUPS.map((m) => (
                      <OptionRow
                        key={m}
                        label={m}
                        selected={muscles.includes(m)}
                        onPress={() => setMuscles((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))}
                      />
                    ))}
                  </ExpandRow>
                </GroupedSection>

                <GroupedSection title="Time" footer="Optional. Duration above is what counts.">
                  <ExpandRow
                    label="Start"
                    value={startTime ? formatTime(startTime) : 'None'}
                    expanded={open === 'start'}
                    onToggle={() => { toggleOpen('start'); if (!startTime) setStartTime(new Date()); }}
                  >
                    <View style={styles.pickerWrap}>
                      <DateTimePicker
                        value={startTime ?? new Date()}
                        mode="time"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        themeVariant={pickerTheme}
                        onChange={(_e, d) => { if (d) setStartTime(d); }}
                      />
                    </View>
                  </ExpandRow>
                  <ExpandRow
                    label="End"
                    value={endTime ? formatTime(endTime) : 'None'}
                    expanded={open === 'end'}
                    onToggle={() => { toggleOpen('end'); if (!endTime) setEndTime(new Date()); }}
                  >
                    <View style={styles.pickerWrap}>
                      <DateTimePicker
                        value={endTime ?? new Date()}
                        mode="time"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        themeVariant={pickerTheme}
                        onChange={(_e, d) => { if (d) setEndTime(d); }}
                      />
                    </View>
                  </ExpandRow>
                </GroupedSection>

                <GroupedSection title="Numbers">
                  <FieldRow label="Distance" unit={distanceUnit} value={distanceStr} onChangeText={setDistanceStr} placeholder="0.0" keyboardType="decimal-pad" />
                  <FieldRow label="Calories" unit="kcal" value={caloriesStr} onChangeText={setCaloriesStr} placeholder="0" keyboardType="number-pad" />
                  <FieldRow label="Avg heart rate" unit="bpm" value={avgHrStr} onChangeText={setAvgHrStr} placeholder="—" keyboardType="number-pad" />
                  <FieldRow label="Max heart rate" unit="bpm" value={maxHrStr} onChangeText={setMaxHrStr} placeholder="—" keyboardType="number-pad" />
                </GroupedSection>

                <GroupedSection title="Notes">
                  <NotesRow value={notes} onChangeText={setNotes} placeholder="How did it go?" />
                </GroupedSection>
              </>
            )}
          </>
        )}

        {view === 'exercises' && (
          <>
            {exercises.length === 0 && (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                No exercises yet. Add what you did and it will count toward your volume and personal records.
              </Text>
            )}
            {exercises.map((ex) => (
              <GroupedSection key={ex.key} title={ex.name}>
                {ex.sets.map((st, i) => (
                  <View key={i} style={styles.setRow}>
                    <Text style={[styles.setLabel, { color: colors.textSecondary }]}>Set {i + 1}</Text>
                    <View style={{ flex: 1 }} />
                    <TextInput
                      value={st.weight}
                      onChangeText={(t) => updateSet(ex.key, i, { weight: t })}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      selectionColor={colors.text}
                      style={[styles.setInput, { color: colors.text, backgroundColor: colors.cardSecondary }]}
                      accessibilityLabel={`Set ${i + 1} weight`}
                    />
                    <Text style={[styles.setUnit, { color: colors.textSecondary }]}>lb ×</Text>
                    <TextInput
                      value={st.reps}
                      onChangeText={(t) => updateSet(ex.key, i, { reps: t })}
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      selectionColor={colors.text}
                      style={[styles.setInput, { color: colors.text, backgroundColor: colors.cardSecondary }]}
                      accessibilityLabel={`Set ${i + 1} reps`}
                    />
                    <Text style={[styles.setUnit, { color: colors.textSecondary }]}>reps</Text>
                  </View>
                ))}
                <ListRow
                  label="Add set"
                  icon="plus"
                  onPress={() => addSet(ex.key)}
                />
                <ListRow label="Remove exercise" icon="trash" destructive onPress={() => removeExercise(ex.key)} />
              </GroupedSection>
            ))}
            <GroupedSection>
              <ListRow label="Add exercise" icon="plus" onPress={() => setView('pick')} testID="log-workout-add-exercise" />
            </GroupedSection>
          </>
        )}

        {view === 'pick' && (
          <>
            <GroupedSection>
              <View style={styles.searchRow}>
                <PlatformIcon name="search" size={16} color={colors.textMuted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search exercises"
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.text}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={[styles.searchInput, { color: colors.text }]}
                />
              </View>
            </GroupedSection>
            <GroupedSection>
              {searchResults.map((e) => (
                <OptionRow
                  key={e.id}
                  label={e.name}
                  detail={broadMuscle(e.primary_muscles[0])}
                  selected={false}
                  onPress={() => {
                    setExercises((list) => [
                      ...list,
                      {
                        key: `${e.id}-${Date.now()}`,
                        name: e.name,
                        muscle: broadMuscle(e.primary_muscles[0]),
                        sets: [{ weight: '', reps: '' }, { weight: '', reps: '' }, { weight: '', reps: '' }],
                      },
                    ]);
                    setSearch('');
                    setView('exercises');
                  }}
                />
              ))}
            </GroupedSection>
          </>
        )}
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24 },
  pickerWrap: { paddingHorizontal: 8, paddingBottom: 8, alignItems: 'center' },
  quickRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  quickPill: { minWidth: 48, height: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  quickPillText: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  empty: { ...IOS_TEXT.subheadline, ...FONT.regular, marginHorizontal: 16, marginBottom: 20, textAlign: 'center' },
  setRow: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  setLabel: { ...IOS_TEXT.body, ...FONT.regular },
  setInput: { width: 64, height: 34, borderRadius: 10, textAlign: 'center', ...IOS_TEXT.body, ...FONT.medium, padding: 0 },
  setUnit: { ...IOS_TEXT.subheadline, ...FONT.regular },
  searchRow: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, ...IOS_TEXT.body, ...FONT.regular, paddingVertical: 10 },
  fallbackAction: { height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fallbackActionText: { color: '#fff', ...IOS_TEXT.subheadline, ...FONT.semibold },
});
