const { withEntitlementsPlist, withPodfile } = require('expo/config-plugins');

const marker = '# @zeal-community-runtime-headers';
const runtimeHeaders = String.raw`    # @zeal-community-runtime-headers
    react_common = File.join(File.expand_path(config[:reactNativePath], __dir__), 'ReactCommon')
    legacy_constants_header = File.join(react_common, 'react/runtime/nativeviewconfig/LegacyUIManagerConstantsProviderBinding.h')
    if File.file?(legacy_constants_header)
      installer.pods_project.targets.select { |target| target.name == 'React-RuntimeApple' }.each do |target|
        target.build_configurations.each do |build_config|
          paths = Array(build_config.build_settings['HEADER_SEARCH_PATHS'] || '$(inherited)')
          build_config.build_settings['HEADER_SEARCH_PATHS'] = paths | [%Q{"#{react_common}"}]
        end
      end
    end
`;

module.exports = (config) => {
  config = withEntitlementsPlist(config, (mod) => {
    // Expo auto-adds Sign In with Apple when the native package is installed.
    // The staging app uses provisioned email accounts and a separate container.
    delete mod.modResults['com.apple.developer.applesignin'];
    delete mod.modResults['com.apple.security.application-groups'];
    return mod;
  });

  return withPodfile(config, (mod) => {
    const contents = mod.modResults.contents;
    if (contents.includes(marker)) return mod;
    const postInstall = /^\s*react_native_post_install\(\n[\s\S]*?^\s*\)\n/m;
    if (!postInstall.test(contents)) throw new Error('React Native Podfile post-install block is missing');
    // RN 0.83 source builds export this header under react/runtime, while
    // React-RuntimeApple includes it under react/runtime/nativeviewconfig.
    mod.modResults.contents = contents.replace(postInstall, (call) => call + runtimeHeaders);
    return mod;
  });
};
