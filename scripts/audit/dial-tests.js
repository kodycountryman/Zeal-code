// Focus mode's dial: stepping values, the ring's pieces (Phase 58).
// Run: npm run audit:dial
const { require: req } = require('./harness.js');
const D = req('services/dialFocus.ts');

let failures = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` · got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};
const fives = [0, 5, 10, 15, 20];

// ── Stepping
eq('one step up', D.stepValue(fives, 10, 1), 15);
eq('one step down', D.stepValue(fives, 10, -1), 5);
eq('stops at the top', D.stepValue(fives, 15, 9), 20);
eq('stops at the bottom', D.stepValue(fives, 5, -9), 0);
eq('a value between entries goes up to the next one', D.stepValue(fives, 12, 1), 15);
eq('a value between entries goes down to the one below', D.stepValue(fives, 12, -1), 10);
eq('no steps changes nothing', D.stepValue(fives, 12, 0), 12);

// ── The ring
const three = D.ringPieces([['a'], ['b'], ['c']]);
eq('three sets, three pieces', three.map((p) => p.key), ['a', 'b', 'c']);
eq('pieces stay inside the circle and never overlap', three.every((p, i) => p.start >= 0 && p.end <= 360 && p.end > p.start && (i === 0 || p.start > three[i - 1].end)), true);
const superset = D.ringPieces([['a1', 'b1'], ['a2', 'b2']]);
eq('a superset splits each round', superset.length, 4);
eq('the gap inside a round is narrower than between rounds', superset[1].start - superset[0].end < superset[2].start - superset[1].end, true);
eq('one set still draws', D.ringPieces([['a']]).length, 1);
eq('many sets still have length', D.ringPieces(Array.from({ length: 30 }, (_, i) => [String(i)])).every((p) => p.end > p.start), true);
eq('nothing gives nothing', D.ringPieces([]), []);

// ── Tapping the ring (a 300-wide dial: top, right and bottom of the band)
eq('top right is the first set', D.pieceAt(three, 252, 68, 300), 'a');
eq('bottom is the second', D.pieceAt(three, 150, 290, 300), 'b');
eq('top left is the third', D.pieceAt(three, 48, 68, 300), 'c');
eq('the face is not the ring', D.pieceAt(three, 150, 150, 300), null);
eq('a smaller dial scales', D.pieceAt(three, 100, 194, 200), 'b');

// ── Long circuits show three
eq('three fit', D.stackWindow(3, 2), [0, 3]);
eq('the first of five', D.stackWindow(5, 0), [0, 3]);
eq('the middle of five', D.stackWindow(5, 2), [1, 4]);
eq('the last of five', D.stackWindow(5, 4), [2, 5]);

process.exit(failures ? 1 : 0);
