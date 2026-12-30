import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { GroupedSection, ListRow, MenuRow, OptionRow, SwitchRow } from '@/components/drawers/GroupedList';
import InsightsLinkRow from '@/components/insights/InsightsLinkRow';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { themedSignal } from '@/theme/packs';
import { useRun } from '@/context/RunContext';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import {
  RunLog,
  RunType,
  METERS_PER_MILE,
  METERS_PER_KM,
} from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { FONT, text, TYPE_SIZE } from '@/theme/type';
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

type FilterRange = 'last_7' | 'this_month' | 'last_30' | 'year' | 'all';

const FILTER_OPTIONS: { value: FilterRange; label: string }[] = [
  { value: 'last_7', label: 'Last 7 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_30', label: 'Last 30 days' },
  { value: 'year', label: 'This year' },
  { value: 'all', label: 'All time' },
];

/** Whole days, today included: "7d" starts at midnight six days ago. */
function filterStartMs(filter: FilterRange): number {
  if (filter === 'all') return 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (filter === 'year') { d.setMonth(0, 1); return d.getTime(); }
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

type SortKey = 'newest' | 'oldest' | 'longest' | 'fastest';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'longest', label: 'Longest distance' },
  { key: 'fastest', label: 'Fastest pace' },
];
type SourceKey = 'all' | 'tracked' | 'imported' | 'manual';
const SOURCE_OPTIONS: { key: SourceKey; label: string }[] = [
  { key: 'all', label: 'Everything' },
  { key: 'tracked', label: 'Tracked in Zeal' },
  { key: 'imported', label: 'Imported (Health, etc.)' },
  { key: 'manual', label: 'Logged by hand' },
];
function sourceOf(r: RunLog): SourceKey {
  if (r.importedFrom) return 'imported';
  if (r.source === 'manual') return 'manual';
  return 'tracked';
}
/** Chips shown for the type filter, in this order, when the history has any of that type. */
const TYPE_ORDER: RunType[] = ['free', 'easy', 'tempo', 'long_run', 'interval', 'recovery', 'race', 'fartlek', 'hill_repeats', 'progression', 'walk'];
const typeChipLabel = (t: RunType) => (t === 'free' ? 'Runs' : t === 'walk' ? 'Walks' : runTypeLabel(t));
const typeKey = (r: RunLog): RunType => r.runType ?? 'free';

function weekStartMs(iso: string): number {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d.getTime();
}

/** One color per kind of run, so a glance down the list shows the mix. */
function runTypeColor(type: RunType, fallback: string): string {
  switch (type) {
    case 'easy': return SEMANTIC.success;
    case 'recovery': return SEMANTIC.info;
    case 'tempo': case 'progression': case 'hill_repeats': return SEMANTIC.warning;
    case 'interval': case 'fartlek': return SEMANTIC.danger;
    case 'long_run': return SEMANTIC.recovery;
    case 'race': return SEMANTIC.warning;
    default: return fallback;
  }
}

/** Where the run came from. Zeal's own GPS runs get no icon. */
function runSourceIcon(r: RunLog): AppIconName | null {
  if (r.importedFrom || r.healthWorkoutId) return 'watch';
  if (r.source === 'treadmill') return 'activity';
  if (r.source === 'manual') return 'pencil';
  return null;
}

export default function RunHistoryDrawer({ visible, onClose }: Props) {
  const { colors, accent } = useZealTheme();
  const run = useRun();

  const [tab, setTab] = useState<TabKey>('list');
  const [filter, setFilter] = useState<FilterRange>('last_7');
  const [types, setTypes] = useState<RunType[]>([]); // empty = every type
  const [sort, setSort] = useState<SortKey>('newest');
  const [source, setSource] = useState<SourceKey>('all');
  const [walksInTotals, setWalksInTotals] = useState(true);
  const [byWeek, setByWeek] = useState(false);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [picker, setPicker] = useState<'time' | 'type' | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [logDrawerVisible, setLogDrawerVisible] = useState(false);

  const today = new Date();
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [calYear, setCalYear] = useState(today.getFullYear());

  const presentTypes = useMemo(() => {
    const have = new Set(run.runHistory.map(typeKey));
    return TYPE_ORDER.filter((t) => have.has(t));
  }, [run.runHistory]);

  const filteredRuns = useMemo(() => {
    const cutoff = filterStartMs(filter);
    const filtered = run.runHistory.filter(r => {
      const t = new Date(r.startTime).getTime();
      if (cutoff !== 0 && t < cutoff) return false;
      if (types.length > 0 && !types.includes(typeKey(r))) return false;
      if (source !== 'all' && sourceOf(r) !== source) return false;
      return true;
    });
    const time = (r: RunLog) => new Date(r.startTime).getTime();
    return filtered.sort((a, b) => {
      if (sort === 'oldest') return time(a) - time(b);
      if (sort === 'longest') return b.distanceMeters - a.distanceMeters;
      if (sort === 'fastest') {
        const pa = a.averagePaceSecondsPerMeter > 0 ? a.averagePaceSecondsPerMeter : Infinity;
        const pb = b.averagePaceSecondsPerMeter > 0 ? b.averagePaceSecondsPerMeter : Infinity;
        return pa - pb;
      }
      return time(b) - time(a);
    });
  }, [run.runHistory, filter, types, source, sort]);

  const filterTotals = useMemo(() => {
    let count = 0;
    let totalMeters = 0;
    let totalSeconds = 0;
    for (const r of filteredRuns) {
      if (!walksInTotals && r.runType === 'walk') continue;
      count++;
      totalMeters += r.distanceMeters;
      totalSeconds += r.durationSeconds;
    }
    return { count, totalMeters, totalSeconds };
  }, [filteredRuns, walksInTotals]);

  // Week sections only make sense when the list runs in date order.
  const weekGroups = useMemo(() => {
    if (!byWeek || (sort !== 'newest' && sort !== 'oldest')) return null;
    const map = new Map<number, RunLog[]>();
    for (const r of filteredRuns) {
      const k = weekStartMs(r.startTime);
      const bucket = map.get(k);
      if (bucket) bucket.push(r); else map.set(k, [r]);
    }
    return [...map.entries()].map(([k, list]) => {
      const start = new Date(k);
      const end = new Date(k + 6 * 86400000);
      const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const meters = list.reduce((sum, r) => sum + r.distanceMeters, 0);
      return { key: k, title: `${fmt(start)} – ${fmt(end)} · ${formatDist(meters, run.preferences.units)}`, list };
    });
  }, [byWeek, sort, filteredRuns, run.preferences.units]);

  // Newest/Oldest first: one section per day, titled Today, Yesterday, Friday... (week mode keeps its own sections).
  const dayGroups = useMemo(() => {
    if (byWeek || (sort !== 'newest' && sort !== 'oldest')) return null;
    const out: { key: string; title: string; list: RunLog[] }[] = [];
    for (const r of filteredRuns) {
      const d = new Date(r.startTime);
      d.setHours(0, 0, 0, 0);
      const key = String(d.getTime());
      const last = out[out.length - 1];
      if (last && last.key === key) last.list.push(r);
      else out.push({ key, title: relativeDate(r.startTime), list: [r] });
    }
    return out;
  }, [byWeek, sort, filteredRuns]);

  const timeLabel = FILTER_OPTIONS.find((o) => o.value === filter)?.label ?? '';
  const typeLabel = types.length === 0
    ? 'All types'
    : types.length === 1 ? typeChipLabel(types[0]) : `${types.length} types`;

  const toggleType = useCallback((t: RunType) => {
    setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  }, []);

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
    if (!visible) { setFilter('last_7'); setTypes([]); setOptionsVisible(false); setPicker(null); }
  }, [visible]);

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Run History"
        rightContent={
          <TouchableOpacity
            onPress={() => setOptionsVisible(true)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="History options"
            testID="history-options"
          >
            <PlatformIcon name="sliders-horizontal" size={20} color={accent} />
          </TouchableOpacity>
        }
        headerExtra={<InsightsSegments items={TABS} value={tab} onChange={setTab} testIDPrefix="history-tab" />}
        scrollResetKey={tab}
        expand
        groupedBackground
      >
        {tab === 'list' && (
          <>
            <View style={styles.totalsHead}>
              <Text style={[styles.totalsEyebrow, { color: colors.textSecondary }]}>{timeLabel.toUpperCase()}</Text>
              <View style={styles.totalsRowBig}>
                <Text style={[text.historyTotal, { color: colors.text }]}>{formatDist(filterTotals.totalMeters, units).split(' ')[0]}</Text>
                <Text style={[styles.totalsUnit, { color: colors.textSecondary }]}>{units === 'metric' ? 'km' : 'mi'}</Text>
              </View>
              <Text style={[text.subhead, { color: colors.textSecondary }]}>
                {filterTotals.count} {filterTotals.count === 1 ? 'activity' : 'activities'} · {formatDuration(filterTotals.totalSeconds)}
              </Text>
            </View>

            <View style={styles.filterRow}>
              <TouchableOpacity
                style={[styles.selectBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => setPicker('time')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Time range: ${timeLabel}`}
                testID="history-time-select"
              >
                <Text style={[text.subhead, { color: colors.text, ...FONT.medium }]} numberOfLines={1}>{timeLabel}</Text>
                <PlatformIcon name="chevron-down" size={14} color={colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.selectBtn, { backgroundColor: types.length ? withAlpha(accent, 0.14) : colors.card, borderColor: types.length ? accent : colors.border }]}
                onPress={() => setPicker('type')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Types: ${typeLabel}`}
                testID="history-type-select"
              >
                <Text style={[text.subhead, { color: colors.text, ...FONT.medium }]} numberOfLines={1}>{typeLabel}</Text>
                <PlatformIcon name="chevron-down" size={14} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>


            {filteredRuns.length === 0 ? (
              <EmptyState icon="figure-run" title="Nothing in this range" message="Runs and walks show up here after you save them. Try a wider range or fewer filters." />
            ) : (
              <>
                {(weekGroups ?? dayGroups ?? [{ key: 0, title: undefined as string | undefined, list: filteredRuns }]).map((g) => (
                  <GroupedSection key={g.key} title={g.title}>
                  {g.list.map((r) => (
                    <ListRow
                      key={r.id}
                      icon={r.runType === 'walk' ? 'footprints' : 'figure-run'}
                      iconColor={themedSignal(colors, runTypeColor(r.runType, accent))}
                      label={formatDist(r.distanceMeters, r.splitUnit)}
                      subtitle={`${dayGroups ? '' : `${relativeDate(r.startTime)} · `}${runTypeLabel(r.runType)} · ${formatPaceForUnit(r.averagePaceSecondsPerMeter, r.splitUnit)} pace`}
                      badge={recordRunIds.has(r.id) ? 'PR' : undefined}
                      trailing={(
                        <View style={styles.trailing}>
                          <Text style={[text.body, { color: colors.textSecondary }]}>{formatDuration(r.durationSeconds)}</Text>
                          {runSourceIcon(r) ? <PlatformIcon name={runSourceIcon(r)!} size={14} color={colors.textMuted} /> : null}
                          <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
                        </View>
                      )}
                      onPress={() => handleOpenRun(r.id)}
                      accessibilityLabel={`${r.runType === 'walk' ? 'Walk' : 'Run'} on ${relativeDate(r.startTime)}, ${formatDist(r.distanceMeters, r.splitUnit)}, ${formatDuration(r.durationSeconds)}${recordRunIds.has(r.id) ? ', personal record' : ''}`}
                    />
                  ))}
                  </GroupedSection>
                ))}
              </>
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

        <GroupedSection>
          <InsightsLinkRow tab="running" label="See running insights" />
        </GroupedSection>
      </Drawer>

      <Drawer
        visible={picker !== null && visible}
        onClose={() => setPicker(null)}
        onDone={() => setPicker(null)}
        title={picker === 'type' ? 'Types' : 'Time Range'}
        resizable
      >
        {picker === 'time' ? (
          <GroupedSection>
            {FILTER_OPTIONS.map((opt) => (
              <OptionRow key={opt.value} label={opt.label} selected={filter === opt.value} onPress={() => { setFilter(opt.value); setPicker(null); }} />
            ))}
          </GroupedSection>
        ) : (
          <GroupedSection footer="Pick as many as you like.">
            <OptionRow label="All types" selected={types.length === 0} onPress={() => setTypes([])} />
            {presentTypes.map((t) => (
              <OptionRow key={t} label={typeChipLabel(t)} selected={types.includes(t)} onPress={() => toggleType(t)} />
            ))}
          </GroupedSection>
        )}
      </Drawer>

      <Drawer visible={optionsVisible && visible} onClose={() => setOptionsVisible(false)} onDone={() => setOptionsVisible(false)} title="History Options" resizable>
        <GroupedSection title="Show">
          <MenuRow
            label="Sort by"
            options={SORTS.map((o) => ({ title: o.label }))}
            selectedIndex={SORTS.findIndex((o) => o.key === sort)}
            onSelect={(i) => setSort(SORTS[i].key)}
            testID="history-sort"
          />
          <MenuRow
            label="Source"
            options={SOURCE_OPTIONS.map((o) => ({ title: o.label }))}
            selectedIndex={SOURCE_OPTIONS.findIndex((o) => o.key === source)}
            onSelect={(i) => setSource(SOURCE_OPTIONS[i].key)}
            testID="history-source"
          />
        </GroupedSection>
        <GroupedSection title="Layout" footer="Week sections follow date order, so they apply to Newest and Oldest first.">
          <SwitchRow label="Group by week" value={byWeek} onValueChange={setByWeek} testID="history-group-week" />
          <SwitchRow label="Count walks in totals" subtitle="Walks still show in the list either way." value={walksInTotals} onValueChange={setWalksInTotals} testID="history-walks-totals" />
        </GroupedSection>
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
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  totalsHead: { paddingHorizontal: space[2], marginBottom: space[2], gap: space[1] },
  totalsEyebrow: { fontSize: TYPE_SIZE.footnote, letterSpacing: 0.6, fontWeight: '600' },
  totalsRowBig: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  totalsUnit: { fontSize: TYPE_SIZE.title3, fontWeight: '600' },
  filterRow: { flexDirection: 'row', gap: space[2], marginBottom: space[4] },
  selectBtn: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[2], paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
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
