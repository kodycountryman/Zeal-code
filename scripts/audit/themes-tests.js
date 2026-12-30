// The picture themes read well on their own cards, and nothing about them reaches any other theme or Fun Mode.
// Run: npm run audit:themes
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { ROOT, require: req } = require('./harness.js');
// The tokens only ask React Native which phone this is.
const load = Module._load;
Module._load = (request, ...rest) => (request === 'react-native'
  ? { Platform: { OS: 'ios', Version: '27.0', select: (o) => o.ios }, StyleSheet: { create: (s) => s, hairlineWidth: 1 / 3 } }
  : load(request, ...rest));
const P = req('theme/packs.ts');
const { pictures } = req('theme/pictures.ts');
const { SEMANTIC, WHITE, WORKOUT_STYLE_COLORS } = req('theme/color.ts');
const { FUN_PACK } = req('theme/fun.ts');
const { PICTURE, pictureFrame } = req('services/themePicture.ts');

let bad = 0, n = 0;
const ok = (c, m) => { n += 1; if (!c) { bad += 1; console.log('  FAIL', m); } };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const reads = (a, b, least, what) => ok(contrast(a, b) >= least, `${what}: ${contrast(a, b).toFixed(2)}, needs ${least}`);

ok(pictures.length === 6, 'six picture themes');
ok(new Set(P.PACKS.map((p) => p.id)).size === P.PACKS.length, 'every theme has its own id');

const screen = fs.readFileSync(path.join(ROOT, 'components/ThemePicture.tsx'), 'utf8');
for (const pack of pictures) {
  const dark = pack.mode === 'dark';
  const c = P.resolveColors(dark, pack);
  const look = P.resolveLook(dark, pack);
  const at = (what) => `${pack.label}, ${what}`;
  // Cards, and drawers with their groups.
  for (const [where, ground] of [['card', c.card], ['drawer', look.drawer.sheet]]) {
    for (const key of ['text', 'textSecondary', 'textMuted']) reads(c[key], ground, 4.5, at(`${key} on ${where}`));
    reads(pack.accent, ground, 4.5, at(`accent on ${where}`));
    for (const key of Object.keys(SEMANTIC)) reads(c.status[key], ground, 4.5, at(`${key} on ${where}`));
  }
  // Fields: the main words.
  reads(c.text, c.cardSecondary, 4.5, at('text on field'));
  reads(c.textSecondary, c.cardSecondary, 4.5, at('textSecondary on field'));
  for (const style of Object.keys(WORKOUT_STYLE_COLORS)) {
    ok(!!look.styleHues[style], at(`${style} has a color`));
    reads(look.styleHues[style], c.card, 4.25, at(`${style} on card`));
  }
  reads(P.onFill(look), P.actionFill(look, pack.accent), 4.5, at('words on a button'));
  reads(P.onFill(look), pack.accent, 4.5, at('marks on the accent'));
  for (const kind of ['home', 'focus']) {
    const file = `assets/themes/${pack.id}-${kind}.jpg`;
    ok(fs.existsSync(path.join(ROOT, file)) && fs.statSync(path.join(ROOT, file)).size < 400 * 1024, at(`${kind} picture is there and small`));
    ok(screen.includes(`@/${file}`), at(`${kind} picture is listed`));
  }
}

// Every other theme, the plain ones and Fun Mode: the shared pieces take the values they always had.
for (const pack of [undefined, FUN_PACK, ...P.PACKS.filter((p) => !pictures.includes(p))]) {
  for (const dark of pack ? [pack.mode === 'dark'] : [true, false]) {
    const look = P.resolveLook(dark, pack);
    const c = P.resolveColors(dark, pack);
    const at = (what) => `${pack ? pack.label : dark ? 'Dark' : 'Light'}, ${what}`;
    ok(look.paint === null && look.background.id !== 'picture', at('no picture'));
    ok(look.styleHues === WORKOUT_STYLE_COLORS, at('style colors as before'));
    ok(Object.keys(SEMANTIC).every((k) => c.status[k] === SEMANTIC[k] && P.themedSignal(c, SEMANTIC[k]) === SEMANTIC[k]), at('signal colors as before'));
    ok(P.actionFill(look, '#123456') === '#123456' && P.onFill(look) === WHITE && P.onFill(look, '#654321') === '#654321', at('buttons as before'));
  }
}

// The picture covers every screen, and its light sits on the dial.
for (const [w, h] of [[375, 667], [375, 812], [390, 844], [402, 874], [430, 932], [440, 956]]) {
  for (const dial of [null, h * 0.38, h * 0.44, h * 0.5]) {
    const f = pictureFrame(w, h, dial);
    ok(f.left <= 0.01 && f.top <= 0.01 && f.left + f.width >= w - 0.01 && f.top + f.height >= h - 0.01, `covers ${w}x${h}, dial at ${dial}`);
    if (dial) ok(Math.abs(f.top + (PICTURE.dialY * f.width) / PICTURE.width - dial) < 0.01, `light on the dial at ${dial}, ${w}x${h}`);
  }
}

console.log(bad ? `themes: ${bad} of ${n} checks failed` : `themes: ${n} checks passed`);
process.exit(bad ? 1 : 0);
