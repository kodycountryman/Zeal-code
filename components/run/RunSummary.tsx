import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { PlatformIcon } from '@/components/PlatformIcon';
import { GroupedSection, ListRow, FieldRow, NotesRow, SwitchRow } from '@/components/drawers/GroupedList';
import { drawerNative } from '@/theme/drawer';
import { space } from '@/theme/shape';
import Button from '@/components/Button';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { computeHRZones, formatZoneDuration } from '@/utils/hrZones';
import RouteReview from '@/components/run/RouteReview';
import ElevationChart from '@/components/run/ElevationChart';
import SplitTable from '@/components/run/SplitTable';
import PaceChart from '@/components/run/PaceChart';
import HeartRateChart from '@/components/run/HeartRateChart';
import ShareCard, { type ShareCardFormat } from '@/components/run/ShareCard';
import { captureAndShareRun } from '@/services/runShareService';
import { DrawerLookContext } from '@/components/drawers/drawerLook';
import { RunLog, METERS_PER_MILE, METERS_PER_KM } from '@/types/run';
import { formatPace, paceToSecondsPerMile, paceToSecondsPerKm } from '@/services/runTrackingService';
import { FONT } from '@/constants/typography';

type Mode = 'post_run' | 'log_view';

/** Frosted winter glass for the groups of an Advent run. */
const WINTER_GROUP = { backgroundColor: 'rgba(170,205,255,0.10)', borderColor: 'rgba(200,225,255,0.28)', borderWidth: 1 } as const;

/** One titled block of the summary, drawn like a section of any other drawer. */
function Block({ winter, title, footer, children }: { winter: boolean; title?: string; footer?: string; children: React.ReactNode }) {
  return (
    <GroupedSection title={title} footer={footer} style={styles.flush} groupStyle={winter ? WINTER_GROUP : undefined}>
      <View style={styles.blockBody}>{children}</View>
    </GroupedSection>
  );
}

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
  onSave,
  onDiscard,
  isSaving = false,
  hideActions = false,
  onDelete,
  editable = false,
  onSaveEdits,
  winter = false,
}: Props) {
  const { colors, accent, isDark } = useZealTheme();
  const run = useRun();

  // ─── Tentative save on mount (post_run only) — crash protection ──────
  useEffect(() => {
    if (mode === 'post_run') {
      run?.saveRunTentative(log);
    }
  }, []); // once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps

  // ─── Edit-mode state (log_view only) ─────────────────────────────────
  const [isEditing, setIsEditing] = useState(false);
  const [editRating, setEditRating] = useState<number | null>(log.rating);
  const [editNotes, setEditNotes] = useState(log.notes ?? '');
  const [editAvgHr, setEditAvgHr] = useState(log.averageHeartRate != null ? String(log.averageHeartRate) : '');
  const [editMaxHr, setEditMaxHr] = useState(log.maxHeartRate != null ? String(log.maxHeartRate) : '');

  // ─── Share card refs (off-screen render targets) ─────────────────────
  const squareCardRef = useRef<View>(null);
  const storyCardRef = useRef<View>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [shareShowMap, setShareShowMap] = useState(true);
  const [shareShowSplits, setShareShowSplits] = useState(false);

  const handleShare = async (format: ShareCardFormat = 'square') => {
    if (isSharing) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setIsSharing(true);
    const ref = format === 'story' ? storyCardRef : squareCardRef;
    const ok = await captureAndShareRun({
      viewRef: ref,
      filename: `zeal-run-${log.id}.png`,
    });
    setIsSharing(false);
    if (!ok && Platform.OS !== 'web') {
      Alert.alert('Share unavailable', 'Could not open the share sheet. Please try again.');
    }
  };

  const handleStartEdit = () => {
    setEditRating(log.rating);
    setEditNotes(log.notes ?? '');
    setEditAvgHr(log.averageHeartRate != null ? String(log.averageHeartRate) : '');
    setEditMaxHr(log.maxHeartRate != null ? String(log.maxHeartRate) : '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditRating(log.rating);
    setEditNotes(log.notes ?? '');
    setEditAvgHr(log.averageHeartRate != null ? String(log.averageHeartRate) : '');
    setEditMaxHr(log.maxHeartRate != null ? String(log.maxHeartRate) : '');
  };

  const handleConfirmEdits = () => {
    if (onSaveEdits) {
      const toNum = (t: string) => {
        const n = parseInt(t.trim(), 10);
        return Number.isFinite(n) && n > 0 ? n : null;
      };
      onSaveEdits({
        rating: editRating,
        notes: editNotes,
        averageHeartRate: toNum(editAvgHr),
        maxHeartRate: toNum(editMaxHr),
      });
    }
    setIsEditing(false);
  };

  // ─── Derived values ──────────────────────────────────────────────────
  const distanceDisplay = useMemo(() => formatDistance(log.distanceMeters, log.splitUnit), [log]);
  const timeDisplay = useMemo(() => formatDuration(log.durationSeconds), [log]);
  const paceDisplay = useMemo(() => formatPaceForUnit(log.averagePaceSecondsPerMeter, log.splitUnit), [log]);

  // Effective values for rating/notes based on mode
  const effectiveRating = mode === 'log_view' ? (isEditing ? editRating : log.rating) : rating;
  const effectiveNotes = mode === 'log_view' ? (isEditing ? editNotes : (log.notes ?? '')) : (notes ?? '');
  const ratingIsInteractive = mode === 'post_run' || (mode === 'log_view' && isEditing);
  const notesAreInteractive = mode === 'post_run' || (mode === 'log_view' && isEditing);

  const onRatingTap = (value: number) => {
    if (mode === 'post_run' && onRatingChange) {
      onRatingChange(value);
    } else if (mode === 'log_view' && isEditing) {
      setEditRating(value);
    }
  };

  const onNotesUpdate = (value: string) => {
    if (mode === 'post_run' && onNotesChange) {
      onNotesChange(value);
    } else if (mode === 'log_view' && isEditing) {
      setEditNotes(value);
    }
  };

  const stats = [
    { label: 'Time', value: timeDisplay },
    { label: 'Avg pace', value: paceDisplay },
    { label: 'Calories', value: log.calories != null ? String(log.calories) : '—' },
    ...(log.averageHeartRate ? [{ label: 'Avg HR', value: `${log.averageHeartRate} bpm` }] : []),
    ...(log.maxHeartRate ? [{ label: 'Max HR', value: `${log.maxHeartRate} bpm` }] : []),
    ...(log.steps ? [
      { label: 'Steps', value: log.steps.toLocaleString() },
      { label: 'Cadence', value: `${Math.round(log.steps / (log.durationSeconds / 60) / 2)} spm` },
    ] : []),
  ];

  const ratingBody = (
    <>
      <View style={styles.ratingRow}>
          {[1, 2, 3, 4, 5].map((value) => {
            const selected = effectiveRating === value;
            return (
              <TouchableOpacity
                key={value}
                style={[
                  styles.ratingButton,
                  {
                    backgroundColor: selected ? `${accent}25` : 'transparent',
                    borderColor: selected ? accent : colors.border,
                    opacity: ratingIsInteractive ? 1 : 0.95,
                  },
                ]}
                onPress={() => onRatingTap(value)}
                activeOpacity={0.7}
                disabled={!ratingIsInteractive}
              >
                <Text style={[styles.ratingValue, { color: selected ? accent : colors.text }]}>{value}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.ratingLegendRow}>
          <Text style={[styles.ratingLegendText, { color: colors.textMuted }]}>Easy</Text>
          <Text style={[styles.ratingLegendText, { color: colors.textMuted }]}>Brutal</Text>
        </View>
    </>
  );

  const group = winter ? WINTER_GROUP : undefined;

  return (
    // The full-screen summary is not inside a drawer, so it asks for the drawer look itself.
    <DrawerLookContext.Provider value="native">
    <View style={styles.container}>
      {/* ─── Hero distance ────────────────────────────────────────────── */}
      <GroupedSection style={styles.flush} groupStyle={group}>
        <View style={styles.hero}>
          <Text style={[styles.heroValue, { color: colors.text }]}>{distanceDisplay}</Text>
        </View>
      </GroupedSection>

      {/* ─── Route map ────────────────────────────────────────────────── */}
      {log.route.length >= 2 && (
        <RouteReview route={log.route} splits={log.splits} units={log.splitUnit} />
      )}

      {/* ─── Elevation ───────────────────────────────────────────────── */}
      {log.source === 'gps' && log.route.filter((p) => p.altitude !== null).length >= 4 && (
        <Block winter={winter} title="Elevation">
          <ElevationChart route={log.route} units={log.splitUnit} gain={log.elevationGainMeters} loss={log.elevationLossMeters} />
        </Block>
      )}

      {/* ─── Pace over time ──────────────────────────────────────────── */}
      {log.route.length >= 10 && (
        <Block winter={winter} title="Pace">
          <PaceChart
            route={log.route}
            units={log.splitUnit}
            distanceMeters={log.distanceMeters}
            averagePaceSecondsPerMeter={log.averagePaceSecondsPerMeter}
          />
        </Block>
      )}

      {/* ─── Heart rate ──────────────────────────────────────────────── */}
      {(log.averageHeartRate || log.splits.some(s => s.averageHeartRate)) && (
        <Block winter={winter} title="Heart rate" footer={log.healthSource ? `Added from ${log.healthSource}.` : undefined}>
          <HeartRateChart
            splits={log.splits}
            averageHeartRate={log.averageHeartRate}
            maxHeartRate={log.maxHeartRate}
          />
        </Block>
      )}

      {/* ─── HR Zones ─────────────────────────────────────────────────── */}
      {(() => {
        const zones = computeHRZones(log.splits);
        if (zones.length === 0) return null;
        return (
          <Block winter={winter} title="Heart rate zones">
            <View style={{ gap: 6 }}>
              {zones.map(zone => (
                <View key={zone.label} style={{ gap: 3 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ ...FONT.semibold, fontSize: 12, color: zone.color }}>{zone.label}</Text>
                    <Text style={{ ...FONT.medium, fontSize: 11, color: colors.textMuted }}>
                      {formatZoneDuration(zone.durationSeconds)} · {Math.round(zone.percentage * 100)}%
                    </Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', overflow: 'hidden' }}>
                    <View style={{ width: `${Math.round(zone.percentage * 100)}%`, height: 6, borderRadius: 3, backgroundColor: zone.color }} />
                  </View>
                </View>
              ))}
            </View>
          </Block>
        );
      })()}

      {/* ─── Stats ───────────────────────────────────────────────────── */}
      <GroupedSection style={styles.flush} groupStyle={group}>
        {stats.map((stat) => (
          <ListRow key={stat.label} label={stat.label} value={stat.value} />
        ))}
      </GroupedSection>

      {/* ─── Splits ──────────────────────────────────────────────────── */}
      {log.splits.length > 0 && (
        <Block winter={winter} title="Splits">
          <SplitTable splits={log.splits} units={log.splitUnit} />
        </Block>
      )}

      {/* ─── Rating ──────────────────────────────────────────────────── */}
      <Block winter={winter} title="How did it feel?">{ratingBody}</Block>

      {/* ─── Notes ───────────────────────────────────────────────────── */}
      <GroupedSection title="Notes" style={styles.flush} groupStyle={group}>
        {notesAreInteractive ? (
          <NotesRow value={effectiveNotes} onChangeText={onNotesUpdate} placeholder="How was the run?" />
        ) : (
          <View style={styles.blockBody}>
            <Text style={[styles.notesReadOnly, { color: effectiveNotes ? colors.text : colors.textMuted }]}>
              {effectiveNotes || 'No notes for this run.'}
            </Text>
          </View>
        )}
      </GroupedSection>

      {/* ─── Heart rate (edit mode) — backfill wearable metrics ───────── */}
      {mode === 'log_view' && isEditing && (
        <GroupedSection title="Heart rate" style={styles.flush} groupStyle={group}>
          <FieldRow label="Average" unit="bpm" value={editAvgHr} onChangeText={setEditAvgHr} keyboardType="number-pad" placeholder="—" maxLength={3} testID="run-edit-avg-hr" />
          <FieldRow label="Max" unit="bpm" value={editMaxHr} onChangeText={setEditMaxHr} keyboardType="number-pad" placeholder="—" maxLength={3} />
        </GroupedSection>
      )}

      {mode === 'log_view' && editable && !isEditing && (
        <GroupedSection style={styles.flush} groupStyle={group}>
          <ListRow label="Edit rating and notes" icon="pencil" onPress={handleStartEdit} testID="run-edit" />
        </GroupedSection>
      )}

      {/* ─── Share buttons (both modes) ──────────────────────────────── */}
      {log.route.length >= 2 && (
        <GroupedSection title="Share image" style={styles.flush} groupStyle={group}>
          <SwitchRow label="Map background" value={shareShowMap} onValueChange={setShareShowMap} />
          {log.splits.length > 0 ? (
            <SwitchRow
              label={`Split markers (${log.splitUnit === 'metric' ? '1 km' : '1 mi'})`}
              value={shareShowSplits}
              onValueChange={setShareShowSplits}
            />
          ) : null}
        </GroupedSection>
      )}
      <View style={styles.shareRow}>
        <View style={{ flex: 1 }}>
          <Button
            variant="secondary"
            icon="image"
            label="Share Post"
            fullWidth
            disabled={isSharing}
            onPress={() => handleShare('square')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            variant="secondary"
            icon="image"
            label="Share Story"
            fullWidth
            disabled={isSharing}
            onPress={() => handleShare('story')}
          />
        </View>
        {isSharing && <ActivityIndicator size="small" color={accent} style={{ marginLeft: 8 }} />}
      </View>

      {/* ─── Action buttons ──────────────────────────────────────────── */}
      {!hideActions && mode === 'post_run' && (
        <View style={{ gap: 8 }}>
          <Button
            variant="primary"
            label="Save Run"
            fullWidth
            loading={isSaving}
            onPress={() => onSave?.()}
          />
          <TouchableOpacity
            onPress={() => {
              Alert.alert(
                'Discard run?',
                'This run will not be saved.',
                [
                  { text: 'Keep run', style: 'cancel' },
                  {
                    text: 'Discard',
                    style: 'destructive',
                    onPress: () => {
                      run?.deleteTentativeRun(log.id);
                      onDiscard?.();
                    },
                  },
                ],
              );
            }}
            disabled={isSaving}
            style={{ alignItems: 'center', paddingVertical: 8 }}
            activeOpacity={0.6}
          >
            <Text style={{ ...FONT.medium, fontSize: 13, color: colors.textMuted }}>Discard run</Text>
          </TouchableOpacity>
        </View>
      )}

      {!hideActions && mode === 'log_view' && isEditing && (
        <View style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Button
              variant="secondary"
              label="Cancel"
              fullWidth
              onPress={handleCancelEdit}
            />
          </View>
          <View style={{ flex: 2 }}>
            <Button
              variant="primary"
              label="Save Changes"
              fullWidth
              onPress={handleConfirmEdits}
            />
          </View>
        </View>
      )}

      {!hideActions && mode === 'log_view' && !isEditing && onDelete && (
        <Button
          variant="secondary"
          icon="trash"
          label="Delete Run"
          fullWidth
          destructive
          onPress={() => {
            Alert.alert(
              'Delete Run?',
              'This run will be permanently removed from your history.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: onDelete },
              ],
            );
          }}
        />
      )}

      {/* ─── Off-screen share card render targets ────────────────────── */}
      {/* Rendered at left:-9999 so they snapshot correctly but are invisible */}
      <View pointerEvents="none" style={styles.offscreen} collapsable={false}>
        <ShareCard
          ref={squareCardRef}
          log={log}
          format="square"
          accent={accent}
          showRoute
          showMap={shareShowMap}
          showSplits={shareShowSplits}
        />
      </View>
      <View pointerEvents="none" style={styles.offscreen} collapsable={false}>
        <ShareCard
          ref={storyCardRef}
          log={log}
          format="story"
          accent={accent}
          showRoute
          showMap={shareShowMap}
          showSplits={shareShowSplits}
        />
      </View>
    </View>
    </DrawerLookContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: { gap: drawerNative.sectionGap },
  hero: { alignItems: 'center', paddingVertical: space[5] },
  heroValue: {
    fontSize: 48,
    fontFamily: 'Outfit_800ExtraBold',
    letterSpacing: -1.5,
  },
  flush: {
    marginBottom: 0,
  },
  blockBody: {
    paddingHorizontal: drawerNative.rowPaddingH,
    paddingVertical: space[4],
    gap: space[3],
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  ratingButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingValue: {
    fontSize: 18,
    ...FONT.bold,
  },
  ratingLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  ratingLegendText: {
    fontSize: 10,
    ...FONT.medium,
    letterSpacing: 0.3,
  },
  notesReadOnly: {
    fontSize: 14,
    ...FONT.regular,
    lineHeight: 20,
    paddingVertical: 6,
  },
  shareRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  offscreen: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    opacity: 0,
  },
});
