/**
 * Today on the watch face: a wide piece with the plan, a ring with how much of it is done, and the logo.
 * Lives inside the watch app (targets/watch), which writes what it shows.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'ZealWatchFace',
  displayName: 'Zeal+',
  // Has to start with the watch app's own id.
  bundleIdentifier: '.watchkitapp.face',
  deploymentTarget: '10.0',
  colors: { $accent: '#89BFFF', $widgetBackground: '#141416' },
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
