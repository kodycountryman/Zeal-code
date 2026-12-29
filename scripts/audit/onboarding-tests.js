// The line that runs through sign-up. Run: node scripts/audit/onboarding-tests.js [--draw file.html]
const { require: req } = require('./harness.js');
const L = req('components/onboarding/lineShapes.ts');
const { TRAINING_GOAL_KEYS } = req('constants/fitnessGoals.ts');
const { SIDES, SIDE_LABEL, RUNNING_GOAL_KEYS, RUNS_NOW } = req('constants/sides.ts');
const { EQUIPMENT_SETUP_OPTIONS } = req('mocks/equipmentData.ts');
let failures = 0;
const check = (ok, label) => { if (!ok) failures += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); };
const shapes = {
  Flat: L.FLAT, Logo: L.LOGO, ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`${n} beats`, L.beats(n)])),
  ...Object.fromEntries(TRAINING_GOAL_KEYS.map((g) => [g, L.goalShape(g)])),
  ...Object.fromEntries(['beginner', 'intermediate', 'advanced'].map((l) => [l, L.levelShape(l)])),
  ...Object.fromEntries(EQUIPMENT_SETUP_OPTIONS.map((o) => [o.label, L.setupShape(o.key)])),
  'First weights': L.FIRST_WEIGHTS, Ready: L.READY,
};
// The running side reuses a few of the lifting shapes, so its answers only have to differ from each other.
const answers = {
  'Lift, run or both': SIDES.map((k) => [SIDE_LABEL[k], L.sideShape(k)]),
  'Running goal': RUNNING_GOAL_KEYS.map((g) => [`Running: ${g}`, L.runningGoalShape(g)]),
  'Runs now': RUNS_NOW.map((r) => [`Runs now: ${r}`, L.runsNowShape(r)]),
  'Finished card': [['Ready, lifting', L.readyShape('lift')], ['Ready, running', L.readyShape('run')], ['Ready, both', L.readyShape('both')]],
};
const drawn = [...Object.entries(shapes), ...Object.values(answers).flat()];
for (const [name, s] of drawn) {
  const ys = s.filter((_, i) => i % 2);
  check(s && s.length === L.LINE_POINTS * 2 && s.every(Number.isFinite), `${name}: every point is there`);
  check(s[0] < -200 && s[s.length - 2] > 400, `${name}: runs off both edges`);
  check(Math.max(...ys) <= 60.01 && Math.min(...ys) >= -42, `${name}: fits its space`);
}
check(L.UNDRAWN.length === L.LINE_POINTS * 2, 'the undrawn line has the same points');
check(new Set(Object.values(shapes).map(String)).size === Object.keys(shapes).length, 'every answer draws its own shape');
for (const [question, list] of Object.entries(answers)) check(new Set(list.map(([, s]) => String(s))).size === list.length, `${question}: every answer draws its own shape`);
const at = process.argv.indexOf('--draw');
if (at > 0) {
  const cell = ([name, s]) => `<figure><svg viewBox="-10 -66 220 112">${`<path d="M${s.reduce((d, v, i) => d + (i % 2 ? `${(-v).toFixed(1)} ` : `${v.toFixed(1)},`), '')}"/>`}</svg><figcaption>${name}</figcaption></figure>`;
  require('fs').writeFileSync(process.argv[at + 1], `<style>body{background:#05070F;color:#A9B4CC;font:14px system-ui;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:12px}figure{margin:0;text-align:center}path{fill:none;stroke:#89BFFF;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}</style>${drawn.map(cell).join('')}`);
}
console.log(failures ? `\n${failures} failed` : '\nall onboarding checks passed');
process.exit(failures ? 1 : 0);
