// Reads a finished session's heart rate readings and VO2 max from Apple Health when it is opened.
// Nothing is stored: the readings stay in Health.
import { useEffect, useState } from 'react';
import { healthService } from '@/services/healthService';
import { sessionHeart, maxHeartRateFor, type SessionHeart } from '@/services/heartSeries';
import { toSpan } from '@/services/healthDedupe';
import { useAppContext, getAgeFromDateOfBirth } from '@/context/AppContext';

export interface SessionHeartData extends SessionHeart {
  start: number;
  end: number;
  vo2Max: number | null;
}

export function useMaxHeartRate(): number {
  const { dateOfBirth } = useAppContext();
  return maxHeartRateFor(getAgeFromDateOfBirth(dateOfBirth));
}

export function useSessionHeart(startTime?: string, durationMin?: number, endTime?: string, refreshKey?: number | null): SessionHeartData | null {
  const [data, setData] = useState<SessionHeartData | null>(null);
  useEffect(() => {
    setData(null);
    if (!startTime) return;
    const { start, end } = toSpan(startTime, durationMin ?? 0, endTime);
    if (!(end > start)) return;
    let live = true;
    // Three minutes past the finish covers the recovery readings.
    Promise.all([
      healthService.getHeartRateSamples(new Date(start - 30_000), new Date(end + 180_000)),
      healthService.getVo2Max(new Date(end)),
    ])
      .then(([samples, vo2Max]) => {
        if (live) setData({ ...sessionHeart(samples, start, end), start, end, vo2Max });
      })
      .catch((e) => {
        __DEV__ && console.log('[SessionHeart] read failed:', e);
      });
    return () => { live = false; };
  }, [startTime, durationMin, endTime, refreshKey]);
  return data;
}
