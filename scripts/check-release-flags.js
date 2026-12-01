#!/usr/bin/env node
/**
 * Release-flag guard.
 *
 * Makes sure the development-only switches are off in a build that ships:
 *   - TEST_ACCOUNT_SWITCH (constants/devFlags.ts) must be false
 *   - DEV_FORCE_PRO (constants/devFlags.ts) must be null
 *
 * On EAS (EAS_BUILD is set, via the "eas-build-pre-install" npm hook) it turns
 * them off in the build worker's copy of the project, so a cloud build can never
 * ship with them on, and your local files are left alone.
 *
 * Locally (`npm run check:release`) it only reports, and exits 1 if one is on.
 */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const onEas = !!process.env.EAS_BUILD;

const checks = [
  {
    name: 'TEST_ACCOUNT_SWITCH',
    file: 'constants/devFlags.ts',
    bad: /export const TEST_ACCOUNT_SWITCH = true;/,
    good: 'export const TEST_ACCOUNT_SWITCH = false;',
  },
  {
    name: 'DEV_FORCE_PRO',
    file: 'constants/devFlags.ts',
    bad: /export const DEV_FORCE_PRO: boolean \| null = (true|false);/,
    good: 'export const DEV_FORCE_PRO: boolean | null = null;',
  },
];

let failed = false;

for (const check of checks) {
  const filePath = path.join(root, check.file);
  const source = fs.readFileSync(filePath, 'utf8');
  if (!check.bad.test(source)) {
    console.log(`[release-flags] ${check.name}: off`);
    continue;
  }
  if (onEas) {
    fs.writeFileSync(filePath, source.replace(check.bad, check.good), 'utf8');
    console.log(`[release-flags] ${check.name} was ON: switched off for this build`);
  } else {
    console.error(`[release-flags] ${check.name} is ON in ${check.file}. Switch it off before a release build.`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
