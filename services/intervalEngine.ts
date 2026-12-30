/**
 * Interval Engine
 *
 * Expands a `DayPrescription`'s `intervals` spec into a flat sequence of
 * segments (warmup → work × N + recovery × N → cooldown) and tracks
 * progress through them as the run unfolds.
 *
 * Segments can be either time-based (`durationSeconds`) or distance-based
 * (`distanceMeters`). The engine receives `tick(elapsedSec, distanceMeters)`
 * calls from RunContext and auto-advances when the current segment completes.
 *
 * The engine is dumb — it doesn't know about haptics, audio, or UI. The
 * RunContext subscribes to its snapshots and triggers cues on advance.
 *
 * NOTE: We intentionally treat `work_distance_meters` as a distance-mode
 * segment so a "6 × 400m" repeat advances when the runner has covered 400m
 * regardless of pace. `work_seconds` becomes a time-mode segment.
 */

import type { DayPrescription } from '@/services/planEngine';
import type { IntervalSplit, RunUnits, RunWalkSettings } from '@/types/run';
import { runWalkSegment } from './runWalk';

/** A part-finished interval shorter than this is left out of the splits. */
const MIN_PARTIAL_SPLIT_SEC = 5;

const SPLIT_NAMES = { warmup: 'Warm-up', work: 'Work', recovery: 'Recovery', cooldown: 'Cool-down' } as const;

export type SegmentType = 'warmup' | 'work' | 'recovery' | 'cooldown';
export type SegmentMode = 'time' | 'distance';

export interface IntervalSegment {
  /** 0-based position in the full sequence. */
  index: number;
  type: SegmentType;
  mode: SegmentMode;
  /** Total seconds — set when mode='time'. */
  durationSeconds?: number;
  /** Total meters — set when mode='distance'. */
  distanceMeters?: number;
  /** For work/recovery segments: which rep this is (1-based). */
  repNumber?: number;
  /** Total reps (for the parent group). */
  totalReps?: number;
  /** Display label like "400m work" or "Warmup • 10 min". */
  label: string;
  /** Optional pace target for this segment (sec/mile). */
  targetPaceSecPerMile?: number;
  /** Free-text description (e.g. "8 × 60s hill repeats"). */
  description?: string;
  /** "Run" or "Walk" on your own run/walk intervals. */
  name?: string;
}

export interface IntervalSnapshot {
  hasIntervals: boolean;
  /** 'plan' = from today's plan day, 'runwalk' = your own run/walk. */
  source: 'plan' | 'runwalk';
  /** Repeats until the run ends, so there is no total. */
  openEnded: boolean;
  totalSegments: number;
  currentSegmentIndex: number;
  currentSegment: IntervalSegment | null;
  nextSegment: IntervalSegment | null;
  /** For time mode: seconds into the current segment. */
  elapsedInCurrentSec: number;
  /** For time mode: seconds remaining (0 when complete). */
  remainingInCurrentSec: number;
  /** For distance mode: meters into the current segment. */
  elapsedInCurrentMeters: number;
  /** For distance mode: meters remaining (0 when complete). */
  remainingInCurrentMeters: number;
  /** Overall workout progress 0..1 (sum of finished segments / total). */
  workoutProgress: number;
  isComplete: boolean;
}

const EMPTY_SNAPSHOT: IntervalSnapshot = {
  hasIntervals: false,
  source: 'plan',
  openEnded: false,
  totalSegments: 0,
  currentSegmentIndex: 0,
  currentSegment: null,
  nextSegment: null,
  elapsedInCurrentSec: 0,
  remainingInCurrentSec: 0,
  elapsedInCurrentMeters: 0,
  remainingInCurrentMeters: 0,
  workoutProgress: 0,
  isComplete: false,
};

export type IntervalListener = (snapshot: IntervalSnapshot, advanced: boolean) => void;

export interface IntervalState {
  segments: IntervalSegment[];
  currentIndex: number;
  segmentStartElapsedSec: number;
  segmentStartDistanceMeters: number;
  lastTickElapsedSec: number;
  lastTickDistanceMeters: number;
  runWalk: { settings: RunWalkSettings; units: RunUnits } | null;
  results: IntervalSplit[];
}

/** A plan day's intervals, one after the other: warm-up, every rep with its recovery, cool-down. */
export function intervalSegments(spec: NonNullable<DayPrescription['intervals']>): IntervalSegment[] {
  const segments: IntervalSegment[] = [];
  let segIdx = 0;

  // Warmup
  if (spec.warmup_minutes && spec.warmup_minutes > 0) {
    segments.push({
      index: segIdx++,
      type: 'warmup',
      mode: 'time',
      durationSeconds: spec.warmup_minutes * 60,
      label: `Warmup • ${spec.warmup_minutes} min`,
      description: 'Easy effort, build into the workout',
    });
  }

  // Work + recovery × count for each repeat group
  for (const group of spec.repeats) {
    const totalReps = group.count;
    for (let rep = 1; rep <= totalReps; rep++) {
      // Work segment
      const workSeg: IntervalSegment = {
        index: segIdx++,
        type: 'work',
        mode: group.work_distance_meters ? 'distance' : 'time',
        repNumber: rep,
        totalReps,
        label: buildWorkLabel(group, rep, totalReps),
        targetPaceSecPerMile: group.target_pace_sec_per_mile,
        description: group.description,
      };
      if (group.work_distance_meters) {
        workSeg.distanceMeters = group.work_distance_meters;
      } else if (group.work_seconds) {
        workSeg.durationSeconds = group.work_seconds;
      } else {
        // Default to 60 seconds if neither was specified
        workSeg.durationSeconds = 60;
      }
      segments.push(workSeg);

      // Recovery segment (only between reps, skip after the last rep within a group)
      if (group.recovery_seconds && group.recovery_seconds > 0 && rep < totalReps) {
        segments.push({
          index: segIdx++,
          type: 'recovery',
          mode: 'time',
          durationSeconds: group.recovery_seconds,
          repNumber: rep,
          totalReps,
          label: `Recovery • ${group.recovery_seconds}s`,
          description: 'Easy jog or walk',
        });
      }
    }
  }

  // Cooldown
  if (spec.cooldown_minutes && spec.cooldown_minutes > 0) {
    segments.push({
      index: segIdx++,
      type: 'cooldown',
      mode: 'time',
      durationSeconds: spec.cooldown_minutes * 60,
      label: `Cooldown • ${spec.cooldown_minutes} min`,
      description: 'Easy effort, settle the heart rate',
    });
  }
  return segments;
}

class IntervalEngine {
  private segments: IntervalSegment[] = [];
  private currentIndex = 0;
  /** Workout-elapsed-seconds at the moment the current segment started. */
  private segmentStartElapsedSec = 0;
  /** Workout-distance-meters at the moment the current segment started. */
  private segmentStartDistanceMeters = 0;
  private lastTickElapsedSec = 0;
  private lastTickDistanceMeters = 0;
  private listeners = new Set<IntervalListener>();
  private runWalk: { settings: RunWalkSettings; units: RunUnits } | null = null;
  private results: IntervalSplit[] = [];

  // ─── Loading ────────────────────────────────────────────────────────

  /**
   * Build a segment sequence from the prescription's intervals spec. Pass
   * null/undefined to clear the engine.
   */
  loadFromPrescription(prescription: DayPrescription | null | undefined): void {
    this.clear();

    if (!prescription || !prescription.intervals) {
      this.notify(false);
      return;
    }

    this.segments = intervalSegments(prescription.intervals);
    this.notify(false);
  }

  /** Your own run/walk intervals: a set number of rounds, or until the run ends. */
  loadRunWalk(settings: RunWalkSettings, units: RunUnits): void {
    this.clear();
    this.runWalk = { settings, units };
    if (settings.rounds) {
      for (let i = 0; i < settings.rounds * 2; i++) this.segments.push(runWalkSegment(settings, i, units));
    } else {
      this.extend();
    }
    this.notify(false);
  }

  /**
   * Your run/walk intervals, begun partway through a run: the first interval starts now and
   * everything before it stays an ordinary run. Also restarts them with new lengths.
   */
  startRunWalkNow(settings: RunWalkSettings, units: RunUnits): void {
    const at = { sec: this.lastTickElapsedSec, meters: this.lastTickDistanceMeters };
    this.loadRunWalk(settings, units);
    this.segmentStartElapsedSec = at.sec;
    this.segmentStartDistanceMeters = at.meters;
    this.lastTickElapsedSec = at.sec;
    this.lastTickDistanceMeters = at.meters;
    this.notify(false);
  }

  /** Back to an ordinary run for the rest of this run. */
  stopIntervals(): void {
    this.reset();
  }

  /** Open-ended run/walk always has the current interval and the one after it. */
  private extend(): void {
    if (!this.runWalk || this.runWalk.settings.rounds) return;
    while (this.segments.length < this.currentIndex + 2) {
      this.segments.push(runWalkSegment(this.runWalk.settings, this.segments.length, this.runWalk.units));
    }
  }

  private splitFor(seg: IntervalSegment, durationSeconds: number, distanceMeters: number): IntervalSplit {
    return {
      name: seg.name ?? SPLIT_NAMES[seg.type],
      round: seg.repNumber,
      durationSeconds: Math.round(durationSeconds),
      distanceMeters: Math.max(0, distanceMeters),
    };
  }

  /** Close the current interval at the given time and distance and move on. */
  private advance(atElapsedSec: number, atDistanceMeters: number): void {
    const seg = this.segments[this.currentIndex];
    this.results.push(this.splitFor(seg, atElapsedSec - this.segmentStartElapsedSec, atDistanceMeters - this.segmentStartDistanceMeters));
    this.currentIndex += 1;
    this.segmentStartElapsedSec = atElapsedSec;
    this.segmentStartDistanceMeters = atDistanceMeters;
    this.extend();
  }

  /** Every interval run so far, with the unfinished one as it stands. */
  getResults(elapsedSec: number, distanceMeters: number): IntervalSplit[] {
    const seg = this.segments[this.currentIndex];
    const partial = elapsedSec - this.segmentStartElapsedSec;
    if (!seg || partial < MIN_PARTIAL_SPLIT_SEC) return [...this.results];
    return [...this.results, this.splitFor(seg, partial, distanceMeters - this.segmentStartDistanceMeters)];
  }

  // ─── Tick ───────────────────────────────────────────────────────────

  /**
   * Called by RunContext on every snapshot. Updates the current segment's
   * progress and advances if the segment has completed.
   *
   * Returns the advanced state so the caller can fire audio/haptic cues.
   */
  tick(elapsedSec: number, distanceMeters: number): { advanced: boolean; newSegment: IntervalSegment | null } {
    this.lastTickElapsedSec = elapsedSec;
    this.lastTickDistanceMeters = distanceMeters;

    if (this.segments.length === 0 || this.currentIndex >= this.segments.length) {
      return { advanced: false, newSegment: null };
    }

    let advanced = false;

    // A loop, so a long gap between ticks (app suspended) catches up. Time
    // intervals end exactly on their boundary, so late ticks don't add up.
    while (this.currentIndex < this.segments.length) {
      const seg = this.segments[this.currentIndex];
      if (seg.mode === 'time' && seg.durationSeconds) {
        const end = this.segmentStartElapsedSec + seg.durationSeconds;
        if (elapsedSec < end) break;
        this.advance(end, distanceMeters);
      } else if (seg.mode === 'distance' && seg.distanceMeters) {
        if (distanceMeters - this.segmentStartDistanceMeters < seg.distanceMeters) break;
        this.advance(elapsedSec, distanceMeters);
      } else {
        break;
      }
      advanced = true;
    }

    if (advanced) {
      const newSegment = this.currentIndex < this.segments.length
        ? this.segments[this.currentIndex]
        : null;
      this.notify(true);
      return { advanced: true, newSegment };
    }

    // Always notify so the UI can update the progress ring/timer
    this.notify(false);
    return { advanced: false, newSegment: null };
  }

  /**
   * Reset all state — called when a run is discarded or completed.
   */
  reset(): void {
    this.clear();
    this.notify(false);
  }

  /** Where the intervals have got to, to bring back after the app closes. */
  exportState(): IntervalState | undefined {
    if (this.segments.length === 0) return undefined;
    return {
      segments: this.segments, currentIndex: this.currentIndex,
      segmentStartElapsedSec: this.segmentStartElapsedSec, segmentStartDistanceMeters: this.segmentStartDistanceMeters,
      lastTickElapsedSec: this.lastTickElapsedSec, lastTickDistanceMeters: this.lastTickDistanceMeters,
      runWalk: this.runWalk, results: this.results,
    };
  }

  importState(saved: IntervalState | undefined): void {
    this.clear();
    if (saved) Object.assign(this, saved, { segments: [...saved.segments], results: [...saved.results] });
    this.notify(false);
  }

  private clear(): void {
    this.runWalk = null;
    this.results = [];
    this.segments = [];
    this.currentIndex = 0;
    this.segmentStartElapsedSec = 0;
    this.segmentStartDistanceMeters = 0;
    this.lastTickElapsedSec = 0;
    this.lastTickDistanceMeters = 0;
  }

  // ─── Snapshots & Subscriptions ──────────────────────────────────────

  getSnapshot(): IntervalSnapshot {
    if (this.segments.length === 0) return EMPTY_SNAPSHOT;
    const isComplete = this.currentIndex >= this.segments.length;
    const currentSegment = isComplete ? null : this.segments[this.currentIndex];
    const nextSegment = (this.currentIndex + 1) < this.segments.length
      ? this.segments[this.currentIndex + 1]
      : null;

    let elapsedInCurrentSec = 0;
    let remainingInCurrentSec = 0;
    let elapsedInCurrentMeters = 0;
    let remainingInCurrentMeters = 0;

    if (currentSegment) {
      if (currentSegment.mode === 'time' && currentSegment.durationSeconds) {
        elapsedInCurrentSec = Math.max(0, this.lastTickElapsedSec - this.segmentStartElapsedSec);
        remainingInCurrentSec = Math.max(0, currentSegment.durationSeconds - elapsedInCurrentSec);
      } else if (currentSegment.mode === 'distance' && currentSegment.distanceMeters) {
        elapsedInCurrentMeters = Math.max(0, this.lastTickDistanceMeters - this.segmentStartDistanceMeters);
        remainingInCurrentMeters = Math.max(0, currentSegment.distanceMeters - elapsedInCurrentMeters);
      }
    }

    return {
      hasIntervals: true,
      source: this.runWalk ? 'runwalk' : 'plan',
      openEnded: !!this.runWalk && !this.runWalk.settings.rounds,
      totalSegments: this.segments.length,
      currentSegmentIndex: this.currentIndex,
      currentSegment,
      nextSegment,
      elapsedInCurrentSec,
      remainingInCurrentSec,
      elapsedInCurrentMeters,
      remainingInCurrentMeters,
      workoutProgress: this.segments.length > 0
        ? Math.min(1, this.currentIndex / this.segments.length)
        : 0,
      isComplete,
    };
  }

  /** Returns the full segment list — useful for the preview panel. */
  getSegments(): IntervalSegment[] {
    return [...this.segments];
  }

  subscribe(listener: IntervalListener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify(advanced: boolean) {
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap, advanced);
      } catch (e) {
        __DEV__ && console.log('[IntervalEngine] listener error:', e);
      }
    }
  }

  hasIntervals(): boolean {
    return this.segments.length > 0;
  }
}

// ─── Helpers ────────────────────────────────────────────────────────

function buildWorkLabel(
  group: NonNullable<DayPrescription['intervals']>['repeats'][number],
  rep: number,
  totalReps: number,
): string {
  if (group.work_distance_meters) {
    const m = group.work_distance_meters;
    const display = m >= 1000 ? `${(m / 1000).toFixed(m % 1000 === 0 ? 0 : 1)}km` : `${m}m`;
    return `${display} • ${rep}/${totalReps}`;
  }
  if (group.work_seconds) {
    return `${group.work_seconds}s work • ${rep}/${totalReps}`;
  }
  return `Work • ${rep}/${totalReps}`;
}

export const intervalEngine = new IntervalEngine();
