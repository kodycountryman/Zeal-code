// The watch session that belongs to the workout open on the iPhone, if there is one. Set by components/WatchSync,
// read when the workout is saved: the watch measured the heart rate, and it is the one that saves to Apple Health.

export interface WatchRecording {
  id: string;
  inHealth: boolean;
  heartAverage: number | null;
  heartMax: number | null;
  calories: number | null;
  /** Set once it was ended on the watch, which may be a while before the iPhone hears of it. Seconds since 1970. */
  ended: { startedAt: number; endedAt: number; seconds: number } | null;
}

export const watchRecording: { current: WatchRecording | null } = { current: null };

/** What the watch measured, as a saved workout stores it. Nothing without a watch. */
export function watchHeart(): { averageHeartRate?: number; maxHeartRate?: number; calories?: number; healthSource?: string; startTime?: string; endTime?: string; duration?: number } {
  const r = watchRecording.current;
  if (!r) return {};
  return {
    ...(r.heartAverage !== null ? { averageHeartRate: Math.round(r.heartAverage), healthSource: 'Apple Watch' } : {}),
    ...(r.heartMax !== null ? { maxHeartRate: Math.round(r.heartMax) } : {}),
    ...(r.ended ? { startTime: new Date(r.ended.startedAt * 1000).toISOString(), endTime: new Date(r.ended.endedAt * 1000).toISOString(), duration: Math.round(r.ended.seconds / 60) } : {}),
    ...(r.calories !== null ? { calories: Math.round(r.calories) } : {}),
  };
}
