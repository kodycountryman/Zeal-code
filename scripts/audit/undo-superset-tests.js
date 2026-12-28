// Unlogging a set, dropping one exercise on another, and changing today's split (Phase 55).
// Run: npm run audit:undo
const { require: req } = require('./harness.js');
const R = req('services/setRecords.ts');
const G = req('services/supersets.ts');
const S = req('services/splitCycle.ts');
const { planSession, groupWorkout } = req('services/workoutSession.ts');
const { WORKOUT_SESSION_CONFIG } = req('services/workoutConfig.ts');

let failures = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` · got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// ── Records come and go with the set
const best = (type, value, exerciseName = 'Bench') => ({ exerciseName, type, value, date: '2026-12-01', sessionId: 'a' });
const history = [best('weight', 100), best('reps', 8), best('volume', 800)];
const beat = (weight, reps) => R.recordsBeaten('Bench', { weight, reps }, history, '2026-12-28');
eq('a heavier set beats the weight record', beat(105, 5).map((r) => r.type), ['weight']);
eq('the same set as the record beats nothing', beat(100, 8), []);
eq('a first-ever exercise beats nothing', R.recordsBeaten('Row', { weight: 200, reps: 20 }, history, '2026-12-28'), []);
eq('unlogging takes its records back', R.withoutRecords(beat(105, 9), beat(105, 9)), []);
eq('two sets with the same record: unlogging one keeps the other', R.withoutRecords([...beat(105, 5), ...beat(105, 5)], beat(105, 5)).length, 1);
eq("another exercise's record stays", R.withoutRecords([{ ...best('weight', 105, 'Row') }], beat(105, 5)).length, 1);

// ── Dropping one exercise on another
const ex = (id, groupId = null) => ({ id, name: id, sets: 3, reps: '10', rest: '90 sec', equipment: 'Barbell', muscleGroup: 'Chest', groupId, groupType: groupId ? 'superset' : null });
const shape = (list) => list.map((e) => `${e.id}${e.groupId ? `:${e.groupId}` : ''}`).join(' ');
const plain = ['a', 'b', 'c', 'd'].map((id) => ex(id));
eq('dropped lower down: sits right after the one it was dropped on', shape(G.pairUp(plain, 'a', 'c', 'g')), 'b c:g a:g d');
eq('dropped higher up: the same', shape(G.pairUp(plain, 'd', 'a', 'g')), 'a:g d:g b c');
eq('both are supersets', G.pairUp(plain, 'a', 'c', 'g').filter((e) => e.groupId).map((e) => e.groupType), ['superset', 'superset']);
eq('pulled out of a pair: the one left behind stands alone', shape(G.pairUp([ex('a', 'x'), ex('b', 'x'), ex('c')], 'a', 'c', 'g')), 'b c:g a:g');
eq('pulled out of three: the other two stay together', shape(G.pairUp([ex('a', 'x'), ex('b', 'x'), ex('e', 'x'), ex('c')], 'a', 'c', 'g')), 'b:x e:x c:g a:g');
eq('dropped on itself: nothing happens', shape(G.pairUp(plain, 'a', 'a', 'g')), 'a b c d');
eq('dropped on a superset: left to the join rule', shape(G.pairUp([ex('a'), ex('b', 'x'), ex('c', 'x')], 'a', 'b', 'g')), 'a b:x c:x');
eq('the list it came from is untouched', shape(plain), 'a b c d');

eq('undo knows the list by its order and pairs', [G.sameLayout(plain, plain.map((e) => ({ ...e, sets: 5 }))), G.sameLayout(plain, G.pairUp(plain, 'a', 'c', 'g'))], [true, false]);

const row = { top: 100, height: 60 };
eq("the middle of a row pairs, its edges move", [102, 112, 130, 142, 158].map((y) => G.overMiddle(y, row)), [false, false, true, true, false]);

// The session runs the new pair together: one of each, then rest.
const workout = { style: 'Strength', workout: G.pairUp(plain, 'a', 'c', 'g'), coreFinisher: [] };
const rows = (e) => Array.from({ length: e.sets }, (_, i) => ({ setNumber: i + 1, weight: 50, reps: 10, done: false }));
const steps = planSession(workout, rows, 0.5).allSteps.filter((s) => s.group.exercises.length === 2);
eq('groups', groupWorkout(workout).map((g) => g.exercises.length), [1, 2, 1]);
eq('the pair alternates', steps.map((s) => s.exercise.id).join(''), 'cacaca');
eq('no rest between the two, a rest after both', steps.slice(0, 2).map((s) => s.restAfterSec > 0), [false, true]);

// ── Changing today's split from the title
for (const style of Object.keys(WORKOUT_SESSION_CONFIG)) {
  const choices = S.todayChoices(style);
  eq(`${style}: the menu never says Auto`, choices.includes('Auto'), false);
  eq(`${style}: every choice is one the style builds`, choices.every((c) => S.matchSlot(style, c) === c), true);
}
eq('Strength days', S.todayChoices('Strength'), ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body']);
eq('Bodybuilding: whole splits are not a day', S.todayChoices('Bodybuilding'), ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body']);
eq('"Push Day" is Push', S.matchSlot('Strength', 'Push Day'), 'Push');
eq('Legs trains legs', S.splitMuscles('Strength', 'Legs').some((m) => /quad/i.test(m)) && !S.splitMuscles('Strength', 'Legs').some((m) => /chest|back/i.test(m)), true);
eq('a CrossFit format leaves muscles alone', S.splitMuscles('CrossFit', 'EMOM'), []);

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
