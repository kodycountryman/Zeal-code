// Build the same source in disposable worker copies, then load its actual
// Zustand store with in-memory storage instead of a phone or backend.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const { prepare } = require('../check-release-flags');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flags = read('constants/devFlags.ts');
const profile = 'community-pilot';

function worker(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeal-community-'));
  try {
    const config = JSON.parse(read('eas.json')).build;
    const build = config[name] ?? {};
    const script = JSON.parse(read('package.json')).scripts['eas-build-pre-install'];
    const [command, file, ...args] = script.split(' ');
    assert.equal(command, 'node');
    for (const relative of [file, 'constants/devFlags.ts']) {
      const dest = path.join(dir, relative);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(root, relative), dest);
    }
    execFileSync(process.execPath, [file, ...args], {
      cwd: dir,
      env: { ...config[build.extends]?.env, ...build.env, EAS_BUILD: 'true', EAS_BUILD_PROFILE: name },
    });
    return fs.readFileSync(path.join(dir, 'constants/devFlags.ts'), 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function load(source, dev, imports = {}) {
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  new Function('exports', '__DEV__', 'require', js)(exports, dev, key => {
    assert.ok(Object.hasOwn(imports, key), 'Unexpected dependency ' + key);
    return imports[key];
  });
  return exports;
}

function runtime(source, dev, storage) {
  const constants = load(source, dev);
  const service = load(read('services/breakers.ts'), dev, {
    zustand: require('zustand'),
    '@/constants/devFlags': constants,
    '@/constants/platform': { IS_IOS_27: false },
    '@/services/testAccount/boot': { devStorage: storage },
  });
  return { ...service, constants };
}

for (const name of ['production', 'preview', 'hotfix', '', profile]) {
  test((name || 'missing profile') + ' resolves the release gate independently of local settings', () => {
    const { constants, isCommunityEnabled, useBreakerStore } = runtime(worker(name), false);
    assert.equal(constants.TEST_ACCOUNT_SWITCH, false);
    assert.equal(constants.DEV_FORCE_PRO, null);
    assert.equal(isCommunityEnabled(), name === profile);
    useBreakerStore.getState().set('community', name !== profile);
    useBreakerStore.setState({ values: { community: name !== profile } });
    assert.equal(isCommunityEnabled(), name === profile);
    assert.equal(read('constants/devFlags.ts'), flags);
  });
}

test('development toggle survives reload, stays independent of glass, and resets off', async () => {
  let persisted;
  const storage = {
    async get() { return persisted; },
    async set(_, value) { persisted = value; },
    async remove() { persisted = undefined; },
  };
  const r = runtime(flags, true, storage);
  await Promise.resolve();
  assert.equal(r.isCommunityEnabled(), false);
  const controls = r.useBreakerStore.getState();
  controls.set('community', true);
  controls.set('allGlass', false);
  controls.set('allNative', false);
  assert.equal(r.isCommunityEnabled(), true);
  const restarted = runtime(flags, true, storage);
  await Promise.resolve();
  assert.equal(restarted.isCommunityEnabled(), true);
  restarted.useBreakerStore.getState().set('community', false);
  assert.equal(restarted.isCommunityEnabled(), false);
  restarted.useBreakerStore.getState().set('community', true);
  restarted.useBreakerStore.getState().reset();
  assert.equal(restarted.isCommunityEnabled(), false);
  assert.equal(persisted, undefined);
});

test('guard fails closed on unknown flags, committed pilot and conflicting profiles', () => {
  const env = { EAS_BUILD: 'true', EAS_BUILD_PROFILE: 'production' };
  for (const value of ['true', 'somethingElse']) {
    assert.throws(() => prepare(flags.replace('COMMUNITY_PILOT_BUILD = false', 'COMMUNITY_PILOT_BUILD = ' + value), env, true));
  }
  assert.throws(() => prepare(flags.replace('DEV_FORCE_PRO === true', 'unknown()'), env, true));
  assert.throws(() => prepare(flags, { ...env, ZEAL_COMMUNITY_PILOT: '1' }, true));
  assert.throws(() => prepare(flags, { ...env, EAS_BUILD_PROFILE: profile }, true));
  assert.throws(() => prepare(flags, {}, true));
});

test('local guard detects derived test account and worker clears both literal and derived overrides', () => {
  const forced = flags.replace(/DEV_FORCE_PRO: boolean \| null = \w+;/, 'DEV_FORCE_PRO: boolean | null = true;');
  for (const input of [forced, forced.replace('DEV_FORCE_PRO === true', 'true')]) {
    assert.throws(() => prepare(input, {}, false), /TEST_ACCOUNT_SWITCH resolves to true/);
    const result = load(prepare(input, { EAS_BUILD: 'true' }, true).source, false);
    assert.equal(result.TEST_ACCOUNT_SWITCH, false);
    assert.equal(result.DEV_FORCE_PRO, null);
  }
});

test('slow storage cannot re-enable Community after a manual reset', async () => {
  let resolveRead;
  const app = runtime(flags, true, {
    get: () => new Promise(resolve => { resolveRead = resolve; }),
    async remove() {},
  });
  app.useBreakerStore.getState().reset();
  resolveRead(JSON.stringify({ values: { community: true } }));
  await Promise.resolve();
  assert.equal(app.isCommunityEnabled(), false);
});

test('invalid stored preferences cannot enable Community', async () => {
  for (const raw of ['{', '{}', '{"values":{"community":"true"}}']) {
    const app = runtime(flags, true, { async get() { return raw; } });
    await Promise.resolve();
    assert.equal(app.isCommunityEnabled(), false);
    assert.equal(app.useBreakerStore.getState().values.community, false);
  }
});
