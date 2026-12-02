import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActionSheetIOS, Platform } from 'react-native';
import BaseDrawer from '@/components/drawers/BaseDrawer';
import DrawerHeader from '@/components/drawers/DrawerHeader';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GroupedSection, ListRow, FieldRow, NotesRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, type WorkoutLog } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import { useRun } from '@/context/RunContext';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { FONT, IOS_TEXT } from '@/constants/typography';
import { BRAND_ORANGE } from '@/theme';

// ─────────────────────────────────────────────────────────────────
// Saved-workout detail, in the grouped-list drawer language: a native sheet
// bar (close, title, "…" menu), a summary group, one card per exercise, then
// only the detail rows that have data. Remove / Edit details live in the menu.
// ─────────────────────────────────────────────────────────────────

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function WorkoutLogDetail() {
  const { colors, accent } = useZealTheme();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const liveLog = tracking.selectedLog;

  // Keep showing the log while the sheet slides away (selectedLog clears on close).
  const lastLogRef = useRef<WorkoutLog | null>(null);
  if (liveLog) lastLogRef.current = liveLog;
  const log = liveLog ?? lastLogRef.current;

  // ── Edit details (heart rate, calories, notes) ──
  const [editing, setEditing] = useState(false);
  const [avgHrText, setAvgHrText] = useState('');
  const [maxHrText, setMaxHrText] = useState('');
  const [calText, setCalText] = useState('');
  const [notesText, setNotesText] = useState('');
  useEffect(() => {
    setEditing(false);
    setAvgHrText(log?.averageHeartRate != null ? String(log.averageHeartRate) : '');
    setMaxHrText(log?.maxHeartRate != null ? String(log.maxHeartRate) : '');
    setCalText(log?.calories != null ? String(log.calories) : '');
    setNotesText(log?.notes ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log?.id]);

  const close = useCallback(() => {
    tracking.setWorkoutLogDetailVisible(false);
    tracking.setSelectedLogId(null);
  }, [tracking]);

  const handleRemove = useCallback(() => {
    if (!log) return;
    Alert.alert(
      'Remove This Log?',
      'This will subtract the training score earned from this session. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            tracking.removeWorkoutLog(log.id);
            close();
          },
        },
      ],
    );
  }, [log, tracking, close]);

  const openMenu = useCallback(() => {
    const options = ['Edit details', 'Remove this log', 'Cancel'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (i) => {
          if (i === 0) setEditing(true);
          if (i === 1) handleRemove();
        },
      );
    } else {
      Alert.alert('Workout', undefined, [
        { text: 'Edit details', onPress: () => setEditing(true) },
        { text: 'Remove this log', style: 'destructive', onPress: handleRemove },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }, [handleRemove]);

  const saveDetails = useCallback(() => {
    if (!log) return;
    const toNum = (t: string) => {
      const n = parseInt(t.trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    tracking.updateWorkoutLog(log.id, {
      averageHeartRate: toNum(avgHrText),
      maxHeartRate: toNum(maxHrText),
      calories: toNum(calText) ?? undefined,
      notes: notesText.trim() || undefined,
    });
    setEditing(false);
  }, [log, tracking, avgHrText, maxHrText, calText, notesText]);

  const visible = tracking.workoutLogDetailVisible && !!log;

  // ── Header ──
  const rightContent = editing ? (
    <DrawerHeaderButton title="Save" kind="primary" tint={accent} onPress={saveDetails} testID="details-save">
      <TouchableOpacity onPress={saveDetails} activeOpacity={0.8} style={[styles.fallbackAction, { backgroundColor: accent }]}>
        <Text style={styles.fallbackActionText}>Save</Text>
      </TouchableOpacity>
    </DrawerHeaderButton>
  ) : (
    <DrawerHeaderButton symbol="ellipsis" onPress={openMenu} testID="log-detail-menu">
      <TouchableOpacity onPress={openMenu} hitSlop={10} accessibilityLabel="More options">
        <PlatformIcon name="more-horizontal" size={22} color={colors.textSecondary} />
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  const header = log ? (
    editing ? (
      <DrawerHeader title="Edit Details" onBack={() => setEditing(false)} rightContent={rightContent} />
    ) : (
      <DrawerHeader title={log.workoutName} onClose={close} rightContent={rightContent} />
    )
  ) : undefined;

  if (!log) {
    return <BaseDrawer visible={false} onClose={close}>{null}</BaseDrawer>;
  }

  const styleColor = WORKOUT_STYLE_COLORS[log.workoutStyle] ?? BRAND_ORANGE;
  const dateText = new Date(log.date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

  const units = run.preferences.units;
  const distLabel = log.distanceMeters != null
    ? units === 'metric'
      ? `${(log.distanceMeters / METERS_PER_KM).toFixed(2)} km`
      : `${(log.distanceMeters / METERS_PER_MILE).toFixed(2)} mi`
    : null;

  const hasNumbers =
    distLabel != null || log.calories != null || log.averageHeartRate != null ||
    log.maxHeartRate != null || !!log.startTime || !!log.endTime;
  const feltLabel = log.rpe <= 3 ? 'Easy' : log.rpe <= 6 ? 'Good' : 'Hard';

  return (
    <BaseDrawer visible={visible} onClose={close} header={header} hasTextInput expand backgroundColor={colors.background}>
      <View style={styles.content}>
        {editing ? (
          <>
            <GroupedSection title="Numbers">
              <FieldRow label="Avg heart rate" unit="bpm" value={avgHrText} onChangeText={setAvgHrText} placeholder="—" keyboardType="number-pad" maxLength={3} />
              <FieldRow label="Max heart rate" unit="bpm" value={maxHrText} onChangeText={setMaxHrText} placeholder="—" keyboardType="number-pad" maxLength={3} />
              <FieldRow label="Calories" unit="kcal" value={calText} onChangeText={setCalText} placeholder="—" keyboardType="number-pad" maxLength={5} />
            </GroupedSection>
            <GroupedSection title="Notes">
              <NotesRow value={notesText} onChangeText={setNotesText} placeholder="How did it go?" />
            </GroupedSection>
          </>
        ) : (
          <>
            {/* Subtitle: date + style */}
            <View style={styles.subtitleRow}>
              <View style={[styles.styleDot, { backgroundColor: styleColor }]} />
              <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                {log.workoutStyle} · {dateText}
              </Text>
            </View>

            {/* Add feedback (live sessions where reflection was skipped) */}
            {!log.feedbackComplete && !log.isManualLog && (
              <GroupedSection>
                <ListRow
                  label="Add feedback"
                  icon="pencil"
                  chevron
                  testID="add-feedback-cta"
                  onPress={() => {
                    tracking.openFeedbackForLog(log.id);
                    close();
                  }}
                />
              </GroupedSection>
            )}

            {/* Summary */}
            <GroupedSection>
              <ListRow label="Duration" value={`${log.duration} min`} />
              {log.totalSets > 0 && (
                <ListRow label="Sets" value={String(log.totalSets)} />
              )}
              {log.totalVolume > 0 && (
                <ListRow label="Volume" value={`${Math.round(log.totalVolume).toLocaleString()} lb`} />
              )}
              {log.trainingScore > 0 && (
                <ListRow label="Training score" value={String(log.trainingScore)} />
              )}
              {log.muscleGroups && log.muscleGroups.length > 0 && (
                <ListRow label="Muscles" value={log.muscleGroups.join(', ')} />
              )}
            </GroupedSection>

            {/* One card per exercise */}
            {log.exercises.map((ex, idx) => {
              if (!ex) return null;
              const doneSets = (ex.sets ?? []).filter((s) => s.done);
              return (
                <GroupedSection key={`${ex.exerciseId}-${idx}`} title={ex.exerciseName}>
                  {doneSets.length > 0 ? (
                    doneSets.map((s) => (
                      <ListRow
                        key={s.setNumber}
                        label={`Set ${s.setNumber}`}
                        value={s.weight > 0 ? `${s.weight} lb × ${s.reps}` : `${s.reps} reps`}
                      />
                    ))
                  ) : (
                    <ListRow label="No data logged" />
                  )}
                  {ex.prHit && <ListRow label="Personal record" icon="trophy" />}
                </GroupedSection>
              );
            })}

            {/* Details: only rows that have data */}
            {(log.rpe > 0 || hasNumbers || !!log.notes?.trim() || (!log.isManualLog && log.whatWentWell.length > 0)) && (
              <GroupedSection title="Details">
                {log.isManualLog && log.rpe > 0 && <ListRow label="How it felt" value={feltLabel} />}
                {!log.isManualLog && log.rpe > 0 && <ListRow label="Effort" value={`${log.rpe} / 10`} />}
                {!log.isManualLog && (log.starRating ?? 0) > 0 && (
                  <ListRow label="Rating" value={`${log.starRating} of 5`} />
                )}
                {!log.isManualLog && log.whatWentWell.length > 0 && (
                  <ListRow label="Went well" value={log.whatWentWell.join(', ')} />
                )}
                {distLabel && <ListRow label="Distance" value={distLabel} />}
                {log.calories != null && <ListRow label="Calories" value={`${log.calories} kcal`} />}
                {log.averageHeartRate != null && <ListRow label="Avg heart rate" value={`${log.averageHeartRate} bpm`} />}
                {log.maxHeartRate != null && <ListRow label="Max heart rate" value={`${log.maxHeartRate} bpm`} />}
                {log.startTime && <ListRow label="Start" value={fmtTime(log.startTime)} />}
                {log.endTime && <ListRow label="End" value={fmtTime(log.endTime)} />}
              </GroupedSection>
            )}

            {log.notes && log.notes.trim().length > 0 && (
              <GroupedSection title="Notes">
                <View style={styles.notesBody}>
                  <Text style={[styles.notesText, { color: colors.text }]}>{log.notes}</Text>
                </View>
              </GroupedSection>
            )}

            {log.isManualLog && log.exercises.length === 0 && (
              <Text style={[styles.footnote, { color: colors.textMuted }]}>Logged manually</Text>
            )}
          </>
        )}
      </View>
    </BaseDrawer>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 24 },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 18 },
  styleDot: { width: 9, height: 9, borderRadius: 5 },
  subtitle: { ...IOS_TEXT.subheadline, ...FONT.regular, flex: 1 },
  notesBody: { paddingHorizontal: 16, paddingVertical: 14 },
  notesText: { ...IOS_TEXT.body, ...FONT.regular },
  footnote: { ...IOS_TEXT.footnote, ...FONT.regular, textAlign: 'center', marginTop: 4 },
  fallbackAction: { height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  fallbackActionText: { color: '#fff', ...IOS_TEXT.subheadline, ...FONT.semibold },
});
