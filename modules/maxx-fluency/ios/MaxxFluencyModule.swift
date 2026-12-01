import AVFoundation
import CryptoKit
import ExpoModulesCore
import UIKit
#if canImport(SherpaOnnxC)
import SherpaOnnxC
#endif

// C API configuration verified against the official v2.0.1 Swift example.
// No cloud speech API, files containing child audio, or pronunciation scoring.
public final class MaxxFluencyModule: Module {
  private let queue = DispatchQueue(label: "schoolims.fluency.inference", qos: .userInitiated)
  private let lock = NSLock()
  private var generation = 0
  private var pending = 0
  private var active = false
  private var interrupted = false
  private var audio: AVAudioEngine?
  private var converter: AVAudioConverter?
  private var sessionID = ""
  private var segment = 0
  private var revision = 0
  private var lastText = ""
  private var finalEvents: [[String: Any]] = []
  private var samples = 0
  private var clipped = 0
  private var peak: Float = 0
  private var lastMeter: Double = 0
  private var observers: [NSObjectProtocol] = []
  #if canImport(SherpaOnnxC)
  private var recognizer: OpaquePointer?
  private var stream: OpaquePointer?
  private var strings: [UnsafeMutablePointer<CChar>] = []
  #endif
  private let expected = [
    "encoder-epoch-99-avg-1.int8.onnx": "3810755ce7c3ab26b42a8bcf39d191308fa27fb0f53358823ba46141d03b7eb3",
    "decoder-epoch-99-avg-1.onnx": "45a7f940ecfb53d89fa270ad11b88b961e53a317203eb24b1c8e95ed208b0f30",
    "joiner-epoch-99-avg-1.int8.onnx": "e085d73b593cf9b0707f370dbd656d58327d3fe36d80d849202ef81df02cb01e",
    "tokens.txt": "49e3c2646595fd907228b3c6787069658f67b17377c60aeb8619c4551b2316fb"
  ]
  public func definition() -> ModuleDefinition {
    Name("MaxxFluencySpeech")
    Events("onRecognition", "onCaptureError", "onAudioLevel")
    OnCreate {
      self.observers = [AVAudioSession.interruptionNotification, AVAudioSession.routeChangeNotification].map { name in
        NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] notification in
          guard let self = self, self.isActive() else { return }
          if name == AVAudioSession.routeChangeNotification,
            let raw = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
            AVAudioSession.RouteChangeReason(rawValue: raw) == .categoryChange { return }
          self.sendEvent("onCaptureError", ["sessionId": self.sessionID, "code": "AUDIO_INTERRUPTED"])
          self.cancelCapture()
        }
      }
    }
    AsyncFunction("prepare") { (locale: String, promise: Promise) in
      self.queue.async {
        #if canImport(SherpaOnnxC)
        do {
          guard !self.isActive(), ["en", "en-US"].contains(locale) else { throw self.error() }
          if self.recognizer == nil { try self.loadModel() }
          promise.resolve(self.preparation(true, nil))
        } catch { promise.resolve(self.preparation(false, "MODEL_OR_RUNTIME_UNAVAILABLE")) }
        #else
        promise.resolve(self.preparation(false, "IOS_SHERPA_FRAMEWORK_NOT_INSTALLED"))
        #endif
      }
    }
    AsyncFunction("start") { (id: String, consent: String, promise: Promise) in
      self.lock.lock(); self.generation += 1; let ticket = self.generation; self.lock.unlock()
      self.queue.async {
        #if canImport(SherpaOnnxC)
        guard self.recognizer != nil, !id.isEmpty, !consent.isEmpty, !self.isActive() else { promise.reject("NOT_READY", "Preparation and parental consent required"); return }
        self.clearStream()
        guard let stream = SherpaOnnxCreateOnlineStream(self.recognizer) else { promise.reject("MODEL_FAILED", "Offline stream unavailable"); return }
        self.stream = stream
        self.lock.lock(); self.interrupted = false; self.lock.unlock()
        self.sessionID = id; self.segment = 0; self.revision = 0; self.lastText = ""; self.finalEvents = []; self.samples = 0; self.clipped = 0; self.peak = 0; self.lastMeter = 0
        DispatchQueue.main.async {
          do {
            self.lock.lock(); let current = ticket == self.generation; self.lock.unlock()
            guard current, UIApplication.shared.applicationState == .active,
              AVAudioSession.sharedInstance().recordPermission == .granted else { throw self.error() }
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: [.allowBluetooth])
            try session.setActive(true)
            let audio = AVAudioEngine(), node = audio.inputNode
            let input = node.outputFormat(forBus: 0)
            guard input.sampleRate > 0, input.channelCount > 0, !input.isInterleaved,
              let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false),
              let converter = AVAudioConverter(from: input, to: target) else { throw self.error() }
            self.converter = converter; self.audio = audio
            self.lock.lock(); self.active = true; self.lock.unlock()
            node.installTap(onBus: 0, bufferSize: 1024, format: input) { [weak self] buffer, _ in self?.enqueue(buffer, ticket: ticket) }
            audio.prepare(); try audio.start(); promise.resolve(nil)
          } catch {
            self.cancelCapture(); promise.reject("CAPTURE_FAILED", "Microphone capture could not start")
          }
        }
        #else
        promise.reject("NATIVE_UNAVAILABLE", "Install the verified iOS Sherpa runtime first")
        #endif
      }
    }
    AsyncFunction("finalize") { (promise: Promise) in
      self.stopAudio()
      self.queue.async {
        #if canImport(SherpaOnnxC)
        do { try self.flushConverter() } catch {
          self.clearStream(); self.converter = nil
          promise.reject("RESAMPLING_FAILED", "Microphone conversion could not finish"); return
        }
        if let stream = self.stream, let recognizer = self.recognizer {
          let padding = [Float](repeating: 0, count: 8000)
          padding.withUnsafeBufferPointer { SherpaOnnxOnlineStreamAcceptWaveform(stream, 16000, $0.baseAddress, Int32($0.count)) }
          SherpaOnnxOnlineStreamInputFinished(stream)
          while SherpaOnnxIsOnlineStreamReady(recognizer, stream) != 0 { SherpaOnnxDecodeOnlineStream(recognizer, stream) }
          self.publish(final: true)
        }
        #endif
        promise.resolve(["events": self.finalEvents, "interrupted": self.wasInterrupted(), "samples": self.samples, "clippedFraction": self.samples > 0 ? Double(self.clipped)/Double(self.samples) : 0, "peak": Double(self.peak)])
        self.clearStream(); self.converter = nil
      }
    }
    AsyncFunction("cancel") { (promise: Promise) in self.cancelCapture(); self.queue.async { promise.resolve(nil) } }
    AsyncFunction("dispose") { (promise: Promise) in self.cancelCapture(); self.queue.async { self.destroyModel(); promise.resolve(nil) } }
    OnAppEntersBackground { self.cancelCapture() }
    OnDestroy { self.observers.forEach { NotificationCenter.default.removeObserver($0) }; self.cancelCapture(); self.queue.async { self.destroyModel() } }
  }
  private func isActive() -> Bool { lock.lock(); defer { lock.unlock() }; return active }
  private func wasInterrupted() -> Bool { lock.lock(); defer { lock.unlock() }; return interrupted }
  private func markInterrupted() { lock.lock(); interrupted = true; lock.unlock() }
  private func error() -> NSError { NSError(domain: "MaxxFluency", code: 1) }
  private func stopAudio() {
    let stop = {
      self.lock.lock(); self.active = false; self.lock.unlock()
      if let audio = self.audio { audio.inputNode.removeTap(onBus: 0); audio.stop() }
      self.audio = nil
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
    if Thread.isMainThread { stop() } else { DispatchQueue.main.sync(execute: stop) }
  }
  private func cancelCapture() {
    lock.lock(); generation += 1; interrupted = true; lock.unlock(); stopAudio()
    queue.async { self.clearStream(); self.converter = nil }
  }
  private func enqueue(_ input: AVAudioPCMBuffer, ticket: Int) {
    lock.lock()
    guard active, ticket == generation, pending < 4 else {
      let overflow = active && ticket == generation && pending >= 4
      lock.unlock()
      if overflow { markInterrupted(); DispatchQueue.main.async { self.sendEvent("onCaptureError", ["sessionId": self.sessionID, "code": "AUDIO_PROCESSING_OVERRUN"]); self.cancelCapture() } }
      return
    }
    pending += 1; lock.unlock()
    guard let source = input.floatChannelData,
      let copy = AVAudioPCMBuffer(pcmFormat: input.format, frameCapacity: input.frameLength), let dest = copy.floatChannelData else {
      lock.lock(); pending -= 1; interrupted = true; lock.unlock()
      DispatchQueue.main.async { self.sendEvent("onCaptureError", ["sessionId": self.sessionID, "code": "AUDIO_COPY_FAILED"]); self.cancelCapture() }; return
    }
    copy.frameLength = input.frameLength
    for channel in 0..<Int(input.format.channelCount) { dest[channel].update(from: source[channel], count: Int(input.frameLength)) }
    queue.async {
      defer { for channel in 0..<Int(copy.format.channelCount) { dest[channel].update(repeating: 0, count: Int(copy.frameLength)) }; self.lock.lock(); self.pending -= 1; self.lock.unlock() }
      self.lock.lock(); let current = ticket == self.generation; self.lock.unlock()
      guard current else { return }
      #if canImport(SherpaOnnxC)
      guard let converter = self.converter, let stream = self.stream, let recognizer = self.recognizer else { return }
      let capacity = AVAudioFrameCount(ceil(Double(copy.frameLength)*16000/copy.format.sampleRate)+32)
      guard let output = AVAudioPCMBuffer(pcmFormat: converter.outputFormat, frameCapacity: capacity) else { return }
      var used = false, conversionError: NSError?
      converter.convert(to: output, error: &conversionError) { _, status in
        if used { status.pointee = .noDataNow; return nil }
        used = true; status.pointee = .haveData; return copy
      }
      guard conversionError == nil, output.floatChannelData != nil else {
        self.markInterrupted()
        DispatchQueue.main.async { self.sendEvent("onCaptureError", ["sessionId": self.sessionID, "code": "RESAMPLING_FAILED"]); self.cancelCapture() }; return
      }
      self.consume(output, stream: stream, recognizer: recognizer)
      #endif
    }
  }
  private func clearStream() {
    #if canImport(SherpaOnnxC)
    if let stream = stream { SherpaOnnxDestroyOnlineStream(stream) }; stream = nil
    #endif
    finalEvents = []; lastText = ""; sessionID = ""
  }
  private func destroyModel() {
    clearStream()
    #if canImport(SherpaOnnxC)
    if let recognizer = recognizer { SherpaOnnxDestroyOnlineRecognizer(recognizer) }; recognizer = nil
    strings.forEach { free($0) }; strings = []
    #endif
  }
  #if canImport(SherpaOnnxC)
  private func consume(_ output: AVAudioPCMBuffer, stream: OpaquePointer, recognizer: OpaquePointer) {
    guard let values = output.floatChannelData?[0] else { return }
    let count = Int(output.frameLength)
    defer { values.update(repeating: 0, count: count) }
    guard samples + count <= 16000 * 7200 else {
      markInterrupted()
      DispatchQueue.main.async { self.sendEvent("onCaptureError", ["sessionId": self.sessionID, "code": "CAPTURE_LIMIT_REACHED"]); self.cancelCapture() }; return
    }
    var squares: Double = 0
    for i in 0..<count { squares += Double(values[i])*Double(values[i]); peak = max(peak, abs(values[i])); if abs(values[i]) >= 0.999 { clipped += 1 } }
    let now = ProcessInfo.processInfo.systemUptime
    if count > 0 && now-lastMeter >= 0.2 { lastMeter = now; sendEvent("onAudioLevel", ["sessionId": sessionID, "level": min(1, sqrt(squares/Double(count)))]) }
    samples += count
    SherpaOnnxOnlineStreamAcceptWaveform(stream, 16000, values, Int32(count))
    while SherpaOnnxIsOnlineStreamReady(recognizer, stream) != 0 { SherpaOnnxDecodeOnlineStream(recognizer, stream) }
    publish(final: false)
    if SherpaOnnxOnlineStreamIsEndpoint(recognizer, stream) != 0 { publish(final: true); SherpaOnnxOnlineStreamReset(recognizer, stream); segment += 1; revision = 0; lastText = "" }
  }
  private func flushConverter() throws {
    guard let converter = converter, let stream = stream, let recognizer = recognizer else { return }
    // Drain the real resampler before ASR-only zero padding; do not drop its buffered tail.
    for _ in 0..<8 {
      guard let output = AVAudioPCMBuffer(pcmFormat: converter.outputFormat, frameCapacity: 4096) else { throw error() }
      var conversionError: NSError?
      let status = converter.convert(to: output, error: &conversionError) { _, inputStatus in inputStatus.pointee = .endOfStream; return nil }
      guard conversionError == nil, status != .error else { throw error() }
      if output.frameLength > 0 { consume(output, stream: stream, recognizer: recognizer) }
      if status == .endOfStream { return }
    }
    throw error()
  }
  private func cString(_ value: String) -> UnsafePointer<CChar> {
    let pointer = strdup(value)!; strings.append(pointer); return UnsafePointer(pointer)
  }
  private func loadModel() throws {
    guard let bundleURL = [Bundle(for: MaxxFluencyModule.self), Bundle.main].compactMap({ $0.url(forResource: "MaxxFluencyModels", withExtension: "bundle") }).first, let bundle = Bundle(url: bundleURL) else { throw error() }
    var paths: [String: String] = [:]
    for (name, digest) in expected {
      guard let path = bundle.path(forResource: name, ofType: nil), let input = InputStream(fileAtPath: path) else { throw error() }
      input.open(); defer { input.close() }; var hasher = SHA256(); var bytes = [UInt8](repeating: 0, count: 65536)
      while true { let count = input.read(&bytes, maxLength: bytes.count); if count < 0 { throw error() }; if count == 0 { break }; hasher.update(data: Data(bytes[0..<count])) }
      guard hasher.finalize().map({ String(format: "%02x", $0) }).joined() == digest else { throw error() }
      paths[name] = path
    }
    var config = SherpaOnnxOnlineRecognizerConfig()
    config.feat_config.sample_rate = 16000; config.feat_config.feature_dim = 80
    config.model_config.transducer.encoder = cString(paths["encoder-epoch-99-avg-1.int8.onnx"]!)
    config.model_config.transducer.decoder = cString(paths["decoder-epoch-99-avg-1.onnx"]!)
    config.model_config.transducer.joiner = cString(paths["joiner-epoch-99-avg-1.int8.onnx"]!)
    config.model_config.tokens = cString(paths["tokens.txt"]!); config.model_config.provider = cString("cpu"); config.model_config.num_threads = 2
    config.decoding_method = cString("greedy_search"); config.max_active_paths = 4; config.enable_endpoint = 1
    config.rule1_min_trailing_silence = 2.4; config.rule2_min_trailing_silence = 1.2; config.rule3_min_utterance_length = 30
    guard let model = SherpaOnnxCreateOnlineRecognizer(&config) else { destroyModel(); throw error() }; recognizer = model
  }
  private func publish(final: Bool) {
    guard let recognizer = recognizer, let stream = stream, let result = SherpaOnnxGetOnlineStreamResult(recognizer, stream) else { return }
    defer { SherpaOnnxDestroyOnlineRecognizerResult(result) }
    guard let textPointer = result.pointee.text else { return }
    let text = String(cString: textPointer).trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, final || text != lastText else { return }
    lastText = text; revision += 1
    let event: [String: Any] = ["sessionId": sessionID, "segmentId": "segment-\(segment)", "segmentOrder": segment, "revision": revision, "final": final,
      "arrivalMs": ProcessInfo.processInfo.systemUptime*1000, "words": text.split(whereSeparator: { $0.isWhitespace }).map { ["text": String($0)] }]
    if final { finalEvents.append(event) }; sendEvent("onRecognition", event)
  }
  #endif
  private func preparation(_ ready: Bool, _ blocker: String?) -> [String: Any] {
    ["ready": ready, "blockers": blocker.map { [$0] } ?? [], "capabilities": ["engineVersion": "sherpa-onnx-2.0.1", "modelVersion": "zipformer-en-20M-2023-02-17-quantized", "onDeviceVerified": ready,
      "locales": ["en", "en-US"], "streaming": true, "timestamps": "none", "confidence": "none", "audioAccess": true, "pronunciation": "unavailable"]]
  }
}
