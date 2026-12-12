// Run/walk intervals: presets, wording and the segments the interval engine runs.
// Pure (no React Native imports) so scripts/audit/run-records-tests.js can run it.
import type { RunUnits, RunWalkSettings, RunWalkStep } from '@/types/run';
import type { IntervalSegment } from './intervalEngine';

const MILE = 1609.344;

/** Slider limits. Distances are in the runner's unit (mi or km). */
export const RUN_WALK_LIMITS = {
  seconds: { min: 15, max: 600, step: 15 },
  imperial: { min: 0.05, max: 2, step: 0.05 },
  metric: { min: 0.1, max: 3, step: 0.1 },
  rounds: { min: 1, max: 30, step: 1 },
};

const time = (seconds: number): RunWalkStep => ({ measure: 'time', seconds, meters: 400 });

export const RUN_WALK_PRESETS = [
  { run: 60, walk: 120 },
  { run: 120, walk: 60 },
  { run: 180, walk: 60 },
  { run: 300, walk: 60 },
];

export const DEFAULT_RUN_WALK: RunWalkSettings = { run: time(60), walk: time(120), rounds: null };

export const presetSteps = (index: number) => ({
  run: time(RUN_WALK_PRESETS[index].run),
  walk: time(RUN_WALK_PRESETS[index].walk),
});

/** The preset these settings match, or -1 for a custom pair. */
export function presetIndex({ run, walk }: RunWalkSettings): number {
  if (run.measure !== 'time' || walk.measure !== 'time') return -1;
  return RUN_WALK_PRESETS.findIndex(p => p.run === run.seconds && p.walk === walk.seconds);
}

export const clock = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const perUnit = (units: RunUnits) => (units === 'metric' ? 1000 : MILE);
const trimmed = (n: number) => String(Math.round(n * 100) / 100);

export function distanceLabel(meters: number, units: RunUnits): string {
  return `${trimmed(meters / perUnit(units))} ${units === 'metric' ? 'km' : 'mi'}`;
}

export const stepLabel = (step: RunWalkStep, units: RunUnits): string =>
  step.measure === 'time' ? clock(step.seconds) : distanceLabel(step.meters, units);

/** "Run 3:00 · Walk 1:00 · 8 rounds" */
export function runWalkSummary(s: RunWalkSettings, units: RunUnits): string {
  const rounds = s.rounds ? `${s.rounds} ${s.rounds === 1 ? 'round' : 'rounds'}` : 'until you end';
  return `Run ${stepLabel(s.run, units)} · Walk ${stepLabel(s.walk, units)} · ${rounds}`;
}

/** Segment `index` of the sequence run, walk, run, walk… */
export function runWalkSegment(s: RunWalkSettings, index: number, units: RunUnits): IntervalSegment {
  const isRun = index % 2 === 0;
  const step = isRun ? s.run : s.walk;
  const name = isRun ? 'Run' : 'Walk';
  return {
    index,
    type: isRun ? 'work' : 'recovery',
    name,
    mode: step.measure,
    ...(step.measure === 'time' ? { durationSeconds: step.seconds } : { distanceMeters: step.meters }),
    repNumber: Math.floor(index / 2) + 1,
    totalReps: s.rounds ?? undefined,
    label: `${name} ${stepLabel(step, units)}`,
  };
}

function spokenTime(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = Math.round(seconds % 60);
  const parts = [
    min ? `${min} ${min === 1 ? 'minute' : 'minutes'}` : '',
    sec ? `${sec} seconds` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

function spokenDistance(meters: number, units: RunUnits): string {
  if (units === 'metric') {
    return meters < 1000 ? `${Math.round(meters)} meters` : `${trimmed(meters / 1000)} ${meters === 1000 ? 'kilometer' : 'kilometers'}`;
  }
  const miles = trimmed(meters / MILE);
  if (miles === '0.25') return 'a quarter mile';
  if (miles === '0.5') return 'half a mile';
  return `${miles} ${miles === '1' ? 'mile' : 'miles'}`;
}

/** What's said when an interval starts: "Run. 3 minutes." */
export function switchCue(segment: IntervalSegment, units: RunUnits): string {
  const length = segment.mode === 'time'
    ? spokenTime(segment.durationSeconds ?? 0)
    : spokenDistance(segment.distanceMeters ?? 0, units);
  return `${segment.name ?? 'Next'}. ${length}.`;
}

export const INTERVALS_DONE_CUE = 'Intervals complete.';

/** A walk is tracked as a workout (mileage, Advent, history) but has no pace or records. */
export const isWalkRun = (run: { runType?: string }): boolean => run.runType === 'walk';

/** The runs that count toward pace and records: everything except walks. */
export function paceRuns<T extends { runType?: string }>(runs: T[]): T[] {
  return runs.filter((r) => !isWalkRun(r));
}
