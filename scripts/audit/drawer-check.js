// Flags drawers that skip the shared pieces (components/ui/Drawer + drawers/GroupedList).
// Run: npm run audit:drawers
//
// Each entry below is a known exception with its reason. A new <Modal, <BaseDrawer, <DrawerHeader
// or gorhom import anywhere else fails the check; so does an entry that is no longer needed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['app', 'components'];

const RULES = [
  {
    name: 'a raw <Modal',
    pattern: /<Modal[\s>/]/g,
    fix: 'Use components/ui/Drawer for a sheet.',
    allowed: {
      'components/drawers/BaseDrawer.tsx': [1, 'the shared sheet itself'],
      'components/live-track/ExercisePicker.tsx': [1, 'page sheet over the live-track screen, shared header and list'],
      'components/PrepFocus.tsx': [1, 'full-screen warm-up and cool-down focus mode'],
      'components/WalkthroughMode.tsx': [2, 'full-screen walk-through, and How-to on older systems'],
      'components/drawers/ActivePlanDrawer.tsx': [1, 'full-screen photo viewer'],
      'components/SeventyFiveHardChecklist.tsx': [1, 'full-screen photo viewer'],
      'components/advent/AdventSheet.tsx': [1, 'full-screen trinket viewer'],
      'components/run/SleepScreenOverlay.tsx': [1, 'full-screen overlay'],
      'components/FloatingDock.tsx': [1, 'action menu'],
      'components/PaywallModal.tsx': [1, 'paywall'],
      'components/run/ExpandedMapModal.tsx': [1, 'full-screen interactive map, not a sheet'],
  'components/run/RoutePlannerModal.tsx': [1, 'full-screen route planner map, not a sheet'],
      'components/run/RouteReview.tsx': [1, 'full-screen map of a finished run, not a sheet'],
      'components/run/FlyoverPlayer.tsx': [1, 'full-screen flyover player, not a sheet'],
      'components/ui/PopupCard.tsx': [1, 'the shared centered pop-up'],
      'components/share/ShareViewer.tsx': [1, 'full-screen share viewer'],
      'components/medals/MonthlyMedalShowcase.tsx': [1, 'full-screen earned medal, not a sheet'],
      'components/tour/SpotlightTour.tsx': [1, 'first-time tour overlay, sits above sheets and Focus mode'],
    },
  },
  {
    name: '<BaseDrawer used directly',
    pattern: /<BaseDrawer[\s>/]/g,
    fix: 'Use components/ui/Drawer.',
    allowed: {
      'components/ui/Drawer.tsx': [1, 'the shared drawer'],
      'components/drawers/AboutMeDrawer.tsx': [1, 'profile header of its own'],
      'components/drawers/DesignGalleryDrawer.tsx': [1, 'developer gallery'],
    },
  },
  {
    name: '<DrawerHeader used directly',
    pattern: /<DrawerHeader[\s>/]/g,
    fix: 'components/ui/Drawer draws the header.',
    allowed: {
      'components/ui/Drawer.tsx': [1, 'the shared drawer'],
      'components/drawers/BaseDrawer.tsx': [2, 'picker pages inside the shared sheet'],
      'components/live-track/ExercisePicker.tsx': [1, 'page sheet, see <Modal above'],
      'components/drawers/AboutMeDrawer.tsx': [1, 'see <BaseDrawer above'],
      'components/drawers/DesignGalleryDrawer.tsx': [1, 'developer gallery'],
    },
  },
  {
    name: "an import from '@gorhom/bottom-sheet'",
    pattern: /from ['"]@gorhom\/bottom-sheet['"]/g,
    fix: 'Only the shared pieces talk to the bottom-sheet library.',
    allowed: {
      'app/_layout.tsx': [1, 'provider'],
      'components/drawers/BaseDrawer.tsx': [1, 'the shared sheet itself'],
      'components/drawers/SheetTextInput.tsx': [1, 'shared input'],
    },
  },
];

function files(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(rel);
    return rel.endsWith('.tsx') ? [rel] : [];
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
    if (have < may) problems.push(`${file}: allows ${may} of ${rule.name} but has ${have}. Lower it in scripts/audit/drawer-check.js.`);
  }
}

if (problems.length) {
  console.error(`[drawer-check] ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`[drawer-check] ok: ${sources.length} files, no drawer skips the shared pieces.`);
