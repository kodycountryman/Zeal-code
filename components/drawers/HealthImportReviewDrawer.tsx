// "Pull in these workouts?": what Apple Health / Health Connect has that Zeal does not.
// A checklist with everything new ticked, a look-back picker, and Import / Not now.
// Opened by the app when something new turns up (healthSync.checkHealthForReview) and from Settings.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import Button from '@/components/Button';
import InsightsSegments from '@/components/insights/InsightsSegments';
import { GroupedSection } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { mapHealthActivityToZealStyle, useWorkoutTracking } from '@/context/WorkoutTrackingContext';
import { useRun } from '@/context/RunContext';
import {
  dismissHealthCandidates,
  importHealthCandidates,
  loadHealthReview,
  routeThumbnail,
  useHealthReview,
  type HealthCandidate,
  type ReviewDays,
} from '@/services/healthSync';
import { toast } from '@/services/toast';
import { METERS_PER_KM, METERS_PER_MILE } from '@/types/run';
import { FONT, text } from '@/theme/type';
import { WORKOUT_STYLE_COLORS, withAlpha } from '@/theme/color';
import { circle, radius, space } from '@/theme/shape';

const LOOKBACK: { key: string; label: string; days: ReviewDays }[] = [
  { key: '30', label: '30 days', days: 30 },
  { key: '180', label: '6 months', days: 180 },
  { key: '365', label: '1 year', days: 365 },
  { key: 'all', label: 'All', days: 3650 },
];

const prettyType = (t: string) => t.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^(Traditional|Functional) /, '').trim();

const clock = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

/** A tiny sketch of the route, drawn from a few dozen points. */
function RouteThumb({ id, color }: { id: string; color: string }) {
  const { colors } = useZealTheme();
  const [pts, setPts] = useState<{ latitude: number; longitude: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    void routeThumbnail(id).then((p) => { if (live) setPts(p); }).catch(() => { if (live) setPts([]); });
    return () => { live = false; };
  }, [id]);
  if (!pts || pts.length < 2) return <View style={styles.thumb} />;
  const lats = pts.map((p) => p.latitude);
  const lons = pts.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const w = 44, h = 32, pad = 3;
  const scale = Math.min((w - pad * 2) / Math.max(1e-6, (maxLon - minLon) * Math.cos(((minLat + maxLat) / 2) * Math.PI / 180)), (h - pad * 2) / Math.max(1e-6, maxLat - minLat));
  const cx = (minLon + maxLon) / 2, cy = (minLat + maxLat) / 2;
  const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);
  const points = pts.map((p) => `${(w / 2 + (p.longitude - cx) * k * scale).toFixed(1)},${(h / 2 - (p.latitude - cy) * scale).toFixed(1)}`).join(' ');
  return (
    <View style={[styles.thumb, { backgroundColor: colors.border + '55' }]}>
      <Svg width={w} height={h}><Polyline points={points} stroke={color} strokeWidth={1.8} fill="none" strokeLinejoin="round" strokeLinecap="round" /></Svg>
    </View>
  );
}

export default function HealthImportReviewDrawer() {
  const { colors, accent } = useZealTheme();
  const tracking = useWorkoutTracking();
  const run = useRun();
  const open = useHealthReview((s) => s.open);
  const loading = useHealthReview((s) => s.loading);
  const days = useHealthReview((s) => s.days);
  const candidates = useHealthReview((s) => s.candidates);
  const progress = useHealthReview((s) => s.progress);
  const units = run.preferences.units;
  const healthName = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

  const [ticked, setTicked] = useState<Set<string>>(new Set());
  // New ones start ticked, ones skipped before start unticked.
  useEffect(() => { setTicked(new Set(candidates.filter((c) => !c.skipped).map((c) => c.id))); }, [candidates]);

  const deps = useMemo(() => ({
    workouts: tracking.workoutHistory,
    runs: run.runHistory,
    mapStyle: mapHealthActivityToZealStyle,
  }), [tracking.workoutHistory, run.runHistory]);

  const toggle = (id: string) => setTicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOn = candidates.length > 0 && ticked.size === candidates.length;

  const close = () => useHealthReview.getState().close();

  const notNow = () => {
    void dismissHealthCandidates(candidates.map((c) => c.id));
    close();
  };

  const doImport = () => {
    const chosen = candidates.filter((c) => ticked.has(c.id));
    const rest = candidates.filter((c) => !ticked.has(c.id)).map((c) => c.id);
    if (rest.length) void dismissHealthCandidates(rest);
    close();
    void importHealthCandidates(
      { importRuns: run.importHealthRuns, importWorkouts: tracking.importHealthWorkouts },
      chosen,
    ).then((n) => toast.success(n === 1 ? 'Added 1 workout' : `Added ${n} workouts`, `From ${healthName}.`))
      .catch(() => toast.error('Import stopped', 'Some workouts were not added. Try again from Settings.'));
  };

  const detail = (c: HealthCandidate) => {
    if (c.distanceMeters && c.distanceMeters > 0) {
      const d = units === 'metric' ? `${(c.distanceMeters / METERS_PER_KM).toFixed(2)} km` : `${(c.distanceMeters / METERS_PER_MILE).toFixed(2)} mi`;
      return `${d} · ${clock(c.durationSeconds)}`;
    }
    return `${Math.round(c.durationSeconds / 60)} min`;
  };

  const rowColor = (c: HealthCandidate) => c.kind === 'run' ? withAlpha(WORKOUT_STYLE_COLORS.Strength, 0.5) : (WORKOUT_STYLE_COLORS[c.style] ?? accent);
  const when = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  };

  const footer = (
    <View style={styles.footer}>
      {progress ? (
        <View style={styles.progressWrap}>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { backgroundColor: accent, width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }]} />
          </View>
          <Text style={[text.footnote, { color: colors.textSecondary, textAlign: 'center' }]}>Adding {progress.done} of {progress.total}</Text>
        </View>
      ) : (
        <>
          <Button label={ticked.size === 0 ? 'Import' : `Import ${ticked.size}`} onPress={doImport} size="lg" fullWidth disabled={ticked.size === 0} testID="health-import-confirm" />
          <Pressable onPress={notNow} accessibilityRole="button" style={styles.skip} testID="health-import-skip">
            <Text style={[text.body, { color: colors.textSecondary }]}>Not now</Text>
          </Pressable>
        </>
      )}
    </View>
  );

  return (
    <Drawer
      visible={open}
      onClose={close}
      title={healthName}
      expand
      groupedBackground
      headerExtra={(
        <InsightsSegments
          items={LOOKBACK.map((l) => ({ key: l.key, label: l.label }))}
          value={LOOKBACK.find((l) => l.days === days)?.key ?? '30'}
          onChange={(k) => { const l = LOOKBACK.find((x) => x.key === k); if (l) void loadHealthReview(deps, l.days); }}
          testIDPrefix="health-import-range"
        />
      )}
      pinnedFooter={candidates.length > 0 || progress ? footer : undefined}
    >
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.textSecondary} /></View>
      ) : candidates.length === 0 ? (
        <EmptyState icon="heart-pulse" title="You're up to date" message={`Everything ${healthName} has for this period is already in Zeal.`} />
      ) : (
        <>
          <Text style={[text.subhead, styles.lead, { color: colors.textSecondary }]}>
            {candidates.length === 1 ? '1 workout' : `${candidates.length} workouts`} in {healthName} {candidates.length === 1 ? 'is' : 'are'} not in Zeal yet. They count toward your records, score and streaks.
          </Text>
          <GroupedSection
            title="Found"
            footer="Workouts that match one Zeal already has are left out, and Zeal's version is kept."
          >
            <Pressable style={styles.selectAll} onPress={() => setTicked(allOn ? new Set() : new Set(candidates.map((c) => c.id)))} accessibilityRole="button">
              <Text style={[text.body, { color: accent }]}>{allOn ? 'Select none' : 'Select all'}</Text>
            </Pressable>
            {candidates.map((c) => {
              const on = ticked.has(c.id);
              const color = rowColor(c);
              return (
                <Pressable key={c.id} style={styles.row} onPress={() => toggle(c.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`health-import-row-${c.id}`}>
                  <View style={[styles.check, on ? { backgroundColor: accent, borderColor: accent } : { borderColor: colors.textMuted }]}>
                    {on ? <PlatformIcon name="check" size={13} color={colors.background} strokeWidth={3} /> : null}
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[text.body, { color: colors.text, ...FONT.medium }]} numberOfLines={1}>{prettyType(c.activityType)}</Text>
                    <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{when(c.startDate)}</Text>
                    <Text style={[text.footnote, { color: colors.textSecondary }]} numberOfLines={1}>{detail(c)} · {c.source}{c.skipped ? ' · skipped' : ''}</Text>
                  </View>
                  {c.kind === 'run' ? <RouteThumb id={c.id} color={color} /> : <PlatformIcon name="dumbbell" size={18} color={color} />}
                </Pressable>
              );
            })}
          </GroupedSection>
        </>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: space[6], alignItems: 'center' },
  lead: { paddingHorizontal: space[1], marginBottom: space[3] },
  selectAll: { paddingHorizontal: space[4], paddingVertical: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3], minHeight: 60 },
  check: { ...circle(22), borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  thumb: { width: 44, height: 32, borderRadius: radius.sub, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[2], gap: space[1] },
  skip: { alignItems: 'center', paddingVertical: space[3] },
  progressWrap: { gap: space[2], paddingVertical: space[3] },
  track: { height: 6, borderRadius: radius.bar, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.bar },
});
