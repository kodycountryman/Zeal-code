// Opens Log Activity on the Run type from anywhere (Run tab list, the "+" menu). The drawer itself is mounted once
// in app/(tabs)/_layout.tsx and reads this store.
import { create } from 'zustand';

interface LogRunState {
  visible: boolean;
  open: () => void;
  close: () => void;
}

export const useLogRun = create<LogRunState>((set) => ({
  visible: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
}));
