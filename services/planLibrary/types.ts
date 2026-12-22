// Curated plan library: the shapes every hand-built plan is written in.
//
// A plan is fixed data: each week lists seven days (Day 1 to Day 7, counted
// from the day the user starts), and each day is either a rest day (null) or
// one set session. Nothing here is random; the same plan always gives the
// same days.
import type { RunType } from '@/services/planConstants';

export type PlanCategory =
  | 'strength'
  | 'bodybuilding'
  | 'hybrid'
  | 'running'
  | 'triathlon'
  | 'swim'
  | 'cycling'
  | 'walking';

export type PlanLevel = 'beginner' | 'intermediate' | 'advanced';

/** What a lifting plan needs. Endurance plans use 'none'. */
export type PlanEquipment = 'gym' | 'dumbbells' | 'none';

/** One lift on a lifting day. `id` is an exercise id from mocks/exerciseSchema.json. */
export interface LiftRx {
  id: string;
  sets: number;
  /** "5", "8-10", "30 sec", "AMRAP". */
  reps: string;
  /** Rest between sets, in seconds. */
  rest: number;
  note?: string;
  /** Percent of your estimated max: one number for every set, or one per set (5/3/1 weeks). */
  percent?: number | number[];
  /** Share of your usual weight for these reps (0.8 = 20% lighter). `percent` wins over it. */
  load?: number;
}

export type SessionKind = 'lift' | 'run' | 'swim' | 'bike' | 'walk' | 'brick' | 'mobility';

export interface IntervalSet {
  count: number;
  workSeconds?: number;
  workMeters?: number;
  recoverSeconds?: number;
  description: string;
}

export interface PlanSession {
  kind: SessionKind;
  /** Short name shown on Home and in the plan: "Lower A", "Tempo run". */
  title: string;
  /** About how long it takes. Lifting days are timed from their sets and rest (`liftTime.ts`). */
  minutes: number;
  /** One line on what to do: "4 mi easy, conversational (Zone 2)". */
  detail: string;
  /** Lifting days only. */
  lifts?: LiftRx[];
  /** The lifts are one circuit: sets are rounds, and the last lift's rest is the rest between rounds. */
  circuit?: boolean;
  /** Run, walk, bike and swim days. Miles for run, walk and bike; yards for swim. */
  distance?: number;
  /** Effort: "Easy", "Zone 2", "Tempo", "Race pace". */
  effort?: string;
  /** Run days: maps onto the Run tab's run types. */
  runType?: RunType;
  intervals?: { warmupMinutes?: number; cooldownMinutes?: number; sets: IntervalSet[] };
}

export type WeekPhase = 'Base' | 'Build' | 'Peak' | 'Deload' | 'Taper' | 'Race' | 'Test';

export interface PlanWeek {
  phase: WeekPhase;
  /** One line about the week ("Volume drops so you arrive fresh"). */
  note?: string;
  /** Exactly 7 entries, Day 1 to Day 7. null = rest day. */
  days: (PlanSession | null)[];
}

export interface CuratedPlan {
  id: string;
  category: PlanCategory;
  name: string;
  level: PlanLevel;
  weeks: number;
  daysPerWeek: number;
  /** One line: what you get from it. */
  goal: string;
  /** Two or three sentences for the plan page. */
  summary: string;
  /** Short bullets: who should pick this. */
  whoFor: string[];
  equipment: PlanEquipment;
  /** The middle session's length in minutes. `plan-library-check.js` holds it to the real days. */
  sessionMinutes: number;
  /** Race distance this plan builds to, if any ("5K", "Half Marathon", "Olympic triathlon"). */
  event?: string;
  /** Free users can start it (2 Strength plans and Couch to 5K). */
  free?: boolean;
  schedule: PlanWeek[];
}

export const CATEGORY_LABEL: Record<PlanCategory, string> = {
  strength: 'Strength',
  bodybuilding: 'Bodybuilding',
  hybrid: 'Hybrid',
  running: 'Running',
  triathlon: 'Triathlon / Ironman',
  swim: 'Swim',
  cycling: 'Cycling',
  walking: 'Walking / Hiking',
};

export const CATEGORY_ORDER: PlanCategory[] = [
  'strength', 'bodybuilding', 'hybrid', 'running', 'triathlon', 'swim', 'cycling', 'walking',
];

export const LEVEL_LABEL: Record<PlanLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export const EQUIPMENT_LABEL: Record<PlanEquipment, string> = {
  gym: 'Full gym',
  dumbbells: 'Dumbbells',
  none: 'No equipment',
};
