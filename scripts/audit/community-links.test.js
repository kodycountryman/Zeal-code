const test = require('node:test');
const assert = require('node:assert/strict');
const configure = require('../../app.config');
const { expo: config } = require('../../app.json');
const { associationFiles } = require('../community-link-associations');

const stagingEnv = {
  ZEAL_COMMUNITY_STAGING: '1',
  EAS_BUILD_PROFILE: 'community-staging',
  EXPO_PUBLIC_COMMUNITY_STAGING_REF: 'abcdefghijklmnopqrst',
  EXPO_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN: 'https://community-staging.example.test',
};

function withEnv(env, fn) {
  const before = process.env;
  const scoped = { ...before };
  for (const key of Object.keys(stagingEnv)) delete scoped[key];
  process.env = { ...scoped, ...env };
  try {
    return fn();
  } finally {
    process.env = before;
  }
}

test('regular builds preserve the original app and release link configuration', () => {
  for (const EAS_BUILD_PROFILE of ['production', 'preview', 'hotfix', 'community-pilot']) {
    withEnv({ EAS_BUILD_PROFILE }, () => assert.strictEqual(configure({ config }), config));
  }
  withEnv({ ...stagingEnv, EAS_BUILD_PROFILE: 'production' }, () =>
    assert.throws(() => configure({ config }), /profile/),
  );
  withEnv({ ...stagingEnv, ZEAL_COMMUNITY_STAGING: '0', EAS_BUILD_PROFILE: '' }, () =>
    assert.throws(() => configure({ config }), /staging credentials/),
  );
});

test('staging confines native HTTPS links and uses independent app identifiers', () => {
  withEnv(stagingEnv, () => {
    const stage = configure({ config });
    assert.equal(stage.ios.bundleIdentifier, 'com.kodycountryman.zealplus.communitystaging');
    assert.equal(stage.android.package, stage.ios.bundleIdentifier);
    assert.equal(stage.scheme, 'zeal-community-staging');
    assert.deepEqual(stage.ios.associatedDomains, ['applinks:community-staging.example.test']);
    assert.equal(stage.ios.entitlements['com.apple.security.application-groups'], undefined);
    assert.ok(!stage.plugins.includes('@bacons/apple-targets'));
    assert.deepEqual(stage.android.intentFilters[0].data, [
      { scheme: 'https', host: 'community-staging.example.test', path: '/community' },
    ]);
    assert.equal(stage.android.intentFilters[0].autoVerify, true);
    assert.equal(stage.extra.communityStaging, true);
  });
});

test('staging refuses production, mismatched projects, and non-HTTPS or path-based origins', () => {
  const production = 'vpkbabjvjkiyvowdboul';
  for (const override of [
    {
      EXPO_PUBLIC_COMMUNITY_STAGING_REF: production,
      EXPO_PUBLIC_SUPABASE_URL: `https://${production}.supabase.co`,
    },
    { EXPO_PUBLIC_SUPABASE_URL: 'https://wrong.example.test' },
    { EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN: 'http://example.test' },
    { EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN: 'https://example.test/subpath' },
  ]) {
    withEnv({ ...stagingEnv, ...override }, () =>
      assert.throws(() => configure({ config }), /staging Supabase project/),
    );
  }
});

test('association files target the staging identifier and require signing identifiers', () => {
  const prefix = 'TEAMID1234';
  const fingerprint = Array(32).fill('AB').join(':');
  const files = associationFiles(prefix, [fingerprint, fingerprint]);
  assert.deepEqual(files['apple-app-site-association'].applinks.details, [
    {
      appIDs: ['TEAMID1234.com.kodycountryman.zealplus.communitystaging'],
      components: [{ '/': '/community' }],
    },
  ]);
  assert.deepEqual(files['assetlinks.json'][0].target, {
    namespace: 'android_app',
    package_name: 'com.kodycountryman.zealplus.communitystaging',
    sha256_cert_fingerprints: [fingerprint],
  });
  assert.throws(() => associationFiles('invalid', [fingerprint]), /prefix/);
  assert.throws(() => associationFiles(prefix, ['AB']), /fingerprint/);
});
