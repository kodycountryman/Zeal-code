/**
 * The one place anything is spoken, for runs and workouts alike.
 *
 * It owns the iOS audio session: it takes the session (ducking Spotify, Apple
 * Music, podcasts) just before a cue and gives it back as soon as nothing is
 * left to say. iOS keeps other audio ducked for as long as the session is
 * active, so it must never stay active between cues. Cues are queued so they
 * never overlap. Also holds the chosen voice, saved on the phone.
 */

import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { setAudioModeAsync, setIsAudioActiveAsync } from 'expo-audio';
import { bestVoice, usableVoices, type DeviceVoice } from '@/services/voicePick';

const VOICE_KEY = '@zeal_voice_v1';
// A deactivation right after speech can be refused while iOS is still winding
// the voice down, so it is tried again a few times.
const RELEASE_ATTEMPTS = 10;
const RELEASE_RETRY_MS = 200;
// If iOS never reports that a cue ended, stop waiting after this long (plus a
// per-character allowance) so the music can't be left ducked.
const CUE_TIMEOUT_BASE_MS = 5_000;
const CUE_TIMEOUT_PER_CHAR_MS = 150;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type VoiceSource = 'run' | 'workout' | 'test';

class VoiceCore {
  private isSpeaking = false;
  private queue: { text: string; source: VoiceSource }[] = [];
  private speaking: VoiceSource | null = null;
  /** The user's pick. Null means "the best one on this phone". */
  private chosen: string | null = null;
  private best: string | null = null;
  private loading: Promise<void> | null = null;

  // ─── Voices ───────────────────────────────────────────────────────────

  private load(): Promise<void> {
    this.loading ??= (async () => {
      try {
        const [saved, all] = await Promise.all([
          AsyncStorage.getItem(VOICE_KEY),
          Speech.getAvailableVoicesAsync() as Promise<DeviceVoice[]>,
        ]);
        // A saved voice can be deleted from the phone later.
        this.chosen = saved && all.some((v) => v.identifier === saved) ? saved : null;
        this.best = bestVoice(all)?.identifier ?? null;
        // An empty list means iOS wasn't ready: ask again next time.
        if (all.length === 0) this.loading = null;
      } catch (e) {
        this.loading = null;
        __DEV__ && console.log('[Voice] Failed to load voices:', e);
      }
    })();
    return this.loading;
  }

  /** English voices to offer, the saved pick and the automatic one. */
  async voices(): Promise<{ list: DeviceVoice[]; chosen: string | null; best: string | null }> {
    if (Platform.OS === 'web') return { list: [], chosen: null, best: null };
    await this.load();
    const all = await (Speech.getAvailableVoicesAsync() as Promise<DeviceVoice[]>).catch(() => []);
    return { list: usableVoices(all), chosen: this.chosen, best: this.best };
  }

  async chooseVoice(identifier: string | null) {
    await this.load();
    this.chosen = identifier;
    await (identifier
      ? AsyncStorage.setItem(VOICE_KEY, identifier)
      : AsyncStorage.removeItem(VOICE_KEY)
    ).catch(() => {});
  }

  // ─── Audio session ────────────────────────────────────────────────────

  /** The mode is set every time in case something else has changed it. */
  private async takeAudio() {
    if (Platform.OS !== 'ios') return;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'duckOthers',
      });
      await setIsAudioActiveAsync(true);
    } catch (e) {
      __DEV__ && console.log('[Voice] Failed to take audio:', e);
    }
  }

  /** Stops trying if another cue has been queued: that one releases when done. */
  private async releaseAudio() {
    if (Platform.OS !== 'ios') return;
    for (let attempt = 1; attempt <= RELEASE_ATTEMPTS; attempt++) {
      if (this.queue.length > 0) return;
      try {
        await setIsAudioActiveAsync(false);
        return;
      } catch (e) {
        if (attempt === RELEASE_ATTEMPTS) {
          __DEV__ && console.log('[Voice] Failed to release audio:', e);
          return;
        }
        await wait(RELEASE_RETRY_MS);
      }
    }
  }

  // ─── Speech ───────────────────────────────────────────────────────────

  say(text: string, source: VoiceSource) {
    if (Platform.OS === 'web' || !text.trim()) return;
    this.queue.push({ text, source });
    if (!this.isSpeaking) void this.processQueue();
  }

  private async processQueue() {
    if (this.isSpeaking) return;
    this.isSpeaking = true;
    try {
      await this.load();
      // Back-to-back cues share one ducked stretch. The outer loop picks up a
      // cue that arrives while the audio is being released.
      while (this.queue.length > 0) {
        await this.takeAudio();
        while (this.queue.length > 0) {
          const item = this.queue.shift()!;
          this.speaking = item.source;
          await this.utter(item.text);
          this.speaking = null;
        }
        await this.releaseAudio();
      }
    } finally {
      this.isSpeaking = false;
    }
  }

  /** Say one cue; resolves when it has finished, failed or been stopped. */
  private async utter(text: string) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await new Promise<void>((resolve) => {
        timeout = setTimeout(() => {
          void Speech.stop().catch(() => {});
          resolve();
        }, CUE_TIMEOUT_BASE_MS + text.length * CUE_TIMEOUT_PER_CHAR_MS);
        Speech.speak(text, {
          language: 'en-US',
          voice: this.chosen ?? this.best ?? undefined,
          onDone: () => resolve(),
          onError: (e) => {
            __DEV__ && console.log('[Voice] Speech error:', e);
            resolve();
          },
          onStopped: () => resolve(),
        });
      });
    } catch (e) {
      __DEV__ && console.log('[Voice] speak threw:', e);
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Drop what one side has queued, and cut it off if it is talking. */
  async stop(source: VoiceSource) {
    this.queue = this.queue.filter((i) => i.source !== source);
    if (Platform.OS === 'web' || this.speaking !== source) return;
    try {
      await Speech.stop();
    } catch {
      // ignore
    }
  }
}

export const voiceCore = new VoiceCore();
