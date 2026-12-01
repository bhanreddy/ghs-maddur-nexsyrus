package com.schoolims.fluency
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Builds without the optional native runtime remain usable for parent Tap-along.
// This is an unavailable adapter, never a simulated recognizer.
class MaxxFluencyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MaxxFluencySpeech")
    Events("onRecognition", "onCaptureError", "onAudioLevel")
    AsyncFunction("prepare") { _: String -> mapOf("ready" to false, "blockers" to listOf("NATIVE_RUNTIME_NOT_BUNDLED"),
      "capabilities" to mapOf("engineVersion" to "not-installed", "modelVersion" to "not-installed", "onDeviceVerified" to false,
        "locales" to emptyList<String>(), "streaming" to false, "timestamps" to "none", "confidence" to "none", "audioAccess" to false, "pronunciation" to "unavailable")) }
    AsyncFunction("start") { _: String, _: String, promise: Promise -> promise.reject("NATIVE_UNAVAILABLE", "Install a verified native ASR build or use parent Tap-along", null) }
    AsyncFunction("finalize") { promise: Promise -> promise.reject("NATIVE_UNAVAILABLE", "No recognition was started", null) }
    AsyncFunction("cancel") { }
    AsyncFunction("dispose") { }
  }
}
