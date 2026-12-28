import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Today's date on this phone, YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Today's date, kept right when the app is left open overnight. */
export function useToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setToday(localToday()); });
    return () => sub.remove();
  }, []);
  return today;
}
