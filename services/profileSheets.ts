// Opens the profile drawer, and what hangs off it, from any tab. The drawers are mounted once in
// components/ProfileSheets.tsx, above the tabs, so they open over the tab you are on.
import { create } from 'zustand';

export type ProfileSheet = 'profile' | 'aboutMe' | 'insights' | 'settings' | 'colorTheme' | 'equipment' | 'help';

interface ProfileSheets {
  open: Partial<Record<ProfileSheet, boolean>>;
  /** Settings was opened from the Train tab's gear: only the workout settings show. */
  workoutsOnly: boolean;
  show: (sheet: ProfileSheet) => void;
  hide: (sheet: ProfileSheet) => void;
  hideAll: () => void;
}

export const useProfileSheets = create<ProfileSheets>((set) => ({
  open: {},
  workoutsOnly: false,
  show: (sheet) => set((s) => ({ open: { ...s.open, [sheet]: true }, workoutsOnly: sheet === 'settings' ? false : s.workoutsOnly })),
  hide: (sheet) => set((s) => ({ open: { ...s.open, [sheet]: false } })),
  hideAll: () => set({ open: {} }),
}));

export const openProfile = () => useProfileSheets.getState().show('profile');
export const openInsights = () => useProfileSheets.getState().show('insights');
export const openWorkoutSettings = () => useProfileSheets.setState((s) => ({ open: { ...s.open, settings: true }, workoutsOnly: true }));
