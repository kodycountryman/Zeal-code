// Workout voice: its own on/off and callout switches (separate from the run's), saved on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { voiceCore } from '@/services/voiceCore';

const KEY = '@zeal_workout_voice_v1';

export interface WorkoutVoicePrefs {
  enabled: boolean;
  setDone: boolean;
  nextExercise: boolean;
  restOver: boolean;
  timerDone: boolean;
  summary: boolean;
}

export type WorkoutCue = Exclude<keyof WorkoutVoicePrefs, 'enabled'>;

/** Off until switched on; once on, every callout is on. */
const DEFAULTS: WorkoutVoicePrefs = {
  enabled: false,
  setDone: true,
  nextExercise: true,
  restOver: true,
  timerDone: true,
  summary: true,
};

export const useWorkoutVoice = create<WorkoutVoicePrefs & { update: (patch: Partial<WorkoutVoicePrefs>) => void }>(
  (set, get) => ({
    ...DEFAULTS,
    update: (patch) => {
      set(patch);
      const { update: _update, ...prefs } = get();
      AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
      if (patch.enabled === false) void voiceCore.stop('workout');
    },
  }),
);

AsyncStorage.getItem(KEY)
  .then((raw) => { if (raw) useWorkoutVoice.setState(JSON.parse(raw)); })
  .catch(() => {});

export function sayWorkout(cue: WorkoutCue, text: string) {
  const prefs = useWorkoutVoice.getState();
  if (prefs.enabled && prefs[cue]) voiceCore.say(text, 'workout');
}

export const stopWorkoutVoice = () => void voiceCore.stop('workout');
