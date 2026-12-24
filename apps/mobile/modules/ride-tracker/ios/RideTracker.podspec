Pod::Spec.new do |s|
  s.name           = 'RideTracker'
  s.version        = '1.0.0'
  s.summary        = 'Records a ride with the phone's GPS'
  s.author         = 'ride'
  s.homepage       = 'https://github.com/amirhosseintowfighi/ride'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
end
