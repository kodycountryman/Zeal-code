// Flags surfaces that skip the shared look-alike glass (theme/surface.ts + components/ui/SurfaceLayers.tsx).
// Run: npm run audit:surfaces
//
// One look for every phone without real glass: only the shared pieces may draw it. Each entry below is a
// known exception with its reason. A new use anywhere else fails the check; so does an entry no longer needed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['app', 'components', 'modules'];

const RULES = [
  {
    name: "an import from 'expo-blur'",
    pattern: /from ['"]expo-blur['"]/g,
    fix: 'Use components/ui/Blur (backdrops) or GlassView (surfaces).',
    allowed: {
      'components/ui/Blur.tsx': [1, 'the shared backdrop blur'],
      'modules/zeal-glass-view/src/index.tsx': [1, 'real-device fallback inside the shared GlassView'],
    },
  },
  {
    name: "an import from 'expo-glass-effect'",
    pattern: /require\(['"]expo-glass-effect['"]\)|from ['"]expo-glass-effect['"]/g,
    fix: 'Use GlassView from modules/zeal-glass-view.',
    allowed: { 'modules/zeal-glass-view/src/index.tsx': [1, 'the shared GlassView'] },
  },
  {
    name: '<GlassEdge',
    pattern: /<GlassEdge[\s>/]/g,
    fix: 'Use components/ui/SurfaceLayers (look-alike) or GlassCard.',
    allowed: {
      'components/ui/SurfaceLayers.tsx': [1, 'the one place the look-alike rim is drawn'],
      'components/GlassCard.tsx': [1, 'rim on real glass (iOS 27)'],
      'components/ui/PopupCard.tsx': [1, 'rim on real glass (iOS 27); the look-alike comes from GlassView'],
      'components/AdventChallengeCard.tsx': [1, 'its own artwork card'],
    },
  },
  {
    name: "an import from '@/theme/surface'",
    pattern: /from ['"]@\/theme\/surface['"]/g,
    fix: 'Look-alike glass values are read only by SurfaceLayers.',
    allowed: {
      'components/ui/SurfaceLayers.tsx': [1, 'the shared layers'],
      'modules/zeal-glass-view/src/index.tsx': [1, 'type of the kind prop'],
    },
  },
];

function files(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name === 'ios' || entry.name === 'android') return [];
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(rel);
    return /\.(tsx|ts)$/.test(rel) ? [rel] : [];
  });
}

const sources = DIRS.flatMap(files).map((file) => [file, fs.readFileSync(path.join(ROOT, file), 'utf8')]);
const problems = [];

for (const rule of RULES) {
  const found = {};
  for (const [file, source] of sources) {
    const count = (source.match(rule.pattern) || []).length;
    if (count) found[file] = count;
  }
  const { allowed } = rule;
  for (const file of Object.keys({ ...found, ...allowed })) {
    const have = found[file] || 0;
    const may = allowed[file] ? allowed[file][0] : 0;
    if (have > may) problems.push(`${file}: ${rule.name} (${have}, allowed ${may}). ${rule.fix}`);
    if (have < may) problems.push(`${file}: allows ${may} of ${rule.name} but has ${have}. Lower it in scripts/audit/surface-check.js.`);
  }
}

if (problems.length) {
  console.error(`[surface-check] ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`[surface-check] ok: ${sources.length} files, every glass surface goes through the shared pieces.`);
