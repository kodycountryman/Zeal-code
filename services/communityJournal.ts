// A local presentation model. Never use a journal entry as a social payload.
import type { WorkoutLog } from '@/context/WorkoutTrackingContext';
import type { RunLog } from '@/types/run';
import type { PlannedWorkout } from '@/context/AppContext';
import type { DayPrescription, GeneratedPlanSchedule } from './planEngine';

export type JournalSport = 'run' | 'workout';
export interface JournalEntry {
  id: string;
  sport: JournalSport;
  date: string;
  title: string;
  minutes: number;
  meters?: number;
}

export function journalDate(d: Date): string {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function journalEntries(workouts: WorkoutLog[], runs: RunLog[]): JournalEntry[] {
  const seen = new Set<string>();
  const rows: { entry: JournalEntry; start: number }[] = [];
  function add(entry: JournalEntry, source: WorkoutLog | RunLog) {
    const key = entry.sport + ':' + entry.id;
    const imported = source.healthWorkoutId && 'health:' + source.healthWorkoutId;
    if (seen.has(key) || (imported && seen.has(imported))) return;
    seen.add(key);
    if (imported) seen.add(imported);
    rows.push({ entry, start: Date.parse(source.startTime ?? '') || 0 });
  }
  for (const w of workouts) {
    add({ sport: 'workout', id: w.id, date: w.date, title: w.workoutName || w.split || 'Workout', minutes: w.duration }, w);
  }
  for (const r of runs) {
    add({ sport: 'run', id: r.id, date: r.date, title: r.runType === 'walk' ? 'Walk' : 'Run',
      minutes: r.durationSeconds / 60, meters: r.distanceMeters }, r);
  }
  return rows.sort((a, b) => b.entry.date.localeCompare(a.entry.date) || b.start - a.start).map(r => r.entry);
}

export function journalWeek(entries: JournalEntry[], today: string) {
  const start = new Date(today + 'T12:00:00');
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  const first = journalDate(start);
  const week = entries.filter(e => e.date >= first && e.date <= today);
  return {
    count: week.length,
    minutes: Math.round(week.reduce((sum, e) => sum + e.minutes, 0)),
    days: new Set(week.map(e => e.date)).size,
  };
}

export function upcomingSession(today: string, planned: PlannedWorkout[], plans: (GeneratedPlanSchedule | null)[]) {
  const upcoming: { date: string; title: string; sport: JournalSport; day?: DayPrescription }[] =
    planned.map(p => ({ date: p.date, title: p.split || p.style || 'Workout', sport: 'workout' }));
  for (const plan of plans) {
    for (const week of plan?.weeks ?? []) {
      for (const day of week.days) {
        if (day.is_rest || day.activity_type === 'rest') continue;
        const sport = day.activity_type === 'run' ? 'run' : 'workout';
        upcoming.push({ date: day.date, title: day.session_type || day.style || (sport === 'run' ? 'Run' : 'Workout'), sport, day });
      }
    }
  }
  return upcoming.filter(s => s.date > today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}
