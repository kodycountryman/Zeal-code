/**
 * No dependencies: the EAS pre-install hook runs before npm install.
 * Only that hook may prepare the worker copy. Local checks are read-only.
 */
const fs = require('node:fs');
const path = require('node:path');

const pilotProfile = 'community-pilot';

function readFlag(source, name, allowed) {
  const matches = [...source.matchAll(new RegExp(
    '^\\s*export\\s+const\\s+' + name + '\\s*(?::[^=;\\n]+)?=\\s*([^;\\n]+);[ \\t]*(?://[^\\n]*)?$',
    'gm',
  ))];
  const expression = matches[0]?.[1].trim().replace(/\s+/g, ' ');
  if (matches.length !== 1 || !allowed.includes(expression)) {
    throw new Error('Missing, duplicated or unsupported ' + name + ' assignment');
  }
  return { expression, line: matches[0][0] };
}

function resolveFlags(source) {
  const pro = readFlag(source, 'DEV_FORCE_PRO', ['true', 'false', 'null']);
  const test = readFlag(source, 'TEST_ACCOUNT_SWITCH', ['true', 'false', 'DEV_FORCE_PRO === true']);
  const pilot = readFlag(source, 'COMMUNITY_PILOT_BUILD', ['true', 'false']);
  const testEnabled = test.expression === 'true' ||
    (test.expression === 'DEV_FORCE_PRO === true' && pro.expression === 'true');
  return { pro, test, pilot, testEnabled };
}

function setFlag(source, flag, value) {
  return source.replace(flag.line, () => flag.line.replace(/=\s*[^;]+;/, '= ' + value + ';'));
}

function prepare(source, env, worker) {
  const flags = resolveFlags(source);
  if (flags.pilot.expression !== 'false') {
    throw new Error('COMMUNITY_PILOT_BUILD must be false in the source tree');
  }
  const onWorker = env.EAS_BUILD === 'true' || (env.EAS_BUILD === '1' && env.EAS_BUILD_RUNNER === 'local-build-plugin');
  if (worker && !onWorker) throw new Error('Worker preparation requires EAS_BUILD=true');
  const pilot = worker && env.EAS_BUILD_PROFILE === pilotProfile;
  if (pilot !== (env.ZEAL_COMMUNITY_PILOT === '1')) {
    throw new Error('Community requires both the community-pilot profile and its explicit opt-in');
  }
  if (worker) {
    source = setFlag(source, flags.pro, 'null');
    if (flags.test.expression === 'true') source = setFlag(source, flags.test, 'false');
    if (pilot) source = setFlag(source, flags.pilot, 'true');
  }
  const final = resolveFlags(source);
  const failures = [];
  if (final.pro.expression !== 'null') failures.push('DEV_FORCE_PRO must be null');
  if (final.testEnabled) failures.push('TEST_ACCOUNT_SWITCH resolves to true');
  if ((final.pilot.expression === 'true') !== pilot) failures.push('Community build mismatch');
  if (failures.length) throw new Error(failures.join(', '));
  return { source, pilot };
}

if (require.main === module) {
  try {
    const file = path.join(__dirname, '..', 'constants', 'devFlags.ts');
    const input = fs.readFileSync(file, 'utf8');
    const worker = process.argv[2] === '--prepare-worker';
    const result = prepare(input, process.env, worker);
    if (worker && result.source !== input) fs.writeFileSync(file, result.source);
    console.log('[release-flags] DEV_FORCE_PRO=null, TEST_ACCOUNT_SWITCH=false, Community=' +
      (result.pilot ? 'pilot' : 'off'));
  } catch (error) {
    console.error('[release-flags] ' + error.message);
    process.exitCode = 1;
  }
}
module.exports = { prepare, resolveFlags };
