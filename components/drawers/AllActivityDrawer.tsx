// Everything you've done in one list: runs and workouts, newest first, grouped by month.
// Same look as Run History (select buttons for time and type, grouped rows); tapping a row opens its full detail.
import React, { useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Platform, View, Text, StyleSheet, TouchableOpacity, Pressable, type LayoutRectangle } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import ShareViewer from '@/components/share/ShareViewer';
import { runSharePages } from '@/components/share/runSharePages';
import { flyoverSharePages } from '@/components/run/FlyoverPlayer';
import { workoutSharePages } from '@/components/share/workoutSharePages';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { GroupedSection, ListRow, SearchRow } from '@/components/drawers/GroupedList';
import RunLogDrawer from '@/components/drawers/RunLogDrawer';
import { PlatformIcon } from '@/components/PlatformIcon';
import type { AppIconName } from '@/constants/iconMap';
import { useZealTheme } from '@/context/AppContext';
import { themedStyle, type ResolvedLook } from '@/theme/packs';
import { useRun } from '@/context/RunContext';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useAppContext } from '@/context/AppContext';
import { fillRoutesFromHealth, importHealthCandidates, mergeFromHealth, scanHealth, type HealthCandidate } from '@/services/healthSync';
import { toast } from '@/services/toast';
import { askChoice, confirm } from '@/services/confirm';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';
import { FONT, text } from '@/theme/type';
import { SEMANTIC, WHITE, WORKOUT_STYLE_COLORS, withAlpha } from '@/theme/color';
import { swatch } from '@/theme/palette';
import { radius, radiusStep, space } from '@/theme/shape';
import { minutesLabel } from '@/utils/duration';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Which side opens first: the month calendar (from the calendar icon) or the list. */
  initialTab?: Tab;
}

type Tab = 'calendar' | 'list';
const TABS: { key: Tab; label: string }[] = [
  { key: 'calendar', label: 'Calendar' },
  { key: 'list', label: 'List' },
];

type Range = 'last_30' | 'last_90' | 'year' | 'all';
// Short labels so each one sits inside its pill.
const RANGES: { value: Range; label: string; short: string }[] = [
  { value: 'last_30', label: 'Last 30 days', short: '30D' },
  { value: 'last_90', label: 'Last 3 months', short: '3M' },
  { value: 'year', label: 'This year', short: 'YTD' },
  { value: 'all', label: 'All time', short: 'All' },
];

type Origin = 'all' | 'zeal' | 'health';
const ORIGINS: { value: Origin; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'zeal', label: 'Zeal' },
  { value: 'health', label: 'Health' },
];

/** One row of the log, whatever it is. */
interface Item {
  id: string;
  kind: 'run' | 'workout';
  /** Type key for the filter: "run", "walk", or the workout style. */
  type: string;
  typeLabel: string;
  at: number;
  title: string;
  detail: string;
  right: string;
  icon: AppIconName;
  /** Workout: its style's color. Run: a 50% version of a workout color, one per run type. */
  color: string;
  fromHealth: boolean;
  search: string;
}

/** Each kind of run borrows a workout color, shown at half strength. */
const RUN_TYPE_COLOR: Record<string, string> = {
  easy: WORKOUT_STYLE_COLORS.Mobility,
  tempo: WORKOUT_STYLE_COLORS.CrossFit,
  long_run: WORKOUT_STYLE_COLORS.Strength,
  interval: WORKOUT_STYLE_COLORS.Bodybuilding,
  fartlek: WORKOUT_STYLE_COLORS.Bodybuilding,
  hill_repeats: WORKOUT_STYLE_COLORS.Bodybuilding,
  recovery: WORKOUT_STYLE_COLORS.Pilates,
  race: swatch.orange500,
  progression: WORKOUT_STYLE_COLORS.CrossFit,
  walk: WORKOUT_STYLE_COLORS['Low-Impact'],
};
const runColor = (look: ResolvedLook, runType: string | undefined) => withAlpha(themedStyle(look, RUN_TYPE_COLOR[runType ?? ''] ?? WORKOUT_STYLE_COLORS.Strength), 0.5);

function rangeStart(range: Range): number {
  if (range === 'all') return 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (range === 'year') { d.setMonth(0, 1); return d.getTime(); }
  d.setDate(d.getDate() - (range === 'last_30' ? 29 : 89));
  return d.getTime();
}

const clock = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const dayLabel = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - t.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

const monthLabel = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const dateKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function AllActivityDrawer({ visible, onClose, initialTab = 'list' }: Props) {
  const { colors, accent, look } = useZealTheme();
  const run = useRun();
  const tracking = useWorkoutTracking();
  const units = run.preferences.units;
  const ctx = useAppContext();
  const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';
  const [sharing, setSharing] = useState<Item | null>(null);
  const [waiting, setWaiting] = useState<HealthCandidate[]>([]);

  const [tab, setTab] = useState<Tab>(initialTab);
  const [range, setRange] = useState<Range>('last_30');
  const [origin, setOrigin] = useState<Origin>('all');
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const [openMenu, setOpenMenu] = useState<'time' | 'type' | 'source' | null>(null);
  const [spots, setSpots] = useState<Partial<Record<'time' | 'type' | 'source', LayoutRectangle>>>({});
  const [runId, setRunId] = useState<string | null>(null);
  const now = new Date();
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [pickedDay, setPickedDay] = useState<string | null>(dateKey(Date.now()));

  const items = useMemo<Item[]>(() => {
    const dist = (m: number) => (units === 'metric' ? `${(m / METERS_PER_KM).toFixed(2)} km` : `${(m / METERS_PER_MILE).toFixed(2)} mi`);
    const runs: Item[] = run.runHistory.filter((r) => !r.isTentative).map((r) => {
      const walk = r.runType === 'walk';
      const at = new Date(r.startTime).getTime();
      return {
        id: r.id,
        kind: 'run',
        type: walk ? 'walk' : 'run',
        typeLabel: walk ? 'Walk' : 'Run',
        at,
        title: dist(r.distanceMeters),
        detail: `${dayLabel(at)} · ${walk ? 'Walk' : 'Run'}`,
        right: clock(r.durationSeconds),
        icon: walk ? 'footprints' : 'figure-run',
        color: runColor(look, r.runType),
        fromHealth: !!r.importedFrom,
        search: `${walk ? 'walk' : 'run'} ${r.runType ?? ''} ${r.importedFrom ?? ''} ${r.date}`.toLowerCase(),
      };
    });
    const workouts: Item[] = tracking.workoutHistory.map((w) => {
      const at = new Date(w.startTime ?? `${w.date}T12:00:00`).getTime();
      const sets = w.totalSets > 0 ? ` · ${w.totalSets} sets` : '';
      return {
        id: w.id,
        kind: 'workout',
        type: `w:${w.workoutStyle}`,
        typeLabel: w.workoutStyle,
        at,
        title: w.workoutName || w.workoutStyle,
        detail: `${dayLabel(at)} · ${w.workoutStyle}${sets}`,
        right: minutesLabel(w.duration),
        icon: 'dumbbell',
        color: look.styleHues[w.workoutStyle] ?? accent,
        fromHealth: !!w.importedFrom,
        search: `${w.workoutName} ${w.workoutStyle} ${w.split} ${w.importedFrom ?? ''} ${w.exercises.map((e) => e.exerciseName).join(' ')}`.toLowerCase(),
      };
    });
    return [...runs, ...workouts].filter((i) => Number.isFinite(i.at)).sort((a, b) => b.at - a.at);
  }, [run.runHistory, tracking.workoutHistory, units, accent, look]);

  const typeOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const i of items) if (!seen.has(i.type)) seen.set(i.type, i.kind === 'run' ? (i.type === 'walk' ? 'Walks' : 'Runs') : i.typeLabel);
    return [{ value: 'all', label: 'All' }, ...[...seen.entries()].map(([value, label]) => ({ value, label }))];
  }, [items]);

  const shown = useMemo(() => {
    const from = rangeStart(range);
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (from && i.at < from) return false;
      if (type !== 'all' && i.type !== type) return false;
      if (origin === 'health' && !i.fromHealth) return false;
      if (origin === 'zeal' && i.fromHealth) return false;
      return !q || i.search.includes(q);
    });
  }, [items, range, type, origin, query]);

  const groups = useMemo(() => {
    const out: { key: string; list: Item[] }[] = [];
    for (const i of shown) {
      const key = monthLabel(i.at);
      if (out.length && out[out.length - 1].key === key) out[out.length - 1].list.push(i);
      else out.push({ key, list: [i] });
    }
    return out;
  }, [shown]);

  // Calendar: every activity by day (the filters apply to the list only).
  const byDay = useMemo(() => {
    const map: Record<string, Item[]> = {};
    for (const i of items) (map[dateKey(i.at)] ??= []).push(i);
    return map;
  }, [items]);

  const cells = useMemo(() => {
    const first = new Date(calYear, calMonth, 1).getDay();
    const days = new Date(calYear, calMonth + 1, 0).getDate();
    const out: (number | null)[] = Array(first).fill(null);
    for (let d = 1; d <= days; d++) out.push(d);
    while (out.length % 7) out.push(null);
    return out;
  }, [calYear, calMonth]);

  const keyOf = (day: number) => `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const stepMonth = (by: number) => {
    const d = new Date(calYear, calMonth + by, 1);
    setCalMonth(d.getMonth());
    setCalYear(d.getFullYear());
    setPickedDay(null);
  };

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      const t = new Date();
      setCalMonth(t.getMonth());
      setCalYear(t.getFullYear());
      setPickedDay(dateKey(t.getTime()));
    } else {
      setRange('last_30'); setOrigin('all'); setType('all'); setQuery(''); setOpenMenu(null);
    }
  }, [visible, initialTab]);

  const open = (i: Item) => {
    if (i.kind === 'run') {
      setRunId(i.id);
    } else {
      tracking.setSelectedLogId(i.id);
      tracking.setWorkoutLogDetailVisible(true);
    }
  };

  const confirmDelete = async (i: Item) => {
    const ok = await confirm({
      title: `Delete this ${i.kind === 'run' ? (i.type === 'walk' ? 'walk' : 'run') : 'workout'}?`,
      message: i.kind === 'run' ? 'It is removed from Zeal and your records are recalculated. Health keeps its own copy.' : 'It is removed from Zeal. Health keeps its own copy.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    if (i.kind === 'run') void run.deleteRun(i.id); else tracking.removeWorkoutLog(i.id);
  };

  const resync = async () => {
    await mergeFromHealth(
      { workouts: tracking.workoutHistory, runs: run.runHistory, applyWorkouts: tracking.applyHealthData, applyRuns: run.applyHealthRunData },
      { force: true },
    );
    await fillRoutesFromHealth({ runs: run.runHistory, applyRuns: run.applyHealthRunData });
    toast.info(`Checked ${healthName}`, 'Heart rate, calories and routes were filled in where Health had them.');
  };

  const showActions = (i: Item) => {
    const labels = ['Share', ...(ctx.healthConnected ? [`Re-sync from ${healthName}`] : []), 'Delete', 'Cancel'];
    const act = (label: string) => {
      if (label === 'Share') setSharing(i);
      else if (label === 'Delete') confirmDelete(i);
      else if (label.startsWith('Re-sync')) void resync();
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: labels.indexOf('Delete'), title: i.title },
        (idx) => { if (idx < labels.length - 1) act(labels[idx]); },
      );
    } else {
      askChoice(i.title, undefined, labels.slice(0, -1).map((l) => ({ label: l, destructive: l === 'Delete', onPress: () => act(l) })));
    }
  };

  const row = (i: Item) => (
    <ReanimatedSwipeable
      key={`${i.kind}-${i.id}`}
      friction={2}
      overshootRight={false}
      rightThreshold={60}
      renderRightActions={() => (
        <Pressable style={styles.swipeDelete} onPress={() => confirmDelete(i)} accessibilityRole="button" accessibilityLabel="Delete">
          <PlatformIcon name="trash" size={20} color={WHITE} />
          <Text style={[text.footnote, { color: WHITE, ...FONT.semibold }]}>Delete</Text>
        </Pressable>
      )}
    >
      <View style={{ backgroundColor: colors.card }}>
        <ListRow
          icon={i.icon}
          iconColor={i.color}
          label={i.title}
          subtitle={i.detail}
          trailing={(
            <View style={styles.trailing}>
              <Text style={[text.body, { color: colors.textSecondary }]}>{i.right}</Text>
              {i.fromHealth ? <PlatformIcon name="watch" size={14} color={colors.textMuted} /> : null}
              <PlatformIcon name="chevron-right" size={13} color={colors.textMuted} strokeWidth={2.6} />
            </View>
          )}
          onPress={() => open(i)}
          onLongPress={() => showActions(i)}
          accessibilityLabel={`${i.typeLabel}, ${i.detail}, ${i.right}`}
        />
      </View>
    </ReanimatedSwipeable>
  );

  // Health workouts not in Zeal yet, shown at the top of the list with an Import button each.
  useEffect(() => {
    if (!visible || tab !== 'list' || !ctx.healthConnected || Platform.OS === 'web') { setWaiting([]); return; }
    let live = true;
    const days = range === 'last_30' ? 30 : range === 'last_90' ? 90 : range === 'year' ? 366 : 3650;
    void scanHealth({ workouts: tracking.workoutHistory, runs: run.runHistory, mapStyle: mapHealthActivityToZealStyle }, days)
      .then((c) => { if (live) setWaiting(c); })
      .catch(() => { if (live) setWaiting([]); });
    return () => { live = false; };
  }, [visible, tab, range, ctx.healthConnected, tracking.workoutHistory, run.runHistory]);

  const importOne = (c: HealthCandidate) => {
    setWaiting((cur) => cur.filter((x) => x.id !== c.id));
    void importHealthCandidates({ importRuns: run.importHealthRuns, importWorkouts: tracking.importHealthWorkouts }, [c])
      .then(() => toast.success('Added 1 workout', `From ${healthName}.`))
      .catch(() => { setWaiting((cur) => [c, ...cur]); toast.error('Could not add it', 'Try again in a moment.'); });
  };

  const waitingShown = useMemo(() => {
    if (type !== 'all' || origin === 'zeal') return [];
    const q = query.trim().toLowerCase();
    return waiting.filter((c) => !q || `${c.activityType} ${c.source}`.toLowerCase().includes(q));
  }, [waiting, type, origin, query]);

  /** A pill labelled with what it filters; tapping drops a menu right under it. */
  const pill = (
    which: 'time' | 'type' | 'source',
    caption: string,
    value: string,
    active: boolean,
    testID: string,
  ) => (
    <Pressable
      onPress={() => setOpenMenu((cur) => (cur === which ? null : which))}
      onLayout={(e) => { const r = e.nativeEvent.layout; setSpots((cur) => ({ ...cur, [which]: r })); }}
      style={[styles.pill, { backgroundColor: active || openMenu === which ? withAlpha(accent, 0.14) : colors.card, borderColor: active || openMenu === which ? accent : colors.border }]}
      accessibilityRole="button"
      accessibilityLabel={`${caption}: ${value}`}
      testID={testID}
    >
      <Text style={[text.subhead, styles.pillText, { color: colors.text, ...FONT.medium }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        <Text style={{ color: colors.textSecondary }}>{caption}: </Text>{value}
      </Text>
      <PlatformIcon name={openMenu === which ? 'chevron-up' : 'chevron-down'} size={13} color={colors.textSecondary} />
    </Pressable>
  );

  const rangeOpts = RANGES.map((r) => ({ value: r.value, label: r.label }));
  const typeShort = typeOptions.find((t) => t.value === type)?.label ?? 'All';
  const dayItems = pickedDay ? (byDay[pickedDay] ?? []) : [];
  const menu = openMenu === 'time' ? { opts: rangeOpts, cur: range as string, set: (v: string) => setRange(v as Range) }
    : openMenu === 'source' ? { opts: ORIGINS as { value: string; label: string }[], cur: origin as string, set: (v: string) => setOrigin(v as Origin) }
    : openMenu === 'type' ? { opts: typeOptions, cur: type, set: setType }
    : null;

  return (
    <>
      <Drawer
        visible={visible}
        onClose={onClose}
        title="Activity"
        headerExtra={<InsightsSegments items={TABS} value={tab} onChange={setTab} testIDPrefix="activity-tab" />}
        scrollResetKey={tab}
        expand
        groupedBackground
        hasTextInput
      >
        {tab === 'list' ? (
          <>
            <GroupedSection>
              <SearchRow value={query} onChangeText={setQuery} placeholder="Search" />
            </GroupedSection>
            <View style={styles.filterWrap}>
              <View style={styles.filterRow}>
                {pill('time', 'Date', RANGES.find((r) => r.value === range)?.short ?? '30D', false, 'activity-time-select')}
                {pill('type', 'Type', typeShort, type !== 'all', 'activity-type-select')}
                {pill('source', 'Source', ORIGINS.find((o) => o.value === origin)?.label ?? 'All', origin !== 'all', 'activity-source-select')}
              </View>
              {menu && openMenu && spots[openMenu] ? (
                <View
                  style={[
                    styles.dropdown,
                    { backgroundColor: colors.card, borderColor: colors.border, top: spots[openMenu]!.y + spots[openMenu]!.height + space[1] },
                    openMenu === 'source' ? { right: 0 } : { left: spots[openMenu]!.x },
                  ]}
                  testID="activity-dropdown"
                >
                  {menu.opts.map((o, idx) => (
                    <Pressable
                      key={o.value}
                      style={[styles.dropRow, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                      onPress={() => { menu.set(o.value); setOpenMenu(null); }}
                      accessibilityRole="button"
                    >
                      <Text style={[text.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>{o.label}</Text>
                      {menu.cur === o.value ? <PlatformIcon name="check" size={16} color={accent} /> : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>

            {waitingShown.length > 0 ? (
              <GroupedSection title={`Not imported · ${healthName}`} footer="Tap Import to add one. They count toward your records, score and streaks.">
                {waitingShown.slice(0, 20).map((c) => (
                  <ListRow
                    key={`health-${c.id}`}
                    icon={c.kind === 'run' ? 'figure-run' : 'dumbbell'}
                    iconColor={colors.textMuted}
                    label={c.activityType.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^(Traditional|Functional) /, '')}
                    subtitle={`${new Date(c.startDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${c.source}`}
                    trailing={(
                      <Pressable style={[styles.importBtn, { backgroundColor: withAlpha(accent, 0.16) }]} onPress={() => importOne(c)} accessibilityRole="button" accessibilityLabel="Import" testID={`activity-import-${c.id}`}>
                        <Text style={[text.subhead, { color: accent, ...FONT.semibold }]}>Import</Text>
                      </Pressable>
                    )}
                  />
                ))}
              </GroupedSection>
            ) : null}

            {groups.length === 0 ? (
              <EmptyState icon="search" title="Nothing here" message="Try a wider time range or fewer filters." />
            ) : groups.map((g) => (
              <GroupedSection key={g.key} title={g.key}>{g.list.map(row)}</GroupedSection>
            ))}
          </>
        ) : (
          <>
            <GroupedSection>
              <View style={styles.calendarBlock}>
                <View style={styles.monthHeader}>
                  <TouchableOpacity style={styles.monthNav} onPress={() => stepMonth(-1)} accessibilityRole="button" accessibilityLabel="Previous month">
                    <PlatformIcon name="chevron-left" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <Text style={[text.headline, { color: colors.text, flex: 1, textAlign: 'center' }]}>{MONTHS[calMonth]} {calYear}</Text>
                  <TouchableOpacity style={styles.monthNav} onPress={() => stepMonth(1)} accessibilityRole="button" accessibilityLabel="Next month">
                    <PlatformIcon name="chevron-right" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>
                <View style={styles.weekRow}>
                  {WEEKDAYS.map((d, i) => <Text key={i} style={[text.caption, styles.weekday, { color: colors.textMuted }]}>{d}</Text>)}
                </View>
                <View style={styles.grid}>
                  {cells.map((d, i) => {
                    if (d === null) return <View key={i} style={styles.cell} />;
                    const k = keyOf(d);
                    const dayList = byDay[k] ?? [];
                    const has = dayList.length > 0;
                    const isToday = k === dateKey(Date.now());
                    const picked = k === pickedDay;
                    return (
                      <TouchableOpacity key={i} style={styles.cell} onPress={() => setPickedDay(k)} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`${MONTHS[calMonth]} ${d}${has ? ', has activity' : ''}`}>
                        <View style={[styles.cellInner, picked && { backgroundColor: accent }, !picked && isToday && { borderColor: accent, borderWidth: 1.5 }]}>
                          <Text style={[text.subhead, { color: picked ? colors.background : isToday ? accent : colors.text, ...(isToday || picked ? FONT.bold : FONT.medium) }]}>{d}</Text>
                          {has ? (
                            <View style={styles.dots}>
                              {dayList.slice(0, 3).map((it) => <View key={`${it.kind}-${it.id}`} style={[styles.dot, { backgroundColor: picked ? colors.background : it.color }]} />)}
                            </View>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </GroupedSection>
            {pickedDay ? (
              dayItems.length > 0 ? (
                <GroupedSection title={new Date(`${pickedDay}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}>
                  {dayItems.map(row)}
                </GroupedSection>
              ) : (
                <Text style={[text.footnote, styles.empty, { color: colors.textMuted }]}>Nothing logged this day.</Text>
              )
            ) : null}
          </>
        )}
      </Drawer>

      <ShareViewer
        visible={sharing !== null}
        onClose={() => setSharing(null)}
        pages={(() => {
          if (!sharing) return [];
          if (sharing.kind === 'run') { const r = run.runHistory.find((x) => x.id === sharing.id); return r ? [...flyoverSharePages(r, run.runPRs), ...runSharePages(r, accent)] : []; }
          const w = tracking.workoutHistory.find((x) => x.id === sharing.id);
          return w ? workoutSharePages(w, accent) : [];
        })()}
      />

      <RunLogDrawer visible={runId !== null} runId={runId} onClose={() => setRunId(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: 'center', paddingVertical: space[4] },
  swipeDelete: { width: 84, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: SEMANTIC.danger },
  importBtn: { paddingHorizontal: space[4], height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterWrap: { zIndex: 10, marginBottom: space[4] },
  filterRow: { flexDirection: 'row', gap: space[2] },
  pillText: { flexShrink: 1 },
  dropdown: { position: 'absolute', minWidth: 190, borderRadius: radiusStep.r17, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', zIndex: 20, elevation: 8 },
  dropRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44, paddingHorizontal: space[4] },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[1], height: 36, paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  calendarBlock: { paddingHorizontal: space[2], paddingVertical: space[3] },
  monthHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: space[3] },
  monthNav: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row', marginBottom: space[1] },
  weekday: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
  cellInner: { flex: 1, borderRadius: radius.sub, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 2, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: radius.bar },
});
