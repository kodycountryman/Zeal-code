import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Drawer } from '@/components/ui';
import WheelPicker from '@/components/WheelPicker';
import { PlatformIcon } from '@/components/PlatformIcon';
import {
  GroupedSection,
  ListRow,
  ExpandRow,
  OptionRow,
  FieldRow,
  NotesRow,
  MenuRow,
  DateRow,
} from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { onFill } from '@/theme/packs';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import { WORKOUT_STYLE_KEYS, MUSCLE_GROUPS } from '@/constants/workoutStyles';
import { getZealExerciseDatabase } from '@/mocks/exerciseDatabase';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { useCardioForm } from '@/components/drawers/useCardioForm';
import { ACTIVITIES, type ActivityKind } from '@/services/activityKinds';
import { lbUnit } from '@/services/dumbbells';
import { FONT, IOS_TEXT } from '@/theme/type';
import { radiusStep } from '@/theme/shape';

// ─────────────────────────────────────────────────────────────────
// "Log Activity" — add a workout or cardio session you did outside Zeal.
// A Type menu on top picks Workout (this form) or a cardio kind (useCardioForm).
//
// Required: activity + duration. Everything else is optional: how it felt,
// exercises (counts toward volume/PRs), and a "More details" group (muscles,
// times, distance, calories, heart rate, notes). One screen, grouped-list
// layout; exercises and muscles open as a second step inside the same sheet.
// ─────────────────────────────────────────────────────────────────

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Which type to open on. Default: Workout. */
  initialKind?: ActivityKind;
}

type View_ = 'main' | 'exercises' | 'pick' | 'muscles';
type Effort = 'easy' | 'good' | 'hard';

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

/** Midday, so a date never slips a day when converted. */
function atMidday(d: Date): Date {
  const out = new Date(d);
  out.setHours(12, 0, 0, 0);
  return out;
}

const DURATION_HOURS = [0, 1, 2, 3, 4, 5, 6];
const DURATION_MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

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

export default function LogWorkoutDrawer({ visible, onClose, initialKind = 'workout' }: Props) {
  const { colors, accent, isDark, look } = useZealTheme();
  const tracking = useWorkoutTracking();
  const run = useRun();

  const [kind, setKind] = useState<ActivityKind>(initialKind);
  const [view, setView] = useState<View_>('main');
  const [durationOpen, setDurationOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const [style, setStyle] = useState<string | null>(null);
  const [date, setDate] = useState<Date>(() => atMidday(new Date()));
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

  const cardio = useCardioForm(kind === 'workout' ? 'run' : kind, visible);

  // Open on the requested type; a fresh form each time the sheet closes.
  useEffect(() => { if (visible) setKind(initialKind); }, [visible, initialKind]);
  useEffect(() => {
    if (!visible) {
      setView('main');
      setDurationOpen(false);
      setShowMore(false);
      setStyle(null);
      setDate(atMidday(new Date()));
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

  const distanceUnit: 'mi' | 'km' = run.preferences.units === 'metric' ? 'km' : 'mi';
  const metersPerUnit = distanceUnit === 'km' ? METERS_PER_KM : METERS_PER_MILE;

  const canSave = !!style && durationMin > 0;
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

  const handleDone = useCallback(async () => {
    if (kind === 'workout') { handleSave(); return; }
    if (await cardio.save()) onClose();
  }, [kind, handleSave, cardio, onClose]);

  // ── Header ── (X / back on the left, checkmark on the right)
  const title = view === 'main' ? 'Log Activity' : view === 'exercises' ? 'Exercises' : view === 'pick' ? 'Add Exercise' : 'Muscles';
  const onBack =
    view === 'main' ? undefined
      : view === 'pick' ? () => { setSearch(''); setView('exercises'); }
        : () => setView('main');
  const onDone = view === 'main' ? handleDone : view === 'pick' ? undefined : () => setView('main');

  const pickerTheme = isDark ? 'dark' : 'light';

  return (
    <Drawer
      visible={visible}
      onClose={onClose}
      title={title}
      onBack={onBack}
      onDone={onDone}
      doneDisabled={view === 'main' && !(kind === 'workout' ? canSave : cardio.canSave)}
      doneTestID={view === 'main' ? 'log-workout-save' : 'log-workout-done'}
      scrollResetKey={view}
      hasTextInput
      expand
    >
        {view === 'main' && (
          <>
            <GroupedSection>
              <MenuRow
                label="Type"
                options={ACTIVITIES.map((a) => ({ title: a.label }))}
                selectedIndex={ACTIVITIES.findIndex((a) => a.kind === kind)}
                onSelect={(i) => setKind(ACTIVITIES[i].kind)}
                popup
                testID="log-activity-type"
              />
            </GroupedSection>

            {kind !== 'workout' ? cardio.content : (
            <>
            <GroupedSection
              title="Workout"
              footer={!style ? 'Choose a style to log this workout.' : undefined}
            >
              <MenuRow
                label="Style"
                placeholder="Choose"
                options={WORKOUT_STYLE_KEYS.map((k) => ({ title: k }))}
                selectedIndex={style ? WORKOUT_STYLE_KEYS.indexOf(style) : -1}
                onSelect={(i) => setStyle(WORKOUT_STYLE_KEYS[i])}
                testID="log-workout-activity"
              />

              <DateRow
                label="Date"
                value={date}
                onChange={(d) => setDate(atMidday(d))}
                maximumDate={new Date()}
                testID="log-workout-date"
              />

              <ExpandRow
                label="Duration"
                value={formatDuration(durationMin)}
                expanded={durationOpen}
                onToggle={() => setDurationOpen((v) => !v)}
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
                        <Text style={[styles.quickPillText, { color: on ? onFill(look) : colors.text }]}>{m}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.pickerWrap}>
                  {Platform.OS === 'ios' ? (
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
                  ) : (
                    // The countdown picker is iPhone-only; Android gets the same two wheels as About Me.
                    <View style={styles.wheelRow}>
                      <WheelPicker
                        values={DURATION_HOURS}
                        selectedValue={Math.floor(durationMin / 60)}
                        onValueChange={(h) => { const t = h * 60 + (durationMin % 60); if (t > 0) setDurationMin(t); }}
                        width={110} visibleItems={3} suffix=" h" textColor={colors.text}
                      />
                      <WheelPicker
                        values={DURATION_MINUTES}
                        selectedValue={durationMin % 60}
                        onValueChange={(m) => { const t = Math.floor(durationMin / 60) * 60 + m; if (t > 0) setDurationMin(t); }}
                        width={110} visibleItems={3} suffix=" min" textColor={colors.text}
                      />
                    </View>
                  )}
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
                  <ListRow
                    label="Muscles"
                    value={muscles.length === 0 ? 'None' : muscles.length <= 2 ? muscles.join(', ') : `${muscles.length} selected`}
                    chevron
                    onPress={() => setView('muscles')}
                    testID="log-workout-muscles"
                  />
                </GroupedSection>

                <GroupedSection title="Time" footer="Optional. Duration above is what counts.">
                  {startTime ? (
                    <DateRow label="Start" mode="time" value={startTime} onChange={setStartTime} />
                  ) : (
                    <ListRow label="Start" value="Add" onPress={() => setStartTime(new Date())} />
                  )}
                  {endTime ? (
                    <DateRow label="End" mode="time" value={endTime} onChange={setEndTime} />
                  ) : (
                    <ListRow label="End" value="Add" onPress={() => setEndTime(new Date())} />
                  )}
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
          </>
        )}

        {view === 'exercises' && (
          <>
            {exercises.length === 0 && (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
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
                    <Text style={[styles.setUnit, { color: colors.textSecondary }]}>{lbUnit(ex)} ×</Text>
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

        {view === 'muscles' && (
          <GroupedSection footer="Pick any that you trained.">
            {MUSCLE_GROUPS.map((m) => (
              <OptionRow
                key={m}
                label={m}
                selected={muscles.includes(m)}
                onPress={() => setMuscles((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))}
              />
            ))}
          </GroupedSection>
        )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  wheelRow: { flexDirection: 'row', gap: 16, justifyContent: 'center' },
  pickerWrap: { paddingHorizontal: 8, paddingBottom: 8, alignItems: 'center' },
  quickRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  quickPill: { minWidth: 48, height: 34, paddingHorizontal: 12, borderRadius: radiusStep.r17, alignItems: 'center', justifyContent: 'center' },
  quickPillText: { ...IOS_TEXT.subheadline, ...FONT.semibold },
  empty: { ...IOS_TEXT.subheadline, ...FONT.regular, marginHorizontal: 16, marginBottom: 20, textAlign: 'center' },
  setRow: { minHeight: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  setLabel: { ...IOS_TEXT.body, ...FONT.regular },
  setInput: { width: 64, height: 34, borderRadius: radiusStep.r10, textAlign: 'center', ...IOS_TEXT.body, ...FONT.medium, padding: 0 },
  setUnit: { ...IOS_TEXT.subheadline, ...FONT.regular },
  searchRow: { minHeight: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, ...IOS_TEXT.body, ...FONT.regular, paddingVertical: 10 },
});
