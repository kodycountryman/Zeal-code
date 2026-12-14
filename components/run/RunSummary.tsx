import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GroupedSection, ListRow, FieldRow, NotesRow } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { space, radiusStep, radius, circle } from '@/theme/shape';
import { text } from '@/theme/type';
import Button from '@/components/Button';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { computeHRZones, formatZoneDuration } from '@/utils/hrZones';
import HeartRateSections from '@/components/health/HeartRateSections';
import { useMaxHeartRate } from '@/components/health/useSessionHeart';
import RouteReview from '@/components/run/RouteReview';
import ElevationChart from '@/components/run/ElevationChart';
import SplitTable from '@/components/run/SplitTable';
import IntervalSplits from '@/components/run/IntervalSplits';
import PaceChart from '@/components/run/PaceChart';
import HeartRateChart from '@/components/run/HeartRateChart';
import { DrawerLookContext } from '@/components/drawers/drawerLook';
import { RunLog, RunPRType, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { FONT, TYPE_SIZE } from '@/theme/type';
import { withAlpha, ON_ACCENT } from '@/theme/color';
import { swatch } from '@/theme/palette';

type Mode = 'post_run' | 'log_view';

/** Frosted winter glass for the groups of an Advent run. */
const WINTER_GROUP = { backgroundColor: withAlpha(swatch.blue200, 0.1), borderColor: withAlpha(swatch.blue150, 0.28), borderWidth: 1 } as const;

interface Props {
  /** Advent run: frosted winter-glass cards to match the live run. */
  winter?: boolean;
  log: RunLog;
  mode: Mode;
  /** Current rating value — only used in post_run mode. */
  rating?: number | null;
  onRatingChange?: (rating: number) => void;
  /** Current notes value — only used in post_run mode. */
  notes?: string;
  onNotesChange?: (notes: string) => void;
  /** Save handler — only used in post_run mode. Receives the final log. */
  onSave?: () => void;
  /** Discard handler — only used in post_run mode. */
  onDiscard?: () => void;
  /** Whether a save is in flight (disables buttons, shows spinner). */
  isSaving?: boolean;
  /** Hide the action buttons entirely (e.g. when used in a drawer with its own actions). */
  hideActions?: boolean;
  /** Optional delete handler for log_view mode. */
  onDelete?: () => void;
  /** Optional edit handler for log_view mode — triggers inline edit of rating/notes. */
  editable?: boolean;
  /** Optional callback fired when user saves edits to rating/notes (log_view). */
  onSaveEdits?: (updates: { rating: number | null; notes: string; averageHeartRate: number | null; maxHeartRate: number | null }) => void;
}

function formatDistance(meters: number, units: 'imperial' | 'metric'): string {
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

function formatPaceForUnit(secondsPerMeter: number, units: 'imperial' | 'metric'): string {
  const perUnit = units === 'metric' ? paceToSecondsPerKm(secondsPerMeter) : paceToSecondsPerMile(secondsPerMeter);
  return formatPace(perUnit);
}

export default function RunSummary({
  log,
  mode,
  rating,
  onRatingChange,
  notes,
  onNotesChange,
  onSaveEdits,
  winter = false,
}: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const run = useRun();
  const maxHR = useMaxHeartRate();

  // Crash protection: a run that was just finished is saved tentatively as soon as this opens.
  useEffect(() => {
    if (mode === 'post_run') run?.saveRunTentative(log);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saved runs edit in place: a rating tap or leaving the notes box saves straight away.
  const [localRating, setLocalRating] = useState<number | null>(log.rating);
  const [localNotes, setLocalNotes] = useState(log.notes ?? '');
  const effectiveRating = mode === 'post_run' ? rating ?? null : localRating;
  const effectiveNotes = mode === 'post_run' ? notes ?? '' : localNotes;
  const saveEdits = (next: { rating?: number | null; notes?: string }) => {
    onSaveEdits?.({
      rating: next.rating !== undefined ? next.rating : localRating,
      notes: next.notes !== undefined ? next.notes : localNotes,
      averageHeartRate: log.averageHeartRate ?? null,
      maxHeartRate: log.maxHeartRate ?? null,
    });
  };
  const onRatingTap = (value: number) => {
    if (mode === 'post_run') onRatingChange?.(value);
    else { setLocalRating(value); saveEdits({ rating: value }); }
  };
  const onNotesUpdate = (value: string) => {
    if (mode === 'post_run') onNotesChange?.(value);
    else setLocalNotes(value);
  };

  const units = log.splitUnit;
  const distParts = formatDistance(log.distanceMeters, units).split(' ');
  const timeDisplay = formatDuration(log.durationSeconds);
  const paceDisplay = formatPaceForUnit(log.averagePaceSecondsPerMeter, units);
  const fill = winter ? WINTER_GROUP.backgroundColor : drawerNative[isDark ? 'dark' : 'light'].group;
  const divider = drawerNative[isDark ? 'dark' : 'light'].divider;
  const dateLine = new Date(log.startTime).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  // Records this run set (the holder of a record is this run).
  const records = (run?.runPRs ?? []).filter((pr) => pr.runId === log.id);
  const recordRows = records.map((pr) => ({
    key: pr.type,
    label: RECORD_LABEL[pr.type],
    value: pr.unit === 'seconds' ? formatDuration(pr.value) : formatDistance(pr.value, units),
  }));

  const fastest = log.splits.length ? Math.min(...log.splits.map((sp) => sp.paceSecondsPerMeter).filter((v) => v > 0)) : 0;
  const slowest = log.splits.length ? Math.max(...log.splits.map((sp) => sp.paceSecondsPerMeter)) : 0;

  const Label = ({ children }: { children: string }) => (
    <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{children}</Text>
  );
  const Group = ({ children }: { children: React.ReactNode }) => (
    <View style={[styles.group, { backgroundColor: fill }]}>{children}</View>
  );

  return (
    <DrawerLookContext.Provider value="native">
      <View style={styles.container}>
        {/* ── Header ── */}
        <View style={styles.headBlock}>
          {mode === 'post_run' ? <Text style={[styles.eyebrow, { color: accent }]}>RUN COMPLETE</Text> : null}
          <View style={styles.bigRow}>
            <Text style={[styles.bigDistance, { color: colors.text }]}>{distParts[0]}</Text>
            <Text style={[styles.bigUnit, { color: colors.textMuted }]}>{distParts[1]}</Text>
          </View>
          <Text style={[text.subhead, { color: colors.textMuted }]}>{dateLine}</Text>
        </View>

        {/* ── Route ── */}
        {log.route.length >= 2 ? (
          <View style={styles.mapCard}>
            <RouteReview route={log.route} splits={log.splits} units={units} height={250} />
          </View>
        ) : null}

        {/* ── Tiles ── */}
        <View style={styles.tiles}>
          {[
            { label: 'time', value: timeDisplay },
            { label: `avg pace /${units === 'metric' ? 'km' : 'mi'}`, value: paceDisplay },
            { label: 'kcal', value: log.calories != null ? String(log.calories) : '—' },
          ].map((t) => (
            <View key={t.label} style={[styles.tile, { backgroundColor: fill }]}>
              <Text style={[styles.tileValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text>
              <Text style={[text.caption, { color: colors.textMuted }]}>{t.label}</Text>
            </View>
          ))}
        </View>

        {/* ── Records ── */}
        {recordRows.length > 0 ? (
          <>
            <Label>RECORDS</Label>
            <Group>
              {recordRows.map((r, i) => (
                <View key={r.key} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
                  <View style={styles.rowMain}>
                    <Text style={[text.body, { color: colors.text, flexShrink: 1 }]} numberOfLines={1}>{r.label}</Text>
                    <View style={[styles.badge, { backgroundColor: withAlpha(accent, 0.16) }]}><Text style={[styles.badgeText, { color: accent }]}>NEW</Text></View>
                  </View>
                  <Text style={[text.body, { color: colors.textSecondary }]}>{r.value}</Text>
                </View>
              ))}
            </Group>
          </>
        ) : null}

        {/* ── Splits ── */}
        {log.splits.length > 0 ? (
          <>
            <Label>SPLITS</Label>
            <Group>
              {log.splits.map((sp, i) => {
                const share = slowest > fastest ? 0.55 + 0.45 * ((slowest - sp.paceSecondsPerMeter) / (slowest - fastest)) : 0.8;
                return (
                  <View key={sp.index} style={[styles.splitRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
                    <Text style={[text.subhead, styles.splitIndex, { color: colors.textSecondary }]}>{sp.index}</Text>
                    <View style={[styles.splitTrack, { backgroundColor: isDark ? drawerNative.dark.groupSolid : colors.cardSecondary }]}>
                      <View style={[styles.splitBar, { width: `${Math.round(share * 100)}%`, backgroundColor: accent }]} />
                    </View>
                    <Text style={[text.body, styles.splitPace, { color: colors.text }]}>{formatPaceForUnit(sp.paceSecondsPerMeter, units)}</Text>
                  </View>
                );
              })}
            </Group>
          </>
        ) : null}

        {/* ── Intervals ── */}
        {log.intervalSplits?.length ? (
          <IntervalSplits splits={log.intervalSplits} units={units} style={styles.flush} groupStyle={winter ? WINTER_GROUP : undefined} />
        ) : null}

        {/* ── Heart rate and zones ── */}
        <HeartRateSections
          startTime={log.startTime}
          durationMin={log.durationSeconds / 60}
          endTime={log.endTime}
          style={styles.flush}
          groupStyle={winter ? WINTER_GROUP : undefined}
          fallback={
            <>
              {(log.averageHeartRate || log.splits.some((sp) => sp.averageHeartRate)) ? (
                <>
                  <Label>HEART RATE</Label>
                  <Group>
                    <View style={styles.chartPad}>
                      <HeartRateChart splits={log.splits} averageHeartRate={log.averageHeartRate} maxHeartRate={log.maxHeartRate} />
                    </View>
                  </Group>
                </>
              ) : null}
              {(() => {
                const zones = computeHRZones(log.splits, maxHR);
                if (zones.length === 0) return null;
                return (
                  <>
                    <Label>TIME IN HEART RATE ZONES</Label>
                    <Group>
                      {zones.map((zone, i) => (
                        <View key={zone.label} style={[styles.zoneRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
                          <View style={styles.zoneHead}>
                            <Text style={[text.body, { color: zone.color, ...FONT.bold }]}>{zone.label}</Text>
                            <Text style={[text.body, { color: colors.textSecondary }]}>{formatZoneDuration(zone.durationSeconds)}</Text>
                          </View>
                          <View style={[styles.zoneTrack, { backgroundColor: isDark ? drawerNative.dark.groupSolid : colors.cardSecondary }]}>
                            <View style={[styles.zoneBar, { width: `${Math.max(2, Math.round(zone.percentage * 100))}%`, backgroundColor: zone.color }]} />
                          </View>
                        </View>
                      ))}
                    </Group>
                  </>
                );
              })()}
            </>
          }
        />

        {/* ── Pace ── */}
        {log.route.length >= 10 ? (
          <>
            <Label>PACE</Label>
            <Group>
              <View style={styles.chartPad}>
                <PaceChart
                  route={log.route}
                  units={units}
                  startTime={log.startTime}
                  endTime={log.endTime}
                  distanceMeters={log.distanceMeters}
                  averagePaceSecondsPerMeter={log.averagePaceSecondsPerMeter}
                />
              </View>
            </Group>
          </>
        ) : null}

        {/* ── Elevation ── */}
        {log.source === 'gps' && log.route.filter((pt) => pt.altitude !== null).length >= 4 ? (
          <>
            <Label>ELEVATION</Label>
            <Group>
              <View style={styles.chartPad}>
                <ElevationChart route={log.route} units={units} gain={log.elevationGainMeters} loss={log.elevationLossMeters} />
              </View>
            </Group>
          </>
        ) : null}

        {/* ── How did it feel ── */}
        <Label>HOW DID IT FEEL?</Label>
        <View style={[styles.group, styles.feelRow, { backgroundColor: fill }]}>
          {[1, 2, 3, 4, 5].map((v) => {
            const selected = effectiveRating === v;
            return (
              <TouchableOpacity
                key={v}
                onPress={() => onRatingTap(v)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Effort ${v} of 5`}
                accessibilityState={{ selected }}
                style={[styles.feelDot, { backgroundColor: selected ? accent : isDark ? drawerNative.dark.groupSolid : colors.cardSecondary }]}
              >
                <Text style={[styles.feelText, { color: selected ? ON_ACCENT : colors.text }]}>{v}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.feelEnds}>
          <Text style={[text.caption, { color: colors.textMuted }]}>Easy</Text>
          <Text style={[text.caption, { color: colors.textMuted }]}>Brutal</Text>
        </View>

        {/* ── Notes ── */}
        <Label>NOTES</Label>
        <GroupedSection style={styles.flush} groupStyle={winter ? WINTER_GROUP : undefined}>
          <NotesRow
            value={effectiveNotes}
            onChangeText={onNotesUpdate}
            onEndEditing={() => { if (mode === 'log_view') saveEdits({ notes: localNotes }); }}
            placeholder="Add a note"
          />
        </GroupedSection>
      </View>
    </DrawerLookContext.Provider>
  );
}

const RECORD_LABEL: Record<RunPRType, string> = {
  fastest_mile: 'Fastest mile',
  fastest_5k: 'Fastest 5K',
  fastest_10k: 'Fastest 10K',
  fastest_half_marathon: 'Fastest half marathon',
  fastest_marathon: 'Fastest marathon',
  longest_distance: 'Longest run',
  longest_duration: 'Longest time',
  highest_elevation_gain: 'Most climbing',
};

const styles = StyleSheet.create({
  container: { gap: 0 },
  flush: { marginBottom: 0 },
  headBlock: { paddingHorizontal: space[2], gap: 2 },
  eyebrow: { fontSize: TYPE_SIZE.footnote, fontWeight: '600', letterSpacing: 0.6 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], marginTop: space[1] },
  bigDistance: { ...text.runHero },
  bigUnit: { fontSize: TYPE_SIZE.title, fontWeight: '600' },
  mapCard: { height: 250, borderRadius: radiusStep.r26, overflow: 'hidden', marginTop: space[4] },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tile: { flex: 1, borderRadius: radius.group, paddingVertical: 14, paddingHorizontal: space[2], alignItems: 'center', gap: 3 },
  tileValue: { ...text.statNumber },
  sectionLabel: { fontSize: TYPE_SIZE.footnote, letterSpacing: 0.4, marginTop: drawerNative.sectionGap, marginBottom: space[2], marginLeft: space[2] },
  group: { borderRadius: radiusStep.r22, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 18, gap: space[3] },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 1 },
  badge: { flexShrink: 0, borderRadius: radiusStep.r7, paddingVertical: 3, paddingHorizontal: 7 },
  badgeText: { fontSize: TYPE_SIZE.micro, fontWeight: '700' },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 12, paddingHorizontal: 18 },
  splitIndex: { width: 22 },
  splitTrack: { flex: 1, height: 10, borderRadius: radiusStep.r5, overflow: 'hidden' },
  splitBar: { height: 10, borderRadius: radiusStep.r5 },
  splitPace: { width: 56, textAlign: 'right' },
  chartPad: { paddingHorizontal: 18, paddingVertical: space[4] },
  zoneRow: { paddingVertical: 12, paddingHorizontal: 18, gap: space[2] },
  zoneHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  zoneTrack: { height: 8, borderRadius: radiusStep.r4_5, overflow: 'hidden' },
  zoneBar: { height: 8, borderRadius: radiusStep.r4_5 },
  feelRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: space[4], paddingHorizontal: 10 },
  feelDot: { ...circle(48), alignItems: 'center', justifyContent: 'center' },
  feelText: { fontSize: TYPE_SIZE.lead, ...FONT.bold },
  feelEnds: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[2], marginTop: space[2] },
});
