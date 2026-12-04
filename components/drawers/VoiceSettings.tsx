// SHARED: the voice settings for a run or a workout. Each mode has its own on/off and callouts;
// the voice itself is one choice for both.
import React, { useEffect, useState } from 'react';
import { GroupedSection, ListRow, MenuRow, SwitchRow } from '@/components/drawers/GroupedList';
import { useRun } from '@/context/RunContext';
import { runAudioService } from '@/services/runAudioService';
import { voiceCore } from '@/services/voiceCore';
import { voiceTier, type DeviceVoice } from '@/services/voicePick';
import { useWorkoutVoice, type WorkoutCue } from '@/services/workoutVoice';
import type { RunPreferences } from '@/types/run';

export type VoiceMode = 'run' | 'workout';

type RunKey = {
  [K in keyof RunPreferences]-?: RunPreferences[K] extends boolean ? K : never;
}[keyof RunPreferences];

const RUN_SECTIONS: { title: string; footer?: string; cues: { key: RunKey; label: string }[] }[] = [
  {
    title: 'Announce',
    cues: [
      { key: 'audioCueSplits', label: 'Every mile, with pace' },
      { key: 'audioCueHalf', label: 'Every half mile' },
      { key: 'audioCueQuarter', label: 'Every quarter mile' },
      { key: 'audioCueEveryMinute', label: 'Every minute' },
      { key: 'audioCueIntervals', label: 'Interval switches' },
      { key: 'audioCueSummary', label: 'Finish summary' },
    ],
  },
  {
    title: 'Add to each callout',
    cues: [
      { key: 'audioCueCurrentPace', label: 'Current pace' },
      { key: 'audioCueRemaining', label: 'Distance remaining' },
    ],
  },
  {
    title: 'Warnings',
    cues: [
      { key: 'audioCuePace', label: 'Off target pace' },
      { key: 'audioCueHeartRate', label: 'High heart rate' },
    ],
  },
];

const WORKOUT_CUES: { key: WorkoutCue; label: string }[] = [
  { key: 'setDone', label: 'Set complete' },
  { key: 'nextExercise', label: 'Next exercise' },
  { key: 'restOver', label: 'Rest over' },
  { key: 'timerDone', label: 'Timer done' },
  { key: 'summary', label: 'Finish summary' },
];

const SAMPLES: Record<VoiceMode, string> = {
  run: 'Mile 1. Pace, 8 minutes 15 seconds.',
  workout: 'Set 2 of 4 done. Rest over.',
};

const metricLabel = (label: string, metric: boolean) =>
  metric ? label.replace('half mile', 'half kilometer').replace('quarter mile', 'quarter kilometer').replace('mile', 'kilometer') : label;

export default function VoiceSettings({ mode }: { mode: VoiceMode }) {
  const run = useRun();
  const workout = useWorkoutVoice();
  const on = mode === 'run' ? run.preferences.audioCuesEnabled : workout.enabled;
  const metric = run.preferences.units === 'metric';

  const [voices, setVoices] = useState<{ list: DeviceVoice[]; chosen: string | null; best: string | null }>({
    list: [], chosen: null, best: null,
  });
  useEffect(() => {
    let cancelled = false;
    void voiceCore.voices().then((v) => { if (!cancelled) setVoices(v); });
    return () => { cancelled = true; };
  }, []);

  const setOn = (value: boolean) => {
    if (mode === 'workout') {
      workout.update({ enabled: value });
      return;
    }
    run.updatePreferences({ audioCuesEnabled: value });
    if (!value) void runAudioService.stopAll();
  };

  const test = () => voiceCore.say(SAMPLES[mode], 'test');

  const pickVoice = async (index: number) => {
    const id = index === 0 ? null : voices.list[index - 1].identifier;
    setVoices((v) => ({ ...v, chosen: id }));
    await voiceCore.chooseVoice(id);
    test();
  };

  const best = voices.list.find((v) => v.identifier === voices.best);

  return (
    <>
      <GroupedSection
        footer={mode === 'run'
          ? 'Music and podcasts get quieter while the voice talks. Outdoor runs keep talking with the screen locked.'
          : 'Music and podcasts get quieter while the voice talks. Workout callouts need the app on screen.'}
      >
        <SwitchRow label="Voice" value={on} onValueChange={setOn} testID={`voice-${mode}-switch`} />
      </GroupedSection>

      {on ? (
        <>
          {mode === 'run' ? RUN_SECTIONS.map((section) => (
            <GroupedSection key={section.title} title={section.title}>
              {section.cues.map((cue) => (
                <SwitchRow
                  key={cue.key}
                  label={metricLabel(cue.label, metric)}
                  value={run.preferences[cue.key]}
                  onValueChange={(v) => run.updatePreferences({ [cue.key]: v })}
                  testID={`voice-run-${cue.key}`}
                />
              ))}
            </GroupedSection>
          )) : (
            <GroupedSection title="Announce">
              {WORKOUT_CUES.map((cue) => (
                <SwitchRow
                  key={cue.key}
                  label={cue.label}
                  value={workout[cue.key]}
                  onValueChange={(v) => workout.update({ [cue.key]: v })}
                  testID={`voice-workout-${cue.key}`}
                />
              ))}
            </GroupedSection>
          )}

          <GroupedSection
            title="Voice"
            footer="For a more natural voice, download an Enhanced or Premium English voice in iPhone Settings, under Accessibility."
          >
            {voices.list.length > 0 ? (
              <MenuRow
                label="Voice"
                options={[
                  { title: 'Best available', subtitle: best ? best.name : 'System voice' },
                  ...voices.list.map((v) => ({ title: v.name, subtitle: `${voiceTier(v)} · ${v.language}` })),
                ]}
                selectedIndex={voices.list.findIndex((v) => v.identifier === voices.chosen) + 1}
                onSelect={(i) => void pickVoice(i)}
                testID={`voice-${mode}-picker`}
              />
            ) : null}
            <ListRow label="Test voice" onPress={test} testID={`voice-${mode}-test`} />
          </GroupedSection>
        </>
      ) : null}
    </>
  );
}
