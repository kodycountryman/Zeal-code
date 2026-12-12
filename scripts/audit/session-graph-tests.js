// Session graphs: which heart rate readings are drawn, zones, recovery, and pace over time.
const { require: req } = require('./harness.js');
const { sessionHeart, maxHeartRateFor } = req('services/heartSeries.ts');
const { computeZonesFromSamples } = req('utils/hrZones.ts');
const { paceOverTime } = req('services/runPaceSeries.ts');

let failures = 0;
const check = (ok, label) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
};

const start = 1_000_000_000;
const end = start + 600_000;
const every5 = (from, to, bpm, sourceName = 'Zepp') => {
  const out = [];
  for (let t = from; t <= to; t += 5000) out.push({ t, bpm: bpm(t), sourceName });
  return out;
};

check(maxHeartRateFor(30) === 190 && maxHeartRateFor(40) === 180 && maxHeartRateFor(null) === 190, 'max heart rate is 220 minus age, else 190');

const readings = every5(start, end, (t) => (t < start + 300_000 ? 130 : 175));
const heart = sessionHeart([...readings, { t: start + 7000, bpm: 60, sourceName: 'Other' }], start, end);
check(heart.samples.length === readings.length, 'every reading is kept, from one source only');
check(heart.average === 153 && heart.max === 175, 'average and max come from the readings');
check(sessionHeart(readings.slice(0, 5), start, end).samples.length === 0, 'a few background readings draw nothing');
check(heart.recovery === null, 'no recovery without readings after the finish');

const after = every5(end + 5000, end + 150_000, (t) => (t < end + 90_000 ? 150 : 125));
const recovered = sessionHeart([...readings, ...after], start, end).recovery;
check(recovered && recovered.atFinish === 175 && recovered.afterOne === 150 && recovered.afterTwo === 125, 'recovery reads 1 and 2 minutes after the finish');

const zones = computeZonesFromSamples(heart.samples, end, 190);
check(zones.length === 5 && zones[0].label.startsWith('VO'), 'all five zones, hardest first');
check(zones.reduce((n, z) => n + z.durationSeconds, 0) === 600, 'zone times add up to the session');

// A run north: 3 minutes at 3 m/s, 1 minute walking at 1.3 m/s, 3 more minutes running, a 4 minute pause, 2 minutes.
const route = [];
let t = start;
let meters = 0;
const add = () => route.push({ latitude: 40 + meters / 111_195, longitude: -80, timestamp: t, altitude: null });
add();
for (const [seconds, speed] of [[180, 3], [60, 1.3], [180, 3]]) {
  for (let s = 0; s < seconds; s += 5) { t += 5000; meters += speed * 5; add(); }
}
t += 240_000; add();
for (let s = 0; s < 120; s += 5) { t += 5000; meters += 15; add(); }
const pace = paceOverTime(route, start, t);
const walking = pace.stretches.flat().find((p) => Math.abs(p.at - 210_000) < 3000);
const running = pace.stretches.flat().find((p) => Math.abs(p.at - 90_000) < 3000);
check(Math.abs(1 / walking.pace - 1.3) < 0.1 && Math.abs(1 / running.pace - 3) < 0.1, 'a one minute walk break shows at its own pace');
check(pace.stretches.length === 2, 'a pause breaks the line');
check(pace.duration === t - start, 'the time axis spans the run, like the heart rate graph');

console.log(failures ? `\n${failures} FAILED` : '\nAll session graph checks passed');
process.exit(failures ? 1 : 0);
