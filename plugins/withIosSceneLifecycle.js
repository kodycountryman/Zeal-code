// Adopts the UIKit scene life cycle on iOS, which apps built with the iOS 27
// SDK require (without it UIKit traps at launch with "UIScene life cycle is
// required for apps built with this SDK").
//
// Two coupled changes, kept in one plugin so neither can be applied alone
// (a scene manifest pointing at a missing delegate class also crashes):
//   1. Info.plist: UIApplicationSceneManifest -> $(PRODUCT_MODULE_NAME).SceneDelegate
//   2. AppDelegate.swift: window creation moves into a SceneDelegate class,
//      which forwards URLs, universal links, and lifecycle events back to
//      AppDelegate so Expo subscribers and RCTLinkingManager behave as before.

// Resolve @expo/config-plugins from the project root so this plugin works
// whether loaded by the top-level resolver or a nested one (e.g. @expo/config).
const path = require('path');
let withInfoPlist;
let withAppDelegate;
try {
  const resolved = require.resolve('@expo/config-plugins', {
    paths: [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..')],
  });
  ({ withInfoPlist, withAppDelegate } = require(resolved));
} catch {
  // @expo/config-plugins not resolvable in this context (e.g. Android EAS build).
  // Return a no-op plugin so Android builds are unaffected.
  module.exports = (config) => config;
  return;
}

const SCENE_DELEGATE_CLASS = '$(PRODUCT_MODULE_NAME).SceneDelegate';
const MARKER = '// @zeal-scene-lifecycle';

// The template's window setup inside didFinishLaunchingWithOptions.
const WINDOW_SETUP_PATTERN =
  /\n#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n\s*withModuleName: "main",\n\s*in: window,\n\s*launchOptions: launchOptions\)\n#endif\n/;

const WINDOW_SETUP_REPLACEMENT = `
    ${MARKER}
    // The window and React Native root view are created in SceneDelegate,
    // since the UIScene life cycle is required by the iOS 27 SDK.
`;

const REACT_NATIVE_DELEGATE_ANCHOR = /\nclass ReactNativeDelegate: ExpoReactNativeFactoryDelegate \{/;

const SCENE_DELEGATE_SOURCE = `
// Hosts the app's window under the UIScene life cycle. Scene callbacks are
// forwarded to AppDelegate so Expo subscribers and RCTLinkingManager keep
// receiving URLs, universal links, and lifecycle events as before.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var appDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene, let appDelegate else { return }

    // Rebuild the launch options UIKit no longer passes to the app delegate,
    // so a cold-start deep link is still reported as the initial URL.
    var launchOptions: [UIApplication.LaunchOptionsKey: Any] = [:]
    let browsingActivity = connectionOptions.userActivities.first {
      $0.activityType == NSUserActivityTypeBrowsingWeb && $0.webpageURL != nil
    }
    if let url = connectionOptions.urlContexts.first?.url ?? browsingActivity?.webpageURL {
      launchOptions[.url] = url
    }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window
    appDelegate.reactNativeFactory?.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)

    if let userActivity = connectionOptions.userActivities.first(where: {
      $0.activityType != NSUserActivityTypeBrowsingWeb
    }) {
      self.scene(scene, continue: userActivity)
    }
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      _ = appDelegate?.application(UIApplication.shared, open: context.url, options: [:])
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = appDelegate?.application(UIApplication.shared, continue: userActivity) { _ in }
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    appDelegate?.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    appDelegate?.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    appDelegate?.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    appDelegate?.applicationDidEnterBackground(UIApplication.shared)
  }
}
`;

function withSceneManifest(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: SCENE_DELEGATE_CLASS,
          },
        ],
      },
    };
    return config;
  });
}

function withSceneDelegate(config) {
  return withAppDelegate(config, (config) => {
    if (config.modResults.language !== 'swift') {
      throw new Error('[withIosSceneLifecycle] Expected a Swift AppDelegate.');
    }

    let contents = config.modResults.contents;
    if (contents.includes(MARKER)) {
      return config; // Already applied.
    }

    // Fail loudly if the template changed shape: silently skipping this would
    // ship a build that crashes on launch.
    if (!WINDOW_SETUP_PATTERN.test(contents) || !REACT_NATIVE_DELEGATE_ANCHOR.test(contents)) {
      throw new Error(
        '[withIosSceneLifecycle] AppDelegate.swift does not match the expected Expo template; ' +
          'update plugins/withIosSceneLifecycle.js for the new template.'
      );
    }

    contents = contents.replace(WINDOW_SETUP_PATTERN, WINDOW_SETUP_REPLACEMENT);
    contents = contents.replace(
      REACT_NATIVE_DELEGATE_ANCHOR,
      `\n${SCENE_DELEGATE_SOURCE}\nclass ReactNativeDelegate: ExpoReactNativeFactoryDelegate {`
    );

    config.modResults.contents = contents;
    return config;
  });
}

module.exports = function withIosSceneLifecycle(config) {
  return withSceneDelegate(withSceneManifest(config));
};
