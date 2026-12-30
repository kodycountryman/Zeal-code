// What the Train screen (and Track Live) know about the workout in progress that nothing else does: the workout with
// its swaps and edits, ticked warm-ups, the open row, Focus mode's place. Kept here so it is saved with the workout
// (services/workoutRecovery) and is there when it comes back.
import { create } from 'zustand';
import { NO_PLACE, type SessionPlace } from '@/services/workoutRecovery';

export const useSessionScreen = create<SessionPlace>(() => NO_PLACE);

export const keepPlace = (change: Partial<SessionPlace>) => useSessionScreen.setState(change);
/** A new workout starts with nothing ticked and nothing open. */
export const setPlace = (place: SessionPlace) => useSessionScreen.setState({ ...NO_PLACE, open: undefined, ...place }, true);
