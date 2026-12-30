import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { startActivity, updateActivity, endActivity, addRunControlListener, type UpdateParams } from '@/modules/zeal-live-activity/src';
import {
  RunLog,
  RunPR,
  RunPreferences,
  RunStatus,
  RunType,
  RunWalkSettings,
  ActiveRunState,
  RUN_HISTORY_KEY,
  RUN_PR_HISTORY_KEY,
  RUN_PREFERENCES_KEY,
  ACTIVE_RUN_KEY,
  DEFAULT_RUN_PREFERENCES,
} from '@/types/run';
import { runTrackingService, TrackingSnapshot, downsampleRoute, formatPace } from '@/services/runTrackingService';
import { dropPendingHealthRun, saveSessionToHealth } from '@/services/healthSync';
import type { HealthPatch } from '@/services/healthMerge';
import { healthService } from '@/services/healthService';
import { computeAllPRs, detectNewPRs, fastestTimes, prTypeLabel } from '@/services/runPRService';
import { isDeletedRun, matchesDeletedRun, mergeDeleted, rememberDeleted } from '@/services/runDeletions';
import { withElevation } from '@/services/runElevation';
import { detectNewlyEarnedRunBadges, type RunBadge } from '@/services/runBadges';
import { runAudioService } from '@/services/runAudioService';
import { runCallout, cueStateAt, NEW_RUN_CUE_STATE } from '@/services/voiceWording';
import { losesTheRoute } from '@/services/runRecovery';
import { notice } from '@/services/confirm';
import { intervalEngine, type IntervalSnapshot, type IntervalSegment } from '@/services/intervalEngine';
import { switchCue, DEFAULT_RUN_WALK, INTERVALS_DONE_CUE } from '@/services/runWalk';
import * as Haptics from 'expo-haptics';
import type { DayPrescription } from '@/services/planEngine';
import { useAppContext } from '@/context/AppContext';
import { clearBackgroundBuffer, setBackgroundActive } from '@/services/runBackgroundBuffer';
import {
  presentRunMilestoneNotification,
  scheduleRunReminder,
  scheduleRunPreReminder,
  cancelRunReminders,
  scheduleRunStreakReminder,
  cancelRunStreakReminder,
} from '@/services/notificationService';
import { computeRunTrainingScore } from '@/services/runScoreService';
import * as CloudSync from '@/services/cloudSync';

// ─── Helpers ───────────────────────────────────────────────────────────────

// Format distance for Live Activity label
function fmtDistance(meters: number, units: string): string {
  if (units === 'metric') {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${(meters / 1609.344).toFixed(2)} mi`;
}

/** Live Activity pace per mile / km, written 8′42″ ("–" with no pace yet). */
function fmtPaceLabel(secondsPerMeter: number | null | undefined, units: string): string {
  if (!secondsPerMeter || !isFinite(secondsPerMeter) || secondsPerMeter <= 0) return '–';
  const text = formatPace(secondsPerMeter * (units === 'metric' ? 1000 : 1609.344));
  return text.includes('—') ? '–' : `${text.replace(':', '′')}″`;
}

/**
 * The Live Activity's live run fields: distance, pace, run or walk, paused or
 * not, and the current interval rep if intervals are running.
 */
function runActivityFields(runType: RunType, runStatus: 'running' | 'paused' | 'autoPaused', units: string): UpdateParams {
  const snap = runTrackingService.getSnapshot();
  const elapsed = runTrackingService.getElapsedSeconds();
  const avg = snap.totalDistanceMeters > 0 ? elapsed / snap.totalDistanceMeters : null;
  const pace = snap.currentPaceSecondsPerMeter ?? avg;
  const iv = intervalEngine.getSnapshot();
  const seg = iv.hasIntervals && !iv.isComplete ? iv.currentSegment : null;
  const phase = seg?.type === 'work' ? 'work' : seg?.type === 'recovery' ? 'recover' : null;
  const now = Date.now() / 1000;
  let phaseNote: string | null = null;
  if (seg && phase === 'work') {
    const target = seg.targetPaceSecPerMile ? fmtPaceLabel(seg.targetPaceSecPerMile / 1609.344, units) : null;
    const left = seg.mode === 'distance' ? `${Math.round(iv.remainingInCurrentMeters)} m to go` : null;
    phaseNote = [target && `Target ${target}`, `Now ${fmtPaceLabel(pace, units)}`, left].filter(Boolean).join(' · ');
  } else if (seg && phase === 'recover') {
    const next = iv.nextSegment;
    const then = next ? ` · then ${next.name ?? (next.type === 'work' ? 'Work' : 'Cooldown')}${next.repNumber ? `, rep ${next.repNumber}` : ''}` : '';
    phaseNote = `${seg.name ?? 'Easy'}${then}`;
  }
  const timed = seg?.mode === 'time';
  return {
    subtitle: fmtDistance(snap.totalDistanceMeters, units),
    detail: fmtPaceLabel(pace, units),
    runMode: runType === 'walk' ? 'walk' : 'run',
    runStatus,
    phase,
    rep: phase ? seg?.repNumber ?? null : null,
    reps: phase && !iv.openEnded ? seg?.totalReps ?? null : null,
    phaseStart: phase && timed ? now - iv.elapsedInCurrentSec : null,
    phaseEnd: phase && timed && runStatus === 'running' ? now + iv.remainingInCurrentSec : null,
    phaseNote,
  };
}

/** 43:37 or 1:05:12. */
function fmtClock(seconds: number): string {
  const t = Math.max(0, Math.round(seconds));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Live Activity run clock: ticks natively from this start date. */
function clockStart(): number {
  return Date.now() / 1000 - runTrackingService.getElapsedSeconds();
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Format the local date for an ISO timestamp. Used to anchor RunLog.date to
 * the day the run STARTED, not when it was saved — important for runs that
 * cross midnight (e.g., late-night marathon training, ultra runs).
 */
function dateStrFromISO(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Format seconds as H:MM:SS or MM:SS for milestone notification bodies. */
function formatDurationForNotification(totalSeconds: number): string {
  if (!isFinite(totalSeconds) || totalSeconds <= 0) return '—';
  const hrs = Math.floor(totalSeconds / 3600);
  const min = Math.floor((totalSeconds % 3600) / 60);
  const sec = Math.round(totalSeconds % 60);
  if (hrs > 0) return `${hrs}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

/**
 * Compute the current daily run streak from history (descending by date).
 * A streak is consecutive days ending today (or yesterday — today counts as
 * "streak-active") with at least one run logged.
 */
function computeRunStreak(history: RunLog[]): number {
  if (history.length === 0) return 0;
  const dates = new Set(history.map(r => r.date));
  const today = getTodayStr();
  const [y, m, d] = today.split('-').map(Number);
  // Walk backwards from today until we find a gap. If today has no run,
  // start from yesterday (so the streak is still "alive" until 11:59 pm).
  let cursor = new Date(y, m - 1, d);
  if (!dates.has(today)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (true) {
    const str = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (!dates.has(str)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function generateRunId(): string {
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Minimal calorie estimate for a run.
 * Formula: MET × bodyweight_kg × hours
 * Running MET varies with pace; we use a coarse mapping.
 */
function estimateRunCalories(distanceMeters: number, durationSeconds: number, bodyweightKg: number): number {
  if (durationSeconds <= 0 || bodyweightKg <= 0) return 0;
  const hours = durationSeconds / 3600;
  const speedMps = distanceMeters / durationSeconds;
  const speedMph = speedMps * 2.23694;
  // Rough METs by speed: <4mph walk(3.5), 4-5mph jog(6), 5-6mph(8), 6-7mph(10), 7-8mph(11.5), 8+mph(12.8)
  let met = 8; // default jog
  if (speedMph < 4) met = 3.5;
  else if (speedMph < 5) met = 6;
  else if (speedMph < 6) met = 8;
  else if (speedMph < 7) met = 10;
  else if (speedMph < 8) met = 11.5;
  else met = 12.8;
  return Math.round(met * bodyweightKg * hours);
}

// ─── Persistence ───────────────────────────────────────────────────────────

/**
 * One entry per run id. A saved run wins over the crash-protection copy the summary
 * wrote (isTentative); earlier versions kept both, so the run counted twice.
 */
function oneEntryPerRun(history: RunLog[]): RunLog[] {
  const keep = new Map<string, RunLog>();
  for (const r of history) {
    const had = keep.get(r.id);
    if (!had || (had.isTentative && !r.isTentative)) keep.set(r.id, r);
  }
  return history.filter((r) => keep.get(r.id) === r);
}

const newestFirst = (a: RunLog, b: RunLog) => (a.startTime < b.startTime ? 1 : a.startTime > b.startTime ? -1 : 0);

async function persistRunHistory(history: RunLog[]) {
  try {
    await AsyncStorage.setItem(RUN_HISTORY_KEY, JSON.stringify(history));
  } catch (e) {
    __DEV__ && console.warn('[RunContext] Failed to persist history:', e);
  }
}

async function persistPRs(prs: RunPR[]) {
  try {
    await AsyncStorage.setItem(RUN_PR_HISTORY_KEY, JSON.stringify(prs));
  } catch (e) {
    __DEV__ && console.warn('[RunContext] Failed to persist PRs:', e);
  }
}

async function persistPreferences(prefs: RunPreferences) {
  try {
    await AsyncStorage.setItem(RUN_PREFERENCES_KEY, JSON.stringify(prefs));
  } catch (e) {
    __DEV__ && console.warn('[RunContext] Failed to persist preferences:', e);
  }
}

/** What the stored copy holds, so a copy with no route can never replace one that has it. */
let storedCopy: { id: string; points: number } | null = null;

async function persistActiveRun(active: ActiveRunState | null) {
  try {
    if (active) {
      if (losesTheRoute(storedCopy, active)) return;
      storedCopy = { id: active.id, points: active.route.length };
      await AsyncStorage.setItem(ACTIVE_RUN_KEY, JSON.stringify(active));
    } else {
      storedCopy = null;
      await AsyncStorage.removeItem(ACTIVE_RUN_KEY);
    }
  } catch (e) {
    __DEV__ && console.warn('[RunContext] Failed to persist active run:', e);
  }
}

// ─── Auto-Pause Detection ──────────────────────────────────────────────────

/**
 * Tracks consecutive low-speed samples. If speed stays below threshold for
 * `requiredSeconds`, returns true (caller should auto-pause).
 */
class AutoPauseDetector {
  private lowSpeedStartedAt: number | null = null;
  private requiredMs = 10000; // 10 seconds below threshold to trigger
  private thresholdMps: number;

  constructor(thresholdMps: number) {
    this.thresholdMps = thresholdMps;
  }

  setThreshold(thresholdMps: number) {
    this.thresholdMps = thresholdMps;
  }

  /** Returns true if auto-pause should fire on this sample. */
  evaluate(snapshot: TrackingSnapshot): boolean {
    const last = snapshot.lastPoint;
    if (!last) return false;
    const speed = last.speed ?? (snapshot.currentPaceSecondsPerMeter
      ? 1 / snapshot.currentPaceSecondsPerMeter
      : null);
    if (speed === null) return false;

    const now = Date.now();
    if (speed < this.thresholdMps) {
      if (this.lowSpeedStartedAt === null) {
        this.lowSpeedStartedAt = now;
        return false;
      }
      return now - this.lowSpeedStartedAt >= this.requiredMs;
    } else {
      this.lowSpeedStartedAt = null;
      return false;
    }
  }

  reset() {
    this.lowSpeedStartedAt = null;
  }
}

// ─── Context ───────────────────────────────────────────────────────────────

/** An accidental start: a tracked run under 0.01 mi and under 5 minutes. A long run where GPS failed is kept. */
export function isEmptyRun(r: Pick<RunLog, 'distanceMeters' | 'durationSeconds' | 'isManualLog'>): boolean {
  return !r.isManualLog && r.distanceMeters < 16.09 && r.durationSeconds < 300;
}

export const [RunProvider, useRun] = createContextHook(() => {
  const app = useAppContext();

  // ─── Loaded state ──────────────────────────────────────────────────────
  const [loaded, setLoaded] = useState(false);

  // ─── Persistent state ──────────────────────────────────────────────────
  // Everything stored, including a run still waiting on Run Complete. The rest of the app
  // only sees `savedRuns`, so an unsaved run counts for nothing.
  const [storedRuns, setStoredRuns] = useState<RunLog[]>([]);
  // Empty runs saved by earlier versions stay in storage but are not listed or counted.
  const savedRuns = useMemo(() => storedRuns.filter((r) => !r.isTentative && !isEmptyRun(r)), [storedRuns]);
  const runPRs = useMemo(() => computeAllPRs(savedRuns), [savedRuns]);
  /** Runs that were already unsaved when the app opened: each is asked about again. */
  const [unsavedAtOpen, setUnsavedAtOpen] = useState<string[]>([]);
  const recoveredRun = useMemo(
    () => storedRuns.find((r) => r.isTentative && !isEmptyRun(r) && unsavedAtOpen.includes(r.id)) ?? null,
    [storedRuns, unsavedAtOpen],
  );
  const [preferences, setPreferences] = useState<RunPreferences>(DEFAULT_RUN_PREFERENCES);

  // ─── Active run state ──────────────────────────────────────────────────
  const [status, setStatus] = useState<RunStatus>('idle');
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRunStartTime, setActiveRunStartTime] = useState<string | null>(null);
  const [activeRunType, setActiveRunType] = useState<RunType>('free');
  const activeRunTypeRef = useRef(activeRunType);
  activeRunTypeRef.current = activeRunType;
  const [activePlanDayId, setActivePlanDayId] = useState<string | undefined>(undefined);
  const [activePlanId, setActivePlanId] = useState<string | undefined>(undefined);

  // ─── Live metrics (from runTrackingService snapshots) ──────────────────
  const [snapshot, setSnapshot] = useState<TrackingSnapshot | null>(null);
  /** Refresh tick — bumped every second while running so duration UI updates. */
  const [tick, setTick] = useState(0);

  // ─── Last-saved run (for post-run summary) ─────────────────────────────
  const [lastSavedRun, setLastSavedRun] = useState<RunLog | null>(null);
  const [lastNewPRs, setLastNewPRs] = useState<RunPR[]>([]);
  const [lastNewBadges, setLastNewBadges] = useState<RunBadge[]>([]);
  const [intervalSnapshot, setIntervalSnapshot] = useState<IntervalSnapshot | null>(null);

  // ─── Refs for stable references ────────────────────────────────────────
  const autoPauseDetectorRef = useRef(new AutoPauseDetector(DEFAULT_RUN_PREFERENCES.autoPauseSpeedThresholdMps));
  const persistTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoPauseTriggeredRef = useRef(false);
  /** Last split index we spoke aloud — prevents re-speaking the same split. */
  const lastSpokenSplitRef = useRef<number>(0);
  const runCueStateRef = useRef(NEW_RUN_CUE_STATE);
  /** Whether we've spoken the halfway cue this run (only fires once). */
  const halfwayAnnouncedRef = useRef<boolean>(false);
  /** Target distance in meters when set via plan day (drives halfway cue). */
  const targetDistanceMetersRef = useRef<number | null>(null);
  /** Same target as state, so the UI can show goal progress. */
  const [goalMeters, setGoalMeters] = useState<number | null>(null);
  /** Whether the "goal reached" cue has fired this run (once; the run keeps tracking after). */
  const goalAnnouncedRef = useRef<boolean>(false);
  /** A time goal in seconds, and whether its "time is up" cue has fired. */
  const targetSecondsRef = useRef<number | null>(null);
  const timeGoalAnnouncedRef = useRef<boolean>(false);
  const [goalSeconds, setGoalSeconds] = useState<number | null>(null);
  /** The target pace of the run in progress, for showing it next to your pace. */
  const [goalPace, setGoalPace] = useState<number | null>(null);
  /** Target pace in seconds-per-meter (drives pace alerts). */
  const targetPaceSecPerMeterRef = useRef<number | null>(null);
  const prevResetTokenRef = useRef<number>(app.newUserResetToken);

  const resetRunData = useCallback(() => {
    if (persistTimerRef.current) {
      clearInterval(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }

    void runTrackingService.stopTracking();
    runTrackingService.reset();
    intervalEngine.reset();
    void runAudioService.stopAll();
    void endActivity('run');
    void clearBackgroundBuffer();
    void setBackgroundActive(false);
    void cancelRunReminders();
    void cancelRunStreakReminder();
    void AsyncStorage.multiRemove([
      RUN_HISTORY_KEY,
      RUN_PR_HISTORY_KEY,
      RUN_PREFERENCES_KEY,
      ACTIVE_RUN_KEY,
    ]).catch((e) => __DEV__ && console.warn('[RunContext] Reset error:', e));

    setStoredRuns([]);
    setUnsavedAtOpen([]);
    setPreferences(DEFAULT_RUN_PREFERENCES);
    setStatus('idle');
    setActiveRunId(null);
    setActiveRunStartTime(null);
    setActiveRunType('free');
    setActivePlanDayId(undefined);
    setActivePlanId(undefined);
    setSnapshot(null);
    setTick((t) => t + 1);
    setLastSavedRun(null);
    setLastNewPRs([]);
    setLastNewBadges([]);
    setIntervalSnapshot(null);
    autoPauseTriggeredRef.current = false;
    autoPauseDetectorRef.current.setThreshold(DEFAULT_RUN_PREFERENCES.autoPauseSpeedThresholdMps);
    autoPauseDetectorRef.current.reset();
    lastSpokenSplitRef.current = 0;
    runCueStateRef.current = NEW_RUN_CUE_STATE;
    halfwayAnnouncedRef.current = false;
    goalAnnouncedRef.current = false;
    targetDistanceMetersRef.current = null;
    setGoalMeters(null);
    targetPaceSecPerMeterRef.current = null;
    targetSecondsRef.current = null;
    timeGoalAnnouncedRef.current = false;
    setGoalSeconds(null);
    setGoalPace(null);
  }, []);

  useEffect(() => {
    if (app.newUserResetToken !== 0 && app.newUserResetToken !== prevResetTokenRef.current) {
      prevResetTokenRef.current = app.newUserResetToken;
      resetRunData();
    }
  }, [app.newUserResetToken, resetRunData]);

  /** A run found when the app opened, still waiting for Resume, Finish or Discard. */
  const [closedRun, setClosedRun] = useState<{ id: string; summary: string; isWalk: boolean } | null>(null);

  /** Bring back a run the app closed on: paused, with everything it had. */
  const restoreRef = useRef(async (active: ActiveRunState) => {
    storedCopy = { id: active.id, points: active.route.length };
    await runTrackingService.restoreRun(active);
    intervalEngine.importState(active.intervals);
    const snap = runTrackingService.getSnapshot();
    const seconds = runTrackingService.getElapsedSeconds();
    const goals = active.goals;
    targetDistanceMetersRef.current = goals?.meters ?? null;
    setGoalMeters(goals?.meters ?? null);
    targetSecondsRef.current = goals?.seconds ?? null;
    setGoalSeconds(goals?.seconds ?? null);
    targetPaceSecPerMeterRef.current = goals?.paceSecondsPerMeter ?? null;
    setGoalPace(goals?.paceSecondsPerMeter ?? null);
    // Cues already behind you stay quiet.
    halfwayAnnouncedRef.current = !!goals?.meters && snap.totalDistanceMeters >= goals.meters / 2;
    goalAnnouncedRef.current = !!goals?.meters && snap.totalDistanceMeters >= goals.meters;
    timeGoalAnnouncedRef.current = !!goals?.seconds && seconds >= goals.seconds;
    lastSpokenSplitRef.current = snap.splits.length;
    runCueStateRef.current = cueStateAt(snap.totalDistanceMeters, seconds, active.splitUnit);
    setSnapshot(snap);
    setActiveRunId(active.id);
    setActiveRunStartTime(active.startTime);
    setActiveRunType(active.runType);
    setActivePlanDayId(active.planDayId);
    setActivePlanId(active.planId);
    setStatus('paused');
    setClosedRun({ id: active.id, summary: `${fmtDistance(snap.totalDistanceMeters, active.splitUnit)} in ${fmtClock(seconds)}`, isWalk: active.runType === 'walk' });
    // The Lock Screen clock kept counting while the app was closed.
    void updateActivity('run', { ...runActivityFields(active.runType, 'paused', active.splitUnit), runFrozen: seconds });
  });

  // ─── Initial load ──────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [historyRaw, prefRaw, activeRaw] = await Promise.all([
          AsyncStorage.getItem(RUN_HISTORY_KEY),
          AsyncStorage.getItem(RUN_PREFERENCES_KEY),
          AsyncStorage.getItem(ACTIVE_RUN_KEY),
        ]);
        if (cancelled) return;

        let stored: RunLog[] = [];
        if (historyRaw) {
          try {
            stored = oneEntryPerRun(JSON.parse(historyRaw)).map(withElevation).sort(newestFirst);
            setStoredRuns(stored);
            setUnsavedAtOpen(stored.filter((r) => r.isTentative).map((r) => r.id));
          } catch { __DEV__ && console.warn('[RunContext] Failed to parse history'); }
        }
        if (prefRaw) {
          try {
            const parsed = JSON.parse(prefRaw);
            setPreferences({ ...DEFAULT_RUN_PREFERENCES, ...parsed });
            autoPauseDetectorRef.current.setThreshold(
              parsed.autoPauseSpeedThresholdMps ?? DEFAULT_RUN_PREFERENCES.autoPauseSpeedThresholdMps,
            );
          } catch { __DEV__ && console.warn('[RunContext] Failed to parse preferences'); }
        }

        // Detect orphaned active run state — if we have a saved active run but
        // tracking service is no longer running (e.g. app was killed), surface
        // it so the user can choose to recover or discard.
        if (activeRaw) {
          try {
            const parsed: ActiveRunState = JSON.parse(activeRaw);
            // Closed on Run Complete: the run is finished, so ask Save or Discard, not Resume.
            if (stored.some((r) => r.id === parsed.id)) {
              void persistActiveRun(null);
              return;
            }
            __DEV__ && console.log('[RunContext] Found stale active run state:', parsed.id);
            await restoreRef.current(parsed);
          } catch { __DEV__ && console.warn('[RunContext] Failed to parse active run state'); }
        }
      } catch (e) {
        __DEV__ && console.warn('[RunContext] Initial load error:', e);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Records are always worked out from the runs; stored for the next launch's readers and the cloud.
  useEffect(() => {
    if (loaded) void persistPRs(runPRs);
  }, [loaded, runPRs]);

  // ─── Cloud sync (Phase 3): run history, PRs, preferences ──────────────
  // Pulls cross-device run data on sign-in. If cloud is empty but local
  // has data, pushes local up (idempotent first-sync migration).
  const cloudHydratedForUserRef = useRef<string | null>(null);
  /** Set once the cloud runs are merged in; records aren't pushed before that. */
  const cloudMergedForUserRef = useRef<string | null>(null);
  const storedRunsRef = useRef(storedRuns);
  const runPrefsRef = useRef(preferences);
  storedRunsRef.current = storedRuns;
  runPrefsRef.current = preferences;

  useEffect(() => {
    if (!loaded) return;
    const userId = app.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current === userId) return;
    cloudHydratedForUserRef.current = userId;

    void Promise.all([
      CloudSync.pullRunHistory(userId),
      CloudSync.pullRunPreferences(userId),
    ]).then(([cloudHistory, cloudPrefs]) => {
      // Deletions from every device are honoured before anything is merged.
      const deleted = mergeDeleted(cloudPrefs?.deletedRuns, runPrefsRef.current.deletedRuns);
      // Merge, never replace: runs logged on this device before signing in
      // (e.g. as a guest) are kept alongside the account's cloud runs, and the
      // union is pushed back up (upserts are idempotent per client id).
      if (cloudHistory) {
        const local = storedRunsRef.current;
        const localIds = new Set(local.map(r => r.id));
        // Deleted runs, and unsaved copies this device knows nothing about, are removed.
        const stale = cloudHistory.filter(r => isDeletedRun(r, deleted) || (r.isTentative && !localIds.has(r.id)));
        const cloud = cloudHistory.filter(r => !stale.includes(r));
        const merged = oneEntryPerRun([...cloud, ...local])
          .filter(r => !isDeletedRun(r, deleted))
          .map(withElevation)
          .sort(newestFirst);
        cloudMergedForUserRef.current = userId;
        setStoredRuns(merged);
        void persistRunHistory(merged);
        void CloudSync.deleteRunHistory(userId, stale.map(r => r.id));
        const cloudIds = new Set(cloud.map(r => r.id));
        const missing = merged.filter(r => !r.isTentative && !cloudIds.has(r.id));
        if (missing.length) void CloudSync.pushRunHistory(userId, missing);
      }
      const nextPrefs = {
        ...DEFAULT_RUN_PREFERENCES,
        ...(cloudPrefs ?? runPrefsRef.current),
        deletedRuns: deleted,
      };
      setPreferences(nextPrefs);
      AsyncStorage.setItem(RUN_PREFERENCES_KEY, JSON.stringify(nextPrefs)).catch(() => {});
      if (!cloudPrefs) void CloudSync.pushRunPreferences(userId, nextPrefs);
    }).catch((e) => __DEV__ && console.warn('[RunContext] cloud hydrate error:', e));
  }, [loaded, app.currentUserId]);

  useEffect(() => {
    const userId = app.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current !== userId) return;
    if (savedRuns.length === 0) return;
    const t = setTimeout(() => void CloudSync.pushRunHistory(userId, savedRuns), 1000);
    return () => clearTimeout(t);
  }, [savedRuns, app.currentUserId]);

  useEffect(() => {
    const userId = app.currentUserId;
    if (!userId) return;
    if (cloudMergedForUserRef.current !== userId) return;
    const t = setTimeout(() => void CloudSync.pushRunPRs(userId, runPRs), 1000);
    return () => clearTimeout(t);
  }, [runPRs, app.currentUserId]);

  useEffect(() => {
    const userId = app.currentUserId;
    if (!userId) return;
    if (cloudHydratedForUserRef.current !== userId) return;
    const t = setTimeout(() => void CloudSync.pushRunPreferences(userId, preferences), 1500);
    return () => clearTimeout(t);
  }, [preferences, app.currentUserId]);

  // ─── Subscribe to tracking service snapshots ───────────────────────────
  useEffect(() => {
    const unsub = runTrackingService.subscribe((snap) => {
      setSnapshot(snap);
      // Auto-pause check
      if (
        preferences.autoPauseEnabled &&
        status === 'running' &&
        !autoPauseTriggeredRef.current
      ) {
        if (autoPauseDetectorRef.current.evaluate(snap)) {
          autoPauseTriggeredRef.current = true;
          runTrackingService.pauseTracking();
          setStatus('paused');
          void updateActivity('run', { ...runActivityFields(activeRunTypeRef.current, 'autoPaused', runPrefsRef.current.units), runFrozen: runTrackingService.getElapsedSeconds() });
          __DEV__ && console.log('[RunContext] Auto-paused');
        }
      }

      // ── Audio cues (only while actively running) ──────────────────────
      if (status !== 'running') return;

      // Distance and time callouts (mile, half, quarter, minute), one per moment.
      const newSplitCount = snap.splits.length;
      const newest = newSplitCount > lastSpokenSplitRef.current ? snap.splits[newSplitCount - 1] : null;
      if (newest) lastSpokenSplitRef.current = newSplitCount;
      const callout = runCallout(runCueStateRef.current, {
        meters: snap.totalDistanceMeters,
        seconds: runTrackingService.getElapsedSeconds(),
        units: preferences.units,
        goalMeters: targetDistanceMetersRef.current,
        currentPaceSecondsPerMeter: snap.currentPaceSecondsPerMeter,
        split: newest ? { index: newest.index, paceSecondsPerMeter: newest.paceSecondsPerMeter } : null,
        prefs: preferences,
      });
      runCueStateRef.current = callout.state;
      if (callout.text) void runAudioService.speak(callout.text, 'milestone');

      // Halfway cue — fires once when distance crosses 50% of target
      const target = targetDistanceMetersRef.current;
      if (
        target !== null &&
        target > 0 &&
        !halfwayAnnouncedRef.current &&
        snap.totalDistanceMeters >= target / 2
      ) {
        halfwayAnnouncedRef.current = true;
        void runAudioService.speakHalfway(snap.totalDistanceMeters, preferences.units);
      }

      // Goal reached — cheer once, then keep tracking so a longer run is recorded in full
      if (
        target !== null &&
        target > 0 &&
        !goalAnnouncedRef.current &&
        snap.totalDistanceMeters >= target
      ) {
        goalAnnouncedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        void runAudioService.speakGoalReached(snap.totalDistanceMeters, preferences.units);
      }

      // Time goal up: one cue, then the run keeps recording.
      const timeTarget = targetSecondsRef.current;
      if (timeTarget !== null && !timeGoalAnnouncedRef.current && runTrackingService.getElapsedSeconds() >= timeTarget) {
        timeGoalAnnouncedRef.current = true;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        void runAudioService.speak('Time goal reached.', 'milestone');
      }

      // Pace alert — compares current instantaneous pace vs target
      const targetPace = targetPaceSecPerMeterRef.current;
      const currentPace = snap.currentPaceSecondsPerMeter;
      if (targetPace !== null && currentPace !== null) {
        void runAudioService.speakPaceAlert(currentPace, targetPace, preferences.units);
      }

      // Interval engine tick — advance segments based on elapsed/distance.
      // The engine is loaded only when the prescription has intervals,
      // so this is a no-op for free runs.
      if (intervalEngine.hasIntervals()) {
        const elapsed = runTrackingService.getElapsedSeconds();
        intervalEngine.tick(elapsed, snap.totalDistanceMeters);
      }
    });
    return unsub;
  }, [preferences.autoPauseEnabled, preferences.units, status]);

  // ─── Tick interval engine on every 1s tick too (for time-based segments
  //     when the runner is stationary and no GPS snapshots fire) ───────
  useEffect(() => {
    if (status !== 'running') return;
    if (!intervalEngine.hasIntervals()) return;
    const interval = setInterval(() => {
      const elapsed = runTrackingService.getElapsedSeconds();
      const dist = snapshot?.totalDistanceMeters ?? 0;
      intervalEngine.tick(elapsed, dist);
    }, 1000);
    return () => clearInterval(interval);
  }, [status, snapshot?.totalDistanceMeters]);

  // ─── Live Activity distance, updated every few seconds ────────────────
  // The elapsed clock ticks natively; distance, pace and the interval rep are
  // pushed here so the Lock Screen and Dynamic Island stay live.
  useEffect(() => {
    if (status !== 'running' && status !== 'paused') return;
    const push = () => {
      const runStatus = status === 'running' ? 'running' : autoPauseTriggeredRef.current ? 'autoPaused' : 'paused';
      void updateActivity('run', runActivityFields(activeRunTypeRef.current, runStatus, preferences.units));
    };
    push();
    const interval = setInterval(push, 4_000);
    return () => clearInterval(interval);
  }, [status, preferences.units]);

  // ─── AppState: drain background buffer on foreground ──────────────────
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next: AppStateStatus) => {
      if (next === 'active' && (status === 'running' || status === 'paused')) {
        // App returned to foreground during an active run — merge any GPS
        // samples captured by the background task while we were suspended.
        const added = await runTrackingService.drainBackgroundBuffer();
        if (added > 0) {
          __DEV__ && console.log(`[RunContext] Merged ${added} background points on foreground`);
        }
      }
    });
    return () => sub.remove();
  }, [status]);

  // ─── Push preferences into the audio service ──────────────────────────
  useEffect(() => {
    runAudioService.setPreferences(preferences);
  }, [preferences]);

  // ─── Subscribe to interval engine for UI snapshot + advance haptics ───
  /** The last 3-2-1 buzz given, so each second buzzes once. */
  const lastBuzzRef = useRef('');
  useEffect(() => {
    const unsub = intervalEngine.subscribe((snap, advanced) => {
      setIntervalSnapshot(snap);

      // Run/walk: buzz on each of the last 3 seconds before a timed switch.
      const current = snap.currentSegment;
      const left = Math.ceil(snap.remainingInCurrentSec);
      if (snap.source === 'runwalk' && !advanced && current?.mode === 'time' && left >= 1 && left <= 3) {
        const key = `${current.index}:${left}`;
        if (key !== lastBuzzRef.current && Platform.OS !== 'web') {
          lastBuzzRef.current = key;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        }
      }

      if (advanced) {
        const newSeg = snap.currentSegment;
        if (newSeg) {
          // Heavy haptic on segment change
          if (Platform.OS !== 'web') {
            Haptics.notificationAsync(
              newSeg.type === 'work'
                ? Haptics.NotificationFeedbackType.Success
                : Haptics.NotificationFeedbackType.Warning,
            ).catch(() => {});
          }
          // Audio cue
          if (snap.source === 'runwalk') {
            void runAudioService.speakInterval(switchCue(newSeg, runPrefsRef.current.units));
          } else if (newSeg.type === 'work') {
            void runAudioService.speakInterval(`${newSeg.label}. Go.`);
          } else if (newSeg.type === 'recovery') {
            void runAudioService.speakInterval('Recovery. Walk or jog easy.');
          } else if (newSeg.type === 'cooldown') {
            void runAudioService.speakInterval('Cooldown. Ease up and bring it home.');
          }
        } else if (snap.isComplete) {
          // Workout finished — short cue
          void runAudioService.speakInterval(
            snap.source === 'runwalk' ? INTERVALS_DONE_CUE : 'Interval workout complete. Nice work.',
            'interval_complete',
          );
          if (Platform.OS !== 'web') {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          }
        }
      }
    });
    return unsub;
  }, []);

  // ─── 1-second tick while running (drives duration UI) ──────────────────
  useEffect(() => {
    if (status === 'running' || status === 'paused') {
      tickTimerRef.current = setInterval(() => setTick(t => t + 1), 1000);
      return () => {
        if (tickTimerRef.current) {
          clearInterval(tickTimerRef.current);
          tickTimerRef.current = null;
        }
      };
    }
  }, [status]);

  // ─── Keeping a copy of the run, in case the app closes ─────────────────
  // At the start, on every pause and resume, on leaving the app, and every 30 seconds.
  useEffect(() => {
    if ((status !== 'running' && status !== 'paused') || !activeRunId || !activeRunStartTime) return;
    const keep = () => void persistActiveRun({
      ...runTrackingService.exportState(),
      id: activeRunId,
      startTime: activeRunStartTime,
      status,
      runType: activeRunType,
      planDayId: activePlanDayId,
      planId: activePlanId,
      goals: { meters: targetDistanceMetersRef.current, seconds: targetSecondsRef.current, paceSecondsPerMeter: targetPaceSecPerMeterRef.current },
      intervals: intervalEngine.exportState(),
    });
    keep();
    persistTimerRef.current = setInterval(keep, 30000);
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => { if (next !== 'active') keep(); });
    return () => {
      sub.remove();
      if (persistTimerRef.current) {
        clearInterval(persistTimerRef.current);
        persistTimerRef.current = null;
      }
    };
  }, [status, activeRunId, activeRunStartTime, activeRunType, activePlanDayId, activePlanId, goalMeters]);

  // ─── Actions ───────────────────────────────────────────────────────────

  const startRun = useCallback(async (options?: {
    runType?: RunType;
    planDayId?: string;
    planId?: string;
    /** Optional target distance in meters for halfway-cue and plan-linked runs. */
    targetDistanceMeters?: number;
    /** Optional target pace in seconds per meter for pace alerts. */
    targetPaceSecondsPerMeter?: number;
    /** Optional time goal in seconds (a cue when it is up; the run keeps recording). */
    targetDurationSeconds?: number;
    /** Optional plan-day prescription — if it has `intervals`, the engine loads. */
    prescription?: DayPrescription;
    /** Source mode: 'gps' (default, outdoor) or 'treadmill' (indoor, no GPS) */
    source?: 'gps' | 'treadmill';
    /** Initial treadmill speed in m/s — only used when source='treadmill' */
    treadmillInitialSpeedMps?: number;
    /** Use your run/walk intervals on this run, whatever its type. Lengths given here are for this run only. */
    runWalk?: boolean | RunWalkSettings;
  }): Promise<boolean> => {
    if (status === 'running' || status === 'paused') {
      __DEV__ && console.log('[RunContext] startRun called while a run is active — ignoring');
      return false;
    }
    const useTreadmill = options?.source === 'treadmill';
    const ok = useTreadmill
      ? runTrackingService.startTreadmillTracking(preferences.units, options?.treadmillInitialSpeedMps ?? 0)
      : await runTrackingService.startTracking(preferences.units);
    if (!ok) return false;

    const id = generateRunId();
    const startISO = new Date().toISOString();
    setActiveRunId(id);
    setActiveRunStartTime(startISO);
    setActiveRunType(options?.runType ?? 'free');
    setActivePlanDayId(options?.planDayId);
    setActivePlanId(options?.planId);
    setStatus('running');
    autoPauseTriggeredRef.current = false;
    autoPauseDetectorRef.current.reset();

    // Reset audio cue state for the new run
    lastSpokenSplitRef.current = 0;
    runCueStateRef.current = NEW_RUN_CUE_STATE;
    halfwayAnnouncedRef.current = false;
    goalAnnouncedRef.current = false;
    targetDistanceMetersRef.current = options?.targetDistanceMeters ?? null;
    setGoalMeters(options?.targetDistanceMeters ?? null);
    targetPaceSecPerMeterRef.current = options?.targetPaceSecondsPerMeter ?? null;
    setGoalPace(options?.targetPaceSecondsPerMeter ?? null);
    targetSecondsRef.current = options?.targetDurationSeconds ?? null;
    timeGoalAnnouncedRef.current = false;
    setGoalSeconds(options?.targetDurationSeconds ?? null);

    // A plan day with its own intervals wins; otherwise your run/walk, on an Intervals run
    // or any run where you turned it on.
    lastBuzzRef.current = '';
    const runWalk = typeof options?.runWalk === 'object' ? options.runWalk : preferences.runWalk ?? DEFAULT_RUN_WALK;
    const useRunWalk = !options?.prescription?.intervals && (options?.runType === 'interval' || !!options?.runWalk);
    if (useRunWalk) intervalEngine.loadRunWalk(runWalk, preferences.units);
    else intervalEngine.loadFromPrescription(options?.prescription);

    void runAudioService.speakRunStart();
    const first = useRunWalk ? intervalEngine.getSnapshot().currentSegment : null;
    if (first) void runAudioService.speakInterval(switchCue(first, preferences.units));

    // Start Live Activity on Dynamic Island / Lock Screen
    void startActivity({
      type: 'run',
      title: 'Active Run',
      subtitle: fmtDistance(0, preferences.units),
      detail: '–',
      runStart: Date.now() / 1000,
      runFrozen: null,
      runMode: options?.runType === 'walk' ? 'walk' : 'run',
      runStatus: 'running',
      accentHex: app.effectiveTheme.accent,
    });

    return true;
  }, [status, preferences.units, preferences.runWalk]);

  /** Begin run/walk intervals on the run in progress, starting now (or restart them with new lengths). */
  const startIntervalsNow = useCallback((settings: NonNullable<typeof preferences.runWalk>) => {
    if (status !== 'running' && status !== 'paused') return;
    lastBuzzRef.current = '';
    intervalEngine.startRunWalkNow(settings, preferences.units);
    const first = intervalEngine.getSnapshot().currentSegment;
    if (first && status === 'running') void runAudioService.speakInterval(switchCue(first, preferences.units));
  }, [status, preferences.units]);

  /** Drop the intervals and carry on as an ordinary run. */
  const stopIntervalsNow = useCallback(() => {
    intervalEngine.stopIntervals();
  }, []);

  /** Set, change or clear (null) the distance goal of the run in progress. */
  const setRunGoal = useCallback((meters: number | null) => {
    targetDistanceMetersRef.current = meters;
    setGoalMeters(meters);
    const done = snapshot?.totalDistanceMeters ?? 0;
    // Cues for a goal already behind you stay quiet.
    halfwayAnnouncedRef.current = meters !== null && done >= meters / 2;
    goalAnnouncedRef.current = meters !== null && done >= meters;
  }, [snapshot]);

  const pauseRun = useCallback(() => {
    if (status !== 'running') return;
    runTrackingService.pauseTracking();
    setStatus('paused');
    autoPauseTriggeredRef.current = false;
    void updateActivity('run', { ...runActivityFields(activeRunTypeRef.current, 'paused', runPrefsRef.current.units), runFrozen: runTrackingService.getElapsedSeconds() });
    void runAudioService.speakRunPaused();
  }, [status]);

  const resumeRun = useCallback(async () => {
    if (status !== 'paused') return;
    // Brought back after the app closed: GPS is off until now.
    const broughtBack = !runTrackingService.isWatching();
    if (broughtBack && !(await runTrackingService.restart())) {
      void notice('Location needed', 'Zeal+ needs location access to carry on with this run. Turn it on in Settings, then tap Resume.');
      return;
    }
    runTrackingService.resumeTracking();
    setClosedRun(null);
    setStatus('running');
    autoPauseTriggeredRef.current = false;
    autoPauseDetectorRef.current.reset();
    const fields = { ...runActivityFields(activeRunTypeRef.current, 'running', runPrefsRef.current.units), runStart: clockStart(), runFrozen: null };
    if (broughtBack) void startActivity({ type: 'run', title: 'Active Run', subtitle: '', detail: '–', ...fields, runMode: activeRunTypeRef.current === 'walk' ? 'walk' : 'run', accentHex: app.effectiveTheme.accent });
    else void updateActivity('run', fields);
    void runAudioService.speakRunResumed();
  }, [status]);

  // Pause / Resume tapped on the Live Activity (Lock Screen or Dynamic Island).
  const runControlRef = useRef({ pauseRun, resumeRun });
  runControlRef.current = { pauseRun, resumeRun };
  useEffect(() => {
    const sub = addRunControlListener(action => {
      __DEV__ && console.log('[RunContext] Live Activity asked to', action);
      if (action === 'pause') runControlRef.current.pauseRun();
      else void runControlRef.current.resumeRun();
    });
    return () => sub.remove();
  }, []);

  /**
   * Stop tracking and finalize the run. Returns the assembled RunLog (not yet
   * persisted) — caller should then call saveRun(log) or discardRun().
   */
  const stopRun = useCallback(async (opts?: {
    bodyweightLbs?: number;
    rating?: number | null;
    feelingLevel?: number | null;
    notes?: string;
    averageHeartRate?: number | null;
    maxHeartRate?: number | null;
  }): Promise<RunLog | null> => {
    if (status !== 'running' && status !== 'paused') return null;
    if (!activeRunId || !activeRunStartTime) return null;

    // A run brought back and finished without resuming ended when the app closed, not now.
    const closedAt = runTrackingService.getClosedAtMs();
    await runTrackingService.stopTracking();
    setClosedRun(null);

    const route = runTrackingService.getRoute();
    const splits = runTrackingService.getSplits();
    const snap = runTrackingService.getSnapshot();
    const elapsedSeconds = runTrackingService.getElapsedSeconds();
    const endMs = closedAt ?? Date.now();
    const pausedSeconds = Math.max(0, runTrackingService.getPausedSeconds() - (Date.now() - endMs) / 1000);
    const endISO = new Date(endMs).toISOString();

    const distanceMeters = snap.totalDistanceMeters;
    const avgPace = distanceMeters > 0 ? elapsedSeconds / distanceMeters : 0;
    const bestPace = splits.length > 0
      ? Math.min(...splits.map(s => s.paceSecondsPerMeter))
      : avgPace;

    const intervalSplits = intervalEngine.getResults(elapsedSeconds, distanceMeters);
    const bodyweightKg = opts?.bodyweightLbs ? opts.bodyweightLbs * 0.453592 : 70;
    const calories = estimateRunCalories(distanceMeters, elapsedSeconds, bodyweightKg);

    const log: RunLog = withElevation({
      id: activeRunId,
      // Anchor to the START date so midnight-crossing runs stay on the right day
      date: dateStrFromISO(activeRunStartTime),
      startTime: activeRunStartTime,
      endTime: endISO,
      durationSeconds: elapsedSeconds,
      pausedSeconds,
      distanceMeters,
      averagePaceSecondsPerMeter: avgPace,
      bestPaceSecondsPerMeter: bestPace,
      elevationGainMeters: snap.totalElevationGainMeters,
      elevationLossMeters: snap.totalElevationLossMeters,
      route,
      splits,
      splitUnit: preferences.units,
      intervalSplits: intervalSplits.length ? intervalSplits : undefined,
      calories,
      averageHeartRate: opts?.averageHeartRate ?? null,
      maxHeartRate: opts?.maxHeartRate ?? null,
      runType: activeRunType,
      source: snap.source ?? 'gps',
      rating: opts?.rating ?? null,
      feelingLevel: opts?.feelingLevel ?? null,
      notes: opts?.notes ?? '',
      planDayId: activePlanDayId,
      planId: activePlanId,
    });

    setStatus('completed');

    // The Live Activity becomes a Done card that iOS clears after a few minutes.
    void endActivity('run', {
      title: activeRunType === 'walk' ? 'Walk finished' : 'Run finished',
      stats: [
        { label: 'Distance', value: fmtDistance(distanceMeters, preferences.units) },
        { label: 'Time', value: fmtClock(elapsedSeconds) },
        { label: 'Avg pace', value: fmtPaceLabel(avgPace, preferences.units) },
      ],
    });

    // Ending cuts off whatever is being said or waiting, so only the summary is heard.
    await runAudioService.stopAll();
    void runAudioService.speakRunComplete(log.distanceMeters, preferences.units, log.durationSeconds);
    targetDistanceMetersRef.current = null;
    setGoalMeters(null);
    targetPaceSecPerMeterRef.current = null;
    intervalEngine.reset();

    return log;
  }, [status, activeRunId, activeRunStartTime, activeRunType, activePlanDayId, activePlanId, preferences.units]);

  /**
   * Persist a finalized run, run PR detection, and optionally sync to Health.
   * A run from the watch is already in Health, saved there by the watch.
   */
  const saveRun = useCallback(async (run: RunLog, { fromWatch = false } = {}): Promise<{ newPRs: RunPR[]; newBadges: RunBadge[]; trainingScore: number }> => {
    // Thin the GPS route before persisting. Time-uniform downsampling to
    // ~300 points keeps storage bounded while preserving the pace-over-time
    // and elevation curves; geometric simplification (Douglas-Peucker) was
    // collapsing straight stretches so hard the history view lost its
    // pace/elevation charts entirely.
    const thinnedRoute = downsampleRoute(run.route, 300);
    if (__DEV__ && thinnedRoute.length < run.route.length) {
      const ratio = ((thinnedRoute.length / run.route.length) * 100).toFixed(0);
      console.log(`[RunContext] Thinned route from ${run.route.length} → ${thinnedRoute.length} points (${ratio}%)`);
    }

    // Phase 8: populate steps for the run. Prefers iOS Pedometer (CMPedometer
    // via expo-sensors) for accuracy; falls back to a 170-spm cadence estimate
    // when the native module isn't available (Expo Go, missing permission, etc).
    let stepsForLog = run.steps;
    if (stepsForLog === undefined || stepsForLog === null) {
      try {
        const { estimateRunSteps } = await import('@/services/runStepCounter');
        const startMs = new Date(run.startTime).getTime();
        const endMs = new Date(run.endTime).getTime();
        stepsForLog = await estimateRunSteps(startMs, endMs, run.durationSeconds);
        __DEV__ && console.log('[RunContext] Resolved step count:', stepsForLog);
      } catch (e) {
        __DEV__ && console.log('[RunContext] Step counter import failed:', e);
      }
    }

    // Fastest times come from the full route and travel with the run, since the route is thinned.
    const bests = run.route.length > 1 ? fastestTimes(run) : undefined;
    const thinned: RunLog = { ...run, route: thinnedRoute, steps: stepsForLog, bests, isTentative: undefined };

    // Replace the summary's tentative copy
    const others = storedRunsRef.current.filter((r) => r.id !== thinned.id);
    const priorHistory = others.filter((r) => !r.isTentative);
    const updatedHistory = [thinned, ...others].sort(newestFirst);
    const newPRs = detectNewPRs(thinned, computeAllPRs(priorHistory));

    // Detect newly-earned badges by comparing pre/post history
    const newBadges = detectNewlyEarnedRunBadges(priorHistory, [thinned, ...priorHistory]);

    setStoredRuns(updatedHistory);
    setLastSavedRun(thinned);
    setLastNewPRs(newPRs);
    setLastNewBadges(newBadges);

    // Phase 13: compute run training score — returned to caller so it can
    // update ctx.trainingScore without RunContext needing to import AppContext.
    const runTrainingScore = computeRunTrainingScore(thinned);
    __DEV__ && console.log('[RunContext] Run training score:', runTrainingScore);

    await Promise.all([
      persistRunHistory(updatedHistory),
      ...(fromWatch ? [] : [persistActiveRun(null)]),
    ]);

    // Sync to Health (fire-and-forget)
    if (Platform.OS !== 'web' && healthService.isConnected() && !fromWatch) {
      const startDate = new Date(run.startTime);
      const endDate = new Date(run.endTime);
      const durationMin = Math.round(run.durationSeconds / 60);
      void saveSessionToHealth({
        kind: 'run',
        data: {
          startDate,
          endDate,
          distanceMeters: run.distanceMeters,
          duration: durationMin,
          calories: run.calories ?? undefined,
          runType: run.runType === 'walk' ? 'walking' : 'running',
        },
      });
    }

    // Reset run state. One from the watch never touches a run going on the iPhone.
    if (!fromWatch) {
      setActiveRunId(null);
      setActiveRunStartTime(null);
      setActivePlanDayId(undefined);
      setActivePlanId(undefined);
      runTrackingService.reset();
      setSnapshot(null);
      setStatus('idle');
    }

    // ── Milestone notifications (PRs + badges) ─────────────────────────
    // Fire once-per-event push notifications so the achievement is visible
    // even after the user backgrounds the app post-save. The in-app modal
    // (run.tsx) handles the foreground celebration.
    for (const pr of newPRs) {
      const formattedValue = pr.unit === 'seconds'
        ? formatDurationForNotification(pr.value)
        : pr.unit === 'meters'
          ? `${(pr.value / 1609.344).toFixed(2)} mi`
          : String(pr.value);
      void presentRunMilestoneNotification(
        '🏆  New Personal Record',
        `${prTypeLabel(pr.type)}: ${formattedValue}`,
        `pr_${pr.type}_${run.id}`,
      );
    }
    for (const badge of newBadges) {
      void presentRunMilestoneNotification(
        '🥇  Badge Unlocked',
        `${badge.label} — ${badge.description}`,
        `badge_${badge.id}`,
      );
    }

    return { newPRs, newBadges, trainingScore: runTrainingScore };
  }, []);

  /** Immediately persists the run to history with isTentative=true. Call when RunSummary mounts. */
  /**
   * Add runs pulled from Apple Health / Health Connect (a watch's runs). They have no GPS route
   * here, so they count toward history and totals but not route-based PRs, and they are never
   * written back to Health.
   */
  const importHealthRuns = useCallback((items: {
    id: string;
    startDate: string;
    endDate: string;
    durationSeconds: number;
    distanceMeters: number;
    calories?: number;
    source: string;
    route?: RunLog['route'];
  }[]): number => {
    if (items.length === 0) return 0;
    const logs: RunLog[] = items.map((it) => {
      const pace = it.distanceMeters > 0 ? it.durationSeconds / it.distanceMeters : 0;
      return {
        id: `health_${it.id}`,
        date: dateStrFromISO(it.startDate),
        startTime: it.startDate,
        endTime: it.endDate,
        durationSeconds: it.durationSeconds,
        pausedSeconds: 0,
        distanceMeters: it.distanceMeters,
        averagePaceSecondsPerMeter: pace,
        bestPaceSecondsPerMeter: pace,
        elevationGainMeters: 0,
        elevationLossMeters: 0,
        route: it.route ?? [],
        splits: [],
        splitUnit: preferences.units,
        calories: it.calories ?? null,
        averageHeartRate: null,
        maxHeartRate: null,
        runType: 'free',
        source: 'manual',
        rating: null,
        feelingLevel: null,
        notes: '',
        isManualLog: true,
        importedFrom: it.source,
      };
    });
    // Never bring back a deleted run, or a second copy of one still waiting on Run Complete.
    const deleted = runPrefsRef.current.deletedRuns ?? [];
    const unsaved = storedRunsRef.current.filter((r) => r.isTentative).map(rememberDeleted);
    const wanted = logs.filter((l, i) => !matchesDeletedRun({ ...l, id: items[i].id }, [...deleted, ...unsaved]));
    setStoredRuns((prev) => {
      const have = new Set(prev.map((r) => r.id));
      const fresh = wanted.filter((l) => !have.has(l.id));
      const updated = [...fresh, ...prev].sort(newestFirst);
      void persistRunHistory(updated);
      return updated;
    });
    return wanted.length;
  }, [preferences.units]);

  /** Heart rate, calories and source merged in from Apple Health, keyed by run id. */
  const applyHealthRunData = useCallback((patches: Record<string, HealthPatch & { splits?: RunLog['splits']; route?: RunLog['route'] }>) => {
    setStoredRuns(prev => {
      const updated = prev.map(l => (patches[l.id] ? { ...l, ...patches[l.id] } : l));
      persistRunHistory(updated).catch(() => {});
      return updated;
    });
  }, []);

  const saveRunTentative = useCallback(async (run: RunLog): Promise<void> => {
    const tentative: RunLog = { ...run, isTentative: true };
    setStoredRuns(prev => {
      // Don't duplicate if already saved
      if (prev.some(l => l.id === run.id)) return prev;
      const updated = [tentative, ...prev];
      persistRunHistory(updated).catch(() => {});
      return updated;
    });
    // The run is finished: from here a relaunch asks Save or Discard, not Resume.
    await persistActiveRun(null);
  }, []);

  /** Removes a run for good: from this device, the account, and future Apple Health imports. */
  const deleteRun = useCallback(async (runId: string) => {
    const run = storedRunsRef.current.find(r => r.id === runId);
    if (!run) return;
    setStoredRuns(prev => {
      const updated = prev.filter(l => l.id !== runId);
      persistRunHistory(updated).catch(() => {});
      return updated;
    });
    setPreferences(prev => {
      const next = { ...prev, deletedRuns: mergeDeleted(prev.deletedRuns, [rememberDeleted(run)]) };
      AsyncStorage.setItem(RUN_PREFERENCES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    void dropPendingHealthRun(run.startTime);
    if (app.currentUserId) void CloudSync.deleteRunHistory(app.currentUserId, [runId]);
  }, [app.currentUserId]);

  /**
   * Discard a run without persisting. Resets tracking state.
   */
  const discardRun = useCallback(async () => {
    await runTrackingService.stopTracking();
    runTrackingService.reset();
    intervalEngine.reset();
    await persistActiveRun(null);
    void runAudioService.stopAll();
    targetDistanceMetersRef.current = null;
    setGoalMeters(null);
    targetPaceSecPerMeterRef.current = null;
    targetSecondsRef.current = null;
    setGoalSeconds(null);
    setGoalPace(null);
    setActiveRunId(null);
    setActiveRunStartTime(null);
    setActivePlanDayId(undefined);
    setActivePlanId(undefined);
    setSnapshot(null);
    setClosedRun(null);
    setStatus('idle');
    void endActivity('run');
  }, []);

  // ─── Treadmill controls ─────────────────────────────────────────────
  const setTreadmillSpeed = useCallback((speedMps: number) => {
    runTrackingService.setTreadmillSpeed(speedMps);
  }, []);

  const setTreadmillIncline = useCallback((percent: number) => {
    runTrackingService.setTreadmillIncline(percent);
  }, []);

  const getIntervalSegments = useCallback((): IntervalSegment[] => {
    return intervalEngine.getSegments();
  }, []);

  // ─── Streak Protection: refresh the daily streak reminder ─────────────
  // Runs whenever history changes or the user toggles the preference. If
  // the user has a live streak (≥ 2 days) AND hasn't run today, schedule
  // the daily nudge. Otherwise cancel it so we don't spam users without
  // streaks to defend.
  useEffect(() => {
    if (!loaded) return;
    if (!preferences.streakReminderEnabled) {
      void cancelRunStreakReminder();
      return;
    }
    const streak = computeRunStreak(savedRuns);
    const ranToday = savedRuns.some(r => r.date === getTodayStr());
    // Only nudge if there's actually a streak worth protecting and the user
    // hasn't already saved today's run. A 1-day "streak" isn't worth nudging.
    if (streak >= 2 && !ranToday) {
      void scheduleRunStreakReminder(
        preferences.streakReminderHour,
        preferences.streakReminderMinute,
      );
    } else {
      void cancelRunStreakReminder();
    }
  }, [
    loaded,
    savedRuns,
    preferences.streakReminderEnabled,
    preferences.streakReminderHour,
    preferences.streakReminderMinute,
  ]);

  /**
   * Schedule a one-shot reminder for an upcoming planned run + a 30-min
   * heads-up. Callers (e.g. ActivePlanDrawer when the user opts in to
   * reminders, or AppContext when a new plan is generated) provide the
   * exact moment the run should start. Idempotent — replaces any
   * previously-scheduled run reminder.
   */
  const scheduleRunReminderForDay = useCallback(async (
    runDateTime: Date,
    runDescription: string,
  ): Promise<void> => {
    await scheduleRunReminder(runDateTime, runDescription);
    await scheduleRunPreReminder(runDateTime, runDescription);
  }, []);

  const clearRunReminder = useCallback(async (): Promise<void> => {
    await cancelRunReminders();
  }, []);

  const updatePreferences = useCallback((updates: Partial<RunPreferences>) => {
    setPreferences(prev => {
      const next = { ...prev, ...updates };
      void persistPreferences(next);
      if (updates.autoPauseSpeedThresholdMps !== undefined) {
        autoPauseDetectorRef.current.setThreshold(updates.autoPauseSpeedThresholdMps);
      }
      return next;
    });
  }, []);

  const updateRun = useCallback(async (runId: string, updates: Partial<Pick<RunLog, 'rating' | 'feelingLevel' | 'notes' | 'runType' | 'averageHeartRate' | 'maxHeartRate' | 'calories'>>) => {
    const updatedHistory = storedRunsRef.current.map(r =>
      r.id === runId ? { ...r, ...updates } : r,
    );
    setStoredRuns(updatedHistory);
    await persistRunHistory(updatedHistory);
  }, []);

  // ─── Derived live metrics ──────────────────────────────────────────────

  const liveMetrics = useMemo(() => {
    const elapsedSeconds = (status === 'running' || status === 'paused')
      ? runTrackingService.getElapsedSeconds()
      : 0;
    return {
      elapsedSeconds,
      distanceMeters: snapshot?.totalDistanceMeters ?? 0,
      currentPaceSecondsPerMeter: snapshot?.currentPaceSecondsPerMeter ?? null,
      averagePaceSecondsPerMeter: snapshot?.averagePaceSecondsPerMeter ?? null,
      elevationGainMeters: snapshot?.totalElevationGainMeters ?? 0,
      elevationLossMeters: snapshot?.totalElevationLossMeters ?? 0,
      splits: snapshot?.splits ?? [],
      routePointCount: snapshot?.routePointCount ?? 0,
      goalMeters,
      goalSeconds,
      goalPaceSecondsPerMeter: goalPace,
    };
  // tick is intentionally a dep so elapsed seconds updates every second
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, status, tick, goalMeters, goalSeconds, goalPace]);

  // ─── Stats ─────────────────────────────────────────────────────────────

  const stats = useMemo(() => {
    if (savedRuns.length === 0) {
      return {
        totalRuns: 0,
        totalDistanceMeters: 0,
        totalDurationSeconds: 0,
        totalElevationMeters: 0,
        weeklyDistanceMeters: 0,
        monthlyDistanceMeters: 0,
      };
    }
    const now = Date.now();
    const oneWeekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const oneMonthAgo = now - 30 * 24 * 60 * 60 * 1000;

    let totalDistance = 0;
    let totalDuration = 0;
    let totalElevation = 0;
    let weeklyDistance = 0;
    let monthlyDistance = 0;

    for (const r of savedRuns) {
      totalDistance += r.distanceMeters;
      totalDuration += r.durationSeconds;
      totalElevation += r.elevationGainMeters;
      const t = new Date(r.startTime).getTime();
      if (t >= oneWeekAgo) weeklyDistance += r.distanceMeters;
      if (t >= oneMonthAgo) monthlyDistance += r.distanceMeters;
    }

    return {
      totalRuns: savedRuns.length,
      totalDistanceMeters: totalDistance,
      totalDurationSeconds: totalDuration,
      totalElevationMeters: totalElevation,
      weeklyDistanceMeters: weeklyDistance,
      monthlyDistanceMeters: monthlyDistance,
    };
  }, [savedRuns]);

  // ─── Public API ────────────────────────────────────────────────────────

  return useMemo(() => ({
    // Loaded state
    loaded,

    // Persistent data
    runHistory: savedRuns,
    recoveredRun,
    closedRun,
    runPRs,
    preferences,
    stats,

    // Active run
    status,
    activeRunId,
    activeRunStartTime,
    activeRunType,
    activePlanDayId,
    activePlanId,
    liveMetrics,
    snapshot,
    isTracking: status === 'running' || status === 'paused',
    isPaused: status === 'paused',

    // Last completed
    lastSavedRun,
    lastNewPRs,
    lastNewBadges,

    // Interval workout
    intervalSnapshot,
    getIntervalSegments,
    startIntervalsNow,
    stopIntervalsNow,
    setRunGoal,

    // Treadmill controls
    treadmillSpeedMps: snapshot?.treadmillSpeedMps ?? 0,
    treadmillInclinePct: snapshot?.treadmillInclinePct ?? 0,
    isTreadmillMode: snapshot?.source === 'treadmill',
    setTreadmillSpeed,
    setTreadmillIncline,

    // Actions — lifecycle
    startRun,
    pauseRun,
    resumeRun,
    stopRun,
    saveRun,
    importHealthRuns,
    applyHealthRunData,
    discardRun,

    // Actions — preferences & history
    updatePreferences,
    deleteRun,
    updateRun,

    // Actions — tentative save (crash protection)
    saveRunTentative,

    // Actions — notifications
    scheduleRunReminderForDay,
    clearRunReminder,
  }), [
    loaded,
    savedRuns, recoveredRun, closedRun, runPRs, preferences, stats,
    status, activeRunId, activeRunStartTime, activeRunType, activePlanDayId, activePlanId,
    liveMetrics, snapshot,
    lastSavedRun, lastNewPRs, lastNewBadges,
    intervalSnapshot, getIntervalSegments, startIntervalsNow, stopIntervalsNow, setRunGoal,
    setTreadmillSpeed, setTreadmillIncline,
    startRun, pauseRun, resumeRun, stopRun, saveRun, importHealthRuns, applyHealthRunData, discardRun,
    updatePreferences, deleteRun, updateRun,
    saveRunTentative,
    scheduleRunReminderForDay, clearRunReminder,
  ]);
});
