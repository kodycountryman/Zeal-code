// SHARED UI: used by both plan builders. Edit here to change it everywhere. Tokens live in theme/.
// The race questions: when it is, and the times that set your training paces.
import React from 'react';
import { DateRow, FieldRow, GroupedSection, ListRow, MenuRow, OptionRow } from '@/components/drawers/GroupedList';
import { formatPace, formatRaceTime, paceTable, parseRaceTime, predictRaceSeconds, type RecentRun } from '@/services/runPaces';
import { earliestRaceDate, raceWindow, MAX_RACE_WEEKS } from '@/services/eventPlans';
import type { ExperienceLevel } from '@/services/planConstants';

const toDate = (s: string) => new Date(`${s}T12:00:00`);
const toStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pretty = (s: string) => toDate(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

interface DateProps {
  /** "Marathon", "Powerlifting Meet". */
  event: string;
  /** The first day the plan could start. */
  from: string;
  raceDate: string | null;
  onChange: (date: string | null) => void;
  /** Filled in when "I have a date" is picked. */
  suggestedWeeks: number;
  /** Fewer weeks than this gets a word of warning. */
  goodWeeks?: number;
}

export function RaceDateSection({ event, from, raceDate, onChange, suggestedWeeks, goodWeeks }: DateProps) {
  // Editing a plan that is under way: the day still has to be ahead.
  const today = toStr(new Date());
  const earliest = earliestRaceDate(from) > today ? earliestRaceDate(from) : today;
  const window = raceDate ? raceWindow(from, raceDate) : null;
  const footer = !window ? 'A plan needs at least 4 weeks.'
    : goodWeeks && window.weeks < goodWeeks ? `That's a short build. ${goodWeeks} weeks or more is better for this distance, so treat this one as a day to finish, not to race.`
      : window.weeks === MAX_RACE_WEEKS && window.startDate > from ? `Your plan is the last ${MAX_RACE_WEEKS} weeks before the day. Train as you like until it starts.`
        : 'The last week is light, so you show up fresh.';
  const suggest = () => {
    const d = toDate(from);
    d.setDate(d.getDate() + suggestedWeeks * 7 - 1);
    // Most races are on a Sunday.
    d.setDate(d.getDate() - d.getDay());
    onChange(toStr(d));
  };
  return (
    <GroupedSection title={`When is your ${event}?`} footer={footer}>
      <OptionRow label="I have a date" detail="Your plan ends on the day" selected={!!raceDate} onPress={() => { if (!raceDate) suggest(); }} />
      <OptionRow label="No date yet" selected={!raceDate} onPress={() => onChange(null)} />
      {raceDate ? (
        <DateRow label="Date" value={toDate(raceDate)} minimumDate={toDate(earliest)} onChange={(d) => { const s = toStr(d); onChange(s < earliest ? earliest : s); }} testID="race-date" />
      ) : null}
      {window ? <ListRow label="Plan" value={`${window.weeks} weeks, starts ${window.startDate === today ? 'today' : pretty(window.startDate)}`} /> : null}
    </GroupedSection>
  );
}

// ── Times ──────────────────────────────────────────────────────────────────

const RECENT_DISTANCES = [
  { title: '1 mile', miles: 1 },
  { title: '5K', miles: 3.107 },
  { title: '10K', miles: 6.214 },
  { title: 'Half marathon', miles: 13.1 },
  { title: 'Marathon', miles: 26.2 },
];

export interface RaceTimes {
  goal: string;
  recent: string;
  /** Index into the distances offered. */
  recentDistance: number;
}
export const NO_TIMES: RaceTimes = { goal: '', recent: '', recentDistance: 1 };

/** The typed times as the engine wants them. `valid` is false while something typed isn't a sensible time. */
export function readRaceTimes(times: RaceTimes, raceMiles: number | null): { valid: boolean; goalSeconds?: number; goalPace?: number; recentRun?: RecentRun } {
  const { miles } = RECENT_DISTANCES[times.recentDistance];
  const goalSeconds = raceMiles && times.goal.trim() ? parseRaceTime(times.goal, raceMiles) : undefined;
  const seconds = times.recent.trim() ? parseRaceTime(times.recent, miles) : undefined;
  return {
    valid: goalSeconds !== null && seconds !== null,
    goalSeconds: goalSeconds ?? undefined,
    goalPace: goalSeconds && raceMiles ? Math.round(goalSeconds / raceMiles) : undefined,
    recentRun: seconds ? { miles, seconds } : undefined,
  };
}

/** A saved plan's times, back in the form. */
export function timesFromPlan(plan: { targetRaceTimeSeconds?: number; recentRun?: RecentRun }): RaceTimes {
  const at = RECENT_DISTANCES.findIndex((d) => d.miles === plan.recentRun?.miles);
  return {
    goal: plan.targetRaceTimeSeconds ? formatRaceTime(plan.targetRaceTimeSeconds) : '',
    recent: plan.recentRun && at >= 0 ? formatRaceTime(plan.recentRun.seconds) : '',
    recentDistance: at >= 0 ? at : NO_TIMES.recentDistance,
  };
}

const example = (miles: number) => (miles > 20 ? '4:15:00' : miles > 10 ? '1:55:00' : miles > 5 ? '52:00' : miles > 2 ? '25:00' : '7:30');

export function RaceTimesSections({ times, onChange, raceMiles, level }: {
  times: RaceTimes; onChange: (t: RaceTimes) => void; raceMiles: number | null; level: ExperienceLevel;
}) {
  const read = readRaceTimes(times, raceMiles);
  const recent = RECENT_DISTANCES[times.recentDistance];
  const paces = paceTable({ level, raceMiles, goalPace: read.goalPace, recentRun: read.recentRun });
  const predicted = read.recentRun && raceMiles ? predictRaceSeconds(read.recentRun, raceMiles) : null;
  const farOff = !!predicted && !!read.goalSeconds && read.goalSeconds < predicted * 0.95;
  return (
    <>
      <GroupedSection
        title="A recent run or race (optional)"
        footer={read.recentRun || !times.recent.trim() ? 'Sets how fast your easy, tempo and interval runs are.' : "That time doesn't look right. Type it like 25:00 or 1:55:00."}
      >
        <MenuRow label="Distance" options={RECENT_DISTANCES.map((d) => ({ title: d.title }))} selectedIndex={times.recentDistance} onSelect={(i) => onChange({ ...times, recentDistance: i })} />
        <FieldRow label="Time" value={times.recent} onChangeText={(recentText) => onChange({ ...times, recent: recentText })} placeholder={example(recent.miles)} keyboardType="numbers-and-punctuation" autoCorrect={false} spellCheck={false} testID="recent-time" />
      </GroupedSection>
      {raceMiles ? (
        <GroupedSection
          title="Goal time (optional)"
          footer={times.goal.trim() && !read.goalSeconds ? "That time doesn't look right. Type it like 25:00 or 1:55:00."
            : farOff ? 'That goal is well ahead of your recent run. Your easy days stay at a pace you can handle now.'
              : 'Sets the pace of your race-pace runs.'}
        >
          <FieldRow label="Time" value={times.goal} onChangeText={(goal) => onChange({ ...times, goal })} placeholder={example(raceMiles)} keyboardType="numbers-and-punctuation" autoCorrect={false} spellCheck={false} testID="goal-time" />
          {predicted ? <ListRow label="Your recent run points to" value={`about ${formatRaceTime(predicted > 3600 ? Math.round(predicted / 60) * 60 : Math.round(predicted / 5) * 5)}`} /> : null}
        </GroupedSection>
      ) : null}
      <GroupedSection title="Your paces" footer={read.recentRun || read.goalPace ? undefined : 'From your experience level. Add a time to make them yours.'}>
        <ListRow label="Easy" value={`${formatPace(paces.easy.min).replace('/mi', '')} to ${formatPace(paces.easy.max)}`} />
        <ListRow label="Tempo" value={`${formatPace(paces.tempo.min).replace('/mi', '')} to ${formatPace(paces.tempo.max)}`} />
        {raceMiles ? <ListRow label="Race" value={formatPace(paces.race)} /> : null}
      </GroupedSection>
    </>
  );
}
