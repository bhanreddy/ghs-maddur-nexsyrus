import CoreHaptics
import ExpoModulesCore

public class EntranceHapticsModule: Module {
  private let queue = DispatchQueue(label: "schoolims.entrance", qos: .userInteractive)
  private let feedback = EntranceFeedback()

  public func definition() -> ModuleDefinition {
    Name("EntranceHaptics")
    AsyncFunction("prepare") { [feedback] in
      try? feedback.prepare()
    }.runOnQueue(queue)
    AsyncFunction("play") { [feedback] (times: [Int], gains: [Double]) in
      try? feedback.play(times, gains)
    }.runOnQueue(queue)
    AsyncFunction("glide") { [feedback] (milliseconds: Int) in
      try feedback.glide(milliseconds)
    }.runOnQueue(queue)
    AsyncFunction("cancel") { [feedback] in
      feedback.cancel()
    }.runOnQueue(queue)
    OnAppEntersBackground { [queue, feedback] in
      queue.async { feedback.cancel() }
    }
    OnDestroy { [queue, feedback] in
      queue.async { feedback.cancel() }
    }
  }
}

// All engine access is confined to the same serial queue, including prewarming.
private final class EntranceFeedback {
  private var engine: CHHapticEngine?
  private var player: CHHapticPatternPlayer?

  func prepare() throws {
    guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
    if engine == nil {
      let next = try CHHapticEngine()
      next.playsHapticsOnly = true
      next.isAutoShutdownEnabled = true
      engine = next
    }
    try engine?.start()
  }

  func play(_ times: [Int], _ gains: [Double]) throws {
    guard (2...16).contains(times.count), times.count == gains.count,
          times.allSatisfy({ (0...500).contains($0) }),
          gains.allSatisfy({ (0...0.5).contains($0) }) else { return }
    cancel()
    try prepare()
    guard let engine else { return }
    let events = times.indices.map { i in
      CHHapticEvent(eventType: .hapticTransient, parameters: [
        CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(gains[i])),
        CHHapticEventParameter(parameterID: .hapticSharpness, value: i == times.count - 1 ? 0.65 : 0.26)
      ], relativeTime: Double(times[i]) / 1000)
    }
    let pattern = try CHHapticPattern(events: events, parameters: [])
    player = try engine.makePlayer(with: pattern)
    try player?.start(atTime: CHHapticTimeImmediate)
  }

  func glide(_ milliseconds: Int) throws {
    guard (150...450).contains(milliseconds) else { return }
    cancel()
    try prepare()
    guard let engine else { return }
    let duration = Double(milliseconds) / 1000
    let touch = CHHapticEvent(eventType: .hapticContinuous, parameters: [
      CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.32),
      CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.16)
    ], relativeTime: 0, duration: duration)
    let ramp = CHHapticParameterCurve(parameterID: .hapticIntensityControl, controlPoints: [
      .init(relativeTime: 0, value: 0.18),
      .init(relativeTime: duration * 0.25, value: 1),
      .init(relativeTime: duration * 0.7, value: 0.34),
      .init(relativeTime: duration, value: 0)
    ], relativeTime: 0)
    let pattern = try CHHapticPattern(events: [touch], parameterCurves: [ramp])
    player = try engine.makePlayer(with: pattern)
    try player?.start(atTime: CHHapticTimeImmediate)
  }

  func cancel() {
    try? player?.stop(atTime: CHHapticTimeImmediate)
    player = nil
  }
}
