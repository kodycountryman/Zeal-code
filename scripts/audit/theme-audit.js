#!/usr/bin/env node
// Design-system guard. Counts hardcoded UI values outside theme/ and fails if any file got WORSE
// than the saved baseline (or a new file has any). The baseline can only go down.
//
//   npm run audit:theme            check against the baseline
//   npm run audit:theme -- --update   rewrite the baseline (only after migrating, never to hide new violations)
//
// What counts: raw hex colors, rgba(...), borderRadius: N, fontSize: N, Alert.alert(.
// Scanned: app/, components/, context/ (theme/ and constants/ shims are exempt).

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BASELINE = path.join(__dirname, 'theme-baseline.json');
const DIRS = ['app', 'components', 'context'];
const EXT = new Set(['.ts', '.tsx']);

const RULES = {
  hex: /#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b(?![0-9A-Fa-f])/g,
  rgba: /rgba?\(/g,
  radius: /borderRadius:\s*\d/g,
  fontSize: /fontSize:\s*\d/g,
  alert: /Alert\.alert\(/g,
};

function walk(dir, out) {
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    if (name.name === 'node_modules' || name.name.startsWith('.')) continue;
    const full = path.join(dir, name.name);
    if (name.isDirectory()) walk(full, out);
    else if (EXT.has(path.extname(name.name))) out.push(full);
  }
}

function countFile(file) {
  const src = fs.readFileSync(file, 'utf8')
    // ignore line comments so notes like "#fff in docs" do not count
    .split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*')).join('\n');
  const counts = {};
  let total = 0;
  for (const [k, re] of Object.entries(RULES)) {
    const n = (src.match(re) || []).length;
    if (n) { counts[k] = n; total += n; }
  }
  return total ? { total, ...counts } : null;
}

const files = [];
for (const d of DIRS) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d), files);

const current = {};
for (const f of files) {
  const rel = path.relative(ROOT, f);
  const c = countFile(f);
  if (c) current[rel] = c;
}

const sum = (obj) => Object.values(obj).reduce((a, v) => a + v.total, 0);

if (process.argv.includes('--update')) {
  fs.writeFileSync(BASELINE, JSON.stringify(current, null, 1) + '\n');
  console.log(`[theme-audit] baseline written: ${Object.keys(current).length} files, ${sum(current)} hardcoded values`);
  process.exit(0);
}

if (!fs.existsSync(BASELINE)) {
  console.error('[theme-audit] no baseline. Run: npm run audit:theme -- --update');
  process.exit(1);
}
const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));

const worse = [];
for (const [file, c] of Object.entries(current)) {
  const b = base[file];
  if (!b) worse.push(`${file}: new file with ${c.total} hardcoded values (${fmt(c)})`);
  else if (c.total > b.total) worse.push(`${file}: ${b.total} -> ${c.total} (${fmt(c)})`);
}

function fmt(c) {
  return Object.entries(c).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${v}`).join(', ');
}

const baseTotal = sum(base);
const curTotal = sum(current);
if (worse.length) {
  console.error('[theme-audit] FAIL: new hardcoded values outside theme/. Use tokens from @/theme (see theme/README.md):');
  worse.forEach((w) => console.error('  ' + w));
  process.exit(1);
}
console.log(`[theme-audit] ok: ${curTotal} hardcoded values (baseline ${baseTotal}${curTotal < baseTotal ? `, ${baseTotal - curTotal} fewer: run with --update to lock it in` : ''})`);
