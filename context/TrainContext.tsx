import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';

// ─── Storage keys ──────────────────────────────────────────────────────────

const COACHMARK_SEEN_KEY = '@zeal_train_tab_coachmark_seen_v1';

// ─── Types ────────────────────────────────────────────────────────────────

export type TrainMode = 'workout' | 'run';

interface TrainContextValue {
  /** Current mode shown by the Train tab. Flips on toggle tap / swipe. */
  mode: TrainMode;
  /** False on first mount until the stored coachmark flag has been read. */
  loaded: boolean;
  /** Has the one-time swipe-coachmark been dismissed already? */
  coachmarkSeen: boolean;
  /** Manually set the mode. Lasts until the app is closed. */
  setMode: (next: TrainMode) => void;
  /** Apply a legacy `?mode=run` query param exactly once (on route entry). */
  syncFromQueryParam: (param?: string | string[]) => void;
  /** Mark the swipe-coachmark as seen so it never re-appears. */
  dismissCoachmark: () => void;
}

// ─── Context ───────────────────────────────────────────────────────────────

export const [TrainProvider, useTrain] = createContextHook<TrainContextValue>(() => {
  // Every app launch opens on Workout; the last-used mode is deliberately not restored.
  const [mode, setMode] = useState<TrainMode>('workout');
  const [loaded, setLoaded] = useState(false);
  const [coachmarkSeen, setCoachmarkSeen] = useState(true); // default true = don't show

  // ── Initial load: pull the coachmark flag from storage ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rawCoachmark = await AsyncStorage.getItem(COACHMARK_SEEN_KEY);
        if (cancelled) return;
        // Coachmark: show ONLY if we've never seen the flag before (first launch)
        setCoachmarkSeen(rawCoachmark === 'true');
      } catch (e) {
        __DEV__ && console.log('[TrainContext] Load error:', e);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Actions ──

  /**
   * Exactly-once URL-param application. Legacy redirects from /workout and
   * /run append `?mode=workout` or `?mode=run`. We call this on Train-screen
   * mount with the raw param value; it only takes effect if we haven't
   * already locked in the mode from that param.
   */
  const [queryParamApplied, setQueryParamApplied] = useState<string | null>(null);

  const syncFromQueryParam = useCallback((param?: string | string[]) => {
    if (param === undefined) return;
    const value = Array.isArray(param) ? param[0] : param;
    if (value !== 'run' && value !== 'workout') return;
    if (queryParamApplied === value) return; // already applied
    setQueryParamApplied(value);
    setMode(value);
  }, [queryParamApplied]);

  const dismissCoachmark = useCallback(() => {
    setCoachmarkSeen(true);
    AsyncStorage.setItem(COACHMARK_SEEN_KEY, 'true').catch((e) => {
      __DEV__ && console.log('[TrainContext] Persist coachmark error:', e);
    });
  }, []);

  return useMemo(
    () => ({
      mode,
      loaded,
      coachmarkSeen,
      setMode,
      syncFromQueryParam,
      dismissCoachmark,
    }),
    [mode, loaded, coachmarkSeen, syncFromQueryParam, dismissCoachmark],
  );
});
