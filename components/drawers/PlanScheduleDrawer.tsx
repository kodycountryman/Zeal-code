import React, { useState, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import PlanDayPreviewDrawer from '@/components/drawers/PlanDayPreviewDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme, useAppContext } from '@/context/AppContext';
import { WORKOUT_STYLE_COLORS, SEMANTIC, withAlpha } from '@/theme/color';
import { PHASE_DISPLAY_NAMES, PHASE_COLORS } from '@/services/planConstants';
import type { PlanPhase } from '@/services/planConstants';
import type { DayPrescription } from '@/services/planEngine';
import { getEventMilestones } from '@/services/planEngine';
import { radius, space } from '@/theme/shape';
import { text } from '@/theme/type';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const PHASE_INITIALS: Record<string, string> = {
  foundation: 'F',
  build: 'B',
  intensify: 'I',
  peak: 'P',
  deload: 'D',
  taper: 'T',
  test: 'TS',
};

function formatDateShort(dateStr: string): string {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch { return dateStr; }
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onClosePlan: () => void;
}

export default function PlanScheduleDrawer({ visible, onClose, onClosePlan }: Props) {
  const { colors, accent } = useZealTheme();
  const ctx = useAppContext();

  const plan = ctx.activePlan;
  const schedule = ctx.planSchedule;

  const styleColor = plan
    ? (WORKOUT_STYLE_COLORS[plan.style as keyof typeof WORKOUT_STYLE_COLORS] ?? accent)
    : accent;

  const today = getTodayStr();

  const currentWeekIdx = useMemo(() => {
    if (!plan || !schedule) return 0;
    const startDate = new Date(plan.startDate + 'T00:00:00');
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(Math.floor(diffDays / 7), schedule.weeks.length - 1));
  }, [plan, schedule]);

  const [selectedWeekIdx, setSelectedWeekIdx] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const timelineScrollRef = useRef<ScrollView>(null);

  // Reset to current week when drawer opens
  React.useEffect(() => {
    if (visible && !initialized) {
      setSelectedWeekIdx(currentWeekIdx);
      setInitialized(true);
      // Scroll timeline to current week dot (36px dot + 8px gap = 44px per item)
      setTimeout(() => {
        timelineScrollRef.current?.scrollTo({ x: currentWeekIdx * 44, animated: true });
      }, 200);
    }
    if (!visible) setInitialized(false);
  }, [visible, currentWeekIdx, initialized]);

  const [previewDay, setPreviewDay] = useState<DayPrescription | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);

  const selectedWeek = schedule?.weeks[selectedWeekIdx] ?? null;

  const milestones = useMemo(() => {
    if (!plan || !schedule) return [];
    return getEventMilestones(plan.event ?? [], plan.planLength, plan.startDate);
  }, [plan, schedule]);

  const currentWeekMilestone = milestones.find(m => m.week === selectedWeekIdx + 1);

  if (!plan || !schedule) return null;

  const weekArrow = (icon: 'chevron-left' | 'chevron-right', label: string, disabled: boolean, onPress: () => void) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.weekArrow, disabled && styles.faded]}>
      <PlatformIcon name={icon} size={18} color={colors.text} />
    </Pressable>
  );

  const handleSelectWeek = (idx: number) => {
    setSelectedWeekIdx(idx);
    timelineScrollRef.current?.scrollTo({ x: idx * 44, animated: true });
  };

  return (
    <Drawer visible={visible} onClose={onClose} snapPoints={['92%']} expand title="Full Workout Plan" groupedBackground>
      <GroupedSection title={plan.name} footer={[selectedWeek?.notes, currentWeekMilestone?.label].filter(Boolean).join('\n') || undefined}>
        <ListRow label="Style" value={plan.style} />

        {/* ── Phase timeline ── */}
        <ScrollView
          ref={timelineScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.timeline}
        >
          {schedule.weeks.map((week, wIdx) => {
            const isSelected = wIdx === selectedWeekIdx;
            const isCurrent = wIdx === currentWeekIdx;
            const phaseColor = PHASE_COLORS[week.phase as PlanPhase] ?? styleColor;
            return (
              <Pressable
                key={wIdx}
                onPress={() => handleSelectWeek(wIdx)}
                accessibilityRole="button"
                accessibilityLabel={`Week ${week.week_number}`}
                accessibilityState={{ selected: isSelected }}
                style={[styles.weekDot, {
                  backgroundColor: withAlpha(isSelected || isCurrent ? styleColor : phaseColor, isSelected ? 0.15 : 0.08),
                  borderColor: isSelected ? styleColor : withAlpha(isCurrent ? styleColor : phaseColor, 0.4),
                }]}
              >
                <Text style={[styles.weekDotPhase, { color: isSelected ? styleColor : phaseColor }]}>
                  {PHASE_INITIALS[week.phase] ?? week.phase.charAt(0).toUpperCase()}
                </Text>
                <Text style={[styles.weekDotNum, { color: isSelected ? styleColor : colors.textSecondary }]}>W{week.week_number}</Text>
                {week.is_deload ? <View style={[styles.deloadDot, { backgroundColor: SEMANTIC.success }]} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Week navigation */}
        <View style={styles.weekNav}>
          {weekArrow('chevron-left', 'Previous week', selectedWeekIdx === 0, () => handleSelectWeek(Math.max(0, selectedWeekIdx - 1)))}
          <View style={styles.weekNavCenter}>
            <Text style={[text.headline, { color: colors.text }]}>Week {selectedWeek?.week_number ?? selectedWeekIdx + 1}</Text>
            {selectedWeek ? (
              <Text style={[text.footnote, { color: colors.textSecondary }]}>
                {PHASE_DISPLAY_NAMES[selectedWeek.phase as PlanPhase] ?? selectedWeek.phase}
                {selectedWeek.is_deload ? ' · Deload' : ''}
              </Text>
            ) : null}
          </View>
          {weekArrow('chevron-right', 'Next week', selectedWeekIdx >= schedule.weeks.length - 1, () => handleSelectWeek(Math.min(schedule.weeks.length - 1, selectedWeekIdx + 1)))}
        </View>
      </GroupedSection>

      {/* Days */}
      <GroupedSection title="Days">
        {selectedWeek?.days.map((day, dIdx) => {
          const isToday = day.date === today;
          const isMissed = !day.is_rest && day.date < today && plan.missedDays?.includes(day.date);
          const isCompleted = !day.is_rest && plan.completedDays?.includes(day.date);
          const weekday = DAY_LABELS[new Date(day.date + 'T00:00:00').getDay()] ?? `D${dIdx + 1}`;
          const details = [
            `${weekday}, ${formatDateShort(day.date)}`,
            isToday ? 'Today' : null,
            day.run_type && day.target_distance_miles ? `${day.target_distance_miles} mi` : null,
            day.is_rest ? null : `${day.target_duration} min`,
            !day.is_rest && day.is_deload_week ? 'Deload' : null,
            isCompleted ? 'Done' : isMissed ? 'Missed' : null,
          ].filter(Boolean).join(' · ');
          return (
            <ListRow
              key={dIdx}
              label={day.event_milestone ?? (day.is_rest ? 'Rest' : day.session_type || day.style)}
              subtitle={details}
              icon={day.event_milestone ? 'trophy' : day.is_rest ? 'moon' : isCompleted ? 'check-circle' : isMissed ? 'alert-triangle' : day.activity_type === 'run' ? 'figure-run' : 'dumbbell'}
              iconColor={isCompleted ? SEMANTIC.success : isMissed ? SEMANTIC.danger : isToday ? styleColor : colors.textSecondary}
              chevron={!day.is_rest}
              onPress={day.is_rest ? undefined : () => { setPreviewDay(day); setPreviewVisible(true); }}
            />
          );
        })}
      </GroupedSection>

      <PlanDayPreviewDrawer
        visible={previewVisible}
        onClose={() => setPreviewVisible(false)}
        onClosePlan={() => { onClose(); onClosePlan(); }}
        day={previewDay}
      />
    </Drawer>
  );
}

const styles = StyleSheet.create({
  timeline: { gap: space[2], paddingHorizontal: space[4], paddingVertical: space[3] },
  weekDot: { width: 36, height: 36, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  weekDotPhase: { ...text.caption, fontWeight: '800', lineHeight: 13 },
  weekDotNum: { ...text.caption, lineHeight: 13 },
  deloadDot: { position: 'absolute', bottom: -1, width: 6, height: 6, borderRadius: radius.bar },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[3],
    paddingVertical: space[2],
  },
  weekArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.3 },
  weekNavCenter: { alignItems: 'center' },
});
