/**
 * Zeal+ widget extension: the workout Live Activity (Lock Screen + Dynamic
 * Island) and the "Log Next Set" Control Center control.
 *
 * Built by @bacons/apple-targets during `npx expo prebuild`. Files in `_shared/`
 * are compiled into both this extension and the main app, which App Intents
 * require: the Live Activity's Log button runs its intent in the app's process.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'widget',
  name: 'ZealLiveActivity',
  displayName: 'Zeal+',
  bundleIdentifier: '.LiveActivity',
  // LiveActivityIntent (the interactive Log button) needs iOS 17.
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit', 'AppIntents'],
  colors: {
    $accent: '#f87116',
  },
  entitlements: {
    // Same App Group as the app: the session queue and quick-log hand-off live there.
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
