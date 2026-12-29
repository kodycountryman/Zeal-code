import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetLog, mergeFirsts, rememberFirsts, type FirstSessions } from '@/services/firstSessions';

const KEY = '@zeal_first_sessions_v1';

/** Keeps the first day of each exercise, so the history graph can always show where you started. */
export function useFirstSessions(history: Parameters<typeof rememberFirsts>[1]) {
  const [firstSessions, setFirstSessions] = useState<FirstSessions>({});
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) setFirstSessions((now) => mergeFirsts(now, JSON.parse(raw))); })
      .catch(() => {})
      .finally(() => { loaded.current = true; });
  }, []);
  useEffect(() => { setFirstSessions((now) => rememberFirsts(now, history)); }, [history]);
  // Never written before the saved copy is read, or a short history would replace it.
  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(firstSessions)).catch(() => {});
  }, [firstSessions]);

  const forgetFirstsFrom = useCallback((logId: string) => setFirstSessions((now) => forgetLog(now, logId)), []);
  const clearFirsts = useCallback(() => {
    setFirstSessions({});
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);
  return { firstSessions, forgetFirstsFrom, clearFirsts };
}
