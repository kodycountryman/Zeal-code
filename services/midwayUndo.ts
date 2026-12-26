// The way back from a change made during a workout (Phase 46). Lives only as long as the workout.
import { create } from 'zustand';
import type { ExerciseLog } from '@/context/WorkoutTrackingContext';
import type { GeneratedWorkout } from '@/services/workoutEngine';

export interface SessionCopy {
  workout: GeneratedWorkout;
  logs: Record<string, ExerciseLog>;
}

interface MidwayUndoState {
  /** Just before the last change. */
  before: SessionCopy | null;
  /** As it was when it started, for when the workout is thrown away. */
  original: GeneratedWorkout | null;
  remember: (copy: SessionCopy) => void;
  used: () => void;
  clear: () => void;
}

export const useMidwayUndo = create<MidwayUndoState>((set) => ({
  before: null,
  original: null,
  remember: (copy) => set((s) => ({ before: copy, original: s.original ?? copy.workout })),
  used: () => set({ before: null }),
  clear: () => set({ before: null, original: null }),
}));
