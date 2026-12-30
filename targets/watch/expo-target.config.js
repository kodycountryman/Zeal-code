/**
 * Zeal+ on Apple Watch. Built by @bacons/apple-targets during `npx expo prebuild`; it installs with the iPhone app.
 * docs/APPLE-WATCH.md says how it fits together and how to run it in the simulator.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'watch',
  name: 'ZealWatch',
  displayName: 'Zeal+',
  bundleIdentifier: '.watchkitapp',
  icon: '../../assets/images/icon.png',
  deploymentTarget: '10.0',
  frameworks: ['SwiftUI', 'HealthKit', 'WatchConnectivity', 'CoreLocation', 'CoreMotion', 'WatchKit', 'WidgetKit'],
  colors: { $accent: '#89BFFF' },
  entitlements: {
    'com.apple.developer.healthkit': true,
    // Shared with the watch face pieces (targets/watch-face).
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
