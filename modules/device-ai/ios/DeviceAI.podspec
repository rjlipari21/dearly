Pod::Spec.new do |s|
  s.name           = 'DeviceAI'
  s.version        = '1.0.0'
  s.summary        = 'On-device AI bridge for Apple Intelligence FoundationModels'
  s.description    = 'Exposes Apple FoundationModels (iOS 26+) to React Native via Expo Modules.'
  s.author         = 'Dearly'
  s.homepage       = 'https://dearly.app'
  s.platforms      = { :ios => '16.0' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'FoundationModels'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
