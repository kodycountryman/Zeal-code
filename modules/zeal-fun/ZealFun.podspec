require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'ZealFun'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = { :type => 'MIT' }
  s.author         = 'Kody Countryman'
  s.homepage       = 'https://zealplus.app'
  s.platform       = :ios, '16.2'
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.frameworks = 'SceneKit', 'Metal'
  s.source_files = 'ios/**/*.swift'
  s.resource_bundles = { 'ZealFun' => ['ios/Assets/*.bin'] }
  # Heat is painted onto 33,000 points while it changes: too slow without this in Debug builds.
  s.pod_target_xcconfig = { 'SWIFT_OPTIMIZATION_LEVEL' => '-O' }
end
