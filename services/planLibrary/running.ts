// Running plans. Each plan is a table: one row per week, read top to bottom.
// Distances are miles. Day 1 is always a run, the long run is on Day 7.
import {
  easyRun, hillsRun, longRun, phaseFor, racePaceRun, raceDay, repeatsRun, runWalk, stridesRun, tempoRun, timeRun, week,
} from './build';
import type { CuratedPlan, PlanSession, PlanWeek, WeekPhase } from './types';

const NOTE: Record<WeekPhase, string> = {
  Base: 'Build the habit. Easy runs should feel easy',
  Build: 'Mileage climbs. Keep easy days truly easy so the hard days count',
  Peak: 'Biggest weeks of the plan. Sleep and eat well',
  Deload: 'Lighter week so your legs absorb the work',
  Taper: 'Less running, same rhythm. You should feel fresher every day',
  Race: 'Race week. Short and sharp, then race',
  Test: 'Test week',
};

/** 4 days: Day 1 easy, Day 3 quality, Day 5 easy, Day 7 long. */
function fourDay(longs: number[], d1: PlanSession[], d3: PlanSession[], d5: PlanSession[], d7: PlanSession[], taper: number): PlanWeek[] {
  return longs.map((_, i) => {
    const phase = phaseFor(i, longs, taper, true);
    return week(phase, [d1[i], null, d3[i], null, d5[i], null, d7[i]], NOTE[phase]);
  });
}

/** 5 days: Day 1 easy, Day 2 quality, Day 4 easy, Day 5 quality, Day 7 long. */
function fiveDay(longs: number[], d1: PlanSession[], d2: PlanSession[], d4: PlanSession[], d5: PlanSession[], d7: PlanSession[], taper: number): PlanWeek[] {
  return longs.map((_, i) => {
    const phase = phaseFor(i, longs, taper, true);
    return week(phase, [d1[i], d2[i], null, d4[i], d5[i], null, d7[i]], NOTE[phase]);
  });
}

// ── Couch to 5K (free) ───────────────────────────────────────────────────────
const rw = (count: number, run: number, walkSec: number, label: string) =>
  runWalk(`Run / walk`, Math.round((count * (run + walkSec)) / 60) + 10, `5 min brisk walk, then ${label}, then 5 min walk`, [
    { count, workSeconds: run, recoverSeconds: walkSec, description: `${run >= 60 ? `${run / 60} min` : `${run} sec`} run, ${walkSec >= 60 ? `${walkSec / 60} min` : `${walkSec} sec`} walk` },
  ]);
const steady = (min: number) => timeRun(`${min} min run`, min + 10, `5 min walk, run ${min} minutes without stopping at an easy pace, 5 min walk`);
const c25kWeeks: PlanSession[][] = [
  [rw(8, 60, 90, '8 × 1 min run / 90 sec walk'), rw(8, 60, 90, '8 × 1 min run / 90 sec walk'), rw(8, 60, 90, '8 × 1 min run / 90 sec walk')],
  [rw(6, 90, 120, '6 × 90 sec run / 2 min walk'), rw(6, 90, 120, '6 × 90 sec run / 2 min walk'), rw(6, 90, 120, '6 × 90 sec run / 2 min walk')],
  [rw(4, 180, 120, '4 × 3 min run / 2 min walk'), rw(4, 180, 120, '4 × 3 min run / 2 min walk'), rw(4, 180, 90, '4 × 3 min run / 90 sec walk')],
  [rw(3, 300, 150, '3 × 5 min run / 2.5 min walk'), rw(3, 300, 150, '3 × 5 min run / 2.5 min walk'), rw(3, 300, 120, '3 × 5 min run / 2 min walk')],
  [rw(3, 300, 180, '3 × 5 min run / 3 min walk'), rw(2, 480, 300, '2 × 8 min run / 5 min walk'), steady(20)],
  [rw(2, 600, 180, '2 × 10 min run / 3 min walk'), rw(2, 600, 120, '2 × 10 min run / 2 min walk'), steady(22)],
  [steady(25), steady(25), steady(25)],
  [steady(28), steady(28), steady(28)],
  [steady(30), steady(30), raceDay('5K', 3.1, 11)],
];
const c25k: PlanWeek[] = c25kWeeks.map((d, i) => {
  const phase: WeekPhase = i === 8 ? 'Race' : i < 4 ? 'Base' : 'Build';
  return week(phase, [d[0], null, d[1], null, d[2], null, null],
    i === 8 ? 'Last week: two 30-minute runs, then run your first 5K' : i < 4 ? 'Run slowly. Walking breaks are part of the plan' : 'Longer runs now. Slow down if you need to, but keep moving');
});

// ── Faster 5K ────────────────────────────────────────────────────────────────
const p5 = 9.5;
const fast5kLong = [5, 5.5, 6, 5, 6, 6.5, 4.5, 3.1];
const fast5k = fourDay(fast5kLong,
  [3, 3, 3.5, 3, 3.5, 4, 3, 2.5].map((m) => easyRun(m, p5)),
  [repeatsRun(6, 400, 90, 4, p5), tempoRun(4, 15, p5), repeatsRun(8, 400, 90, 4.5, p5), hillsRun(6, 45, 4, p5),
    repeatsRun(5, 800, 120, 5, p5), tempoRun(5, 20, p5), repeatsRun(3, 1000, 150, 4, p5), repeatsRun(4, 400, 90, 3, p5)],
  [3, 3, 3, 3, 3.5, 3.5, 2.5, 2].map((m, i) => (i === 7 ? easyRun(m, p5, 'just to loosen up') : stridesRun(m, p5))),
  [...fast5kLong.slice(0, 7).map((m) => longRun(m, p5 + 0.5)), raceDay('5K', 3.1, 8)],
  1,
);

// ── 10K for beginners ───────────────────────────────────────────────────────
const b10 = 11;
const b10kLong = [4, 4.5, 5, 4, 5.5, 6.5, 4.5, 7, 5, 6.2];
const beginner10k = fourDay(b10kLong,
  [2.5, 3, 3, 2.5, 3, 3.5, 3, 3.5, 3, 2.5].map((m) => easyRun(m, b10)),
  [stridesRun(3, b10), hillsRun(6, 30, 3.5, b10), tempoRun(3.5, 12, b10 - 1), stridesRun(3, b10), repeatsRun(6, 400, 90, 4, b10 - 1, '10K pace'),
    tempoRun(4, 15, b10 - 1), stridesRun(3, b10), repeatsRun(5, 800, 120, 4.5, b10 - 1, '10K pace'), tempoRun(3.5, 12, b10 - 1), stridesRun(3, b10)],
  [2.5, 3, 3, 2.5, 3, 3, 3, 3.5, 2.5, 2].map((m) => easyRun(m, b10)),
  [...b10kLong.slice(0, 9).map((m) => longRun(m, b10 + 0.5)), raceDay('10K', 6.2, b10)],
  1,
);

// ── 10K, intermediate ───────────────────────────────────────────────────────
const i10 = 9.5;
const i10kLong = [6, 7, 7.5, 6, 8, 8.5, 6.5, 9, 7, 6.2];
const intermediate10k = fiveDay(i10kLong,
  [4, 4, 4.5, 4, 5, 5, 4, 5, 4, 3].map((m) => easyRun(m, i10)),
  [repeatsRun(6, 800, 120, 5.5, i10, '10K pace'), hillsRun(8, 60, 5, i10), repeatsRun(5, 1000, 120, 6, i10, '10K pace'), hillsRun(6, 45, 4.5, i10),
    repeatsRun(4, 1600, 180, 7, i10, '10K pace'), repeatsRun(8, 600, 90, 6, i10, '5K pace'), repeatsRun(5, 800, 120, 5, i10, '10K pace'),
    repeatsRun(3, 2000, 180, 7, i10, '10K pace'), repeatsRun(4, 1000, 120, 5, i10, '10K pace'), repeatsRun(4, 400, 90, 4, i10, '10K pace')],
  [4, 4, 4, 3.5, 4.5, 4.5, 4, 5, 4, 3].map((m) => stridesRun(m, i10)),
  [tempoRun(5, 20, i10), tempoRun(5, 22, i10), tempoRun(6, 25, i10), easyRun(4, i10), tempoRun(6, 28, i10), tempoRun(6.5, 30, i10),
    easyRun(5, i10), tempoRun(7, 32, i10), tempoRun(4.5, 15, i10), easyRun(2, i10, 'plus 4 short strides')],
  [...i10kLong.slice(0, 9).map((m) => longRun(m, i10 + 0.5)), raceDay('10K', 6.2, i10 - 1)],
  1,
);

// ── Half marathon for beginners ─────────────────────────────────────────────
const bh = 11;
const bhLong = [4, 5, 6, 4.5, 7, 8, 6, 9, 10, 11, 7, 13.1];
const beginnerHalf = fourDay(bhLong,
  [3, 3, 3.5, 3, 3.5, 4, 3.5, 4, 4, 4, 3.5, 3].map((m) => easyRun(m, bh)),
  [stridesRun(3, bh), hillsRun(6, 30, 3.5, bh), tempoRun(4, 12, bh - 1), stridesRun(3, bh), tempoRun(4, 15, bh - 1), racePaceRun(5, 2, bh - 0.5, 'half marathon'),
    stridesRun(3.5, bh), tempoRun(5, 20, bh - 1), racePaceRun(6, 3, bh - 0.5, 'half marathon'), tempoRun(5, 25, bh - 1), racePaceRun(4, 2, bh - 0.5, 'half marathon'), stridesRun(3, bh)],
  [2, 3, 3, 2.5, 3, 3, 3, 3.5, 3.5, 3.5, 3, 2].map((m) => easyRun(m, bh)),
  [...bhLong.slice(0, 11).map((m) => longRun(m, bh + 0.5)), raceDay('Half Marathon', 13.1, bh)],
  1,
);

// ── Half marathon, intermediate ─────────────────────────────────────────────
const ih = 9.5;
const ihLong = [7, 8, 9, 7, 10, 11, 8, 12, 12, 13, 9, 13.1];
const intermediateHalf = fiveDay(ihLong,
  [4, 4.5, 4.5, 4, 5, 5, 4.5, 5, 5.5, 5.5, 4.5, 4].map((m) => easyRun(m, ih)),
  [repeatsRun(6, 800, 120, 6, ih, '10K pace'), hillsRun(8, 60, 5.5, ih), repeatsRun(5, 1200, 120, 6.5, ih, '10K pace'), hillsRun(6, 45, 5, ih),
    repeatsRun(4, 1600, 150, 7, ih, '10K pace'), repeatsRun(6, 1000, 90, 7, ih, '10K pace'), hillsRun(8, 45, 5.5, ih), repeatsRun(3, 2400, 180, 8, ih, 'half marathon pace'),
    repeatsRun(5, 1600, 120, 8, ih, '10K pace'), repeatsRun(4, 2000, 150, 8, ih, 'half marathon pace'), repeatsRun(6, 800, 90, 5.5, ih, '10K pace'), repeatsRun(4, 400, 90, 4, ih, 'half marathon pace')],
  [4, 4, 4, 4, 5, 5, 4, 5, 5, 5, 4, 3].map((m) => stridesRun(m, ih)),
  [tempoRun(5, 20, ih), tempoRun(6, 25, ih), racePaceRun(7, 4, ih, 'half marathon'), easyRun(5, ih), tempoRun(7, 30, ih), racePaceRun(8, 5, ih, 'half marathon'),
    easyRun(5, ih), tempoRun(8, 35, ih), racePaceRun(9, 6, ih, 'half marathon'), tempoRun(8, 35, ih), racePaceRun(6, 3, ih, 'half marathon'), easyRun(2, ih, 'plus 4 short strides')],
  [...ihLong.slice(0, 11).map((m) => longRun(m, ih + 0.5)), raceDay('Half Marathon', 13.1, ih - 0.5)],
  1,
);

// ── Marathon for beginners ──────────────────────────────────────────────────
const bm = 11;
const bmLong = [6, 7, 5, 8, 9, 6, 10, 11, 8, 12, 14, 10, 15, 16, 18, 12, 8, 26.2];
const beginnerMarathon = fourDay(bmLong,
  [3, 3, 3, 3, 3.5, 3, 4, 4, 3.5, 4, 4.5, 4, 5, 5, 5, 4, 3.5, 3].map((m) => easyRun(m, bm)),
  [4, 4, 4, 4.5, 5, 4, 5, 6, 5, 6, 6, 5, 7, 7, 7, 6, 4, 3].map((m, i) =>
    i % 3 === 1 ? tempoRun(m, Math.round(Math.min(30, 10 + i * 1.5)), bm - 1) : i % 3 === 2 ? racePaceRun(m, Math.round(m / 2), bm - 0.5, 'marathon') : stridesRun(m, bm)),
  [3, 3, 3, 3.5, 3.5, 3, 4, 4, 3.5, 4, 4.5, 4, 5, 5, 5, 4, 3, 2].map((m) => easyRun(m, bm)),
  [...bmLong.slice(0, 17).map((m) => longRun(m, bm + 0.5, m >= 14 ? 'practice your race-day fuel' : undefined)), raceDay('Marathon', 26.2, bm + 0.5)],
  2,
);

// ── Marathon, intermediate ──────────────────────────────────────────────────
const im = 9.5;
const imLong = [8, 9, 10, 8, 11, 12, 9, 13, 14, 10, 15, 16, 12, 18, 20, 14, 10, 26.2];
const intermediateMarathon = fiveDay(imLong,
  [5, 5, 5, 4, 5, 6, 5, 6, 6, 5, 6, 6, 5, 6, 6, 5, 4, 3].map((m) => easyRun(m, im)),
  [hillsRun(6, 60, 5, im), repeatsRun(6, 800, 120, 6, im, '10K pace'), hillsRun(8, 60, 6, im), easyRun(5, im), repeatsRun(5, 1200, 120, 7, im, '10K pace'),
    hillsRun(10, 60, 7, im), easyRun(5, im), repeatsRun(4, 1600, 150, 8, im, '10K pace'), repeatsRun(6, 1200, 120, 8, im, '10K pace'), easyRun(6, im),
    repeatsRun(5, 1600, 150, 8, im, 'half marathon pace'), repeatsRun(3, 3200, 180, 9, im, 'marathon pace'), easyRun(6, im), repeatsRun(6, 1600, 120, 9, im, '10K pace'),
    repeatsRun(4, 2400, 150, 9, im, 'half marathon pace'), repeatsRun(5, 1200, 120, 7, im, '10K pace'), repeatsRun(4, 800, 120, 5, im, '10K pace'), easyRun(4, im, 'with 4 strides')],
  [5, 5, 6, 5, 6, 6, 5, 6, 7, 5, 7, 7, 6, 7, 7, 6, 5, 3].map((m) => stridesRun(m, im)),
  [tempoRun(6, 20, im), racePaceRun(7, 4, im, 'marathon'), tempoRun(7, 25, im), easyRun(5, im), racePaceRun(8, 5, im, 'marathon'), tempoRun(8, 30, im),
    easyRun(6, im), racePaceRun(10, 6, im, 'marathon'), tempoRun(8, 35, im), easyRun(6, im), racePaceRun(10, 7, im, 'marathon'), tempoRun(9, 40, im),
    easyRun(6, im), racePaceRun(12, 8, im, 'marathon'), tempoRun(8, 30, im), racePaceRun(8, 5, im, 'marathon'), racePaceRun(6, 3, im, 'marathon'), easyRun(2, im, 'plus 4 short strides')],
  [...imLong.slice(0, 17).map((m) => longRun(m, im + 0.5, m >= 14 ? 'practice your race-day fuel' : undefined)), raceDay('Marathon', 26.2, im)],
  2,
);

export const RUNNING_PLANS: CuratedPlan[] = [
  {
    id: 'run-couch-to-5k', category: 'running', name: 'Couch to 5K', level: 'beginner',
    weeks: 9, daysPerWeek: 3, equipment: 'none', sessionMinutes: 30, event: '5K', free: true,
    goal: 'Go from walking to running 5K without stopping',
    summary: 'Three 30-minute sessions a week. You start with one-minute runs between walks, and by week 9 you run 30 minutes straight and finish with a 5K.',
    whoFor: ['Never run before, or not in years', 'Can walk briskly for 30 minutes', 'Want a gentle, proven start'],
    schedule: c25k,
  },
  {
    id: 'run-5k-faster', category: 'running', name: 'Faster 5K', level: 'intermediate',
    weeks: 8, daysPerWeek: 4, equipment: 'none', sessionMinutes: 40, event: '5K',
    goal: 'Take a minute or more off your 5K',
    summary: 'Four runs a week: one speed session, two easy runs with strides and a long run. Track repeats and tempo runs sharpen your speed, and you race in week 8.',
    whoFor: ['Already run a 5K', 'Run about 12 to 15 miles a week', 'Want a new personal best'],
    schedule: fast5k,
  },
  {
    id: 'run-10k-beginner', category: 'running', name: '10K for Beginners', level: 'beginner',
    weeks: 10, daysPerWeek: 4, equipment: 'none', sessionMinutes: 40, event: '10K',
    goal: 'Run your first 10K comfortably',
    summary: 'Four runs a week building from a 4-mile to a 7-mile long run. Light hills, strides and short tempo runs add some speed without much risk.',
    whoFor: ['Can run 3 miles without stopping', 'First 10K', 'Prefer 4 days a week'],
    schedule: beginner10k,
  },
  {
    id: 'run-10k-intermediate', category: 'running', name: '10K Intermediate', level: 'intermediate',
    weeks: 10, daysPerWeek: 5, equipment: 'none', sessionMinutes: 50, event: '10K',
    goal: 'Race a faster 10K',
    summary: 'Five runs a week with two quality days: intervals at 10K pace and tempo runs that grow to 30 minutes. The long run peaks at 9 miles.',
    whoFor: ['Run 20 or more miles a week', 'Have raced a 10K before', 'Want a faster time'],
    schedule: intermediate10k,
  },
  {
    id: 'run-half-beginner', category: 'running', name: 'Half Marathon for Beginners', level: 'beginner',
    weeks: 12, daysPerWeek: 4, equipment: 'none', sessionMinutes: 40, event: 'Half Marathon',
    goal: 'Finish your first half marathon strong',
    summary: 'Four runs a week. The long run climbs from 4 to 11 miles, with easy weeks every few weeks and a one-week taper before race day.',
    whoFor: ['Can run 3 to 4 miles', 'First half marathon', 'Want to finish feeling good'],
    schedule: beginnerHalf,
  },
  {
    id: 'run-half-intermediate', category: 'running', name: 'Half Marathon Intermediate', level: 'intermediate',
    weeks: 12, daysPerWeek: 5, equipment: 'none', sessionMinutes: 60, event: 'Half Marathon',
    goal: 'Run a half marathon personal best',
    summary: 'Five runs a week with intervals, tempo and race-pace work. The long run reaches 13 miles before a short taper.',
    whoFor: ['Have run a half before', 'Run 20 to 25 miles a week', 'Chasing a time'],
    schedule: intermediateHalf,
  },
  {
    id: 'run-marathon-beginner', category: 'running', name: 'Marathon for Beginners', level: 'beginner',
    weeks: 18, daysPerWeek: 4, equipment: 'none', sessionMinutes: 50, event: 'Marathon',
    goal: 'Finish your first marathon',
    summary: 'Four runs a week for 18 weeks. The long run builds to 18 miles with easier weeks along the way, then a two-week taper into race day.',
    whoFor: ['Comfortable running 6 miles', 'Have done a half or a few 10Ks', 'First marathon'],
    schedule: beginnerMarathon,
  },
  {
    id: 'run-marathon-intermediate', category: 'running', name: 'Marathon Intermediate', level: 'intermediate',
    weeks: 18, daysPerWeek: 5, equipment: 'none', sessionMinutes: 70, event: 'Marathon',
    goal: 'Run a faster marathon',
    summary: 'Five runs a week with hills, intervals, tempo and long marathon-pace runs. Two 20-mile-range long runs, then a two-week taper.',
    whoFor: ['Have run a marathon before', 'Run 30 or more miles a week', 'Want a faster time'],
    schedule: intermediateMarathon,
  },
];
