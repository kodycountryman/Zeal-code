// The Coach's missed-day rules, over every library plan and every kind of custom plan, with
// 1, 3, 7 and 14 missed days, stopping on every day of the plan. Run: npm run audit:coach
// Split over a few processes, so the whole sweep takes seconds.
const PARTS = 4;
if (process.env.PART === undefined) {
  const { spawn } = require('child_process');
  const runs = Array.from({ length: PARTS }, (_, part) => new Promise((done) => {
    let out = '';
    const child = spawn(process.execPath, [__filename], { env: { ...process.env, PART: String(part) } });
    child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => { console.log(out.trim()); done(code); });
  }));
  Promise.all(runs).then((codes) => {
    const bad = codes.some(Boolean);
    console.log(bad ? 'Coach audit FAILED' : 'Coach audit passed');
    process.exit(bad ? 1 : 0);
  });
  return;
}
const { require: req } = require('./harness.js');
const coach = req('services/planCoach.ts');
const lib = req('services/planLibrary/index.ts');
const conv = req('services/planLibrary/toSchedule.ts');
const E = req('services/planEngine.ts');
const C = req('services/planConstants.ts');
const ev = req('services/eventPlans.ts');

const problems = new Map(); let checks = 0; const kinds = {};
const check = (ok, rule, where) => { checks += 1; if (!ok) { const p = problems.get(rule) ?? { n: 0, first: where() }; p.n += 1; problems.set(rule, p); } };
const START = '2027-01-04'; // A Monday.
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const daysOf = (s) => s.weeks.flatMap((w) => w.days);
const milesOf = (w) => w.days.filter((d) => d.activity_type === 'run' && !coach.isEventDay(d)).reduce((n, d) => n + (d.target_distance_miles ?? 0), 0);
const sig = (d) => `${d.activity_type}:${d.run_type ?? d.session_type}`;
const session = (d) => JSON.stringify({ ...d, date: 0, day_of_week: 0, week_number: 0 });
const streak = (list) => { let b = 0, r = 0; for (const t of list) { r = t ? r + 1 : 0; b = Math.max(b, r); } return b; };

// ── Every plan ──────────────────────────────────────────
const plans = [];
for (const p of lib.PLAN_LIBRARY) plans.push({ name: p.id, schedule: conv.buildCuratedSchedule(p, START) });
const custom = (name, make, extra = {}) => plans.push({ name, schedule: make(), ...extra });
for (const goal of ['build_muscle', 'fat_loss', 'improve_endurance']) for (const days of [2, 3, 4, 5, 6]) for (const split of ['Full Body', 'Upper / Lower', 'Push / Pull / Legs']) {
  custom(`${goal} ${days}d ${split}`, () => E.generateBuilderSchedule({
    goal, style: 'Strength', event: [], daysPerWeek: days, sessionDuration: 60, experienceLevel: 'intermediate', planLength: 8, startDate: START, trainingSplit: split }));
}
for (const cfg of Object.values(C.RUN_PLAN_CONFIGS)) for (const days of [3, 4, 5, 6]) {
  custom(`${cfg.id} ${days}d`, () => E.generateRunPlanSchedule({ goal: cfg.id, style: 'Running', event: cfg.event ? [cfg.event] : [], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: 'intermediate', planLength: cfg.defaultWeeks, startDate: START, trainingSplit: 'Running' }));
}
for (const days of [2, 3, 4, 5, 6, 7]) for (const split of ['Full Body', 'Upper / Lower', 'Push / Pull / Legs']) {
  custom(`hybrid ${days}d ${split}`, () => E.generateBuilderSchedule({ goal: 'hybrid_lift_run', style: 'Hybrid', event: [], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: 'intermediate', planLength: 12, startDate: START, trainingSplit: split }));
}
// Triathlons come from the library, so they have no custom plan.
for (const event of C.PLAN_EVENTS) for (const days of ev.EVENT_PLANS[event]?.days ?? []) {
  const raceDate = addDays(START, 12 * 7 - 1);
  custom(`${event} ${days}d dated`, () => E.generateBuilderSchedule({ goal: 'event_preparation', style: 'Strength', event: [event], daysPerWeek: days, sessionDuration: 60,
    experienceLevel: 'intermediate', planLength: 12, startDate: START, trainingSplit: 'Upper / Lower', raceDate }), { raceDate });
}

// ── The rules ───────────────────────────────────────────
for (const [index, { name, schedule, raceDate }] of plans.entries()) {
  if (index % PARTS !== Number(process.env.PART)) continue;
  const numbers = new Map(daysOf(schedule).map((d) => [new Date(`${d.date}T00:00:00Z`).getUTCDay(), d.day_of_week]));
  const days = daysOf(schedule);
  const training = days.filter((d) => !d.is_rest);
  const end = days.at(-1).date;
  const event = days.filter(coach.isEventDay).at(-1)?.date ?? raceDate;
  const planned = new Set(days.slice(1).map((d, i) => `${sig(days[i])}|${sig(d)}`));
  const cap = streak(days.map((d) => !d.is_rest));
  const before = JSON.stringify(schedule);
  for (const gentle of [false, true]) for (const missedFor of [1, 3, 7, 14]) for (const first of training) {
    const today = addDays(first.date, missedFor);
    if (today > end) continue;
    const completedDays = training.filter((d) => d.date < first.date).map((d) => d.date);
    const missedDays = training.filter((d) => d.date >= first.date && d.date < today).map((d) => d.date);
    // Seeing one swim logged is what makes a missing one count.
    const plan = { id: name, planLength: schedule.weeks.length, endDate: end, completedDays, missedDays, raceDate };
    const s = coach.coachSuggestion({ plan, schedule, today, gentle });
    const at = () => `${name}, stopped ${first.date} (week ${first.week_number}), ${missedFor} days${gentle ? ', gentle' : ''}: ${s?.kind} "${s?.title}"`;
    if (!s) {
      check(first.activity_type === 'cross_train' || (event && today > event), 'says something when a session was missed', at);
      continue;
    }
    kinds[`${missedFor}d ${s.kind}`] = (kinds[`${missedFor}d ${s.kind}`] ?? 0) + 1;
    check(!/undefined|NaN|null|\bAI\b/.test(s.title + s.reason) && s.title.length < 60, 'wording is complete', at);
    if (missedFor < 7) check(['move', 'drop'].includes(s.kind), 'under a week moves or drops', at);
    // A plan with an unloggable first day counts from the first day it can see.
    if (missedFor >= 7 && first.activity_type !== 'cross_train') check(event ? ['pick_up', 'carry_on'].includes(s.kind) : s.kind === (missedFor >= 14 ? 'restart_phase' : 'repeat_week'), 'a week repeats, two restart, a race picks up', at);
    check(JSON.stringify(schedule) === before, 'the plan passed in is never changed', at);
    if (!s.result) { check(['drop', 'carry_on'].includes(s.kind), 'only a drop or a taper changes nothing', at); continue; }

    check(!!s.done && !/undefined/.test(s.done), 'an accepted change says what was done', at);
    const next = s.result.schedule;
    const out = daysOf(next);
    check(out.every((d, i) => i === 0 || d.date === addDays(out[i - 1].date, 1)), 'every date once, in order', at);
    check(out.every((d) => numbers.get(new Date(`${d.date}T00:00:00Z`).getUTCDay()) === d.day_of_week), 'weekday matches the date', at);
    check(next.weeks.every((w, i) => w.week_number === schedule.weeks[0].week_number + i && w.days.every((d) => d.week_number === w.week_number)), 'weeks are numbered in order', at);
    check(s.result.endDate === out.at(-1).date && s.result.planLength === next.weeks.length, 'end date and length match the days', at);
    check(completedDays.every((d) => JSON.stringify(out.find((x) => x.date === d)) === JSON.stringify(days.find((x) => x.date === d))), 'finished days are never rewritten', at);
    check(!event || out.filter(coach.isEventDay).at(-1)?.date === event || (raceDate && out.at(-1).date === raceDate), 'the race stays on its date', at);
    check(!event || s.result.endDate === end, 'a race plan ends on the same day', at);
    check(s.result.missedDays.every((d) => !out.find((x) => x.date === d).is_rest), 'missed days are still sessions', at);
    check(s.result.moved.every(([, to]) => to >= today && !out.find((d) => d.date === to).is_rest), 'nothing moves into the past', at);

    if (s.kind === 'move') {
      check(s.result.moved.length > 0 && s.changes.some((c) => c.to), 'a move moves something', at);
      check(s.result.endDate === end, 'a move keeps the end date', at);
      next.weeks.forEach((w, i) => check(milesOf(w) <= milesOf(schedule.weeks[i]) + 0.01, 'a move never adds miles to a week', at));
      const lost = s.changes.filter((c) => !c.to && c.from >= today).map((c) => days.find((d) => d.date === c.from));
      check(lost.every((d) => coach.importance(d) === 1), 'only an easy session gives way', at);
      const movedTo = new Set(s.result.moved.map(([, to]) => to));
      const isMissed = new Set(missedDays);
      const real = out.map((d) => (d.is_rest || (isMissed.has(d.date) && d.date < today) ? null : d));
      real.forEach((d, i) => {
        const a = real[i - 1];
        if (!a || !d || (!movedTo.has(d.date) && !movedTo.has(a.date))) return;
        check(planned.has(`${sig(a)}|${sig(d)}`) || !coach.clash(a, d), 'no new hard run beside leg day, or same muscles twice', at);
        if (gentle && cap === 1) check(false, 'a health setting never adds back-to-back days', at);
      });
      check(streak(real.map(Boolean)) <= Math.max(cap, gentle ? 1 : 2), 'no longer run of days than the plan had', at);
      const count = (list) => list.filter(Boolean).length;
      const most = Math.max(...days.map((_, i) => count(days.slice(i, i + 7).map((d) => !d.is_rest))));
      check(Math.max(...real.map((_, i) => count(real.slice(i, i + 7)))) <= most + (gentle ? 0 : 1), 'at most one more session in seven days than the plan had', at);
    } else {
      // Weeks after the gap are whole weeks of the original plan, and each builds on the last one trained.
      const known = new Set(days.map(session));
      check(out.filter((d) => d.date >= today && !d.is_rest).every((d) => known.has(session(d))), 'sessions are the plan\'s own', at);
      const nowAt = next.weeks.findIndex((w) => w.days.some((d) => d.date === today));
      // The most this person has trained, or would have by then in the plan as written.
      const trained = schedule.weeks.slice(0, first.week_number).map(milesOf);
      let best = Math.max(0, ...trained);
      next.weeks.slice(nowAt + 1).forEach((w) => {
        const m = milesOf(w);
        if (best) check(m <= Math.max(best * 1.2, best + 3) + 0.01, 'weekly miles never jump after the gap', () => `${at()} ${best.toFixed(1)} to ${m.toFixed(1)} mi`);
        best = Math.max(best, m);
      });
      if (s.kind === 'repeat_week') check(s.result.endDate === addDays(end, 7), 'a repeated week ends the plan one week later', at);
      if (s.kind === 'restart_phase') {
        const phase = schedule.weeks.find((w) => w.week_number === first.week_number).phase;
        if (first.activity_type !== 'cross_train') check(next.weeks[nowAt].phase === phase, 'a restart begins in the same phase', at);
        check(s.result.endDate > end, 'a restart ends later', at);
      }
    }
    // Once answered it stays quiet until something else is missed, and after accepting nothing is left over.
    const answered = { ...plan, coachAnsweredOn: today };
    check(coach.coachSuggestion({ plan: answered, schedule, today, gentle }) === null, 'one card a day', at);
    const accepted = { ...answered, ...s.result, missedDays: s.result.missedDays };
    const tomorrow = addDays(today, 1);
    const doneToday = { ...accepted, completedDays: [...completedDays, today] };
    if (tomorrow <= s.result.endDate) check(coach.coachSuggestion({ plan: doneToday, schedule: next, today: tomorrow, gentle }) === null, 'quiet the day after an accepted change', at);
  }
}

// ── A lifting plan and a run plan together ──────────────
if (process.env.PART === '0') {
  const lifting = plans.filter((p) => /^(strength|bb)-|^build_muscle/.test(p.name));
  const running = plans.filter((p) => /^run/.test(p.name));
  for (const a of lifting) for (const b of running.filter((_, i) => i % 4 === 0)) for (const [mine, other] of [[a, b], [b, a]]) {
    const days = daysOf(mine.schedule);
    const theirs = new Map(daysOf(other.schedule).map((d) => [d.date, d]));
    for (const first of days.filter((d) => !d.is_rest).slice(0, 12)) for (const missedFor of [1, 3]) {
      const today = addDays(first.date, missedFor);
      const s = coach.coachSuggestion({ schedule: mine.schedule, other: other.schedule, today, plan: { id: 'x', planLength: 8, endDate: days.at(-1).date,
        completedDays: days.filter((d) => !d.is_rest && d.date < first.date).map((d) => d.date) } });
      for (const [, to] of s?.result?.moved ?? []) {
        const d = daysOf(s.result.schedule).find((x) => x.date === to);
        check([-1, 0, 1].every((n) => { const o = theirs.get(addDays(to, n)); return !o || !coach.hardClash(d, o); }), 'nothing lands beside the other plan\'s hard run or leg day', () => `${mine.name} with ${other.name}, ${today}: ${s.title}`);
      }
    }
  }
}

// ── Cases worked out by hand ────────────────────────────
const eq = (got, want, what) => check(got === want, `${what}: wanted ${want}, got ${got}`, () => what);
const day = (date, o) => ({ day_of_week: new Date(`${date}T00:00:00Z`).getUTCDay(), week_number: 1, date, phase: 'build', style: 'Strength', session_type: '', target_duration: 60,
  volume_modifier: 1, intensity_modifier: 1, is_rest: !o, rest_suggestion: '', notes: '', is_deload_week: false, activity_type: o ? 'strength' : 'rest', ...o });
const weekOf = (sessions, n = 1) => ({ week_number: n, phase: 'build', phase_week: { week_number: n }, is_deload: false, notes: '', days: sessions.map((o, i) => day(addDays(START, (n - 1) * 7 + i), o && { ...o, week_number: n })) });
const make = (...weeks) => ({ weeks: weeks.map((w, i) => weekOf(w, i + 1)), total_training_days: 0, total_rest_days: 0, phases_used: ['build'] });
const lift = (t) => ({ session_type: t });
const run = (t, mi) => ({ activity_type: 'run', style: 'Running', run_type: t, session_type: t === 'long_run' ? 'Long Run' : t === 'easy' ? 'Easy Run' : 'Tempo', target_distance_miles: mi });
const ask = (schedule, today, extra = {}, more = {}) => coach.coachSuggestion({ schedule, today, plan: { id: 'x', planLength: schedule.weeks.length, endDate: daysOf(schedule).at(-1).date, completedDays: [], missedDays: [], ...extra }, ...more });
const Mon = START, Tue = addDays(START, 1), Wed = addDays(START, 2), Thu = addDays(START, 3), Fri = addDays(START, 4), Sat = addDays(START, 5), Sun = addDays(START, 6);
const upperLower = [lift('Upper'), null, lift('Lower'), null, lift('Upper'), null, null];
eq(ask(make(upperLower, upperLower), Tue)?.title, 'Move Upper to today', 'a missed lift goes to the free next day');
const full = [lift('Full Body A'), null, lift('Full Body B'), null, lift('Full Body C'), null, null];
const slid = ask(make(full, full), Thu, { completedDays: [Mon] });
eq(slid?.result && daysOf(slid.result.schedule).slice(3, 7).map((d) => d.session_type || '-').join(), 'Full Body B,-,Full Body C,-', 'full body days slide to keep a day between');
const runs = [run('easy', 3), null, run('tempo', 4), null, run('easy', 3), null, run('long_run', 8)];
eq(ask(make(runs, runs), addDays(Mon, 7), { completedDays: [Mon, Wed, Fri] })?.kind, 'drop', 'a long run is not carried into the next week\'s miles');
const packed = [lift('Push'), lift('Pull'), run('long_run', 8), run('easy', 3), lift('Legs'), null, null];
const longFirst = ask(make(packed, packed), Thu, { completedDays: [Mon, Tue] });
eq(longFirst?.kind, 'move', 'a missed long run finds a place');
const easyWeek = [run('easy', 3), run('tempo', 4), null, run('easy', 3), run('tempo', 4), null, run('long_run', 8)];
eq(ask(make(easyWeek, easyWeek), Tue)?.changes.some((c) => c.from > Mon && !c.to) ?? false, false, 'an easy run never replaces an easy run');
eq(ask(make(upperLower, upperLower), Tue, { pausedAt: Mon }), null, 'a paused plan is left alone');
eq(ask(make(upperLower, upperLower), Tue, { is75Hard: true }), null, '75 Hard is left alone');
eq(ask(make(upperLower, upperLower), Tue, { completedDays: [Mon] }), null, 'nothing missed, nothing said');
const swims = [{ activity_type: 'cross_train', curated_kind: 'swim', session_type: 'Swim' }, null, null, null, null, null, null];
eq(ask(make(swims, swims), Tue), null, 'a swim the app cannot see is not a missed day');
eq(ask(make(runs, runs), Tue, {}, { runDates: new Set([Mon]) }), null, 'a logged run counts as done on a run plan');
{
  // Skips are not shown on Home, so the plan screen has to give the reason.
  const input = (schedule, other) => ({ schedule, other, today: Tue, plan: { id: 'x', planLength: 2, endDate: daysOf(schedule).at(-1).date, completedDays: [], missedDays: [Mon] } });
  const legs = make([lift('Lower'), null, null, null, null, null, null], [lift('Lower'), null, null, null, null, null, null]);
  const busy = make(Array(7).fill(null).map(() => run('long_run', 8)), Array(7).fill(null).map(() => run('long_run', 8)));
  const skip = coach.coachSuggestion(input(legs, busy));
  eq(skip?.result, undefined, 'a leg day with hard runs all week is skipped');
  eq(coach.missedNote(input(legs, busy), true, false), skip?.reason, 'the plan screen gives the reason for a skip');
  eq(/suggestion on Home/.test(coach.missedNote(input(legs), true, true)), true, 'the plan screen points to Home when a card is there');
  eq(/suggestion on Home/.test(coach.missedNote(input(legs), true, false)), false, 'and does not when it is not');
}
const twoLegs = [lift('Lower'), null, null, null, null, null, null];
const longTue = [null, null, run('long_run', 8), null, null, null, null];
eq(ask(make(twoLegs, twoLegs), Tue, {}, { other: make(longTue, longTue) })?.changes[0].to, Fri, 'leg day waits until the run plan\'s long run is clear');
eq(ask(make(upperLower, upperLower), Tue, {}, { workoutDates: new Set([Mon]) }), null, 'a lift logged by hand counts as done');
eq(ask(make(upperLower, upperLower), Tue, {}, { runDates: new Set([Mon]) })?.kind, 'move', 'a run does not count as the lift');
eq(coach.missedYesterday({ schedule: make(upperLower), today: Tue, plan: { id: 'x', planLength: 1, endDate: Sun } })?.session_type, 'Upper', 'free line names yesterday\'s session');
eq(coach.missedYesterday({ schedule: make(upperLower), today: Wed, plan: { id: 'x', planLength: 1, endDate: Sun } }), null, 'free line is gone the next day');
void Sat;

console.log(`part ${process.env.PART}: ${checks} checks`, JSON.stringify(kinds));
for (const [rule, p] of problems) console.log(`FAIL  ${rule}  x${p.n}\n      ${p.first}`);
process.exit(problems.size ? 1 : 0);
