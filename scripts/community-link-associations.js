const fs = require('node:fs');
const path = require('node:path');
const { stagingApplicationId, invitePath } = require('../config/community-links');

function associationFiles(appIdPrefix, signingFingerprints) {
  if (!/^[A-Z0-9]{10}$/.test(appIdPrefix ?? '')) {
    throw new Error('Provide the 10-character App ID prefix from the staging app’s signed entitlements');
  }
  if (
    !signingFingerprints.length ||
    signingFingerprints.some((value) => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(value))
  ) {
    throw new Error('Provide one or more colon-delimited SHA-256 signing certificate fingerprints');
  }
  return {
    'apple-app-site-association': {
      applinks: {
        details: [{ appIDs: [`${appIdPrefix}.${stagingApplicationId}`], components: [{ '/': invitePath }] }],
      },
    },
    'assetlinks.json': [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: stagingApplicationId,
          sha256_cert_fingerprints: [...new Set(signingFingerprints)],
        },
      },
    ],
  };
}

if (require.main === module) {
  const [output, prefix, ...fingerprints] = process.argv.slice(2);
  try {
    if (!output)
      throw new Error(
        'Usage: node scripts/community-link-associations.js OUTPUT_DIR APP_ID_PREFIX ANDROID_SHA256 [...]',
      );
    const files = associationFiles(
      prefix,
      fingerprints.map((value) => value.toUpperCase()),
    );
    const destination = path.join(output, '.well-known');
    fs.mkdirSync(destination, { recursive: true });
    for (const [name, data] of Object.entries(files)) {
      fs.writeFileSync(path.join(destination, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    }
    console.log(`Wrote staging app association files to ${destination}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { associationFiles };
