/**
 * Run Audio Service
 *
 * The run's coaching cues: what is said and whether the runner wants it. The
 * speaking itself (queue, music ducking, chosen voice) is services/voiceCore.
 * Every cue is silent while audioCuesEnabled (the run's mute) is off.
 */

import { voiceCore } from '@/services/voiceCore';
import { runSummaryLine } from '@/services/voiceWording';
import { RunPreferences } from '@/types/run';

class RunAudioService {
  /** Timestamps of the last cue per kind for throttling. */
  private lastSpokenAt = new Map<string, number>();
  private prefs: RunPreferences | null = null;

  setPreferences(prefs: RunPreferences) {
    this.prefs = prefs;
  }

  /**
   * Say a cue. Throttles by `kind` to prevent the same cue type firing more
   * than once per `throttleMs` window.
   */
  async speak(text: string, kind = 'generic', throttleMs = 0): Promise<void> {
    if (!this.prefs?.audioCuesEnabled) return;
    if (throttleMs > 0) {
      const last = this.lastSpokenAt.get(kind) ?? 0;
      if (Date.now() - last < throttleMs) return;
    }
    this.lastSpokenAt.set(kind, Date.now());
    voiceCore.say(text, 'run');
  }

  /**
   * Stop any in-flight or queued run speech. Used when a run is paused/stopped
   * so leftover cues don't fire after the runner has ended the session.
   */
  async stopAll() {
    await voiceCore.stop('run');
  }

  // ─── Cue Helpers (called by RunContext on tracking events) ────────────

  /**
   * Speak a halfway cue: "Halfway there! 2.5 miles done."
   */
  async speakHalfway(distanceMeters: number, units: 'imperial' | 'metric') {
    if (!this.prefs?.audioCuesEnabled) return;
    const distance = units === 'metric'
      ? `${(distanceMeters / 1000).toFixed(1)} kilometers`
      : `${(distanceMeters / 1609.344).toFixed(1)} miles`;
    await this.speak(`Halfway there. ${distance} done.`, 'halfway');
  }

  /** Goal distance crossed. Kept short: the run just keeps tracking. */
  async speakGoalReached(distanceMeters: number, units: 'imperial' | 'metric') {
    if (!this.prefs?.audioCuesEnabled) return;
    const distance = units === 'metric'
      ? `${(distanceMeters / 1000).toFixed(1)} kilometers`
      : `${(distanceMeters / 1609.344).toFixed(1)} miles`;
    await this.speak(`Goal reached. ${distance}. Great work.`, 'goal_reached');
  }

  /**
   * Speak a pace alert when current pace deviates from the target by more
   * than `toleranceSecPerUnit`. Throttled to once every 60s by default.
   */
  async speakPaceAlert(
    currentSecPerMeter: number,
    targetSecPerMeter: number,
    units: 'imperial' | 'metric',
    toleranceSecPerUnit = 15,
    throttleMs = 60_000,
  ) {
    if (!this.prefs?.audioCuePace) return;
    if (!isFinite(currentSecPerMeter) || currentSecPerMeter <= 0) return;
    if (!isFinite(targetSecPerMeter) || targetSecPerMeter <= 0) return;

    const unitMultiplier = units === 'metric' ? 1000 : 1609.344;
    const currentSecPerUnit = currentSecPerMeter * unitMultiplier;
    const targetSecPerUnit = targetSecPerMeter * unitMultiplier;
    const diff = currentSecPerUnit - targetSecPerUnit;

    if (Math.abs(diff) < toleranceSecPerUnit) return;

    const absSec = Math.abs(Math.round(diff));
    const direction = diff > 0 ? 'behind' : 'ahead of';
    await this.speak(
      `You are ${absSec} seconds ${direction} target pace.`,
      'pace_alert',
      throttleMs,
    );
  }

  /**
   * Speak a heart rate alert when HR exceeds a threshold (typically the
   * top of the user's training zone). Throttled to once every 90s.
   */
  async speakHeartRateAlert(currentBpm: number, maxThresholdBpm: number, throttleMs = 90_000) {
    if (!this.prefs?.audioCueHeartRate) return;
    if (currentBpm <= 0 || currentBpm < maxThresholdBpm) return;
    await this.speak(
      `Heart rate is ${currentBpm}. Consider slowing down.`,
      'hr_alert',
      throttleMs,
    );
  }

  /** An interval switch, or the end of the intervals. */
  async speakInterval(text: string, kind = 'interval_switch') {
    if (!this.prefs?.audioCueIntervals) return;
    await this.speak(text, kind);
  }

  /**
   * Lifecycle cues — called by RunContext on start/pause/resume/stop.
   */
  async speakRunStart() {
    if (!this.prefs?.audioCuesEnabled) return;
    await this.speak('Run started. Have a great workout.', 'lifecycle_start');
  }

  async speakRunPaused() {
    if (!this.prefs?.audioCuesEnabled) return;
    await this.speak('Run paused.', 'lifecycle_pause');
  }

  async speakRunResumed() {
    if (!this.prefs?.audioCuesEnabled) return;
    await this.speak('Run resumed.', 'lifecycle_resume');
  }

  async speakRunComplete(distanceMeters: number, units: 'imperial' | 'metric', durationSeconds: number) {
    if (!this.prefs?.audioCueSummary) return;
    await this.speak(runSummaryLine(distanceMeters, durationSeconds, units), 'lifecycle_complete');
  }
}

export const runAudioService = new RunAudioService();
