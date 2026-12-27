// The Run screen's light: sunrise and sunset land at the right time, and the light never jumps. Run: npm run audit:daylight
const { require: req } = require('./harness.js');
const D = req('services/daylight.ts');
let bad = 0, n = 0;
const ok = (c, m) => { n += 1; if (!c) { bad += 1; console.log('  FAIL', m); } };

// Known sunrise and sunset times (UTC), to within 5 minutes. The sun's middle is 0.83 degrees down at both.
const cross = (day, place, rising) => {
  const start = Date.parse(`${day}T00:00:00Z`) - place.longitude * 240000;
  let was = null;
  for (let m = 0; m <= 1440; m++) {
    const h = D.sunAt(new Date(start + m * 60000), place).height + 0.833;
    if (was !== null && (rising ? was < 0 && h >= 0 : was >= 0 && h < 0)) return new Date(start + m * 60000);
    was = h;
  }
  return null;
};
const NYC = { latitude: 40.7128, longitude: -74.006 }, LONDON = { latitude: 51.5074, longitude: -0.1278 }, SYDNEY = { latitude: -33.8688, longitude: 151.2093 };
for (const [name, place, day, rise, set] of [
  ['New York, June', NYC, '2026-06-21', '09:25', '00:31'],
  ['New York, December', NYC, '2026-12-21', '12:17', '21:32'],
  ['London, March', LONDON, '2026-03-20', '06:03', '18:14'],
  ['Sydney, December', SYDNEY, '2026-12-21', '18:41', '09:05'],
]) {
  for (const [rising, want] of [[true, rise], [false, set]]) {
    const got = cross(day, place, rising);
    const mins = got.getUTCHours() * 60 + got.getUTCMinutes(), [h, m] = want.split(':').map(Number);
    const off = Math.abs(((mins - h * 60 - m + 2160) % 1440) - 720);
    ok(off <= 5, `${name} ${rising ? 'sunrise' : 'sunset'}: got ${got.toISOString().slice(11, 16)}, want ${want}`);
  }
}

// A whole day, everywhere: the light moves in small steps, in order, and comes from the right side.
const ORDER = ['night', 'firstLight', 'sunrise', 'day', 'sunset', 'lastLight', 'night'];
const weight = (l) => { const w = {}; w[l.from] = 1 - l.mix; w[l.to] = (w[l.to] ?? 0) + l.mix; return w; };
for (const place of [NYC, LONDON, SYDNEY, { latitude: 0, longitude: 10 }, { latitude: 69.6, longitude: 18.9 }, { latitude: -77, longitude: 166 }]) {
  for (const day of ['2026-03-20', '2026-06-21', '2026-12-21']) {
    let was = null; const seen = [];
    for (let m = 0; m <= 1440; m++) {
      const l = D.daylightAt(new Date(Date.parse(`${day}T00:00:00Z`) - place.longitude * 240000 + m * 60000), place);
      ok(l.mix >= 0 && l.mix <= 1 && l.side >= 0 && l.side <= 1, 'in range');
      const w = weight(l);
      const top = Object.entries(w).sort((a, b) => b[1] - a[1])[0][0];
      if (seen[seen.length - 1] !== top) seen.push(top);
      // Near the poles the sun can pass south without setting, where morning turns to evening at low sun.
      if (was && Math.abs(place.latitude) < 60) for (const k of ORDER) ok(Math.abs((w[k] ?? 0) - (was[k] ?? 0)) < 0.06, `${place.latitude} ${day} minute ${m}: ${k} jumps`);
      was = w;
    }
    if (Math.abs(place.latitude) < 60) ok(JSON.stringify(seen) === JSON.stringify(ORDER), `${place.latitude} ${day}: goes ${seen.join(' > ')}`);
  }
}
ok(D.daylightAt(new Date('2026-06-21T10:00:00Z'), NYC).side > 0.8, 'morning light from the east (right)');
ok(D.daylightAt(new Date('2026-06-21T23:50:00Z'), NYC).side < 0.2, 'evening light from the west (left)');
ok(D.daylightAt(new Date(2026, 5, 21, 12, 30), null).to === 'day', 'no location: midday is day');
ok(D.daylightAt(new Date(2026, 5, 21, 1, 0), null).to === 'night', 'no location: 1 am is night');
console.log(bad ? `[daylight] ${bad} of ${n} checks failed` : `[daylight] ok: ${n} checks`);
process.exit(bad ? 1 : 0);
