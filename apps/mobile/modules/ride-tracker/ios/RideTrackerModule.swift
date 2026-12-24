import CoreLocation
import ExpoModulesCore

/// Writes GPS fixes to the ride's log, also in the background (UIBackgroundModes: location).
/// Same file format as Android, see packages/ride/src/log.ts.
public class RideTrackerModule: Module {
  private let recorder = RideRecorder()

  public func definition() -> ModuleDefinition {
    Name("RideTracker")

    AsyncFunction("start") { (path: String, _: String, _: String) in
      try self.recorder.append(path, "R \(RideRecorder.now())")
      self.recorder.start(path)
    }.runOnQueue(.main)
    AsyncFunction("pause") { (path: String) in
      try self.recorder.append(path, "P \(RideRecorder.now())")
      self.recorder.rest()
    }.runOnQueue(.main)
    AsyncFunction("stop") { (path: String) in
      try self.recorder.append(path, "E \(RideRecorder.now())")
      self.recorder.stop()
    }.runOnQueue(.main)
    AsyncFunction("isRunning") { () -> Bool in self.recorder.path != nil }.runOnQueue(.main)
    AsyncFunction("read") { (path: String, offset: Double) -> [String: Any] in
      guard let handle = FileHandle(forReadingAtPath: path) else {
        return ["text": "", "next": offset]
      }
      defer { try? handle.close() }
      try handle.seek(toOffset: UInt64(offset))
      let data = try handle.read(upToCount: 4 * 1024 * 1024) ?? Data()
      return ["text": String(decoding: data, as: UTF8.self), "next": offset + Double(data.count)]
    }.runOnQueue(.main)
  }
}

private class RideRecorder: NSObject, CLLocationManagerDelegate {
  private(set) var path: String?
  private lazy var manager: CLLocationManager = {
    let m = CLLocationManager()
    m.delegate = self
    m.desiredAccuracy = kCLLocationAccuracyBestForNavigation
    m.activityType = .automotiveNavigation
    m.pausesLocationUpdatesAutomatically = false
    m.showsBackgroundLocationIndicator = true
    return m
  }()

  static func now() -> Int { Int(Date().timeIntervalSince1970 * 1000) }

  func start(_ path: String) {
    self.path = path
    manager.allowsBackgroundLocationUpdates = true
    manager.startUpdatingLocation()
  }
  func rest() { manager.stopUpdatingLocation() }
  func stop() {
    rest()
    path = nil
  }

  func append(_ path: String, _ line: String) throws {
    let url = URL(fileURLWithPath: path)
    if !FileManager.default.fileExists(atPath: path) {
      try FileManager.default.createDirectory(
        at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      FileManager.default.createFile(atPath: path, contents: nil)
    }
    let handle = try FileHandle(forWritingTo: url)
    defer { try? handle.close() }
    try handle.seekToEnd()
    try handle.write(contentsOf: Data((line + "\n").utf8))
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let path else { return }
    func number(_ v: Double, _ digits: Int, _ known: Bool) -> String {
      known ? String(format: "%.\(digits)f", locale: Locale(identifier: "en_US_POSIX"), v) : "-"
    }
    for l in locations where l.horizontalAccuracy >= 0 {
      let line = [
        "F", "\(Int(l.timestamp.timeIntervalSince1970 * 1000))",
        number(l.coordinate.latitude, 6, true), number(l.coordinate.longitude, 6, true),
        number(l.altitude, 1, l.verticalAccuracy > 0), number(l.horizontalAccuracy, 1, true),
        number(l.speed, 2, l.speed >= 0), number(l.course, 1, l.course >= 0),
      ].joined(separator: " ")
      try? append(path, line)
    }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // no signal yet; updates go on by themselves
  }
}
