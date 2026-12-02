import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { healthService } from '@/services/healthService';
import {
  importKind,
  isSameSession,
  isTrivial,
  isZealSource,
  matchesUndatedLog,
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
    distanceMeters: number; calories?: number; source: string;
  }[]) => number;
  mapStyle: (activityType: string) => string;
}

export function shouldAutoSync(lastSyncAt: number | null, now = Date.now()): boolean {
  return lastSyncAt === null || now - lastSyncAt >= MIN_INTERVAL_MS;
}

function toSpan(startISO: string, durationMin: number, endISO?: string) {
  const start = new Date(startISO).getTime();
  const end = endISO ? new Date(endISO).getTime() : start + durationMin * 60000;
  return { start, end: end > start ? end : start + durationMin * 60000 };
}

function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Friendly source label for the tag on imported items. */
function sourceLabel(name?: string): string {
  if (!name) return 'Apple Health';
  return /watch/i.test(name) ? 'Apple Watch' : name;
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
