// Where the sun is right now, for the Run screen's light. Works out the sun's real height for a place and moment, so
// dawn and dusk fall at the right time through the year. Nothing is looked up online.
// Pure: tested by scripts/audit/daylight-tests.js.

export interface Place { latitude: number; longitude: number }

/** The looks the light moves between. Morning and evening have their own colors on either side of the horizon. */
export type LightKey = 'night' | 'firstLight' | 'sunrise' | 'day' | 'sunset' | 'lastLight';

export interface Daylight {
  /** The two looks being mixed, and how far along (0 is all `from`, 1 is all `to`). */
  from: LightKey;
  to: LightKey;
  mix: number;
  /** Where the light comes from across a north-up map: 0 is west (left), 1 is east (right). */
  side: number;
}

const RAD = Math.PI / 180;
const DAY_MS = 86400000;

/** The sun's height above the horizon and its compass direction, in degrees (NOAA's short formula, good to about half a degree). */
export function sunAt(when: Date, { latitude, longitude }: Place): { height: number; compass: number } {
  const year = when.getUTCFullYear();
  const days = (when.getTime() - Date.UTC(year, 0, 1)) / DAY_MS;
  const g = (2 * Math.PI * (days - 0.5)) / 365.25;
  const tilt = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const clockError = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const minutes = when.getUTCHours() * 60 + when.getUTCMinutes() + when.getUTCSeconds() / 60 + clockError + 4 * longitude;
  const hour = (minutes / 4 - 180) * RAD;
  const lat = latitude * RAD;
  const up = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(hour);
  const east = -Math.cos(tilt) * Math.sin(hour);
  const north = Math.sin(tilt) * Math.cos(lat) - Math.cos(tilt) * Math.sin(lat) * Math.cos(hour);
  return { height: Math.asin(Math.max(-1, Math.min(1, up))) / RAD, compass: (Math.atan2(east, north) / RAD + 360) % 360 };
}

/** No location yet: a mid-northern spot at this phone's own time zone, close enough until the real one is known. */
export const placeFromClock = (when: Date): Place => ({ latitude: 40, longitude: -when.getTimezoneOffset() / 4 });

/** Sun heights (degrees) where each look is at its fullest. */
const NIGHT_AT = -14, TWILIGHT_AT = -5, HORIZON_AT = 1, DAY_AT = 14;

export function daylightAt(when: Date, place: Place | null): Daylight {
  const { height, compass } = sunAt(when, place ?? placeFromClock(when));
  const morning = compass < 180;
  const stops: [number, LightKey][] = [
    [NIGHT_AT, 'night'],
    [TWILIGHT_AT, morning ? 'firstLight' : 'lastLight'],
    [HORIZON_AT, morning ? 'sunrise' : 'sunset'],
    [DAY_AT, 'day'],
  ];
  const side = 0.5 + 0.5 * Math.sin(compass * RAD);
  if (height <= NIGHT_AT) return { from: 'night', to: 'night', mix: 0, side };
  for (let i = 1; i < stops.length; i++) {
    const [a, from] = stops[i - 1], [b, to] = stops[i];
    if (height < b) return { from, to, mix: (height - a) / (b - a), side };
  }
  return { from: 'day', to: 'day', mix: 0, side };
}
