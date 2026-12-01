package com.schoolims.fluency

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioRecordingConfiguration
import android.media.AudioRouting
import android.media.MediaRecorder
import android.os.SystemClock
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineRecognizer
import com.k2fsa.sherpa.onnx.OnlineRecognizerConfig
import com.k2fsa.sherpa.onnx.OnlineStream
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.abs
import kotlin.math.sqrt

/** One PCM microphone owner. No network calls, audio files, cloud fallback or pronunciation inference. */
class MaxxFluencyModule : Module() {
  private val worker = Executors.newSingleThreadExecutor()
  private val generation = AtomicLong(0)
  private val captureLock = Any()
  private var routedDeviceId: Int? = null
  private val routeListener = AudioRouting.OnRoutingChangedListener { routing ->
    if (capturing && routing === recorder) {
      val next = routing.routedDevice?.id
      if (routedDeviceId != null && next != routedDeviceId) interruptCapture("AUDIO_ROUTE_CHANGED")
      routedDeviceId = next
    }
  }
  private val recordingCallback = object : AudioManager.AudioRecordingCallback() {
    override fun onRecordingConfigChanged(configs: MutableList<AudioRecordingConfiguration>) {
      if (Build.VERSION.SDK_INT >= 29 && capturing && configs.any { it.clientAudioSessionId == recorder?.audioSessionId && it.isClientSilenced }) interruptCapture("MICROPHONE_SILENCED")
    }
  }
  private var engine: OnlineRecognizer? = null
  private var stream: OnlineStream? = null
  @Volatile private var recorder: AudioRecord? = null
  @Volatile private var capturing = false
  @Volatile private var cancelled = false
  private var sessionId: String? = null
  private var segment = 0
  private var revision = 0
  private var lastText = ""
  private var samples = 0L
  private var clipped = 0L
  private var peak = 0f
  private var lastMeter = 0L
  private val finalized = mutableListOf<Map<String, Any>>()
  private val assetRoot = "fluency-en-20m/"
  private val hashes = mapOf(
    "encoder-epoch-99-avg-1.int8.onnx" to "3810755ce7c3ab26b42a8bcf39d191308fa27fb0f53358823ba46141d03b7eb3",
    "decoder-epoch-99-avg-1.onnx" to "45a7f940ecfb53d89fa270ad11b88b961e53a317203eb24b1c8e95ed208b0f30",
    "joiner-epoch-99-avg-1.int8.onnx" to "e085d73b593cf9b0707f370dbd656d58327d3fe36d80d849202ef81df02cb01e",
    "tokens.txt" to "49e3c2646595fd907228b3c6787069658f67b17377c60aeb8619c4551b2316fb"
  )
  override fun definition() = ModuleDefinition {
    Name("MaxxFluencySpeech")
    Events("onRecognition", "onCaptureError", "onAudioLevel")
    AsyncFunction("prepare") { language: String, promise: Promise ->
      worker.execute {
        try {
          if (capturing) throw IllegalStateException("Capture already running")
          val context = appContext.reactContext ?: throw IllegalStateException("App context unavailable")
          if (language !in setOf("en", "en-US")) { promise.resolve(preparation(false, "SUPPORTED_ENGLISH_ONLY")); return@execute }
          if (engine == null) {
            for ((name, expected) in hashes) {
              val digest = MessageDigest.getInstance("SHA-256")
              context.assets.open(assetRoot + name).use { input ->
                val chunk = ByteArray(65536)
                while (true) { val size = input.read(chunk); if (size < 0) break; digest.update(chunk, 0, size) }
                chunk.fill(0)
              }
              val actual = digest.digest().joinToString("") { "%02x".format(it) }
              if (actual != expected) throw IllegalStateException("MODEL_CHECKSUM_MISMATCH")
            }
            val model = OnlineModelConfig(
              transducer = OnlineTransducerModelConfig(encoder = assetRoot + hashes.keys.first(), decoder = assetRoot + "decoder-epoch-99-avg-1.onnx", joiner = assetRoot + "joiner-epoch-99-avg-1.int8.onnx"),
              tokens = assetRoot + "tokens.txt", numThreads = 2, debug = false, provider = "cpu"
            )
            engine = OnlineRecognizer(context.assets, OnlineRecognizerConfig(featConfig = FeatureConfig(sampleRate = 16000, featureDim = 80), modelConfig = model, enableEndpoint = true, decodingMethod = "greedy_search"))
          }
          promise.resolve(preparation(true, null))
        } catch (_: Throwable) { engine?.release(); engine = null; promise.resolve(preparation(false, "MODEL_OR_RUNTIME_UNAVAILABLE")) }
      }
    }
    AsyncFunction("start") { id: String, consent: String, promise: Promise ->
      val ticket = generation.incrementAndGet()
      worker.execute {
        try {
          val context = appContext.reactContext ?: throw IllegalStateException("Context unavailable")
          if (ticket != generation.get() || engine == null || capturing || id.isBlank() || consent.isBlank()) throw IllegalStateException("Preparation and consent required")
          if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) throw IllegalStateException("Microphone permission denied")
          val minimum = AudioRecord.getMinBufferSize(16000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)
          if (minimum <= 0) throw IllegalStateException("16 kHz PCM capture unsupported")
          val audio = AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
            .setAudioFormat(AudioFormat.Builder().setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_FLOAT).build())
            .setBufferSizeInBytes(maxOf(minimum * 2, 16000)).build()
          recorder = audio
          if (audio.state != AudioRecord.STATE_INITIALIZED || audio.sampleRate != 16000) throw IllegalStateException("Capture initialization failed")
          sessionId = id; segment = 0; revision = 0; samples = 0; clipped = 0; peak = 0f; lastMeter = 0; lastText = ""; finalized.clear()
          stream = engine!!.createStream()
          synchronized(captureLock) {
            if (ticket != generation.get()) throw IllegalStateException("Capture cancelled")
            cancelled = false; audio.startRecording(); capturing = true
          }
          routedDeviceId = audio.routedDevice?.id
          audio.addOnRoutingChangedListener(routeListener, Handler(Looper.getMainLooper()))
          if (Build.VERSION.SDK_INT >= 29) audio.registerAudioRecordingCallback(ContextCompat.getMainExecutor(context), recordingCallback)
          promise.resolve(null)
          capture(audio)
        } catch (_: Throwable) { capturing = false; releaseRecorder(); clearSession(); promise.reject("CAPTURE_FAILED", "Offline microphone capture could not start", null) }
      }
    }
    AsyncFunction("finalize") { promise: Promise ->
      stopCapture()
      worker.execute {
        try {
          val active = stream
          if (active != null && !cancelled) {
            // Real zero padding is passed through the same audio sample rate, then input is finalized.
            active.acceptWaveform(FloatArray(8000), 16000); active.inputFinished()
            while (engine!!.isReady(active)) engine!!.decode(active)
            publish(true)
          }
          promise.resolve(mapOf("events" to finalized.toList(), "interrupted" to cancelled, "samples" to samples,
            "clippedFraction" to if (samples > 0) clipped.toDouble() / samples else 0.0, "peak" to peak.toDouble()))
        } catch (_: Throwable) { promise.reject("FINALIZE_FAILED", "Offline recognition could not finish", null) }
        finally { clearSession() }
      }
    }
    AsyncFunction("cancel") { promise: Promise ->
      generation.incrementAndGet(); cancelled = true; stopCapture(); worker.execute { clearSession(); promise.resolve(null) }
    }
    AsyncFunction("dispose") { promise: Promise ->
      generation.incrementAndGet(); cancelled = true; stopCapture(); worker.execute { clearSession(); engine?.release(); engine = null; promise.resolve(null) }
    }
    OnActivityEntersBackground { generation.incrementAndGet(); cancelled = true; stopCapture(); worker.execute { clearSession() } }
    OnDestroy { generation.incrementAndGet(); cancelled = true; stopCapture(); worker.execute { clearSession(); engine?.release(); engine = null }; worker.shutdown() }
  }
  private fun capture(audio: AudioRecord) {
    val chunk = FloatArray(1600)
    try {
      while (capturing && !cancelled) {
        val count = audio.read(chunk, 0, chunk.size, AudioRecord.READ_BLOCKING)
        if (count < 0) { if (capturing) throw IllegalStateException("Audio route interrupted"); break }
        if (count == 0) continue
        var squares = 0.0
        for (i in 0 until count) { val amplitude = abs(chunk[i]); squares += chunk[i].toDouble()*chunk[i]; peak = maxOf(peak, amplitude); if (amplitude >= 0.999f) clipped++ }
        val now = SystemClock.elapsedRealtime()
        if (now-lastMeter >= 200) { lastMeter=now; sendEvent("onAudioLevel",mapOf("sessionId" to sessionId,"level" to sqrt(squares/count).coerceIn(0.0,1.0))) }
        samples += count
        if (samples > 16000L * 7200L) throw IllegalStateException("Session duration limit")
        val pcm = if (count == chunk.size) chunk else chunk.copyOf(count)
        stream!!.acceptWaveform(pcm, 16000)
        while (engine!!.isReady(stream!!)) engine!!.decode(stream!!)
        publish(false)
        if (engine!!.isEndpoint(stream!!)) { publish(true); engine!!.reset(stream!!); segment++; revision = 0; lastText = "" }
        if (pcm !== chunk) pcm.fill(0f)
        chunk.fill(0f)
      }
    } catch (_: Throwable) {
      if (!cancelled) sendEvent("onCaptureError", mapOf("sessionId" to sessionId, "code" to "AUDIO_INTERRUPTED"))
      cancelled = true
    } finally { chunk.fill(0f); capturing = false; releaseRecorder(); if (cancelled) clearSession() }
  }
  private fun publish(final: Boolean) {
    val active = stream ?: return
    val text = engine?.getResult(active)?.text?.trim().orEmpty()
    if (text.isEmpty() || (!final && text == lastText)) return
    lastText = text
    val payload = mapOf("sessionId" to (sessionId ?: return), "segmentId" to "segment-$segment", "segmentOrder" to segment,
      "revision" to ++revision, "final" to final, "arrivalMs" to SystemClock.elapsedRealtime().toDouble(),
      "words" to text.split(Regex("\\s+")).filter { it.isNotBlank() }.map { mapOf("text" to it) })
    if (final) finalized.add(payload)
    sendEvent("onRecognition", payload)
  }
  private fun interruptCapture(code: String) { if (!capturing) return; sendEvent("onCaptureError",mapOf("sessionId" to sessionId,"code" to code)); generation.incrementAndGet(); cancelled = true; stopCapture() }
  private fun stopCapture() { synchronized(captureLock) { capturing = false; try { recorder?.stop() } catch (_: RuntimeException) {} } }
  private fun releaseRecorder() { val old = recorder; recorder = null; try { old?.removeOnRoutingChangedListener(routeListener); if (Build.VERSION.SDK_INT >= 29) old?.unregisterAudioRecordingCallback(recordingCallback); old?.release() } catch (_: RuntimeException) {} }
  private fun clearSession() { stream?.release(); stream = null; sessionId = null; lastText = ""; finalized.clear() }
  private fun preparation(ready: Boolean, blocker: String?) = mapOf("ready" to ready, "blockers" to if (blocker == null) emptyList<String>() else listOf(blocker),
    "capabilities" to mapOf("engineVersion" to "sherpa-onnx-2.0.1", "modelVersion" to "zipformer-en-20M-2023-02-17-quantized",
      "onDeviceVerified" to ready, "locales" to listOf("en", "en-US"), "streaming" to true, "timestamps" to "none", "confidence" to "none", "audioAccess" to true, "pronunciation" to "unavailable"))
}
