#!/usr/bin/env node
// Design-system guard. Fails on ANY hardcoded UI value outside theme/.
//
//   npm run audit:theme
//
// What counts: raw hex colors, rgba(...), borderRadius: N, fontSize: N, Alert.alert(.
// Scanned: app/, components/, context/ (theme/ is where values live).

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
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

const found = Object.entries(current);
if (found.length) {
  console.error('[theme-audit] FAIL: hardcoded values outside theme/. Use tokens from @/theme (see theme/README.md):');
  for (const [file, c] of found) {
    const what = Object.entries(c).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${v}`).join(', ');
    console.error(`  ${file}: ${what}`);
  }
  process.exit(1);
}
console.log(`[theme-audit] ok: ${files.length} files, 0 hardcoded values`);
