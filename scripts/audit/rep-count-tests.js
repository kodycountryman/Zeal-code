// Reps that count themselves: which lifts the watch tries to count, and the counter itself on made-up movement.
//
// The counter is Swift (targets/watch/Session/RepCounter.swift) and can't run here. This walks through the same steps
// with the numbers read from that file, so a change to a number is tried here first. A change to the steps has to be
// made in both. Made-up movement shows the steps make sense; only a real watch shows they are right.
const fs = require('fs');
const path = require('path');
const { require: req, ROOT } = require('./harness.js');
const { repFeel } = req('services/repFeel.ts');
let fails = 0;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) fails++; };

// ── Which lifts ──
const feel = (name, equipment = 'Barbell', muscleGroup = 'Chest', metric = 'reps') => repFeel({ name, equipment, muscleGroup, metric });
check(['Barbell Curl', 'Hammer Curl', 'Dumbbell Lateral Raise', 'Dumbbell Chest Fly', 'Skull Crusher', 'Cable Tricep Pushdown'].every((n) => feel(n, 'Dumbbell') === 'turn'), 'Curls, raises, flies and pushdowns go by the turn of the wrist');
check(['Barbell Bench Press', 'Standing Overhead Press', 'Barbell Bent-Over Row', 'Dumbbell Row', 'Face Pull'].every((n) => feel(n) === 'travel') && feel('Lat Pulldown', 'lat_pulldown_machine') === 'travel' && feel('Cable Seated Row', 'cable_machine') === 'travel', 'Presses, rows and pulldowns go by how fast the hand moves');
check(['Push-Up', 'Pull-Up', 'Dip', 'Barbell Back Squat', 'Conventional Deadlift', 'Leg Press', 'Lying Leg Curl', 'Standing Calf Raise', 'Hanging Leg Raise', 'Machine Chest Press', 'Back Extension', 'Dumbbell Shrug', 'Renegade Row', 'Walking Lunge', 'Ring Row', 'TRX Row'].every((n) => feel(n) === null), 'Push-ups, legs, machines and planted hands are set by hand');
check(feel('Shoulder Press', 'shoulder_press_machine') === null && feel('Curl', 'Dumbbell', 'hamstrings') === null, 'A machine or a leg lift by its details, whatever its name');
check(feel('Barbell Curl', 'Barbell', 'Biceps', 'hold') === null, 'A hold has no reps');

// ── The counter ──
const swift = fs.readFileSync(path.join(ROOT, 'targets/watch/Session/RepCounter.swift'), 'utf8');
const value = (name) => Number(swift.match(new RegExp(`static let ${name} = ([\\d.]+)`))[1]);
const tuning = (name) => { const [, a, b, c, d] = swift.match(new RegExp(`static let ${name} = Tuning\\(smallest: ([\\d.]+), back: ([\\d.]+), smooth: ([\\d.]+), showsAt: (\\d)\\)`)); return { smallest: +a, back: +b, smooth: +c, showsAt: +d }; };
const quickest = value('quickest'), alike = value('alike'), forget = value('forget'), fade = value('fade');
const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const times = (a, k) => a.map((x) => x * k);
const len = (a) => Math.sqrt(a.reduce((n, x) => n + x * x, 0));
const median = (l) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : 0);

function counter(kind) {
  const t = tuning(kind);
  let count = 0, speed = [0, 0, 0], point = null, anchor, far, turnedAt = 0, last = null, turns = 0, swings = [];
  return {
    get shown() { return count >= 2 ? count : 0; },
    add(time, gravity, push) {
      const dt = Math.min(0.1, Math.max(0, time - (last ?? time)));
      last = time;
      let now = gravity;
      if (kind === 'travel') { speed = times(add(speed, times(push, 9.81 * dt)), Math.exp(-dt / fade)); now = speed; }
      if (!point) { point = anchor = far = now; turnedAt = time; return; }
      const at = add(point, times(sub(now, point), 1 - Math.exp(-dt / t.smooth)));
      point = at;
      if (len(sub(at, anchor)) > len(sub(far, anchor))) far = at;
      const swing = len(sub(far, anchor));
      const enough = Math.max(t.smallest * (kind === 'travel' && turns === 0 ? 0.6 : 1), median(swings) * alike);
      if (swing >= enough && len(sub(at, far)) >= swing * t.back && time - turnedAt >= quickest) {
        turns++; swings.push(swing); if (swings.length > 8) swings.shift();
        anchor = far; far = at; turnedAt = time;
        if (turns % 2 === t.showsAt) count++;
      } else if (count < 2 && time - turnedAt > forget) { turns = 0; count = 0; swings = []; anchor = far = at; turnedAt = time; }
    },
  };
}

// Made-up movement, 50 times a second, with a steady seed so every run is the same.
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
/** Where the hand is, 0 to 1, for each rep: [seconds up, held, down, rested, how much of the full way]. */
function path1(reps, lead = 1.5, tail = 2) {
  const out = Array(Math.round(lead * 50)).fill(0);
  for (const [up, top, down, bottom, full = 1] of reps) {
    for (let i = 1; i <= up * 50; i++) out.push(ease(i / (up * 50)) * full);
    for (let i = 0; i < top * 50; i++) out.push(full);
    for (let i = 1; i <= down * 50; i++) out.push((1 - ease(i / (down * 50))) * full);
    for (let i = 0; i < bottom * 50; i++) out.push(0);
  }
  return [...out, ...Array(Math.round(tail * 50)).fill(0)];
}
/** A curl: the forearm swings by `degrees`. */
function curl(where, degrees, noise = 0.03) {
  const c = counter('turn');
  where.forEach((p, i) => {
    const a = (p * degrees * Math.PI) / 180;
    c.add(i / 50, [Math.cos(a) + random() * noise, Math.sin(a) + random() * noise, 0.1 + random() * noise], [0, 0, 0]);
  });
  return c.shown;
}
/** A press: the hand travels `meters`, felt as acceleration. */
function press(where, meters, noise = 0.03) {
  const c = counter('travel');
  where.forEach((p, i) => {
    const before = where[Math.max(0, i - 1)], after = where[Math.min(where.length - 1, i + 1)];
    const a = ((after - 2 * p + before) * meters * 2500) / 9.81;
    c.add(i / 50, [0, 0, -1], [a * 0.8 + random() * noise, a * 0.6 + random() * noise, random() * noise]);
  });
  return c.shown;
}
const set = (n, rep) => path1(Array.from({ length: n }, () => rep));
const jitter = (n, [u, t, d, b]) => path1(Array.from({ length: n }, (_, i) => [u * (1 + random() * 0.4) * (1 + i * 0.05), t, d * (1 + random() * 0.4), b, 1 + random() * 0.2]));
const near = (got, want) => Math.abs(got - want) <= 1;

for (const [name, rep] of [['quick', [0.6, 0, 0.7, 0.1]], ['ordinary', [1, 0.2, 1.4, 0.2]], ['slow', [2, 0.5, 3, 0.5]]]) {
  const c = curl(set(8, rep), 120), p = press(set(8, rep), 0.45);
  check(c === 8, `${name} curls: 8 done, ${c} counted`);
  check(near(p, 8), `${name} presses: 8 done, ${p} counted`);
}
const uneven = [curl(jitter(12, [1, 0.2, 1.3, 0.2]), 110), press(jitter(12, [0.9, 0.2, 1.2, 0.3]), 0.4)];
check(uneven.every((n) => near(n, 12)), `Uneven reps that slow down: 12 done, ${uneven.join(' and ')} counted`);
const paused = path1([...Array(5).fill([1, 0.2, 1.3, 0.2]), [1, 0.2, 1.3, 5], ...Array(3).fill([1.2, 0.2, 1.4, 0.2])]);
check(near(curl(paused, 120), 9) && near(press(paused, 0.45), 9), 'A breather in the middle keeps the count');
check(curl(set(8, [1, 0.1, 1.2, 0.1]), 55) >= 7, 'A raise turns the wrist less and still counts');
check(curl(path1([]), 120) === 0 && press(path1([], 20), 0.45) === 0, 'Standing still counts nothing');
check(curl(path1([[0.8, 0.1, 0.8, 6]]), 100) === 0, 'Lifting an arm once, to look at the watch, shows nothing');
const walk = Array.from({ length: 1000 }, (_, i) => (1 + Math.sin(i / 50 * 2 * Math.PI * 0.95)) / 2);
check(curl(walk, 25) === 0, 'An arm swinging on the way to the bar shows nothing');
const shaky = Array.from({ length: 600 }, () => 0.5 + random() * 0.2);
check(curl(shaky, 60, 0.1) === 0, 'A shaking hand shows nothing');
check(curl([...set(8, [1, 0.2, 1.3, 0.2]), ...path1(Array(4).fill([0.4, 0, 0.4, 0.1, 0.3]))], 120) === 8, 'Fidgeting after the last rep adds nothing');

process.exit(fails ? 1 : 0);
