Pod::Spec.new do |s|
  s.name = 'PisteMotion'
  s.version = '1.0.0'
  s.summary = 'Piste headphone motion diagnostics'
  s.description = 'On-device sampling and continuity checks for headphone motion.'
  s.author = 'Piste'
  s.license = 'ISC'
  s.homepage = 'https://github.com/real-kijmoshi/Skiing-v2'
  s.source = { :git => 'https://github.com/real-kijmoshi/Skiing-v2.git' }
  s.platform = :ios, '16.0'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreMotion', 'SwiftUI', 'UIKit'
  s.source_files = '*.swift'
end
