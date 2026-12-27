import Combine
import ExpoModulesCore
import SwiftUI
import UIKit
import CoreMotion

public final class PisteMotionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PisteMotion")
    AsyncFunction("open") { () -> Bool in
      guard let host = self.appContext?.utilities?.currentViewController(),
            host.presentedViewController == nil else { return false }
      let sheet = UIHostingController(rootView: BootTest())
      host.present(sheet, animated: true)
      return true
    }.runOnQueue(.main)
  }
}

// Core Motion callbacks, lifecycle observations and UI access all run on main.
private final class Probe: ObservableObject {
  private let manager = CMHeadphoneMotionManager()
  private var generation = 0
  private var zero: CMAttitude?
  private var startTime = 0.0
  private var lastArrival: Double?
  private var lastTimestamp: Double?
  private var intervals = 0
  private var totalTime = 0.0
  private var backgroundStart: Double?
  private var backgroundCount = 0
  private var backgroundGap = 0.0
  private var backgroundLast = 0.0
  private var rows = ["event,elapsed_s,sensor_s,source,ax_g,ay_g,az_g,wx_rad_s,wy_rad_s,wz_rad_s,qx,qy,qz,qw"]
  private(set) var active = false
  private(set) var message = "Connect your AirPods, then start a test."
  private(set) var side = "Unknown"
  private(set) var count = 0
  private(set) var switches = 0
  private(set) var maxGap = 0.0
  private(set) var maxSensorGap = 0.0
  private(set) var report = "No completed background test."
  private(set) var motion: CMDeviceMotion?
  private(set) var attitude: CMAttitude?
  @Published var file: URL?
  private var now: Double { ProcessInfo.processInfo.systemUptime }
  var hz: Double { totalTime > 0 ? Double(intervals) / totalTime : 0 }
  var silence: Double { active ? now - (lastArrival ?? startTime) : 0 }
  var calibrated: Bool { zero != nil }

  func start() {
    guard !active else { return }
    guard manager.isDeviceMotionAvailable else {
      message = "Motion unavailable. Check the AirPods connection and Motion & Fitness access."
      return
    }
    generation += 1
    let id = generation
    active = true
    startTime = now
    lastArrival = nil
    lastTimestamp = nil
    count = 0
    switches = 0
    maxGap = 0
    maxSensorGap = 0
    intervals = 0
    totalTime = 0
    side = "Unknown"
    motion = nil
    zero = nil
    attitude = nil
    report = "Lock for 30 seconds, then return here."
    rows.removeSubrange(1..<rows.count)
    file = nil
    message = "Waiting for a motion sample…"
    manager.startDeviceMotionUpdates(to: .main) { [weak self] motion, error in
      guard let self, self.active, self.generation == id else { return }
      if let error {
        self.stop(error.localizedDescription)
      } else if let motion {
        self.receive(motion)
      }
    }
  }

  private func receive(_ m: CMDeviceMotion) {
    let arrival = now
    guard arrival - startTime < 300, count < 40000 else {
      stop("Test limit reached.")
      return
    }
    let source: String
    switch m.sensorLocation {
    case .headphoneLeft: source = "Left"
    case .headphoneRight: source = "Right"
    default: source = "Unknown"
    }
    if count > 0 && source != side {
      switches += 1
      zero = nil
      lastTimestamp = nil
    }
    side = source
    if let previous = lastTimestamp {
      let dt = m.timestamp - previous
      if dt > 0 {
        maxSensorGap = max(maxSensorGap, dt)
        intervals += 1
        totalTime += dt
      }
    }
    if backgroundStart != nil && UIApplication.shared.applicationState == .background {
      backgroundCount += 1
      backgroundGap = max(backgroundGap, arrival - backgroundLast)
      backgroundLast = arrival
    }
    maxGap = max(maxGap, arrival - (lastArrival ?? startTime))
    lastArrival = arrival
    lastTimestamp = m.timestamp
    count += 1
    motion = m
    let pose = m.attitude.copy() as! CMAttitude
    if let zero { pose.multiply(byInverseOf: zero) }
    attitude = pose
    message = "Receiving motion"
    let a = m.userAcceleration, w = m.rotationRate, q = m.attitude.quaternion
    let values = [a.x,a.y,a.z,w.x,w.y,w.z,q.x,q.y,q.z,q.w].map { String($0) }
    rows.append("sample,\(arrival-startTime),\(m.timestamp),\(source)," + values.joined(separator: ","))
  }

  func mark(_ event: String) {
    guard active else { return }
    rows.append("\(event),\(now-startTime)," + String(repeating: ",", count: 11))
  }

  func calibrate() {
    guard active, silence < 1, let motion else { return }
    zero = motion.attitude.copy() as? CMAttitude
    mark("zero")
  }

  func background() {
    guard active, backgroundStart == nil else { return }
    backgroundStart = now
    backgroundLast = backgroundStart ?? now
    backgroundCount = 0
    backgroundGap = 0
    mark("background")
  }

  func foreground() {
    guard let start = backgroundStart else { return }
    let end = now
    backgroundGap = max(backgroundGap, end - backgroundLast)
    report = String(format: "%.1f s away · %d callbacks in background · %.2f s longest delivery gap",
                    end-start, backgroundCount, backgroundGap)
    backgroundStart = nil
    mark("foreground")
  }

  func stop(_ reason: String = "Test stopped.") {
    guard active else { return }
    foreground()
    maxGap = max(maxGap, silence)
    mark("stop")
    active = false
    manager.stopDeviceMotionUpdates()
    message = reason
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("Piste-\(UUID().uuidString).csv")
    do {
      try rows.joined(separator: "\n").write(to: url, atomically: true, encoding: .utf8)
      file = url
    } catch { message += " CSV export failed." }
  }

  deinit { manager.stopDeviceMotionUpdates() }
}

private struct BootTest: View {
  @Environment(\.dismiss) private var dismiss
  @StateObject private var probe = Probe()
  private let orange = Color(red: 0.95, green: 0.23, blue: 0.06)

  var body: some View {
    NavigationStack {
      TimelineView(.periodic(from: .now, by: 0.1)) { _ in
        List {
          Section {
            HStack {
              Image(systemName: "airpodspro")
              Text(probe.silence > 2 ? String(format: "No updates for %.1f s", probe.silence) : probe.message)
              Spacer()
              Text(probe.side).foregroundStyle(.secondary)
            }
            Axes(pose: probe.attitude).frame(height: 155)
            HStack {
              metric("Frequency", String(format: "%.1f Hz", probe.hz))
              metric("Samples", String(probe.count))
              metric("Switches", String(probe.switches))
            }
            Button(probe.active ? "Stop & save" : "Start test") {
              if probe.active { probe.stop() } else { probe.start() }
            }.frame(maxWidth: .infinity).buttonStyle(.borderedProminent)
            if probe.active {
              Button(probe.calibrated ? "Reset reference" : "Set neutral position") { probe.calibrate() }
                .disabled(probe.motion == nil || probe.silence > 1)
              Button("Mark removal from ear") { probe.mark("out_of_ear") }
            }
            if let url = probe.file {
              ShareLink(item: url) { Label("Share CSV", systemImage: "square.and.arrow.up") }
            }
          } footer: {
            Text("One motion source. Changing earbuds resets the reference. Angles describe the sensor, not the ski edge. Test runs for up to 5 minutes.")
          }
          Section("Background check") {
            Text(probe.report)
            LabeledContent("Delivery gap, max", value: String(format: "%.3f s", max(probe.maxGap, probe.silence)))
            LabeledContent("Sensor gap, max", value: String(format: "%.3f s", probe.maxSensorGap))
            Text("Background includes switching apps. iOS may suspend updates. Compare both gaps after unlocking.").font(.footnote).foregroundStyle(.secondary)
          }
          Section("X  /  Y  /  Z") {
            if let m = probe.motion, let pose = probe.attitude {
              let a = m.userAcceleration
              let w = m.rotationRate
              vector("Acceleration · g", a.x,a.y,a.z)
              vector("Rotation · rad/s", w.x,w.y,w.z)
              vector("Roll / pitch / yaw · °", pose.roll*180 / .pi, pose.pitch*180 / .pi, pose.yaw*180 / .pi)
            } else { Text("Waiting for data").foregroundStyle(.secondary) }
          }
        }.listStyle(.insetGrouped)
      }
      .navigationTitle("Boot Sensor")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .confirmationAction) {
          Button("Done") { probe.stop(); dismiss() }
        }
      }
    }
    .tint(orange)
    .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in probe.background() }
    .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in probe.foreground() }
    .onDisappear { probe.stop() }
  }

  private func metric(_ title: String, _ value: String) -> some View {
    VStack {
      Text(value).font(.headline.monospacedDigit())
      Text(title).font(.caption).foregroundStyle(.secondary)
    }.frame(maxWidth: .infinity)
  }

  private func vector(_ title: String, _ x: Double, _ y: Double, _ z: Double) -> some View {
    VStack(alignment: .leading) {
      Text(title).font(.caption).foregroundStyle(.secondary)
      Text(String(format: "%+.2f   %+.2f   %+.2f", x,y,z)).font(.body.monospacedDigit()).minimumScaleFactor(0.65)
    }
  }
}

private struct Axes: View {
  let pose: CMAttitude?
  var body: some View {
    let matrix = pose?.rotationMatrix
    return Canvas { context, size in
      let center = CGPoint(x: size.width/2, y: size.height/2)
      let radius = min(size.width,size.height)*0.34
      context.stroke(Path(ellipseIn: CGRect(x: center.x-radius, y: center.y-radius, width: 2*radius, height: 2*radius)), with: .color(.secondary.opacity(0.25)), lineWidth: 1)
      guard let m = matrix else { return }
      let axes: [(String,Color,Double,Double,Double)] = [
        ("X",.orange,m.m11,m.m12,m.m13),
        ("Y",.green,m.m21,m.m22,m.m23),
        ("Z",.blue,m.m31,m.m32,m.m33)
      ]
      for (label,color,x,y,z) in axes.sorted(by: { $0.4 < $1.4 }) {
        let dx = CGFloat(0.866*x - 0.5*z)
        let dy = CGFloat(0.25*x - 0.866*y + 0.433*z)
        var line = Path()
        line.move(to: center)
        line.addLine(to: CGPoint(x: center.x+radius*dx,y: center.y+radius*dy))
        context.stroke(line, with: .color(color), style: StrokeStyle(lineWidth: 4, lineCap: .round))
        context.draw(Text(label).bold().foregroundColor(color), at: CGPoint(x: center.x+(radius+13)*dx,y: center.y+(radius+13)*dy))
      }
    }.accessibilityLabel("Sensor orientation")
  }
}
