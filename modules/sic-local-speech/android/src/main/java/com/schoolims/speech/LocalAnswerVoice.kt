package com.schoolims.speech

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import expo.modules.kotlin.Promise
import java.util.Locale

// Expo Speech does not expose Voice.isNetworkConnectionRequired on Android.
// Inspect and speak with the same engine, so a missing voice cannot fall back to a network voice.
internal class LocalAnswerVoice(private val ended: (String, Boolean) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private var engine: TextToSpeech? = null
  private var ready = false
  private var generation = 0
  private val probes = mutableListOf<Pair<String, Promise>>()
  private var session: String? = null
  private var initTimeout: Runnable? = null
  private val idleTimeout = Runnable { close() }

  private fun releaseWhenIdle() {
    main.removeCallbacks(idleTimeout)
    main.postDelayed(idleTimeout, 30_000)
  }

  fun available(context: Context, language: String, promise: Promise) {
    if (ready) {
      promise.resolve(voice(language) != null)
      if (session == null) releaseWhenIdle()
      return
    }
    probes.add(language to promise)
    if (engine != null) return
    val token = ++generation
    fun complete(success: Boolean) {
      if (generation != token || ready) return
      initTimeout?.let(main::removeCallbacks)
      initTimeout = null
      ready = success
      if (success) {
        engine?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(id: String) = Unit
          override fun onDone(id: String) = finish(id, false)
          override fun onStop(id: String, interrupted: Boolean) = finish(id, false)
          @Deprecated("Required by Android") override fun onError(id: String) = finish(id, true)
        })
      }
      probes.forEach { (tag, pending) -> pending.resolve(success && voice(tag) != null) }
      probes.clear()
      if (success) releaseWhenIdle() else close()
    }
    try {
      engine = TextToSpeech(context.applicationContext) { status ->
        main.post { complete(status == TextToSpeech.SUCCESS) }
      }
      initTimeout = Runnable { complete(false) }
      main.postDelayed(initTimeout!!, 3000)
    } catch (_: RuntimeException) {
      complete(false)
    }
  }

  private fun voice(language: String): Voice? {
    val requested = Locale.forLanguageTag(language)
    val installed = try { engine?.voices.orEmpty() } catch (_: RuntimeException) { return null }
    return installed.filter {
      it.locale.language == requested.language && !it.isNetworkConnectionRequired &&
        TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
    }.minWithOrNull(compareBy<Voice> { if (it.locale == requested) 0 else 1 }
      .thenBy { it.latency }.thenByDescending { it.quality }.thenBy { it.name })
  }

  fun speak(text: String, language: String, id: String): Boolean {
    val tts = engine ?: return false
    val selected = voice(language) ?: return false
    if (!ready || text.isBlank() || text.length > TextToSpeech.getMaxSpeechInputLength()) return false
    if (tts.setVoice(selected) != TextToSpeech.SUCCESS || tts.voice != selected) return false
    main.removeCallbacks(idleTimeout)
    tts.setSpeechRate(0.95f)
    session = id
    if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS) return true
    session = null
    releaseWhenIdle()
    return false
  }

  private fun finish(id: String, failed: Boolean) {
    main.post {
      if (id == session) {
        session = null
        releaseWhenIdle()
        ended(id, failed)
      }
    }
  }

  fun stop() {
    session = null
    try { engine?.stop() } catch (_: RuntimeException) { close(); return }
    if (ready) releaseWhenIdle() else close()
  }

  fun close() {
    generation++
    main.removeCallbacks(idleTimeout)
    initTimeout?.let(main::removeCallbacks)
    initTimeout = null
    ready = false
    probes.forEach { it.second.resolve(false) }
    probes.clear()
    session = null
    val previous = engine
    engine = null
    runCatching { previous?.stop() }
    runCatching { previous?.shutdown() }
  }
}
