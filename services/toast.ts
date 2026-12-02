// SHARED: the one way to show a toast. `toast.show({ kind: 'success', title: 'Saved' })`.
// Look and timing: theme/toast.ts. Rendering: components/ui/ToastHost (mounted once in app/(tabs)/_layout.tsx).
import { create } from 'zustand';

export type ToastKind = 'success' | 'info' | 'warning' | 'error';

export interface ToastOptions {
  kind?: ToastKind;
  title: string;
  message?: string;
  /** Text button on the right (e.g. "Undo"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Override how long it stays (ms). Default from theme/toast.ts. */
  durationMs?: number;
}

export interface ToastItem extends ToastOptions {
  id: number;
}

interface ToastState {
  current: ToastItem | null;
  queue: ToastItem[];
  show: (opts: ToastOptions) => number;
  dismiss: (id?: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  current: null,
  queue: [],
  show: (opts) => {
    const item: ToastItem = { ...opts, id: nextId++ };
    if (!get().current) set({ current: item });
    else set((s) => ({ queue: [...s.queue, item] }));
    return item.id;
  },
  dismiss: (id) => {
    const { current, queue } = get();
    if (!current || (id !== undefined && current.id !== id)) return;
    set({ current: queue[0] ?? null, queue: queue.slice(1) });
  },
}));

/** Imperative API for use anywhere (components, services, handlers). */
export const toast = {
  show: (opts: ToastOptions) => useToastStore.getState().show(opts),
  success: (title: string, message?: string) => useToastStore.getState().show({ kind: 'success', title, message }),
  info: (title: string, message?: string) => useToastStore.getState().show({ kind: 'info', title, message }),
  warning: (title: string, message?: string) => useToastStore.getState().show({ kind: 'warning', title, message }),
  error: (title: string, message?: string) => useToastStore.getState().show({ kind: 'error', title, message }),
  dismiss: (id?: number) => useToastStore.getState().dismiss(id),
};
