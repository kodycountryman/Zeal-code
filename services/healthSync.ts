import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { healthService, type RunWriteData, type WorkoutWriteData } from '@/services/healthService';
import {
  heartStats,
  matchSession,
  mergePatch,
  metersBetween,
  needsMerge,
  sourceLabel,
  splitsWithHeartRate,
  type HealthPatch,
  type MergeTarget,
} from '@/services/healthMerge';
import type { RoutePoint, Split } from '@/types/run';
import {
  importKind,
  isSameSession,
  isTrivial,
  isZealSource,
  matchesUndatedLog,
  toSpan,
} from '@/services/healthDedupe';

// The smart Apple Health / Health Connect pull.
//
// Reads recent workouts, drops anything Zeal wrote or already has (same time window as one of
// its own workouts or runs), and adds the rest, silently. Runs with a distance go to Run
// history; everything else to workout history. Meant to be called when the app opens, at most
// every few hours, plus a manual "Sync now".

const LAST_SYNC_KEY = '@zeal_health_last_sync_v1';
const IMPORTED_IDS_KEY = '@zeal_health_imported_ids_v2';
const MIN_INTERVAL_MS = 3 * 60 * 60 * 1000;
const FIRST_SYNC_DAYS = 7;
const MAX_IMPORTED_IDS = 400;

export interface HealthSyncStatus {
  syncing: boolean;
  lastSyncAt: number | null;
  /** How many items the most recent sync added (0 when nothing was new). */
  lastImported: number;
  hydrate: () => Promise<void>;
}

export const useHealthSyncStatus = create<HealthSyncStatus>((set) => ({
  syncing: false,
  lastSyncAt: null,
  lastImported: 0,
  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(LAST_SYNC_KEY);
      if (raw) set({ lastSyncAt: Number(raw) || null });
    } catch {
      // ignore
    }
  },
}));

/** Minimal shapes so this file doesn't depend on the React contexts. */
export interface ExistingWorkout { date: string; startTime?: string; endTime?: string; duration: number }
export interface ExistingRun { startTime: string; endTime?: string; durationSeconds: number }

export interface SyncDeps {
  workouts: ExistingWorkout[];
  runs: ExistingRun[];
  importWorkouts: (items: {
    id: string; style: string; startDate: string; endDate: string; duration: number;
    calories?: number; distanceMeters?: number; source: string;
  }[]) => number;
  importRuns: (items: {
    id: string; startDate: string; endDate: string; durationSeconds: number;
    distanceMeters: number; calories?: number; source: string; route?: RoutePoint[];
  }[]) => number;
  mapStyle: (activityType: string) => string;
}

export function shouldAutoSync(lastSyncAt: number | null, now = Date.now()): boolean {
  return lastSyncAt === null || now - lastSyncAt >= MIN_INTERVAL_MS;
}

function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let inFlight = false;

export async function syncFromHealth(deps: SyncDeps, opts: { force?: boolean } = {}): Promise<number> {
  const status = useHealthSyncStatus.getState();
  if (inFlight) return 0;
  if (!healthService.isConnected()) return 0;
  if (!opts.force && !shouldAutoSync(status.lastSyncAt)) return 0;

  inFlight = true;
  useHealthSyncStatus.setState({ syncing: true });
  try {
    const now = Date.now();
    const last = status.lastSyncAt;
    const days = last === null
      ? FIRST_SYNC_DAYS
      : Math.min(FIRST_SYNC_DAYS, Math.max(2, Math.ceil((now - last) / 86400000) + 1));

    const [sessions, seenRaw] = await Promise.all([
      healthService.getRecentWorkouts(days),
      AsyncStorage.getItem(IMPORTED_IDS_KEY),
    ]);
    const seen = new Set<string>(seenRaw ? (JSON.parse(seenRaw) as string[]) : []);

    const zealSpans = [
      ...deps.workouts.filter((w) => w.startTime).map((w) => toSpan(w.startTime as string, w.duration, w.endTime)),
      ...deps.runs.map((r) => toSpan(r.startTime, r.durationSeconds / 60, r.endTime)),
    ];
    const undated = deps.workouts.filter((w) => !w.startTime);

    const accepted: { span: { start: number; end: number }; session: (typeof sessions)[number] }[] = [];
    for (const s of sessions) {
      if (seen.has(s.id)) continue;
      if (isZealSource(s.sourceId, s.sourceName)) continue;
      if (isTrivial(s.activityType, s.duration)) continue;

      const span = { start: s.startDate.getTime(), end: s.endDate.getTime() };
      if (zealSpans.some((z) => isSameSession(span, z))) { seen.add(s.id); continue; }
      const day = localDate(s.startDate);
      if (undated.some((u) => matchesUndatedLog(day, s.duration, u.date, u.duration))) { seen.add(s.id); continue; }
      // Two devices recorded the same session (watch + another app): keep the first one only.
      if (accepted.some((a) => isSameSession(span, a.span))) { seen.add(s.id); continue; }
      accepted.push({ span, session: s });
    }

    const runItems: Parameters<SyncDeps['importRuns']>[0] = [];
    const workoutItems: Parameters<SyncDeps['importWorkouts']>[0] = [];
    for (const { session: s } of accepted) {
      const source = sourceLabel(s.sourceName);
      if (importKind(s.activityType, s.distanceMeters) === 'run') {
        runItems.push({
          id: s.id,
          startDate: s.startDate.toISOString(),
          endDate: s.endDate.toISOString(),
          durationSeconds: Math.max(60, Math.round((s.endDate.getTime() - s.startDate.getTime()) / 1000)),
          distanceMeters: s.distanceMeters as number,
          calories: s.calories,
          source,
          route: await routeFor(s.id),
        });
      } else {
        workoutItems.push({
          id: s.id,
          style: deps.mapStyle(s.activityType),
          startDate: s.startDate.toISOString(),
          endDate: s.endDate.toISOString(),
          duration: s.duration,
          calories: s.calories,
          distanceMeters: s.distanceMeters,
          source,
        });
      }
      seen.add(s.id);
    }

    const added = deps.importRuns(runItems) + deps.importWorkouts(workoutItems);

    await AsyncStorage.setItem(IMPORTED_IDS_KEY, JSON.stringify(Array.from(seen).slice(-MAX_IMPORTED_IDS)));
    await AsyncStorage.setItem(LAST_SYNC_KEY, String(now));
    useHealthSyncStatus.setState({ lastSyncAt: now, lastImported: added });
    __DEV__ && console.log(`[HealthSync] ${sessions.length} in Health, ${added} added`);
    return added;
  } catch (e) {
    __DEV__ && console.log('[HealthSync] failed:', e);
    return 0;
  } finally {
    inFlight = false;
    useHealthSyncStatus.setState({ syncing: false });
  }
}

// ─── Routes ──────────────────────────────────────────────────────────────

const ROUTE_POINTS = 300;
const ROUTE_TRIED_KEY = '@zeal_health_route_tried_v1';
const ROUTE_BACKFILL_PER_SYNC = 8;

/** A Health route as Zeal route points, thinned. Empty when Health has none. */
async function routeFor(workoutId: string): Promise<RoutePoint[]> {
  const raw = await healthService.getWorkoutRoute(workoutId);
  const points: RoutePoint[] = raw.map((p, i) => {
    const prev = raw[i - 1];
    const meters = prev ? metersBetween(prev, p) : 0;
    const seconds = prev ? (p.timestamp - prev.timestamp) / 1000 : 0;
    return {
      latitude: p.latitude, longitude: p.longitude, altitude: p.altitude, timestamp: p.timestamp, accuracy: null,
      speed: seconds > 0 ? meters / seconds : null,
      pace: meters > 0 && seconds > 0 ? seconds / meters : null,
    };
  });
  if (points.length <= ROUTE_POINTS) return points;
  const step = (points.length - 1) / (ROUTE_POINTS - 1);
  return Array.from({ length: ROUTE_POINTS }, (_, i) => points[Math.round(i * step)]);
}

/** Gives runs imported from Health earlier, before routes were read, their map. Never touches Zeal's own routes. */
export async function fillRoutesFromHealth(deps: {
  runs: { id: string; route: RoutePoint[] }[];
  applyRuns: (patches: Record<string, { route: RoutePoint[] }>) => void;
}): Promise<number> {
  if (!healthService.isConnected()) return 0;
  const triedRaw = await AsyncStorage.getItem(ROUTE_TRIED_KEY);
  const tried = new Set<string>(triedRaw ? (JSON.parse(triedRaw) as string[]) : []);
  const todo = deps.runs
    .filter((r) => r.id.startsWith('health_') && r.route.length === 0 && !tried.has(r.id))
    .slice(0, ROUTE_BACKFILL_PER_SYNC);
  if (todo.length === 0) return 0;
  const patches: Record<string, { route: RoutePoint[] }> = {};
  for (const r of todo) {
    const route = await routeFor(r.id.slice('health_'.length));
    tried.add(r.id);
    if (route.length >= 2) patches[r.id] = { route };
  }
  await AsyncStorage.setItem(ROUTE_TRIED_KEY, JSON.stringify(Array.from(tried).slice(-500)));
  const n = Object.keys(patches).length;
  if (n) deps.applyRuns(patches);
  return n;
}

// ─── Merging Health data into sessions Zeal already has ─────────────────────

const BACKFILL_KEY = '@zeal_health_merge_backfill_v1';
const HAS_WATCH_KEY = '@zeal_health_has_watch_v1';
const PENDING_WRITES_KEY = '@zeal_health_pending_writes_v1';
const MERGE_INTERVAL_MS = 10 * 60 * 1000;
const MERGE_DAYS = 7;
const BACKFILL_DAYS = 90;
/** Time for a watch to hand its workout to the phone before Zeal saves its own copy. */
const WRITE_DELAY_MS = 30 * 60 * 1000;

interface LoggedSession {
  id: string;
  startTime?: string;
  endTime?: string;
  averageHeartRate?: number | null;
  calories?: number | null;
  healthWorkoutId?: string;
  isManualLog?: boolean;
  importedFrom?: string;
}

export interface MergeDeps {
  workouts: (LoggedSession & { duration: number })[];
  runs: (LoggedSession & { durationSeconds: number; splits: Split[]; route: RoutePoint[]; isTentative?: boolean })[];
  applyWorkouts: (patches: Record<string, HealthPatch>) => void;
  applyRuns: (patches: Record<string, HealthPatch & { splits?: Split[] }>) => void;
}

let merging = false;
let lastMergeAt = 0;

/** Adds heart rate, calories and source to Zeal's own sessions. Resolves to how many changed. */
export async function mergeFromHealth(deps: MergeDeps, opts: { force?: boolean } = {}): Promise<number> {
  const now = Date.now();
  if (merging || !healthService.isConnected()) return 0;
  if (!opts.force && now - lastMergeAt < MERGE_INTERVAL_MS) return 0;
  merging = true;
  try {
    const backfilled = await AsyncStorage.getItem(BACKFILL_KEY);
    const days = backfilled ? MERGE_DAYS : BACKFILL_DAYS;
    const since = now - days * 86400000;

    const toTarget = (log: LoggedSession, minutes: number): MergeTarget | null => {
      if (!log.startTime) return null;
      const { start, end } = toSpan(log.startTime, minutes, log.endTime);
      if (!(start >= since)) return null;
      const target = { ...log, start, end };
      return needsMerge(target, now) ? target : null;
    };

    const runs = deps.runs.filter((r) => !r.isTentative);
    const targets = [
      ...runs.map((r) => ({ run: r, target: toTarget(r, r.durationSeconds / 60) })),
      ...deps.workouts.map((w) => ({ run: null, target: toTarget(w, w.duration) })),
    ].filter((x): x is { run: (typeof runs)[number] | null; target: MergeTarget } => x.target !== null);
    if (targets.length === 0) return 0;

    const sessions = await healthService.getRecentWorkouts(days, backfilled ? 100 : 600);
    // One Health workout belongs to one Zeal session.
    const taken = new Set<string>();
    [...deps.runs, ...deps.workouts].forEach((l) => { if (l.healthWorkoutId) taken.add(l.healthWorkoutId); });

    const workoutPatches: Record<string, HealthPatch> = {};
    const runPatches: Record<string, HealthPatch & { splits?: Split[] }> = {};
    let sawData = sessions.length > 0;

    for (const { run, target } of targets) {
      const match = target.healthWorkoutId ? null : matchSession(target, sessions, taken);
      const samples = target.averageHeartRate ? [] : await healthService.getHeartRateSamples(new Date(target.start), new Date(target.end));
      if (samples.length) sawData = true;
      const patch = mergePatch(target, match, heartStats(samples, target.start, target.end), samples[0]?.sourceName);
      if (match) taken.add(match.id);
      if (!patch) continue;
      if (run) {
        runPatches[target.id] = patch.averageHeartRate
          ? { ...patch, splits: splitsWithHeartRate(run.splits, run.route, samples) }
          : patch;
      } else {
        workoutPatches[target.id] = patch;
      }
    }

    // Seeing a watch's workout beside a Zeal one means later saves should wait for it.
    if (taken.size > 0) await AsyncStorage.setItem(HAS_WATCH_KEY, '1');
    const changed = Object.keys(workoutPatches).length + Object.keys(runPatches).length;
    if (Object.keys(workoutPatches).length) deps.applyWorkouts(workoutPatches);
    if (Object.keys(runPatches).length) deps.applyRuns(runPatches);
    // Nothing readable at all may just mean access isn't granted yet; look back again next time.
    if (sawData) await AsyncStorage.setItem(BACKFILL_KEY, '1');
    lastMergeAt = now;
    __DEV__ && console.log(`[HealthMerge] ${targets.length} checked, ${changed} updated`);
    return changed;
  } catch (e) {
    __DEV__ && console.log('[HealthMerge] failed:', e);
    return 0;
  } finally {
    merging = false;
  }
}

// ─── Saving Zeal sessions to Health without doubling a watch ────────────────

export type HealthWrite = { kind: 'workout'; data: WorkoutWriteData } | { kind: 'run'; data: RunWriteData };

async function readPending(): Promise<HealthWrite[]> {
  const raw = await AsyncStorage.getItem(PENDING_WRITES_KEY);
  if (!raw) return [];
  return (JSON.parse(raw) as HealthWrite[]).map((w) => ({
    ...w,
    data: { ...w.data, startDate: new Date(w.data.startDate), endDate: new Date(w.data.endDate) },
  }) as HealthWrite);
}

async function alreadyRecorded(write: HealthWrite): Promise<boolean> {
  const span = { start: write.data.startDate.getTime(), end: write.data.endDate.getTime() };
  const days = Math.ceil((Date.now() - span.start) / 86400000) + 1;
  return matchSession(span, await healthService.getRecentWorkouts(days)) !== null;
}

async function writeNow(write: HealthWrite): Promise<boolean> {
  if (await alreadyRecorded(write)) return true;
  return write.kind === 'run' ? healthService.writeRunWorkout(write.data) : healthService.writeWorkout(write.data);
}

/**
 * Saves a finished session to Health, unless a watch recorded it. For someone with a watch the
 * save waits, since the watch's copy often arrives after the session ends.
 */
export async function saveSessionToHealth(write: HealthWrite): Promise<void> {
  try {
    if (await AsyncStorage.getItem(HAS_WATCH_KEY)) {
      const pending = await readPending();
      await AsyncStorage.setItem(PENDING_WRITES_KEY, JSON.stringify([...pending, write].slice(-20)));
      return;
    }
    await writeNow(write);
  } catch (e) {
    __DEV__ && console.log('[HealthWrite] failed:', e);
  }
}

/** A run deleted before its delayed save went out is never written to Health. */
export async function dropPendingHealthRun(startISO: string): Promise<void> {
  try {
    const start = new Date(startISO).getTime();
    const pending = await readPending();
    const keep = pending.filter((w) => !(w.kind === 'run' && w.data.startDate.getTime() === start));
    if (keep.length !== pending.length) await AsyncStorage.setItem(PENDING_WRITES_KEY, JSON.stringify(keep));
  } catch (e) {
    __DEV__ && console.log('[HealthWrite] drop failed:', e);
  }
}

let flushing = false;

/** Saves the waiting sessions that no watch turned out to have recorded. */
export async function flushPendingHealthWrites(): Promise<void> {
  if (flushing || !healthService.isConnected()) return;
  flushing = true;
  try {
    const pending = await readPending();
    const keep: HealthWrite[] = [];
    for (const write of pending) {
      const ready = Date.now() - write.data.endDate.getTime() >= WRITE_DELAY_MS;
      if (!ready || !(await writeNow(write))) keep.push(write);
    }
    // Anything queued while this ran stays queued.
    const added = (await readPending()).slice(pending.length);
    await AsyncStorage.setItem(PENDING_WRITES_KEY, JSON.stringify([...keep, ...added]));
  } catch (e) {
    __DEV__ && console.log('[HealthWrite] flush failed:', e);
  } finally {
    flushing = false;
  }
}
