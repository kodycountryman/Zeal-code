// Which of the phone's voices to speak with.
// Pure (no React Native imports) so scripts/audit/voice-tests.js can run it.

export interface DeviceVoice {
  identifier: string;
  name: string;
  language: string;
  quality?: string;
}

/** Apple's joke and robot voices: never offered. */
const NOVELTY = /speech\.synthesis\.voice|eloquence/i;

export type VoiceTier = 'Premium' | 'Enhanced' | 'Standard';

export function voiceTier(voice: DeviceVoice): VoiceTier {
  if (/\.premium\./i.test(voice.identifier)) return 'Premium';
  if (voice.quality === 'Enhanced' || /\.enhanced\./i.test(voice.identifier)) return 'Enhanced';
  return 'Standard';
}

const TIER_RANK: Record<VoiceTier, number> = { Premium: 2, Enhanced: 1, Standard: 0 };
const score = (v: DeviceVoice) => TIER_RANK[voiceTier(v)] * 10 + (v.language === 'en-US' ? 1 : 0);

/** English voices worth offering, best first, then by name. */
export function usableVoices(voices: DeviceVoice[]): DeviceVoice[] {
  return voices
    .filter(v => v.language?.startsWith('en') && !NOVELTY.test(v.identifier))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}

/**
 * The best voice to default to: a premium or enhanced English one, US first.
 * Null when only standard voices exist, so the system's own default speaks.
 */
export function bestVoice(voices: DeviceVoice[]): DeviceVoice | null {
  const top = usableVoices(voices)[0];
  return top && voiceTier(top) !== 'Standard' ? top : null;
}
