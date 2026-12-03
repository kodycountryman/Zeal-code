import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, PanResponder } from 'react-native';
import { useSheetAnimation } from '@/hooks/useSheetAnimation';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import Drawer from '@/components/ui/Drawer';
import { drawerNative } from '@/theme/drawer';
import DrawerHeaderButton from '@/components/drawers/DrawerHeaderButton';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import { SEMANTIC, WORKOUT_STYLE_COLORS, getContrastTextColor } from '@/theme/color';
import { space, radiusStep, radius } from '@/theme/shape';
import type { RunLog } from '@/types/run';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { minutesLabel } from '@/utils/duration';

const DAY_NAMES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

export default function FullCalendarModal() {
  const { colors, isDark, accent } = useZealTheme();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const [runLogId, setRunLogId] = useState<string | null>(null);

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const { backdropStyle, sheetStyle, onClose: animClose } = useSheetAnimation(
    tracking.calendarModalVisible,
    () => {
      tracking.setCalendarModalVisible(false);
      setSelectedDate(null);
    }
  );

  // Each time the calendar opens, start on the current month with today selected.
  useEffect(() => {
    if (!tracking.calendarModalVisible) return;
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDate(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`);
  }, [tracking.calendarModalVisible]);

  const logsByDate = useMemo(() => {
    const map: Record<string, string[]> = {};
    try {
      for (const log of tracking.workoutHistory ?? []) {
        if (!log?.date) continue;
        if (!map[log.date]) map[log.date] = [];
        map[log.date].push(log.workoutStyle ?? 'Strength');
      }
    } catch (e) {
      __DEV__ && console.log('[Calendar] Error building logsByDate:', e);
    }
    return map;
  }, [tracking.workoutHistory]);

  const runsByDate = useMemo(() => {
    const map: Record<string, RunLog[]> = {};
    for (const r of run.runHistory) (map[r.date] ??= []).push(r);
    return map;
  }, [run.runHistory]);

  const usedStyles = useMemo(() => {
    const s = new Set<string>();
    try {
      for (const styleList of Object.values(logsByDate)) {
        for (const st of styleList) s.add(st);
      }
    } catch (e) {
      __DEV__ && console.log('[Calendar] Error building usedStyles:', e);
    }
    return Array.from(s);
  }, [logsByDate]);

  let daysInMonth = 30;
  let firstDay = 0;
  let monthName = '';
  let yearLabel = '';
  try {
    daysInMonth = getDaysInMonth(viewYear, viewMonth);
    firstDay = getFirstDayOfMonth(viewYear, viewMonth);
    const d = new Date(viewYear, viewMonth);
    monthName = d.toLocaleDateString('en-US', { month: 'long' });
    yearLabel = String(viewYear);
  } catch (e) {
    __DEV__ && console.log('[Calendar] Error computing month data:', e);
    monthName = 'Month';
    yearLabel = String(viewYear);
  }

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  let selectedLogs: typeof tracking.workoutHistory = [];
  try {
    selectedLogs = selectedDate ? (tracking.getLogsForDate(selectedDate) ?? []) : [];
  } catch (e) {
    __DEV__ && console.log('[Calendar] Error getting logs for date:', e);
    selectedLogs = [];
  }

  const handleDayPress = (day: number) => {
    const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    // If this date has exactly one logged session, open it directly
    const logsForDay = tracking.getLogsForDate(dateStr) ?? [];
    const runsForDay = runsByDate[dateStr] ?? [];
    if (logsForDay.length + runsForDay.length === 1) {
      setSelectedDate(dateStr);
      if (logsForDay[0]?.id) handleViewFull(logsForDay[0].id);
      else if (runsForDay[0]) setRunLogId(runsForDay[0].id);
      return;
    }
    setSelectedDate(prev => prev === dateStr ? null : dateStr);
  };

  const handleViewFull = (logId: string) => {
    tracking.setSelectedLogId(logId);
    tracking.setWorkoutLogDetailVisible(true);
  };

  const handleClose = () => {
    animClose();
  };

  const contrastOnAccent = getContrastTextColor(accent);

  const goToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(todayStr);
  };

  // Swipe left/right on the grid to change month.
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -50) nextMonthRef.current();
        else if (g.dx > 50) prevMonthRef.current();
      },
    }),
  ).current;
  const nextMonthRef = useRef(nextMonth);
  const prevMonthRef = useRef(prevMonth);
  nextMonthRef.current = nextMonth;
  prevMonthRef.current = prevMonth;

  // Only as many week rows as the month needs (5 or 6).
  const weekRows = Math.ceil((firstDay + daysInMonth) / 7);
  const cells = weekRows * 7;

  const monthNav = (
    <View style={styles.monthNav}>
      <DrawerHeaderButton symbol="chevron.left" onPress={prevMonth} testID="calendar-prev">
        <TouchableOpacity onPress={prevMonth} hitSlop={10}><PlatformIcon name="chevron-left" size={20} color={colors.text} /></TouchableOpacity>
      </DrawerHeaderButton>
      <DrawerHeaderButton symbol="chevron.right" onPress={nextMonth} testID="calendar-next">
        <TouchableOpacity onPress={nextMonth} hitSlop={10}><PlatformIcon name="chevron-right" size={20} color={colors.text} /></TouchableOpacity>
      </DrawerHeaderButton>
    </View>
  );

  const selectedRuns = selectedDate ? (runsByDate[selectedDate] ?? []) : [];
  const runDistance = (meters: number) =>
    run.preferences.units === 'metric' ? `${(meters / 1000).toFixed(2)} km` : `${(meters / 1609.344).toFixed(2)} mi`;

  const selectedLabel = selectedDate
    ? new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    : '';

  return (
    <>
    <Drawer
      visible={tracking.calendarModalVisible}
      onClose={handleClose}
      title={`${monthName} ${yearLabel}`}
      rightContent={monthNav}
      expand
      groupedBackground
    >
        <View style={[styles.nativeCard, { backgroundColor: drawerNative[isDark ? 'dark' : 'light'].group }]} {...swipe.panHandlers}>
          <View style={styles.dayNamesRow}>
            {DAY_NAMES.map(d => (
              <Text key={d} style={[styles.dayNameCell, { color: colors.textMuted }]}>{d}</Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {Array.from({ length: cells }).map((_, i) => {
              const day = i - firstDay + 1;
              if (day < 1 || day > daysInMonth) return <View key={i} style={styles.dayCell} />;
              const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = dateStr === todayStr;
              const isSelected = dateStr === selectedDate;
              const logsForDay = logsByDate[dateStr] ?? [];
              const dotColor = logsForDay.length > 0 ? (WORKOUT_STYLE_COLORS[logsForDay[0]] ?? accent) : null;
              return (
                <TouchableOpacity key={i} style={styles.dayCell} onPress={() => handleDayPress(day)} activeOpacity={0.65}>
                  <View
                    style={[
                      styles.dayCircle,
                      isToday && { backgroundColor: accent },
                      !isToday && isSelected && { backgroundColor: colors.cardSecondary },
                    ]}
                  >
                    <Text style={[styles.dayText, { color: isToday ? contrastOnAccent : colors.text }, isToday && styles.dayTextToday]}>
                      {day}
                    </Text>
                  </View>
                  <View style={styles.dots}>
                    {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
                    {runsByDate[dateStr] ? <View style={[styles.dot, { backgroundColor: SEMANTIC.info }]} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {(usedStyles.length > 0 || run.runHistory.length > 0) && (
          <View style={styles.legendRow}>
            {usedStyles.map(st => (
              <View key={st} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: WORKOUT_STYLE_COLORS[st] ?? accent }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>{st}</Text>
              </View>
            ))}
            {run.runHistory.length > 0 && (
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: SEMANTIC.info }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>Run logged</Text>
              </View>
            )}
          </View>
        )}

        {selectedDate && selectedLogs.length > 0 && selectedLogs.map(log => {
          if (!log?.id) return null;
          const exCount = (log.exercises ?? []).length;
          return (
            <GroupedSection key={log.id} title={selectedLabel}>
              <ListRow label={log.workoutName ?? 'Workout'} value={log.workoutStyle ?? ''} />
              <ListRow label="Duration" value={minutesLabel(log.duration ?? 0)} />
              {exCount > 0 && <ListRow label="Exercises" value={String(exCount)} />}
              <ListRow label="View workout" chevron onPress={() => handleViewFull(log.id)} />
            </GroupedSection>
          );
        })}

        {selectedRuns.map((r) => (
          <GroupedSection key={r.id} title={selectedLabel}>
            <ListRow label="Run" value={runDistance(r.distanceMeters)} />
            <ListRow label="Duration" value={minutesLabel(r.durationSeconds / 60)} />
            <ListRow label="View run" chevron onPress={() => setRunLogId(r.id)} />
          </GroupedSection>
        ))}

        {selectedDate && selectedLogs.length === 0 && selectedRuns.length === 0 && (
          <GroupedSection title={selectedLabel} footer="Nothing logged this day.">
            <ListRow label="Log a workout" icon="plus" onPress={() => { handleClose(); setTimeout(() => tracking.setLogPreviousVisible(true), 350); }} />
          </GroupedSection>
        )}

        {viewYear !== today.getFullYear() || viewMonth !== today.getMonth() ? (
          <GroupedSection>
            <ListRow label="Go to today" icon="calendar" onPress={goToday} />
          </GroupedSection>
        ) : null}
    </Drawer>
    <RunLogDrawer visible={runLogId !== null} runId={runLogId} onClose={() => setRunLogId(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  nativeCard: { borderRadius: drawerNative.groupRadius, borderCurve: 'continuous', overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 6, marginBottom: 14 },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dayNamesRow: { flexDirection: 'row', paddingBottom: 6 },
  dayNameCell: { flex: 1, textAlign: 'center', fontSize: TYPE_SIZE.caption, ...FONT.medium, letterSpacing: 0.4 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, height: 52, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 38, height: 38, borderRadius: radiusStep.r19, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: TYPE_SIZE.body, ...FONT.regular },
  dayTextToday: { ...FONT.semibold },
  dots: { flexDirection: 'row', gap: space[1], height: 5, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: radiusStep.r3 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginHorizontal: drawerNative.rowPaddingH, marginBottom: drawerNative.sectionGap },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: radius.bar },
  legendText: { fontSize: TYPE_SIZE.footnote, ...FONT.regular },
});
