// The split moves on by itself, and a day picked in Change Workout lasts one day (Phase 54).
// Run: npm run audit:splits
const { require: req } = require('./harness.js');
const S = req('services/splitCycle.ts');
const T = req('utils/training.ts');
const { WORKOUT_SESSION_CONFIG } = req('services/workoutConfig.ts');
const { SPLIT_TO_MUSCLES } = req('services/engineConstants.ts');

let failures = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` · got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const PPL = 'Push / Pull / Legs';
const UL = 'Upper / Lower';
const log = (date, split, extra = {}) => ({ date, split, workoutStyle: 'Strength', ...extra });
const next = (split, history, style = 'Strength', readiness = []) => T.todaysSplit(split, style, readiness, history);

// ── In order
eq('nothing done yet starts at Push', next(PPL, []), 'Push');
eq('after Push comes Pull', next(PPL, [log('2026-12-27', 'Push')]), 'Pull');
eq('after Pull comes Legs', next(PPL, [log('2026-12-27', 'Pull')]), 'Legs');
eq('after Legs comes Push', next(PPL, [log('2026-12-27', 'Legs')]), 'Push');
eq('days off do not move it', next(PPL, [log('2026-12-01', 'Pull')]), 'Legs');
eq('old "Pull Day" logs count', next(PPL, [log('2026-12-27', 'Pull Day')]), 'Legs');
eq('the newest date wins, whatever the list order', next(PPL, [log('2026-12-20', 'Legs'), log('2026-12-27', 'Pull')]), 'Legs');
eq('two in one day: the later one counts', next(PPL, [log('2026-12-27', 'Push', { startTime: '2026-12-27T08:00:00Z' }), log('2026-12-27', 'Pull', { startTime: '2026-12-27T18:00:00Z' })]), 'Legs');
eq('a full body day does not move it', next(PPL, [log('2026-12-27', 'Full Body'), log('2026-12-26', 'Push')]), 'Pull');
eq('an upper body day is followed by Legs', next(PPL, [log('2026-12-27', 'Upper')]), 'Legs');
eq('after Upper comes Lower', next(UL, [log('2026-12-27', 'Upper')]), 'Lower');
eq('after Lower comes Upper', next(UL, [log('2026-12-27', 'Lower')]), 'Upper');
eq('Upper / Lower knows Legs and Push', [next(UL, [log('2026-12-27', 'Legs')]), next(UL, [log('2026-12-27', 'Push')])], ['Upper', 'Lower']);

// ── Renamed or logged by hand: read the muscles
eq('a renamed back day', next(PPL, [log('2026-12-27', 'My Back Day', { muscleSetCounts: { Back: 9, Biceps: 6, Core: 3 } })]), 'Legs');
eq('a hand-logged leg day', next(PPL, [log('2026-12-27', '', { muscleGroups: ['Quads', 'Glutes'] })]), 'Push');
eq('a run or class with no muscles is skipped', next(PPL, [log('2026-12-27', '', { workoutStyle: 'HIIT' }), log('2026-12-26', 'Pull')]), 'Legs');
eq('cycling by hand is not a leg day', next(PPL, [log('2026-12-27', '', { workoutStyle: 'Cycling', muscleGroups: ['Quads'] }), log('2026-12-26', 'Push')]), 'Pull');

// ── Auto and single days
const tired = [{ name: 'Back', value: 20 }, { name: 'Biceps', value: 30 }, { name: 'Chest', value: 100 }, { name: 'Shoulders', value: 100 }, { name: 'Triceps', value: 100 }, { name: 'Quads', value: 100 }, { name: 'Hamstrings', value: 100 }, { name: 'Glutes', value: 100 }, { name: 'Calves', value: 100 }];
eq('Auto still goes by recovery', next('Auto', [], 'Strength', tired), 'Legs');
eq('a day picked by name stays that day', next('Pull', [log('2026-12-27', 'Pull')]), 'Pull');

// ── The setting
for (const [saved, want] of [['Push Day', PPL], ['Push', PPL], ['Pull', PPL], ['Legs', PPL], ['Push, Pull, Legs', PPL], ['Bro Split', PPL], ['Upper', UL], ['Lower', UL], ['Full Body', 'Full Body'], ['Auto', 'Auto'], [undefined, PPL]]) {
  eq(`Strength saved as ${saved}`, S.toSplitChoice('Strength', saved), want);
}
eq('HIIT has no Push / Pull / Legs', S.toSplitChoice('HIIT', PPL), 'Full Body');
eq('Seated Circuit is kept', S.toSplitChoice('Low-Impact', 'Seated Circuit'), 'Seated Circuit');
eq('CrossFit keeps its format', [S.toSplitChoice('CrossFit', 'AMRAP'), S.toSplitChoice('CrossFit', 'Push')], ['AMRAP', 'Auto']);
eq('one-day picks', ['Pull', 'Full Body', 'Auto'].map((d) => S.isOneDayPick('Strength', d)), [true, true, true]);
eq('kept picks', [S.isOneDayPick('CrossFit', 'AMRAP'), S.isOneDayPick('Low-Impact', 'Seated Circuit')], [false, false]);

// ── The title menu: whole splits as one pick each, then today's days of the split you follow
eq('Strength follows one of four', S.mySplitChoices('Strength'), ['Auto', PPL, UL, 'Full Body']);
eq('CrossFit picks a format, not a split', S.mySplitChoices('CrossFit'), []);
eq('days under Push / Pull / Legs', S.daysOf('Strength', PPL, 'Legs'), ['Push', 'Pull', 'Legs']);
eq('days under Upper / Lower', S.daysOf('Bodybuilding', UL, 'Upper'), ['Upper', 'Lower']);
eq('a one-off day stays listed', S.daysOf('Strength', PPL, 'Full Body'), ['Push', 'Pull', 'Legs', 'Full Body']);
eq('Full Body offers every day', S.daysOf('Strength', 'Full Body', 'Full Body'), S.todayChoices('Strength'));

// ── Every choice ends in a day the engine knows
for (const style of Object.keys(WORKOUT_SESSION_CONFIG)) {
  if (WORKOUT_SESSION_CONFIG[style].slot_is_format) continue;
  const bad = S.splitChoices(style).flatMap((c) => S.SPLIT_CYCLES[c] ?? [c]).filter((d) => d !== 'Auto' && !SPLIT_TO_MUSCLES[d]);
  eq(`${style}: every day exists`, bad, []);
}

if (failures) { console.error(`[split-cycle] ${failures} failed`); process.exit(1); }
console.log('[split-cycle] ok');
