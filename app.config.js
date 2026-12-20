const { stagingApplicationId, invitePath, stagingInviteHost } = require('./config/community-links');

module.exports = ({ config }) => {
  const staging = process.env.ZEAL_COMMUNITY_STAGING === '1';
  const profile = process.env.EAS_BUILD_PROFILE;
  if (profile && staging !== (profile === 'community-staging')) {
    throw new Error('Community staging requires the dedicated EAS community-staging profile');
  }
  if (!staging) {
    if (process.env.EXPO_PUBLIC_COMMUNITY_STAGING_REF) {
      throw new Error('Community staging credentials require ZEAL_COMMUNITY_STAGING=1');
    }
    return config;
  }

  const host = stagingInviteHost(
    process.env.EXPO_PUBLIC_COMMUNITY_INVITE_ORIGIN,
    process.env.EXPO_PUBLIC_COMMUNITY_STAGING_REF,
    process.env.EXPO_PUBLIC_SUPABASE_URL,
  );
  if (!host) throw new Error('Set a staging Supabase project and an HTTPS Community invite origin');

  const entitlements = { ...config.ios.entitlements };
  delete entitlements['com.apple.security.application-groups'];
  delete entitlements['com.apple.developer.applesignin'];

  return {
    ...config,
    name: 'Zeal+ Community Staging',
    scheme: 'zeal-community-staging',
    ios: {
      ...config.ios,
      bundleIdentifier: stagingApplicationId,
      usesAppleSignIn: false,
      associatedDomains: [`applinks:${host}`],
      entitlements,
      infoPlist: { ...config.ios.infoPlist, NSSupportsLiveActivities: false },
    },
    android: {
      ...config.android,
      package: stagingApplicationId,
      intentFilters: [
        ...(config.android.intentFilters ?? []),
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host, path: invitePath }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    // The regular app's Live Activity extension shares its workout container.
    // Keep that extension and the production app group out of the staging app.
    plugins: [
      ...config.plugins.filter((plugin) =>
        (Array.isArray(plugin) ? plugin[0] : plugin) !== '@bacons/apple-targets'),
      './plugins/withCommunityStagingEntitlements',
    ],
    extra: { ...config.extra, communityStaging: true },
  };
};
