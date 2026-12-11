package com.schoolims.speech

import android.os.Build
import java.util.concurrent.atomic.AtomicBoolean

internal object WhisperNative {
  val supported: Boolean by lazy {
    Build.SUPPORTED_ABIS.firstOrNull() in setOf("arm64-v8a", "x86_64") &&
      runCatching { System.loadLibrary("sic_whisper") }.isSuccess
  }

  @JvmStatic external fun decode(path: String, audio: FloatArray, samples: Int, language: String,
    threads: Int, cancellation: AtomicBoolean): ByteArray?
}
