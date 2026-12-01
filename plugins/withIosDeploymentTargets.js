// Keeps every iOS deployment target at or above the minimum current Xcode
// supports (15.0). Older targets fail the build with "The iOS Simulator
// deployment target 'IPHONEOS_DEPLOYMENT_TARGET' is set to 9.0, but the range
// of supported deployment target versions is 15.0 to 27.2.x".
//
//   1. App project: raises any build configuration below the minimum.
//   2. Podfile post_install: raises every pod target (and the Pods project)
//      to the app's deployment target. Pods never run below it, and pods
//      compiled for a lower target can hit availability errors (e.g.
//      expo-router uses the iOS 16-only UIAction.subtitle unguarded).

// Resolve @expo/config-plugins from the project root so this plugin works
// whether loaded by the top-level resolver or a nested one (e.g. @expo/config).
const path = require('path');
let withXcodeProject;
let withPodfile;
try {
  const resolved = require.resolve('@expo/config-plugins', {
    paths: [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..')],
  });
  ({ withXcodeProject, withPodfile } = require(resolved));
} catch {
  // @expo/config-plugins not resolvable in this context (e.g. Android EAS build).
  // Return a no-op plugin so Android builds are unaffected.
  module.exports = (config) => config;
  return;
}

const MIN_IOS_TARGET = '15.0';
const BEGIN_MARKER = '# @zeal-deployment-targets begin';
const END_MARKER = '# @zeal-deployment-targets end';

// The template's react_native_post_install(...) call inside post_install.
const POST_INSTALL_CALL_PATTERN = /( *)react_native_post_install\([\s\S]*?\n\s*\)\n/;

function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function podfileSnippet(indent) {
  return [
    `${BEGIN_MARKER} (plugins/withIosDeploymentTargets.js)`,
    `# Raise every pod (and the Pods project) to the app's deployment target,`,
    `# never below ${MIN_IOS_TARGET}, the minimum current Xcode supports.`,
    `min_ios_target = [`,
    `  Gem::Version.new('${MIN_IOS_TARGET}'),`,
    `  Gem::Version.new(podfile_properties['ios.deploymentTarget'] || '15.1'),`,
    `].max.to_s`,
    `raise_target = lambda do |build_configuration|`,
    `  current = build_configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET']`,
    `  if current.nil? || Gem::Version.new(current) < Gem::Version.new(min_ios_target)`,
    `    build_configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios_target`,
    `  end`,
    `end`,
    `installer.pods_project.build_configurations.each(&raise_target)`,
    `installer.pods_project.targets.each do |target|`,
    `  target.build_configurations.each(&raise_target)`,
    `end`,
    END_MARKER,
  ]
    .map((line) => indent + line)
    .join('\n');
}

function withAppDeploymentTarget(config) {
  return withXcodeProject(config, (config) => {
    const buildConfigs = config.modResults.pbxXCBuildConfigurationSection();
    for (const buildConfig of Object.values(buildConfigs)) {
      const settings = buildConfig && buildConfig.buildSettings;
      const current = settings && settings.IPHONEOS_DEPLOYMENT_TARGET;
      if (current && compareVersions(String(current).replace(/"/g, ''), MIN_IOS_TARGET) < 0) {
        settings.IPHONEOS_DEPLOYMENT_TARGET = MIN_IOS_TARGET;
      }
    }
    return config;
  });
}

function withPodDeploymentTargets(config) {
  return withPodfile(config, (config) => {
    let contents = config.modResults.contents;
    if (contents.includes(BEGIN_MARKER)) {
      return config; // Already applied.
    }

    const match = contents.match(POST_INSTALL_CALL_PATTERN);
    if (!match) {
      throw new Error(
        '[withIosDeploymentTargets] Could not find react_native_post_install(...) in the Podfile; ' +
          'update plugins/withIosDeploymentTargets.js for the new template.'
      );
    }

    const indent = match[1];
    contents = contents.replace(
      POST_INSTALL_CALL_PATTERN,
      (call) => `${call}\n${podfileSnippet(indent)}\n`
    );

    config.modResults.contents = contents;
    return config;
  });
}

module.exports = function withIosDeploymentTargets(config) {
  return withPodDeploymentTargets(withAppDeploymentTarget(config));
};
