// Triathlon, swim, cycling and walking plans.
//
// Most of these are written as a peak week plus a load table: each week's
// numbers are the peak times that week's load (rounded), so the build-up,
// the easy weeks and the taper are all visible in one row of numbers.
import { bike, brick, mobility, phaseFor, roundTo, swim, timeRun, walk, week } from './build';
import type { CuratedPlan, PlanSession, PlanWeek, WeekPhase } from './types';

const NOTE: Record<WeekPhase, string> = {
  Base: 'Easy, steady work. Build the habit and your technique',
  Build: 'Volume and some intensity climb. Most sessions should still feel controlled',
  Peak: 'Biggest weeks. Fuel your long sessions like race day',
  Deload: 'Easier week so the training sinks in',
  Taper: 'Less volume, a little speed. Rest up',
  Race: 'Race week. Short, sharp, then race',
  Test: 'Test week',
};

// ── Session text builders ────────────────────────────────────────────────────

function swimSession(yards: number, i: number, title = 'Swim'): PlanSession {
  const main = Math.max(200, yards - 500);
  const style = i % 3;
  const set = style === 0 ? `${Math.round(main / 100)} × 100 steady, 15 sec rest`
    : style === 1 ? `${Math.max(1, Math.round(main / 200))} × 200 at a strong pace, 20 sec rest`
      : `${Math.max(1, Math.round(main / 400))} × 400 smooth and even, 30 sec rest`;
  return swim(title, yards, Math.round(yards / 50) + 5, `${yards} yd: 200 warm-up, 4 × 50 drill, ${set}, 100 easy`);
}

function bikeQuality(minutes: number, i: number): PlanSession {
  const style = i % 3;
  const work = minutes - 25; // 15 min easy to start, 10 to finish
  const detail = style === 0 ? `${minutes} min: 15 min easy, ${Math.max(2, Math.min(4, Math.floor(work / 12)))} × 8 min hard but steady (Zone 4) with 4 min easy between, easy to finish`
    : style === 1 ? `${minutes} min: 15 min easy, ${Math.max(3, Math.min(6, Math.floor(work / 7)))} × 4 min very hard (Zone 5) with 3 min easy between, easy to finish`
      : work >= 35 ? `${minutes} min: 15 min easy, 2 × ${Math.floor((work - 5) / 2)} min tempo (Zone 3) with 5 min easy between, easy to finish`
        : `${minutes} min: 15 min easy, ${Math.max(10, work)} min tempo (Zone 3), easy to finish`;
  return bike('Bike intervals', minutes, detail, style === 2 ? 'Zone 3' : style === 0 ? 'Zone 4' : 'Zone 5');
}

function runQuality(minutes: number, i: number): PlanSession {
  const style = i % 3;
  const work = minutes - 15; // 10 min easy to start, 5 to finish
  const detail = style === 0 ? `${minutes} min: 10 min easy, ${Math.max(3, Math.min(8, Math.floor(work / 5)))} × 3 min at 10K effort with 2 min jog, easy to finish`
    : style === 1 ? `${minutes} min: 10 min easy, ${Math.max(10, work - 5)} min comfortably hard tempo, easy to finish`
      : `${minutes} min: 10 min easy, ${Math.max(4, Math.min(10, Math.floor(work / 2)))} × 45 sec hard uphill, jog down, easy to finish`;
  return timeRun(style === 0 ? 'Run intervals' : style === 1 ? 'Tempo run' : 'Hill repeats', minutes, detail, style === 1 ? 'Tempo' : 'Hard');
}

const easyRunMin = (minutes: number, title = 'Easy run') => timeRun(title, minutes, `${minutes} min easy, conversational (Zone 2)`, 'Zone 2');
const easyBike = (minutes: number, title = 'Endurance ride') => bike(title, minutes, `${minutes} min steady in Zone 2, smooth pedaling around 85 to 95 rpm`);

// ── Triathlon ────────────────────────────────────────────────────────────────

interface TriPeak { swim: number; swim2: number; bike: number; run: number; brickBike: number; brickRun: number; longRun?: number }

/**
 * 5 days: D1 swim, D2 bike, D3 run, D5 swim, D6 brick.
 * 4 days: D1 swim, D3 run, D5 bike, D7 brick.
 * 6 days: D1 swim, D2 bike, D3 run, D4 swim, D6 long bike + run, D7 long run.
 */
function triPlan(days: 4 | 5 | 6, peak: TriPeak, loads: number[], taper: number, raceWeek: (PlanSession | null)[]): PlanWeek[] {
  return loads.map((ld, i) => {
    const phase = phaseFor(i, loads, taper, true);
    if (i === loads.length - 1 && raceWeek.length === 7) return week('Race', raceWeek, NOTE.Race);
    const sw = swimSession(roundTo(peak.swim * ld, 100), i);
    const sw2 = swimSession(roundTo(peak.swim2 * ld, 100), i + 1, 'Swim technique');
    const bk = bikeQuality(roundTo(peak.bike * ld, 5), i);
    const rn = runQuality(roundTo(peak.run * ld, 5), i);
    const br = brick(roundTo(peak.brickBike * ld, 5), roundTo(peak.brickRun * ld, 5));
    if (days === 4) return week(phase, [sw, null, rn, null, bk, null, br], NOTE[phase]);
    if (days === 5) return week(phase, [sw, bk, rn, null, sw2, br, null], NOTE[phase]);
    const lr = easyRunMin(roundTo((peak.longRun ?? 60) * ld, 5), 'Long run');
    return week(phase, [sw, bk, rn, sw2, null, brick(roundTo(peak.brickBike * ld, 15), roundTo(peak.brickRun * ld, 5), 'Long ride in Zone 2, fuel every 20 minutes'), lr], NOTE[phase]);
  });
}

const triRace = (name: string, swimYd: number, bikeMin: number, runMin: number, raceMinutes: number): (PlanSession | null)[] => [
  swimSession(swimYd, 0, 'Easy swim'),
  null,
  brick(bikeMin, runMin, 'Easy, with 4 × 1 min at race effort on the bike and 3 short pickups on the run'),
  null,
  swim('Easy swim', 600, 20, '600 yd easy with a few fast 25s. Check your race gear'),
  null,
  { kind: 'brick', title: `Race day: ${name}`, minutes: raceMinutes, effort: 'Race', detail: `Race your ${name}. Start the swim calm, ride steady, run strong` },
];

// ── Plans ────────────────────────────────────────────────────────────────────

const sprintBeginner = triPlan(5, { swim: 1200, swim2: 1000, bike: 50, run: 35, brickBike: 45, brickRun: 15 },
  [0.55, 0.6, 0.68, 0.5, 0.72, 0.8, 0.6, 0.9, 0.7, 0.4], 1, triRace('sprint triathlon', 800, 30, 20, 90));
const sprintCrunched = triPlan(4, { swim: 1400, swim2: 1200, bike: 60, run: 40, brickBike: 60, brickRun: 20 },
  [0.65, 0.72, 0.8, 0.6, 0.88, 0.95, 0.7, 0.4], 1, triRace('sprint triathlon', 800, 30, 20, 90));
const olympic = triPlan(6, { swim: 2200, swim2: 2000, bike: 75, run: 45, brickBike: 120, brickRun: 20, longRun: 70 },
  [0.5, 0.55, 0.62, 0.48, 0.68, 0.75, 0.82, 0.62, 0.9, 1, 0.7, 0.4], 1, triRace('Olympic triathlon', 1000, 40, 25, 180));
const half = triPlan(6, { swim: 2800, swim2: 2500, bike: 90, run: 50, brickBike: 210, brickRun: 30, longRun: 105 },
  [0.45, 0.5, 0.56, 0.45, 0.6, 0.66, 0.72, 0.58, 0.78, 0.85, 0.9, 0.7, 0.95, 1, 0.65, 0.4], 1, triRace('70.3', 1200, 45, 25, 360));
const full = triPlan(6, { swim: 3800, swim2: 3200, bike: 105, run: 60, brickBike: 330, brickRun: 40, longRun: 150 },
  [0.4, 0.44, 0.48, 0.4, 0.52, 0.56, 0.6, 0.5, 0.62, 0.66, 0.7, 0.58, 0.72, 0.76, 0.8, 0.66, 0.84, 0.9, 0.94, 0.75, 1, 0.7, 0.5, 0.35],
  2, triRace('Ironman', 1500, 60, 30, 720));

// ── Swim ─────────────────────────────────────────────────────────────────────

const first500Sets: [string, number][] = [
  ['10 × 25 with 30 sec rest', 400],
  ['12 × 25 with 20 sec rest, then 4 × 50 with 30 sec rest', 600],
  ['8 × 50 with 20 sec rest', 600],
  ['6 × 75 with 30 sec rest, then 4 × 25 kick', 650],
  ['4 × 100 with 30 sec rest', 700],
  ['3 × 150 with 30 sec rest', 750],
  ['2 × 250 with 45 sec rest', 800],
  ['500 without stopping', 800],
];
const first500: PlanWeek[] = first500Sets.map(([set, yd], i) => {
  const s = swim('Lap swim', yd, 30, `100 easy warm-up (rest as needed), ${set}, 100 easy`, 'Easy');
  const drills = swim('Technique', Math.max(300, yd - 200), 25, 'Kick with a board 4 × 25, side-kick drill 4 × 25, catch-up freestyle 4 × 25, easy laps to finish', 'Easy');
  const last = i === 7;
  return week(last ? 'Test' : i < 4 ? 'Base' : 'Build', [s, null, drills, null, last ? swim('500 swim', 600, 25, 'Warm up 100 easy, then swim 500 yd without stopping. Go slow', 'Steady') : s, null, null],
    last ? 'Test week: swim 500 without stopping' : i < 4 ? 'Short swims with lots of rest. Breathe out under water' : 'Longer swims, shorter rests');
});

const mileLoads = [400, 500, 600, 500, 800, 1000, 800, 1200, 1400, 1650];
const swimMile: PlanWeek[] = mileLoads.map((cont, i) => {
  const phase: WeekPhase = i === 9 ? 'Test' : mileLoads[i] < (mileLoads[i - 1] ?? 0) ? 'Deload' : i < 4 ? 'Base' : 'Build';
  return week(phase, [
    swimSession(roundTo(cont * 1.1 + 300, 100), i),
    null,
    swim('Technique', roundTo(cont * 0.9 + 200, 100), 35, 'Drills: 6 × 50 catch-up, 6 × 50 with a pull buoy, 4 × 25 fast, easy laps to finish', 'Easy'),
    null,
    swim(i === 9 ? 'Swim a mile' : 'Continuous swim', cont + 200, Math.round(cont / 40) + 10,
      i === 9 ? 'Warm up 200, then swim 1650 yd (one mile) without stopping' : `Warm up 200, then ${cont} yd without stopping at an easy, even pace`, 'Steady'),
    null, null,
  ], i === 9 ? 'Test week: swim a full mile' : NOTE[phase]);
});

const fitLoads = [0.7, 0.78, 0.86, 0.65, 0.9, 1, 0.75, 0.95];
const swimFitness: PlanWeek[] = fitLoads.map((ld, i) => {
  const phase = phaseFor(i, fitLoads, 0, false);
  return week(phase, [
    swimSession(roundTo(3000 * ld, 100), i, 'Endurance swim'),
    swim('Threshold set', roundTo(2600 * ld, 100), 50, `${roundTo(2600 * ld, 100)} yd: 400 warm-up, ${Math.round((2600 * ld - 700) / 100)} × 100 at a hard, even pace on short rest (10 sec), 300 easy`, 'Hard'),
    null,
    swim('Technique + strokes', roundTo(2200 * ld, 100), 45, 'Warm up 300, 8 × 50 drill, 4 × 100 mixed strokes, 8 × 25 kick, easy to finish', 'Easy'),
    null,
    swim('Speed', roundTo(2000 * ld, 100), 40, 'Warm up 400, 12 × 25 fast with 30 sec rest, 4 × 50 strong, 300 pull buoy, easy to finish', 'Fast'),
    null,
  ], NOTE[phase]);
});

const owLong = [1000, 1300, 1600, 1200, 2000, 2500, 3000, 1500];
const openWater: PlanWeek[] = owLong.map((cont, i) => {
  const last = i === 7;
  const phase: WeekPhase = last ? 'Race' : i === 3 ? 'Deload' : i < 3 ? 'Base' : 'Peak';
  return week(phase, [
    swim('Sighting set', roundTo(cont * 0.9 + 400, 100), 40, 'Warm up 300, 8 × 100 lifting your eyes to sight every 6 strokes, 4 × 50 with breathing both sides, easy to finish', 'Steady'),
    null,
    swimSession(roundTo(cont * 0.8 + 400, 100), i, 'Pace swim'),
    null,
    null,
    last ? swim('Open water swim', 1800, 50, 'Swim about a mile in open water with a buddy or a group. Wear your wetsuit if you will race in one', 'Steady')
      : swim('Long continuous swim', cont, Math.round(cont / 40) + 5, `${cont} yd without stopping. No pushing off the wall: turn in the middle of the lane`, 'Steady'),
    null,
  ], last ? 'Get in open water before race day' : NOTE[phase]);
});

// ── Cycling ──────────────────────────────────────────────────────────────────

const baseLoads = [0.4, 0.48, 0.56, 0.45, 0.65, 0.75, 0.85, 1];
const bikeBase: PlanWeek[] = baseLoads.map((ld, i) => {
  const phase = phaseFor(i, baseLoads, 0, false);
  return week(phase, [
    easyBike(roundTo(60 * ld + 15, 5)),
    null,
    bike('Cadence + skills', roundTo(45 * ld + 10, 5), `Easy riding with 6 × 1 min fast spin (100+ rpm), then practise standing, cornering and gear changes`, 'Zone 2'),
    null, null,
    easyBike(roundTo(120 * ld, 5), 'Long ride'),
    null,
  ], NOTE[phase]);
});

const centuryLong = [25, 30, 35, 28, 40, 45, 35, 55, 65, 75, 45, 100];
const century: PlanWeek[] = centuryLong.map((mi, i) => {
  const phase = phaseFor(i, centuryLong, 1, true);
  const last = i === centuryLong.length - 1;
  return week(phase, [
    easyBike(last ? 45 : i < 4 ? 60 : 75),
    null,
    bikeQuality(last ? 45 : 60, i),
    null,
    last ? easyBike(30, 'Easy spin') : bike('Tempo ride', 60, '60 min with 30 min in the middle at a steady, strong tempo (Zone 3)', 'Zone 3'),
    null,
    last ? bike('Century ride', 420, 'Ride 100 miles. Eat and drink every 20 minutes from the start', 'Zone 2', 100)
      : bike('Long ride', Math.round(mi * 4), `${mi} mi steady. Eat every 30 to 45 minutes`, 'Zone 2', mi),
  ], NOTE[phase]);
});

const ftpWeeks: [string, string, string][] = [
  ['FTP test', '20 min warm-up with 3 short efforts, then 20 min as hard as you can hold evenly. Your FTP is about 95% of that average power', 'Test'],
  ['Sweet spot', '3 × 10 min at 88 to 93% of FTP, 5 min easy between', 'Sweet spot'],
  ['Sweet spot', '3 × 12 min at 88 to 93% of FTP, 5 min easy between', 'Sweet spot'],
  ['Easy week', '45 min easy with 3 × 1 min high cadence', 'Zone 2'],
  ['Over-unders', '4 × 9 min alternating 2 min at 95% and 1 min at 105% of FTP, 5 min easy between', 'Threshold'],
  ['Threshold', '2 × 20 min at 95 to 100% of FTP, 8 min easy between', 'Threshold'],
  ['Threshold', '3 × 15 min at 95 to 100% of FTP, 5 min easy between', 'Threshold'],
  ['FTP test', 'Same test as week 1. Compare your 20-minute average', 'Test'],
];
const ftp: PlanWeek[] = ftpWeeks.map(([title, detail, effort], i) => {
  const phase: WeekPhase = i === 0 || i === 7 ? 'Test' : i === 3 ? 'Deload' : i < 3 ? 'Base' : 'Build';
  const vo2 = ['4 × 3 min at 110 to 120% of FTP, 3 min easy', '5 × 3 min at 110 to 120% of FTP, 3 min easy', '5 × 4 min at 110 to 115% of FTP, 4 min easy'][i % 3];
  return week(phase, [
    bike(title, 60, detail, effort),
    phase === 'Deload' ? easyBike(40, 'Easy spin') : bike('VO2 max', 60, `15 min warm-up, ${vo2}, easy to finish`, 'Zone 5'),
    null,
    easyBike(phase === 'Deload' ? 45 : 60, 'Endurance ride'),
    null,
    i === 7 ? null : easyBike(phase === 'Deload' ? 60 : 90, 'Long endurance ride'),
    null,
  ], i === 0 ? 'Test week: set your FTP so every session lands at the right effort' : NOTE[phase]);
});

const fondoHours = [2, 2.25, 2.5, 2, 2.75, 3, 3.5, 2.5, 4, 4.5, 2, 0];
const fondo: PlanWeek[] = fondoHours.map((h, i) => {
  const last = i === fondoHours.length - 1;
  const phase = last ? 'Race' as WeekPhase : phaseFor(i, fondoHours.slice(0, -1), 1, false);
  const climbs = ['5 × 5 min seated climbing at threshold, 5 min easy', '4 × 8 min climbing at threshold, 4 min easy', '6 × 3 min standing climbs, very hard, 3 min easy'][i % 3];
  return week(phase, [
    bike('Recovery spin', 40, '40 min very easy, legs only', 'Zone 1'),
    bike('Climbing intervals', 75, `15 min easy, ${climbs}, easy to finish`, 'Zone 4'),
    easyBike(last ? 45 : 75),
    null,
    last ? easyBike(30, 'Openers') : bike('Tempo ride', 75, '75 min with 2 × 20 min at a steady tempo (Zone 3)', 'Zone 3'),
    last ? null : bike('Long ride with climbs', Math.round(h * 60), `${h} hours steady, climb every hill you find at a steady effort. Eat every 30 minutes`, 'Zone 2'),
    last ? bike('Gran fondo', 360, 'Ride your gran fondo. Pace the first climbs gently and keep eating', 'Zone 2') : null,
  ], NOTE[phase]);
});

// ── Walking / hiking ─────────────────────────────────────────────────────────

const starterMin = [20, 25, 30, 30, 35, 40];
const walkStarter: PlanWeek[] = starterMin.map((m, i) => {
  const phase: WeekPhase = i < 2 ? 'Base' : 'Build';
  const w = walk('Brisk walk', m, `${m} min at a pace where you can talk but not sing`);
  return week(phase, [w, w, walk('Easy walk', Math.round(m * 0.75), 'Easy, relaxed pace. Enjoy it', undefined, 'Easy'), null, w, walk('Longer walk', m + 15, `${m + 15} min at a comfortable pace`), null],
    i < 2 ? 'Build the habit: walk at about the same time every day' : 'A little longer each week');
});

const w5kLong = [1.5, 2, 2.5, 2, 3, 3.1];
const walk5k: PlanWeek[] = w5kLong.map((mi, i) => {
  const last = i === 5;
  const phase: WeekPhase = last ? 'Race' : i === 3 ? 'Deload' : i < 3 ? 'Base' : 'Build';
  return week(phase, [
    walk('Brisk walk', 30, '30 min brisk'),
    null,
    walk('Fast intervals', 30, `5 min easy, ${4 + i} × 2 min as fast as you can walk with 1 min easy, 5 min easy`, undefined, 'Fast'),
    null,
    walk('Brisk walk', last ? 20 : 35, last ? '20 min easy, just to loosen up' : '35 min brisk'),
    null,
    last ? walk('Race day: 5K walk', 50, 'Walk your 5K. Start easy, pick it up after the first mile', 3.1, 'Race')
      : walk('Long walk', Math.round(mi * 18), `${mi} mi at a steady pace`, mi),
  ], last ? 'Race week: walk your 5K' : NOTE[phase]);
});

const hikeHours = [1, 1.5, 2, 1.5, 2.5, 3, 2, 4];
const legCircuit = (rounds: number) => mobility('Leg strength circuit', 25 + rounds * 3,
  `${rounds} rounds: 12 step-ups each leg, 10 lunges each leg, 15 squats, 15 calf raises, 30 sec plank. Rest 1 min between rounds`);
const hikeReady: PlanWeek[] = hikeHours.map((h, i) => {
  const last = i === 7;
  const phase: WeekPhase = last ? 'Test' : i === 3 || i === 6 ? 'Deload' : i < 3 ? 'Base' : 'Build';
  return week(phase, [
    walk('Hill walk', 40 + i * 3, `${40 + i * 3} min on hills or an incline treadmill. Keep a steady breath on the climbs`, undefined, 'Moderate'),
    null,
    legCircuit(i < 3 ? 2 : 3),
    null,
    walk('Brisk walk', 35, '35 min brisk'),
    null,
    walk(last ? 'Goal hike' : 'Long hike', Math.round(h * 60), last ? 'Your goal day hike, about 4 hours with a pack. Eat and drink every hour'
      : `${h} hours on trails with a light pack (${i < 3 ? '10' : '15'} lb). Add hills as you can`, undefined, 'Steady'),
  ], last ? 'Goal week: a 4-hour day hike' : NOTE[phase]);
});

const whLong = [3, 4, 5, 4, 6, 7, 5, 8, 9, 10, 6, 13.1];
const walkHalf: PlanWeek[] = whLong.map((mi, i) => {
  const last = i === whLong.length - 1;
  const phase = phaseFor(i, whLong, 1, true);
  return week(phase, [
    walk('Brisk walk', last ? 30 : 40 + Math.min(i, 5) * 2, 'Brisk, steady pace'),
    null,
    walk('Fast intervals', 40, `10 min easy, ${5 + Math.min(i, 5)} × 3 min fast with 1 min easy, 5 min easy`, undefined, 'Fast'),
    null,
    walk('Brisk walk', last ? 20 : 45, last ? '20 min easy' : '45 min brisk'),
    null,
    last ? walk('Race day: half marathon walk', 240, 'Walk your half marathon. Keep a steady pace and eat a little every 45 minutes', 13.1, 'Race')
      : walk('Long walk', Math.round(mi * 16), `${mi} mi steady. Wear the shoes you will race in`, mi),
  ], NOTE[phase]);
});

export const TRIATHLON_PLANS: CuratedPlan[] = [
  {
    id: 'tri-sprint-beginner', category: 'triathlon', name: 'First Sprint Triathlon', level: 'beginner',
    weeks: 10, daysPerWeek: 5, equipment: 'none', sessionMinutes: 25, event: 'Sprint triathlon',
    goal: 'Finish your first sprint triathlon',
    summary: 'Five sessions a week: two swims, a bike, a run and a weekly brick (bike straight into run). Builds to a 750 m swim, 20 km ride and 5K run.',
    whoFor: ['First triathlon', 'Can swim a few lengths and run 20 minutes', 'Have a bike and a pool'],
    schedule: sprintBeginner,
  },
  {
    id: 'tri-sprint-8wk', category: 'triathlon', name: 'Sprint Triathlon in 8 Weeks', level: 'intermediate',
    weeks: 8, daysPerWeek: 4, equipment: 'none', sessionMinutes: 40, event: 'Sprint triathlon',
    goal: 'Race a strong sprint on four sessions a week',
    summary: 'One swim, one run, one bike and one brick a week, each with a clear job. For people who are already fit and short on time.',
    whoFor: ['Already fit from one of the three sports', 'Only have 4 days a week', 'Race in about 2 months'],
    schedule: sprintCrunched,
  },
  {
    id: 'tri-olympic', category: 'triathlon', name: 'Olympic Distance Triathlon', level: 'intermediate',
    weeks: 12, daysPerWeek: 6, equipment: 'none', sessionMinutes: 40, event: 'Olympic triathlon',
    goal: 'Race a 1.5 km swim, 40 km bike and 10K run',
    summary: 'Six days a week: two swims, a bike interval session, a run session, a long ride with a run off the bike and a long run. Easy weeks every few weeks and a one-week taper.',
    whoFor: ['Have done a sprint', 'Can swim 1,000 yards', 'Have 6 to 8 hours a week'],
    schedule: olympic,
  },
  {
    id: 'tri-70-3', category: 'triathlon', name: 'Half Ironman (70.3)', level: 'intermediate',
    weeks: 16, daysPerWeek: 6, equipment: 'none', sessionMinutes: 50, event: '70.3 triathlon',
    goal: 'Finish a 1.2 mi swim, 56 mi bike and 13.1 mi run',
    summary: 'Sixteen weeks, six days a week. Long rides build to 3.5 hours with a run off the bike, long runs to about 1 hour 45, then a taper week and an easy race week.',
    whoFor: ['Have done an Olympic or two', 'Have 8 to 12 hours a week', 'Comfortable in all three sports'],
    schedule: half,
  },
  {
    id: 'tri-ironman', category: 'triathlon', name: 'Full Ironman', level: 'advanced',
    weeks: 24, daysPerWeek: 6, equipment: 'none', sessionMinutes: 65, event: 'Ironman',
    goal: 'Finish a 2.4 mi swim, 112 mi bike and 26.2 mi run',
    summary: 'Twenty-four weeks of steady build, an easy week every fourth week, long rides to 5.5 hours and long runs to 2.5 hours, then a two-week taper and an easy race week.',
    whoFor: ['Have finished a 70.3', 'Have 12 to 18 hours a week', 'Ready for a long commitment'],
    schedule: full,
  },
];

export const SWIM_PLANS: CuratedPlan[] = [
  {
    id: 'swim-first-500', category: 'swim', name: 'Swim Your First 500', level: 'beginner',
    weeks: 8, daysPerWeek: 3, equipment: 'none', sessionMinutes: 30,
    goal: 'Swim 500 yards without stopping',
    summary: 'Three short pool sessions a week. You start with single lengths and plenty of rest, and the swims get longer until you swim 500 straight in week 8.',
    whoFor: ['Can swim a length, but not much more', 'Want to swim laps for fitness', 'Have pool access'],
    schedule: first500,
  },
  {
    id: 'swim-mile', category: 'swim', name: 'Swim a Mile', level: 'beginner',
    weeks: 10, daysPerWeek: 3, equipment: 'none', sessionMinutes: 35,
    goal: 'Swim 1,650 yards (one mile) non-stop',
    summary: 'Three swims a week: an interval set, a technique day and a continuous swim that grows each week to a full mile.',
    whoFor: ['Can swim 300 to 400 yards', 'Want a big swim goal', 'Have pool access 3 days a week'],
    schedule: swimMile,
  },
  {
    id: 'swim-fitness', category: 'swim', name: 'Swim Fitness', level: 'intermediate',
    weeks: 8, daysPerWeek: 4, equipment: 'none', sessionMinutes: 50,
    goal: 'Get faster and fitter in the pool',
    summary: 'Four structured workouts a week: endurance, threshold, technique and speed. Sessions grow to about 3,000 yards.',
    whoFor: ['Swim regularly already', 'Want structure, not just laps', 'Masters swimmers and triathletes'],
    schedule: swimFitness,
  },
  {
    id: 'swim-open-water', category: 'swim', name: 'Open Water Ready', level: 'intermediate',
    weeks: 8, daysPerWeek: 3, equipment: 'none', sessionMinutes: 45, event: 'Open water swim',
    goal: 'Swim confidently in open water',
    summary: 'Three swims a week with sighting, bilateral breathing and long swims without wall push-offs, building to about 2 miles. Week 8 gets you into open water.',
    whoFor: ['Comfortable swimming 1,000 yards', 'Have an open water race or triathlon', 'Nervous about lakes or the sea'],
    schedule: openWater,
  },
];

export const CYCLING_PLANS: CuratedPlan[] = [
  {
    id: 'bike-base', category: 'cycling', name: 'Cycling Base Builder', level: 'beginner',
    weeks: 8, daysPerWeek: 3, equipment: 'none', sessionMinutes: 55,
    goal: 'Ride two hours comfortably',
    summary: 'Three rides a week: a steady ride, a skills ride and a long ride that grows from 45 minutes to 2 hours.',
    whoFor: ['New to riding for fitness', 'Have a road, gravel or indoor bike', 'Want a solid base'],
    schedule: bikeBase,
  },
  {
    id: 'bike-century', category: 'cycling', name: 'Your First Century', level: 'intermediate',
    weeks: 12, daysPerWeek: 4, equipment: 'none', sessionMinutes: 60, event: 'Century ride',
    goal: 'Ride 100 miles in a day',
    summary: 'Four rides a week: endurance, intervals, tempo and a long ride that builds from 25 to 75 miles before an easy week and the century.',
    whoFor: ['Can ride 25 miles', 'Signed up for a century or charity ride', 'Have weekends for long rides'],
    schedule: century,
  },
  {
    id: 'bike-ftp', category: 'cycling', name: 'Indoor FTP Builder', level: 'intermediate',
    weeks: 8, daysPerWeek: 4, equipment: 'none', sessionMinutes: 60,
    goal: 'Raise your FTP (the power you can hold for an hour)',
    summary: 'Four indoor sessions a week with a power meter or smart trainer: sweet spot, threshold and VO2 max work, tested at the start and the end.',
    whoFor: ['Have a smart trainer or power meter', 'Ride indoors through winter', 'Want measurable gains'],
    schedule: ftp,
  },
  {
    id: 'bike-gran-fondo', category: 'cycling', name: 'Gran Fondo Climber', level: 'advanced',
    weeks: 12, daysPerWeek: 5, equipment: 'none', sessionMinutes: 75, event: 'Gran fondo',
    goal: 'Ride a long, hilly gran fondo well',
    summary: 'Five rides a week with climbing intervals, tempo work and long hilly rides up to 4.5 hours, then a taper into the event.',
    whoFor: ['Experienced riders', 'Have 8 to 10 hours a week', 'Target event with lots of climbing'],
    schedule: fondo,
  },
];

export const WALKING_PLANS: CuratedPlan[] = [
  {
    id: 'walk-starter', category: 'walking', name: 'Walking Starter', level: 'beginner',
    weeks: 6, daysPerWeek: 5, equipment: 'none', sessionMinutes: 30,
    goal: 'Build a daily walking habit',
    summary: 'Five walks a week, starting at 20 minutes and building to 40, with one longer walk each week.',
    whoFor: ['Just getting started', 'Coming back from a break or injury', 'Want a gentle, steady routine'],
    schedule: walkStarter,
  },
  {
    id: 'walk-5k', category: 'walking', name: 'Walk a 5K', level: 'beginner',
    weeks: 6, daysPerWeek: 4, equipment: 'none', sessionMinutes: 30, event: '5K',
    goal: 'Walk a 5K event',
    summary: 'Four walks a week: two brisk walks, fast walking intervals and a long walk that builds to 3 miles before the 5K.',
    whoFor: ['Can walk 20 to 30 minutes', 'Signed up for a 5K walk', 'Want to walk faster'],
    schedule: walk5k,
  },
  {
    id: 'walk-hike-ready', category: 'walking', name: 'Hike Ready', level: 'intermediate',
    weeks: 8, daysPerWeek: 4, equipment: 'none', sessionMinutes: 40,
    goal: 'Get ready for a long day hike',
    summary: 'Hill walks, a leg strength circuit, a brisk walk and a weekly hike with a light pack that builds to a 4-hour day hike.',
    whoFor: ['Planning a big day hike or trip', 'Walk regularly already', 'Want strong legs on climbs'],
    schedule: hikeReady,
  },
  {
    id: 'walk-half', category: 'walking', name: 'Walk a Half Marathon', level: 'intermediate',
    weeks: 12, daysPerWeek: 4, equipment: 'none', sessionMinutes: 45, event: 'Half Marathon',
    goal: 'Walk 13.1 miles',
    summary: 'Four walks a week with intervals for speed and a long walk that builds to 10 miles before race day.',
    whoFor: ['Can walk 3 miles', 'Signed up for a half marathon walk', 'Have time for long weekend walks'],
    schedule: walkHalf,
  },
];

