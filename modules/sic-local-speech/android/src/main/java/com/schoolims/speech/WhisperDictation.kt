package com.schoolims.speech

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

internal class WhisperDictation(
  private val transcript: (String, String) -> Unit,
  private val complete: (String, Boolean) -> Unit,
) {
  private class Session(val id: String) {
    val finished = AtomicBoolean(false)
    val cancelled = AtomicBoolean(false)
  }

  private val worker = Executors.newSingleThreadExecutor()
  private var active: Session? = null
  private var closed = false

  @Synchronized fun start(context: Context, model: File, locale: String, id: String): Boolean {
    if (closed || active != null || !WhisperNative.supported ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false
    val session = Session(id)
    active = session
    worker.execute { record(session, model, locale.substringBefore('-')) }
    return true
  }

  @Synchronized fun finish(id: String) {
    active?.takeIf { it.id == id }?.finished?.set(true)
  }

  @Synchronized fun cancel(id: String? = null) {
    active?.takeIf { id == null || it.id == id }?.cancelled?.set(true)
  }

  @Synchronized fun running() = active != null

  @Synchronized fun close() {
    closed = true
    cancel()
    worker.shutdown()
  }

  private fun record(session: Session, model: File, language: String) {
    val samples = ShortArray(speechSampleRate * 20)
    var audio: FloatArray? = null
    try {
      val count = capturePcm(samples, session.finished, session.cancelled)
      if (count == 0 || session.cancelled.get()) return
      audio = FloatArray(count) { samples[it] / 32768f }
      val threads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 4)
      val decoded = WhisperNative.decode(model.path, audio, count, language, threads, session.cancelled)
        ?.toString(Charsets.UTF_8)?.trim().orEmpty()
      if (usableTranscript(decoded, language) && !session.cancelled.get()) {
        transcript(session.id, decoded)
        finishSession(session, false)
      }
    } catch (_: RuntimeException) {
      // Devices may revoke recording access or interrupt capture.
    } finally {
      samples.fill(0)
      audio?.fill(0f)
      finishSession(session, true)
    }
  }

  private fun usableTranscript(text: String, language: String): Boolean {
    val expected = when (language) {
      "te" -> Character.UnicodeScript.TELUGU
      "hi" -> Character.UnicodeScript.DEVANAGARI
      else -> Character.UnicodeScript.LATIN
    }
    val words = text.lowercase().split(Regex("\\s+")).filter(String::isNotBlank)
    if (words.size >= 8 && words.groupingBy { it }.eachCount().values.any { it * 2 >= words.size }) return false
    val letters = text.filter(Char::isLetter)
    if (letters.isEmpty()) return false
    val accepted = letters.count {
      val script = Character.UnicodeScript.of(it.code)
      script == expected || script == Character.UnicodeScript.LATIN
    }
    return accepted * 4 >= letters.length * 3
  }

  @Synchronized private fun finishSession(session: Session, failed: Boolean) {
    if (active !== session) return
    active = null
    if (!session.cancelled.get()) complete(session.id, failed)
  }
}
