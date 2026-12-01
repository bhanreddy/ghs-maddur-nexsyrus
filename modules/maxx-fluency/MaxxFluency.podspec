Pod::Spec.new do |s|
  s.name = 'MaxxFluency'
  s.version = '1.0.0'
  s.summary = 'SchoolIMS on-device English reading adapter'
  s.description = 'Single in-memory microphone pipeline using locally installed non-generative acoustic models.'
  s.license = { :type => 'Proprietary' }
  s.author = 'SchoolIMS'
  s.homepage = 'https://schoolims.local'
  s.source = { :path => '.' }
  s.platforms = { :ios => '15.1' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = 'ios/**/*.swift'
  s.resource_bundles = { 'MaxxFluencyModels' => ['android/vendor/assets/fluency-en-20m/*', 'licenses/*'] }
  frameworks = Dir.glob(File.join(__dir__, 'ios/vendor/*.xcframework'))
  s.vendored_frameworks = frameworks unless frameworks.empty?
  s.libraries = 'c++'
  s.frameworks = 'AVFoundation', 'Accelerate'
  s.dependency 'ExpoModulesCore'
end
