import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, TouchableOpacity, Alert, ActionSheetIOS, Platform } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { confirm } from '@/services/confirm';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { PlatformIcon } from '@/components/PlatformIcon';
import Button from '@/components/Button';
import GlassCard from '@/components/GlassCard';
import PostWorkoutShareCard from '@/components/PostWorkoutShareCard';
import { captureAndShareWorkout } from '@/services/workoutShareService';
import { GroupedSection, ListRow, FieldRow, NotesRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useWorkoutTracking, type WorkoutLog } from '@/context/WorkoutTrackingContext';
import { WORKOUT_STYLE_COLORS } from '@/constants/colors';
import { useRun } from '@/context/RunContext';
import { METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { BRAND_ORANGE, withAlpha } from '@/theme/color';
import { haptic } from '@/theme/motion';
import { radius, space, TOUCH_MIN } from '@/theme/shape';
import { text } from '@/theme/type';

// ─────────────────────────────────────────────────────────────────
// A logged workout, laid out like the run log (RunSummary): it opens at half
// height with the headline figure, a stat strip, the rating and notes. Pull
// it up for the exercises and details. Remove / Edit also live in the "…" menu.
// ─────────────────────────────────────────────────────────────────

const RATINGS = [1, 2, 3, 4, 5];

/** "Today's Workout", "Yesterday's Workout", the weekday this week, else "Mar 4". */
function relativeTitle(date: string): string {
  const day = new Date(date + 'T12:00:00');
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const diff = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (diff === 0) return "Today's Workout";
  if (diff === 1) return "Yesterday's Workout";
  if (diff > 1 && diff < 7) return day.toLocaleDateString('en-US', { weekday: 'long' });
  return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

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

  // The share card is drawn off screen and captured as an image.
  const shareCardRef = useRef<View | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const share = useCallback(async () => {
    if (isSharing) return;
    haptic.medium();
    setIsSharing(true);
    try {
      await captureAndShareWorkout({ viewRef: shareCardRef });
    } finally {
      setIsSharing(false);
    }
  }, [isSharing]);

  const handleRemove = useCallback(() => {
    if (!log) return;
    void confirm({
      title: 'Delete This Workout?',
      message: 'This will subtract the training score earned from this session. This action cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      tracking.removeWorkoutLog(log.id);
      close();
    });
  }, [log, tracking, close]);

  const openMenu = useCallback(() => {
    const options = ['Edit details', 'Delete workout', 'Cancel'];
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
        { text: 'Delete workout', style: 'destructive', onPress: handleRemove },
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
  const menu = (
    <DrawerHeaderButton symbol="ellipsis" onPress={openMenu} testID="log-detail-menu">
      <TouchableOpacity onPress={openMenu} hitSlop={10} accessibilityLabel="More options">
        <PlatformIcon name="more-horizontal" size={22} color={colors.textSecondary} />
      </TouchableOpacity>
    </DrawerHeaderButton>
  );

  if (!log) {
    return <Drawer visible={false} onClose={close} title="">{null}</Drawer>;
  }

  const styleColor = WORKOUT_STYLE_COLORS[log.workoutStyle] ?? BRAND_ORANGE;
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

  // The headline figure: weight moved, else distance, else time.
  const hero = log.totalVolume > 0
    ? { label: 'VOLUME', value: Math.round(log.totalVolume).toLocaleString(), unit: 'lb' }
    : distLabel
      ? { label: 'DISTANCE', value: distLabel.split(' ')[0], unit: distLabel.split(' ')[1] }
      : { label: 'DURATION', value: String(log.duration), unit: 'min' };
  const stats = [
    hero.label !== 'DURATION' && log.duration > 0 ? { label: 'TIME', value: `${log.duration} min` } : null,
    log.totalSets > 0 ? { label: 'SETS', value: String(log.totalSets) } : null,
    log.totalSets > 0 ? { label: 'PRS', value: String(log.prsHit) } : null,
    log.trainingScore > 0 ? { label: 'SCORE', value: `+${log.trainingScore}` } : null,
  ].filter((s): s is { label: string; value: string } => s !== null);
  const rating = log.feedbackComplete ? log.starRating : null;
  const rate = () => {
    haptic.select();
    tracking.openFeedbackForLog(log.id);
    close();
  };

  return (
    <>
    <Drawer
      visible={visible}
      onClose={close}
      title={editing ? 'Edit Details' : relativeTitle(log.date)}
      onBack={editing ? () => setEditing(false) : undefined}
      rightContent={editing ? undefined : menu}
      onDone={editing ? saveDetails : undefined}
      doneTestID="details-save"
      hasTextInput
      resizable={!editing}
      expand={editing}
    >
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
          <View style={styles.container}>
            <View style={styles.subtitleRow}>
              <View style={[styles.styleDot, { backgroundColor: styleColor }]} />
              <Text style={[text.subhead, styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
                {log.workoutName === log.workoutStyle ? log.workoutStyle : `${log.workoutName} · ${log.workoutStyle}`}
                {log.partnerName ? ` · with ${log.partnerName}` : ''}
              </Text>
            </View>

            <View style={[styles.hero, { borderColor: colors.border }]}>
              <Text style={[text.caption, styles.label, { color: colors.textMuted }]}>{hero.label}</Text>
              <Text style={[text.heroNumber, { color: colors.text }]}>
                {hero.value}
                <Text style={[text.headline, styles.unit, { color: colors.textSecondary }]}> {hero.unit}</Text>
              </Text>
            </View>

            {stats.length > 0 && (
              <GlassCard style={styles.statsCard}>
                <View style={styles.statsRow}>
                  {stats.map((stat, i) => (
                    <React.Fragment key={stat.label}>
                      {i > 0 && <View style={[styles.statDivider, { backgroundColor: colors.border }]} />}
                      <View style={styles.stat}>
                        <Text style={[text.caption, styles.label, { color: colors.textMuted }]}>{stat.label}</Text>
                        <Text style={[text.headline, { color: colors.text }]}>{stat.value}</Text>
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              </GlassCard>
            )}

            {/* The whole card opens the rating sheet; the boxes only show the current rating. */}
            {!log.isManualLog && (
              <Pressable
                onPress={rate}
                accessibilityRole="button"
                accessibilityLabel={rating ? `Rated ${rating} of 5. Change rating` : 'Rate the workout'}
                testID="add-feedback-cta"
              >
                <GlassCard style={styles.sectionCard}>
                  <View style={styles.cardHeader}>
                    <Text style={[text.caption, styles.label, { color: colors.textSecondary }]}>RATE THE WORKOUT</Text>
                    <PlatformIcon name="pencil" size={space[4]} color={colors.textSecondary} />
                  </View>
                  <View style={styles.ratingRow}>
                    {RATINGS.map((value) => {
                      const selected = rating === value;
                      return (
                        <View
                          key={value}
                          style={[
                            styles.ratingBox,
                            { borderColor: selected ? accent : colors.border },
                            selected && { backgroundColor: withAlpha(accent, 0.14) },
                          ]}
                        >
                          <Text style={[text.headline, { color: selected ? accent : colors.text }]}>{value}</Text>
                        </View>
                      );
                    })}
                  </View>
                  <View style={styles.ratingLegend}>
                    <Text style={[text.caption, { color: colors.textMuted }]}>Poor</Text>
                    <Text style={[text.caption, { color: colors.textMuted }]}>Great</Text>
                  </View>
                </GlassCard>
              </Pressable>
            )}

            <GlassCard style={styles.sectionCard}>
              <View style={styles.cardHeader}>
                <Text style={[text.caption, styles.label, { color: colors.textSecondary }]}>NOTES</Text>
                <Pressable onPress={() => setEditing(true)} hitSlop={space[3]} accessibilityRole="button" accessibilityLabel="Edit notes">
                  <PlatformIcon name="pencil" size={space[4]} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={[text.subhead, { color: log.notes?.trim() ? colors.text : colors.textMuted }]}>
                {log.notes?.trim() || 'No notes for this workout.'}
              </Text>
            </GlassCard>

            <View>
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
                  {ex.prHit && log.prsHit > 0 && <ListRow label="Personal record" icon="trophy" />}
                </GroupedSection>
              );
            })}

            {/* Details: only rows that have data */}
            {(log.rpe > 0 || hasNumbers || (log.muscleGroups?.length ?? 0) > 0 || (!log.isManualLog && log.whatWentWell.length > 0)) && (
              <GroupedSection title="Details" footer={log.healthSource ? `Heart rate and calories added from ${log.healthSource}.` : undefined}>
                {(log.muscleGroups?.length ?? 0) > 0 && <ListRow label="Muscles" value={log.muscleGroups!.join(', ')} />}
                {log.isManualLog && log.rpe > 0 && <ListRow label="How it felt" value={feltLabel} />}
                {!log.isManualLog && log.rpe > 0 && <ListRow label="Effort" value={`${log.rpe} / 10`} />}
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

            </View>

            {log.isManualLog && log.exercises.length === 0 && (
              <Text style={[text.footnote, styles.footnote, { color: colors.textMuted }]}>Logged manually</Text>
            )}

            <Button label="Share" icon="image" variant="secondary" fullWidth loading={isSharing} onPress={share} testID="log-detail-share" />
            <Button label="Delete Workout" icon="trash" variant="secondary" destructive fullWidth onPress={handleRemove} testID="log-detail-delete" />
          </View>
        )}
    </Drawer>
    {visible ? (
      <View pointerEvents="none" style={styles.shareCardHost} collapsable={false}>
        <PostWorkoutShareCard ref={shareCardRef} log={log} accent={accent} />
      </View>
    ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { gap: space[3] },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
  styleDot: { width: space[2], height: space[2], borderRadius: space[1] },
  subtitle: { flexShrink: 1, textAlign: 'center' },
  label: { fontWeight: '700' },
  unit: { letterSpacing: 0 },
  hero: { alignItems: 'center', padding: space[5], gap: space[1], borderWidth: 1, borderRadius: radius.group },
  statsCard: { padding: space[3] },
  statsRow: { flexDirection: 'row', alignItems: 'stretch' },
  stat: { flex: 1, alignItems: 'center', gap: space[1] },
  statDivider: { width: StyleSheet.hairlineWidth },
  sectionCard: { padding: space[4], gap: space[2] },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ratingRow: { flexDirection: 'row', gap: space[2] },
  ratingBox: { flex: 1, minHeight: TOUCH_MIN, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.sub },
  ratingLegend: { flexDirection: 'row', justifyContent: 'space-between' },
  footnote: { textAlign: 'center' },
  shareCardHost: { position: 'absolute', left: -9999, top: -9999, opacity: 0 },
});
