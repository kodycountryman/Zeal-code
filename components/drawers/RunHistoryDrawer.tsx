import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import Stat from '@/components/ui/Stat';
import Chip from '@/components/Chip';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import {
  RunLog,
  RunType,
  METERS_PER_MILE,
  METERS_PER_KM,
} from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { FONT, text } from '@/theme/type';
import { SEMANTIC, withAlpha } from '@/theme/color';
import { radius, space } from '@/theme/shape';

interface Props {
  visible: boolean;
  onClose: () => void;
}

type TabKey = 'list' | 'calendar';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'list', label: 'List' },
  { key: 'calendar', label: 'Calendar' },
];

type FilterRange = 'last_7' | 'this_month' | 'last_30' | 'all';

const FILTER_OPTIONS: { value: FilterRange; label: string }[] = [
  { value: 'last_7', label: '7d' },
  { value: 'this_month', label: 'Month' },
  { value: 'last_30', label: '30d' },
  { value: 'all', label: 'All' },
];

/** Whole days, today included: "7d" starts at midnight six days ago. */
function filterStartMs(filter: FilterRange): number {
  if (filter === 'all') return 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (filter === 'this_month') d.setDate(1);
  else d.setDate(d.getDate() - (filter === 'last_7' ? 6 : 29));
  return d.getTime();
}

function formatDist(meters: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') return `${(meters / METERS_PER_KM).toFixed(2)} km`;
  return `${(meters / METERS_PER_MILE).toFixed(2)} mi`;
}

function formatDuration(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = Math.floor(totalSeconds % 60);
  if (hrs > 0) return `${hrs}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatPaceForUnit(secPerMeter: number, units: 'imperial' | 'metric'): string {
  return formatPace(units === 'metric' ? paceToSecondsPerKm(secPerMeter) : paceToSecondsPerMile(secPerMeter));
}

function relativeDate(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function runTypeLabel(t: RunType | undefined): string {
  if (!t || t === 'free') return 'Run';
  if (t === 'long_run') return 'Long Run';
  if (t === 'hill_repeats') return 'Hills';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ─── Calendar month grid ──────────────────────────────────────────────────
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY_HEADERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface CalendarDay {
  day: number;
  dateStr: string;
  inCurrentMonth: boolean;
  runs: RunLog[];
  isToday: boolean;
}

function buildMonthGrid(year: number, month: number, runsByDate: Record<string, RunLog[]>): CalendarDay[] {
  const firstOfMonth = new Date(year, month, 1);
  const firstDay = firstOfMonth.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: CalendarDay[] = [];
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  // Leading days from previous month
  for (let i = firstDay - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    const prevMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    const dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, dateStr, inCurrentMonth: false, runs: runsByDate[dateStr] ?? [], isToday: dateStr === todayStr });
  }

  // Current month
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, dateStr, inCurrentMonth: true, runs: runsByDate[dateStr] ?? [], isToday: dateStr === todayStr });
  }

  // Trailing days to fill to a multiple of 7 (or 42 for stable height)
  const targetLength = Math.ceil(cells.length / 7) * 7;
  let trailingDay = 1;
  while (cells.length < targetLength) {
    const nextMonth = month === 11 ? 0 : month + 1;
    const nextYear = month === 11 ? year + 1 : year;
    const dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(trailingDay).padStart(2, '0')}`;
    cells.push({ day: trailingDay, dateStr, inCurrentMonth: false, runs: runsByDate[dateStr] ?? [], isToday: dateStr === todayStr });
    trailingDay++;
  }
  return cells;
}

export default function RunHistoryDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const run = useRun();

  const [tab, setTab] = useState<TabKey>('list');
  const [filter, setFilter] = useState<FilterRange>('last_7');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [logDrawerVisible, setLogDrawerVisible] = useState(false);

  const today = new Date();
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [calYear, setCalYear] = useState(today.getFullYear());

  const filteredRuns = useMemo(() => {
    const cutoff = filterStartMs(filter);
    const filtered = run.runHistory.filter(r => {
      const t = new Date(r.startTime).getTime();
      return cutoff === 0 || t >= cutoff;
    });
    // Most recent first
    return filtered.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [run.runHistory, filter]);

  const filterTotals = useMemo(() => {
    let totalMeters = 0;
    let totalSeconds = 0;
    for (const r of filteredRuns) {
      totalMeters += r.distanceMeters;
      totalSeconds += r.durationSeconds;
    }
    return { count: filteredRuns.length, totalMeters, totalSeconds };
  }, [filteredRuns]);

  // Group runs by date for calendar lookup
  const runsByDate = useMemo(() => {
    const map: Record<string, RunLog[]> = {};
    for (const r of run.runHistory) {
      if (!map[r.date]) map[r.date] = [];
      map[r.date].push(r);
    }
    return map;
  }, [run.runHistory]);

  const monthGrid = useMemo(() => buildMonthGrid(calYear, calMonth, runsByDate), [calYear, calMonth, runsByDate]);

  const monthMeters = useMemo(() => {
    let total = 0;
    for (const cell of monthGrid) {
      if (!cell.inCurrentMonth) continue;
      for (const r of cell.runs) total += r.distanceMeters;
    }
    return total;
  }, [monthGrid]);

  const handlePrevMonth = useCallback(() => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear(y => y - 1);
    } else {
      setCalMonth(m => m - 1);
    }
  }, [calMonth]);

  const handleNextMonth = useCallback(() => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear(y => y + 1);
    } else {
      setCalMonth(m => m + 1);
    }
  }, [calMonth]);

  const handleOpenRun = useCallback((runId: string) => {
    setSelectedRunId(runId);
    setLogDrawerVisible(true);
  }, []);

  const units = run.preferences.units;
  const recordRunIds = useMemo(() => new Set(run.runPRs.map((pr) => pr.runId)), [run.runPRs]);

  // Every opening starts on the last 7 days.
  useEffect(() => {
    if (!visible) setFilter('last_7');
  }, [visible]);

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Run History"
        headerExtra={<InsightsSegments items={TABS} value={tab} onChange={setTab} testIDPrefix="history-tab" />}
        scrollResetKey={tab}
        expand
        groupedBackground
      >
        {tab === 'list' && (
          <>
            <View style={styles.filterRow}>
              {FILTER_OPTIONS.map((opt) => (
                <Chip
                  key={opt.value}
                  label={opt.label}
                  variant="selectable"
                  selected={filter === opt.value}
                  onPress={() => setFilter(opt.value)}
                />
              ))}
            </View>

            <GroupedSection>
              <View style={styles.totalsRow}>
                <Stat value={String(filterTotals.count)} label="Runs" color={accent} />
                <Stat value={formatDist(filterTotals.totalMeters, units).split(' ')[0]} label={units === 'metric' ? 'km' : 'mi'} color={accent} />
                <Stat value={formatDuration(filterTotals.totalSeconds)} label="Time" color={accent} />
              </View>
            </GroupedSection>

            {filteredRuns.length === 0 ? (
              <EmptyState icon="figure-run" title="No runs in this range" message="Your runs will show up here after you save them." />
            ) : (
              <GroupedSection>
                {filteredRuns.map((r) => (
                  <ListRow
                    key={r.id}
                    icon="figure-run"
                    iconColor={r.runType === 'race' ? SEMANTIC.warning : r.runType === 'long_run' ? SEMANTIC.recovery : accent}
                    label={formatDist(r.distanceMeters, r.splitUnit)}
                    subtitle={`${relativeDate(r.startTime)} · ${runTypeLabel(r.runType)} · ${formatPaceForUnit(r.averagePaceSecondsPerMeter, r.splitUnit)} pace`}
                    value={formatDuration(r.durationSeconds)}
                    badge={recordRunIds.has(r.id) ? 'PR' : undefined}
                    chevron
                    onPress={() => handleOpenRun(r.id)}
                    accessibilityLabel={`Run on ${relativeDate(r.startTime)}, ${formatDist(r.distanceMeters, r.splitUnit)}, ${formatDuration(r.durationSeconds)}${recordRunIds.has(r.id) ? ', personal record' : ''}`}
                  />
                ))}
              </GroupedSection>
            )}
          </>
        )}

        {tab === 'calendar' && (
          <GroupedSection>
            <View style={styles.calendarBlock}>
              <View style={styles.monthHeader}>
                <TouchableOpacity style={styles.monthNavButton} onPress={handlePrevMonth} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Previous month">
                  <PlatformIcon name="chevron-left" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={styles.monthHeaderCenter}>
                  <Text style={[text.headline, { color: colors.text }]}>
                    {MONTH_NAMES[calMonth]} {calYear}
                  </Text>
                  <Text style={[text.caption, { color: colors.textSecondary }]}>
                    {formatDist(monthMeters, units)} this month
                  </Text>
                </View>
                <TouchableOpacity style={styles.monthNavButton} onPress={handleNextMonth} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Next month">
                  <PlatformIcon name="chevron-right" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <View style={styles.weekdayHeaderRow}>
                {WEEKDAY_HEADERS.map((wd, i) => (
                  <Text key={i} style={[text.caption, styles.weekdayHeader, { color: colors.textMuted }]}>
                    {wd}
                  </Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {monthGrid.map((cell, i) => {
                  const hasRun = cell.runs.length > 0 && cell.inCurrentMonth;
                  return (
                    <TouchableOpacity
                      key={`${cell.dateStr}-${i}`}
                      style={styles.calendarCell}
                      onPress={() => {
                        if (hasRun) handleOpenRun(cell.runs[0].id);
                      }}
                      disabled={!hasRun}
                      activeOpacity={0.7}
                    >
                      <View
                        style={[
                          styles.calendarCellInner,
                          cell.isToday && cell.inCurrentMonth && { borderColor: accent, borderWidth: 1.5 },
                          hasRun && { backgroundColor: withAlpha(accent, 0.1) },
                        ]}
                      >
                        <Text
                          style={[
                            text.subhead,
                            {
                              color: cell.inCurrentMonth
                                ? cell.isToday ? accent : colors.text
                                : colors.textMuted,
                              opacity: cell.inCurrentMonth ? 1 : 0.35,
                              ...(cell.isToday ? FONT.bold : FONT.medium),
                            },
                          ]}
                        >
                          {cell.day}
                        </Text>
                        {hasRun && <View style={[styles.calendarDot, { backgroundColor: accent }]} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: accent }]} />
                  <Text style={[text.caption, { color: colors.textSecondary }]}>Run day</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendRing, { borderColor: accent }]} />
                  <Text style={[text.caption, { color: colors.textSecondary }]}>Today</Text>
                </View>
              </View>
            </View>
          </GroupedSection>
        )}
      </Drawer>

      {/* Nested run log drawer */}
      <RunLogDrawer
        visible={logDrawerVisible}
        runId={selectedRunId}
        onClose={() => {
          setLogDrawerVisible(false);
          setSelectedRunId(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[4] },
  totalsRow: { flexDirection: 'row', paddingVertical: space[4], paddingHorizontal: space[3] },
  calendarBlock: { paddingHorizontal: space[2], paddingVertical: space[3] },
  monthHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: space[3] },
  monthNavButton: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  monthHeaderCenter: { flex: 1, alignItems: 'center' },
  weekdayHeaderRow: { flexDirection: 'row', marginBottom: space[1] },
  weekdayHeader: { flex: 1, textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
  calendarCellInner: { flex: 1, borderRadius: radius.sub, alignItems: 'center', justifyContent: 'center' },
  calendarDot: { width: 5, height: 5, borderRadius: radius.bar, marginTop: 2 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: space[5], marginTop: space[3] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  legendDot: { width: 8, height: 8, borderRadius: radius.bar },
  legendRing: { width: 10, height: 10, borderRadius: radius.meta, borderWidth: 1.5 },
});
