// Checks the public hosting side of signed app links. Link opening itself must
// still be tested on a device. No invite token or credentials are needed.
const assert = require('node:assert/strict');
const android = require('../web/community-staging/.well-known/assetlinks.json');
const { associationFiles } = require('./community-link-associations');
const { invitePath, stagingApplicationId } = require('../config/community-links');

const [origin = 'https://zeal-community-staging.vercel.app', applePrefix] = process.argv.slice(2);
const relation = 'delegate_permission/common.handle_all_urls';

async function read(path, contentType) {
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
  assert.equal(response.status, 200, path + ' must serve directly over HTTPS');
  assert.ok(
    response.headers.get('content-type')?.startsWith(contentType),
    path + ' has an unexpected MIME type',
  );
  return response;
}

async function main() {
  assert.match(
    origin,
    /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/,
    'Use an HTTPS origin without a path or trailing slash',
  );
  const fallback = await read(invitePath, 'text/html');
  assert.match(fallback.headers.get('cache-control') ?? '', /\bno-store\b/);
  assert.equal(fallback.headers.get('referrer-policy'), 'no-referrer');
  assert.match(fallback.headers.get('x-robots-tag') ?? '', /\bnoindex\b/);
  assert.match(await fallback.text(), /<title>Zeal\+ Community invite<\/title>/);
  console.log('Invite fallback and privacy headers verified.');

  const liveAndroid = await read('/.well-known/assetlinks.json', 'application/json');
  assert.deepEqual(
    await liveAndroid.json(),
    android,
    'Live Android association differs from the staging file',
  );
  const { sha256_cert_fingerprints: fingerprints } = android[0].target;
  for (const fingerprint of fingerprints) {
    const url = new URL('https://digitalassetlinks.googleapis.com/v1/assetlinks:check');
    url.search = new URLSearchParams({
      'source.web.site': origin,
      relation,
      'target.androidApp.packageName': stagingApplicationId,
      'target.androidApp.certificate.sha256Fingerprint': fingerprint,
    });
    const result = await fetch(url, { signal: AbortSignal.timeout(8000) });
    assert.equal(result.status, 200, 'Google Digital Asset Links check failed');
    assert.equal(
      (await result.json()).linked,
      true,
      'Google did not confirm the staging signing association',
    );
  }
  console.log('Google verified the Android staging package and signing certificate.');

  if (!applePrefix) {
    console.log('Apple association skipped. Pass the App ID prefix from the signed staging entitlements.');
    return;
  }
  const expected = associationFiles(applePrefix, fingerprints)['apple-app-site-association'];
  const liveApple = await read('/.well-known/apple-app-site-association', 'application/json');
  assert.deepEqual(
    await liveApple.json(),
    expected,
    'Live Apple association differs from the staging app ID and route',
  );
  console.log('Apple association file matches the signed staging app ID and invite route.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
