import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useZealTheme } from '@/context/AppContext';
import Drawer from '@/components/ui/Drawer';
import Button from '@/components/Button';
import { EmptyState } from '@/components/ui';
import { ExpandRow, GroupedSection, ListRow, MenuRow, OptionRow } from '@/components/drawers/GroupedList';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import type { HealthImportItem, DuplicateCandidate } from '@/context/WorkoutTrackingContext';

import { WORKOUT_STYLE_KEYS as WORKOUT_STYLES, MUSCLE_GROUPS } from '@/constants/workoutStyles';
import { text } from '@/theme/type';

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const yStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
  if (dateStr === todayStr) return 'Today';
  if (dateStr === yStr) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatDuration(min: number): string {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/** "TraditionalStrengthTraining" -> "Traditional Strength Training". */
const activityName = (type: string) =>
  type.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'Workout';

interface ImportReviewCardProps {
  item: HealthImportItem;
  total: number;
  onAccept: (style: string, muscles: string[]) => void;
  onSkip: () => void;
}

function ImportReviewCard({ item, total, onAccept, onSkip }: ImportReviewCardProps) {
  const [style, setStyle] = useState<string>(item.suggestedStyle);
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [musclesOpen, setMusclesOpen] = useState(false);

  const toggleMuscle = useCallback((m: string) => {
    setSelectedMuscles(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]);
  }, []);

  return (
    <>
      <GroupedSection
        title={activityName(item.activityType)}
        footer={total > 1 ? `1 of ${total} to review.` : undefined}
      >
        <ListRow label="Source" value={item.sourceName ?? 'Apple Health'} />
        <ListRow label="When" value={`${formatDate(item.dateStr)}, ${formatTime(item.startDate)}`} />
        <ListRow label="Duration" value={formatDuration(item.duration)} />
        {(item.calories ?? 0) > 0 ? <ListRow label="Calories" value={`${Math.round(item.calories!)} kcal`} /> : null}
      </GroupedSection>

      <GroupedSection title="Log it as">
        <MenuRow
          label="Style"
          options={WORKOUT_STYLES.map(title => ({ title }))}
          selectedIndex={(WORKOUT_STYLES as readonly string[]).indexOf(style)}
          placeholder={style}
          onSelect={(i) => setStyle(WORKOUT_STYLES[i])}
          testID="health-import-style"
        />
        <ExpandRow
          label="Muscles"
          value={selectedMuscles.length === 0 ? 'Optional' : selectedMuscles.length > 2 ? `${selectedMuscles.length} selected` : selectedMuscles.join(', ')}
          expanded={musclesOpen}
          onToggle={() => setMusclesOpen(o => !o)}
        >
          {MUSCLE_GROUPS.map(m => (
            <OptionRow key={m} label={m} selected={selectedMuscles.includes(m)} onPress={() => toggleMuscle(m)} />
          ))}
        </ExpandRow>
      </GroupedSection>

      <View style={styles.actions}>
        <Button label="Add to Log" onPress={() => onAccept(style, selectedMuscles)} size="lg" fullWidth testID="health-import-add" />
        <Button label="Skip" onPress={onSkip} variant="secondary" size="lg" fullWidth testID="health-import-skip" />
      </View>
    </>
  );
}

interface DuplicateCardProps {
  dup: DuplicateCandidate;
  onSame: () => void;
  onKeepBoth: () => void;
  onDismiss: () => void;
}

function DuplicateCard({ dup, onSame, onKeepBoth, onDismiss }: DuplicateCardProps) {
  const zealWhen = [
    formatDate(dup.zealLog.date),
    dup.zealLog.startTime != null ? formatTime(dup.zealLog.startTime) : null,
    formatDuration(dup.zealLog.duration),
  ].filter(Boolean).join(' · ');
  const healthWhen = [
    formatDate(dup.healthImport.dateStr),
    formatTime(dup.healthImport.startDate),
    formatDuration(dup.healthImport.duration),
  ].join(' · ');

  return (
    <>
      <GroupedSection
        title="Possible duplicate"
        footer="Your watch also recorded a workout around this time. Were they the same session?"
      >
        <ListRow
          label={dup.zealLog.workoutName || dup.zealLog.workoutStyle}
          subtitle={zealWhen}
          value="Zeal+"
        />
        <ListRow
          label={activityName(dup.healthImport.activityType)}
          subtitle={healthWhen}
          value={dup.healthImport.sourceName?.split(' ')[0] ?? 'Health'}
        />
      </GroupedSection>

      <View style={styles.actions}>
        <Button label="Same Workout" onPress={onSame} size="lg" fullWidth />
        <Button label="Keep Both" onPress={onKeepBoth} variant="secondary" size="lg" fullWidth />
        <Button label="Decide Later" onPress={onDismiss} variant="tertiary" />
      </View>
    </>
  );
}

export default function HealthImportSheet() {
  const { colors } = useZealTheme();
  const tracking = useWorkoutTracking();

  const pendingImports = tracking.pendingHealthImports;
  const duplicates = tracking.duplicateCandidates;
  const hasDups = duplicates.length > 0;
  const hasImports = pendingImports.length > 0;

  const activeDup = duplicates[0] ?? null;
  const activeImport = pendingImports[0] ?? null;

  const handleClose = () => tracking.setHealthImportReviewVisible(false);

  const headerSubtitle = hasDups
    ? `${duplicates.length} possible duplicate${duplicates.length > 1 ? 's' : ''}`
    : hasImports
      ? `${pendingImports.length} workout${pendingImports.length > 1 ? 's' : ''} to review`
      : undefined;

  return (
    <Drawer visible={tracking.healthImportReviewVisible} onClose={handleClose} title="Health Sync" expand groupedBackground>
      {headerSubtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{headerSubtitle}</Text> : null}
      {hasDups && activeDup ? (
        <DuplicateCard
          key={activeDup.id}
          dup={activeDup}
          onSame={() => tracking.mergeDuplicate(activeDup.id)}
          onKeepBoth={() => tracking.keepBothDuplicate(activeDup.id)}
          onDismiss={() => tracking.dismissDuplicate(activeDup.id)}
        />
      ) : hasImports && activeImport ? (
        <ImportReviewCard
          key={activeImport.id}
          item={activeImport}
          total={pendingImports.length}
          onAccept={(style, muscles) => tracking.acceptHealthImport(activeImport, style, muscles)}
          onSkip={() => tracking.dismissHealthImport(activeImport.id)}
        />
      ) : (
        <EmptyState
          icon="check-circle"
          title="All caught up!"
          message="All Health workouts have been reviewed."
          actionLabel="Done"
          onAction={handleClose}
        />
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  subtitle: { ...text.footnote, textAlign: 'center', marginBottom: 14 },
  actions: { gap: 10 },
});
