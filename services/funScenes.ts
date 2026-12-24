// What Fun Mode's scenes draw, worked out from the real numbers: Home's ridges, the week's road, the run's road.
// Pure: tested by scripts/audit/fun-tests.js.
import type { RidgeDay, RoadMark } from '@/modules/zeal-fun/src';
import { METERS_PER_KM, METERS_PER_MILE, type RoutePoint, type RunUnits, type Split } from '@/types/run';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (date: string) => new Date(`${date}T12:00:00`);
export const addDays = (date: string, n: number) => { const d = at(date); d.setDate(d.getDate() + n); return key(d); };

/** Weeks behind this one that Home shows. */
export const RIDGE_WEEKS = 11;
/** A day this long (minutes) makes the tallest beat. */
const FULL_DAY = 75;

export interface DayMinutes { date: string; minutes: number }

/** Total training minutes for each day. */
export function minutesByDay(sessions: DayMinutes[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sessions) out[s.date] = (out[s.date] ?? 0) + Math.max(0, s.minutes);
  return out;
}

/** Any session shows; longer ones stand taller. */
const effort = (minutes: number) => Math.min(1, 0.3 + (0.7 * minutes) / FULL_DAY);

/** Home's weeks, today in the middle of the first. Every beat is a day that was trained, or one still planned. */
export function homeWeeks(today: string, trained: Record<string, number>, planned: ReadonlySet<string>): RidgeDay[][] {
  return Array.from({ length: RIDGE_WEEKS + 1 }, (_, k) => Array.from({ length: 7 }, (__, i) => {
    const date = addDays(today, i - 3 - 7 * k);
    if (date in trained) return { effort: effort(trained[date]), ahead: false };
    return date > today && planned.has(date) ? { effort: 0.5, ahead: true } : { effort: 0, ahead: false };
  }));
}

/** The seven days along Home's line. */
export function lineDays(today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 3), d = at(date);
    return { date, offset: i - 3, letter: 'SMTWTFS'[d.getDay()], num: d.getDate(), spoken: d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) };
  });
}

export const mondayOf = (today: string) => addDays(today, -((at(today).getDay() + 6) % 7));

const perUnit = (units: RunUnits) => (units === 'metric' ? METERS_PER_KM : METERS_PER_MILE);
const unitName = (units: RunUnits) => (units === 'metric' ? 'km' : 'mi');
const short = (n: number) => String(Number(n.toFixed(1)));

export interface ComingRun { date: string; miles: number }

/** The week as a road: lit as far as you have run, with the runs still to come as stops. */
export function weekRoad(weekMeters: number, goalMeters: number, coming: ComingRun[], today: string, units: RunUnits): { done: number; marks: RoadMark[] } {
  const sunday = addDays(mondayOf(today), 6);
  const left = coming.filter((r) => r.date >= today && r.date <= sunday && r.miles > 0).sort((a, b) => a.date.localeCompare(b.date));
  const total = Math.max(goalMeters, weekMeters + left.reduce((n, r) => n + r.miles * METERS_PER_MILE, 0), 1);
  let run = weekMeters;
  const marks = left.map((r): RoadMark => {
    run += r.miles * METERS_PER_MILE;
    return {
      at: run / total,
      title: r.date === today ? 'Today' : at(r.date).toLocaleDateString(undefined, { weekday: 'short' }),
      text: `${short((r.miles * METERS_PER_MILE) / perUnit(units))} ${unitName(units)}`,
      kind: 'stop',
    };
  });
  return { done: Math.min(1, weekMeters / total), marks };
}

// ── A run in progress ───────────────────────────────────

/** Points the road is drawn from: enough for every bend, few enough to redraw while running. */
const ROAD_POINTS = 700;
const M_PER_DEG = 111_320;

const flat = (p: { latitude: number; longitude: number }, o: { latitude: number; longitude: number }) => [
  (p.longitude - o.longitude) * M_PER_DEG * Math.cos((o.latitude * Math.PI) / 180),
  (p.latitude - o.latitude) * M_PER_DEG,
] as const;

const round = (n: number) => Math.round(n * 10) / 10;

export interface LiveRoad { route: number[]; heat: number[]; ahead: number[]; left: number; marks: RoadMark[] }

/** Slow to fast around the run's own average: a steady run stays in the middle of the colors. */
export function paceHeat(speed: number, average: number): number {
  if (!(speed > 0) || !(average > 0)) return 0.45;
  return Math.max(0, Math.min(1, 0.45 + (speed / average - 1) * 1.6));
}

/** On a treadmill there is no route, so the distance is laid along a road that winds. */
export function treadmillPoint(m: number): readonly [number, number] {
  return [Math.sin(m / 420) * 210 + Math.sin(m / 170) * 40, m * 0.93];
}

interface LiveInput {
  route: RoutePoint[];
  distanceMeters: number;
  treadmill: boolean;
  splits: Pick<Split, 'index' | 'durationSeconds'>[];
  units: RunUnits;
  goalMeters: number | null;
  /** "31:33", when it is known. */
  finish: string | null;
  /** A planned route's points still to come. */
  planned?: { latitude: number; longitude: number }[];
}

export const clock = (s: number) => {
  const t = Math.max(0, Math.round(s)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(t % 60)}` : `${m}:${pad(t % 60)}`;
};

export function liveRoad({ route, distanceMeters, treadmill, splits, units, goalMeters, finish, planned }: LiveInput): LiveRoad {
  const line: number[] = [], heat: number[] = [];
  let drawn = 0;
  const left = goalMeters && goalMeters > distanceMeters ? goalMeters - distanceMeters : -1;
  const ahead: number[] = [];
  if (treadmill) {
    const step = Math.max(8, distanceMeters / ROAD_POINTS);
    for (let m = 0; m < distanceMeters; m += step) { const [x, y] = treadmillPoint(m); line.push(round(x), round(y)); heat.push(0.2 + 0.7 * (m / Math.max(distanceMeters, 1))); }
    const [x, y] = treadmillPoint(distanceMeters);
    line.push(round(x), round(y)); heat.push(0.9);
    if (left > 0) for (let i = 0; i <= 40; i++) { const [ax, ay] = treadmillPoint(distanceMeters + (left * i) / 40); ahead.push(round(ax), round(ay)); }
  } else if (route.length) {
    const o = route[0], step = Math.max(6, distanceMeters / ROAD_POINTS);
    const seconds = (route[route.length - 1].timestamp - o.timestamp) / 1000;
    const average = seconds > 0 ? distanceMeters / seconds : 0;
    let [px, py] = [0, 0], speeds = 0, count = 0;
    route.forEach((p, i) => {
      const [x, y] = flat(p, o), d = Math.hypot(x - px, y - py);
      if (p.speed != null && p.speed > 0) { speeds += p.speed; count += 1; }
      if (i > 0 && d < step && i < route.length - 1) return;
      line.push(round(x), round(y));
      heat.push(paceHeat(count ? speeds / count : 0, average));
      drawn += d; px = x; py = y; speeds = 0; count = 0;
    });
    for (const p of planned ?? []) { const [x, y] = flat(p, o); ahead.push(round(x), round(y)); }
  }
  // The drawn line is a little shorter than the measured one, so marks are placed by share of it.
  const scale = treadmill || !distanceMeters || !drawn ? 1 : drawn / distanceMeters;
  const unit = perUnit(units), word = units === 'metric' ? 'Km' : 'Mile';
  const marks: RoadMark[] = splits.map((s) => ({ at: s.index * unit * scale, title: `${word} ${s.index}`, text: clock(s.durationSeconds), kind: 'mile' }));
  if (left > 0) marks.push({ at: 0, title: 'Finish', text: finish ? `about ${finish}` : '', kind: 'finish' });
  return { route: line, heat, ahead, left, marks };
}
