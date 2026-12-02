// Audio coaching: a page inside the Run Settings sheet.
import React, { useEffect, useState } from 'react';
import * as Speech from 'expo-speech';
import ZealSwitch from '@/components/ZealSwitch';
import { GroupedSection, ListRow, MenuRow } from '@/components/drawers/GroupedList';
import { useZealTheme } from '@/context/AppContext';
import { useRun } from '@/context/RunContext';
import { runAudioService } from '@/services/runAudioService';

type CueKey = 'audioCuesEnabled' | 'audioCueSplits' | 'audioCuePace' | 'audioCueHeartRate';

const CUES: { key: CueKey; label: string }[] = [
  { key: 'audioCueSplits', label: 'Splits and pace' },
  { key: 'audioCuePace', label: 'Off target pace' },
  { key: 'audioCueHeartRate', label: 'High heart rate' },
];

export default function RunAudioSettingsPage() {
  const { accent } = useZealTheme();
  const run = useRun();
  const prefs = run.preferences;
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void runAudioService.getAvailableVoices().then((list) => {
      if (!cancelled) setVoices(list);
    });
    return () => { cancelled = true; };
  }, []);

  const pickVoice = (index: number) => {
    const id = index === 0 ? null : voices[index - 1].identifier;
    setSelectedVoice(id);
    runAudioService.setVoice(id);
    // Sample the voice so the user hears it immediately.
    runAudioService.speak('This is your run coach.', 'voice_preview', 0);
  };

  const cueSwitch = (key: CueKey, label: string, disabled = false) => (
    <ZealSwitch
      value={prefs[key]}
      disabled={disabled}
      onValueChange={(v) => run.updatePreferences({ [key]: v })}
      trackColor={{ true: accent }}
      accessibilityLabel={label}
    />
  );

  return (
    <>
      <GroupedSection footer="Music and podcasts get quieter during a cue, then come back.">
        <ListRow label="Audio cues" trailing={cueSwitch('audioCuesEnabled', 'Audio cues')} />
      </GroupedSection>

      {prefs.audioCuesEnabled ? (
        <>
          <GroupedSection title="What to announce">
            {CUES.map((c) => (
              <ListRow key={c.key} label={c.label} trailing={cueSwitch(c.key, c.label)} />
            ))}
          </GroupedSection>

          <GroupedSection title="Voice">
            {voices.length > 0 ? (
              <MenuRow
                label="Voice"
                options={[{ title: 'System default' }, ...voices.map((v) => ({ title: v.name ?? v.identifier, subtitle: v.language }))]}
                selectedIndex={voices.findIndex((v) => v.identifier === selectedVoice) + 1}
                onSelect={pickVoice}
              />
            ) : null}
            <ListRow
              label="Play a test cue"
              onPress={() => runAudioService.speak('Mile 1 complete. Pace 8 minutes 15 seconds. Keep it steady.', 'test_cue', 0)}
            />
          </GroupedSection>
        </>
      ) : null}
    </>
  );
}
