package com.schoolims.speech

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale

class SicLocalSpeechModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val locales = setOf("en-IN", "te-IN", "hi-IN")
  private val installedRecognitionLocales = mutableMapOf<String, String>()
  private var recognizer: SpeechRecognizer? = null
  private var session: String? = null

  private val answerVoice = LocalAnswerVoice { id, failed ->
    sendEvent("onVoiceEnd", mapOf("requestId" to id, "failed" to failed))
  }

  private val whisperModel = WhisperModel { status ->
    main.post { sendEvent("onWhisperModel", status) }
  }
  private val whisper = WhisperDictation(
    { id, text -> main.post { sendEvent("onTranscript", mapOf("requestId" to id, "text" to text)) } },
    { id, failed -> main.post { sendEvent("onEnd", mapOf("requestId" to id, "failed" to failed)) } },
  )
  private val teluguVoice = TeluguVoiceCapture { id, uri ->
    main.post { sendEvent("onTeluguRecording", mapOf("requestId" to id, "uri" to uri)) }
  }

  override fun definition() = ModuleDefinition {
    Name("SicLocalSpeech")
    Events("onTranscript", "onEnd", "onVoiceEnd", "onWhisperModel", "onTeluguRecording")

    AsyncFunction("startTeluguRecording") { id: String ->
      val context = appContext.reactContext
      if (context == null || whisper.running()) false
      else {
        clear()
        teluguVoice.start(context, id)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("finishTeluguRecording") { id: String -> teluguVoice.finish(id) }
    AsyncFunction("discardTeluguRecording") { id: String, promise: Promise -> teluguVoice.cancel(id) { promise.resolve(null) } }

    AsyncFunction("whisperStatus") {
      appContext.reactContext?.let(whisperModel::status) ?: mapOf("state" to "unavailable")
    }
    AsyncFunction("prepareBundledWhisper") {
      appContext.reactContext?.let(whisperModel::prepareBundled) ?: false
    }
    AsyncFunction("downloadWhisper") {
      appContext.reactContext?.let(whisperModel::start) ?: false
    }
    AsyncFunction("cancelWhisperDownload") { whisperModel.cancel() }
    AsyncFunction("removeWhisper") {
      val context = appContext.reactContext
      context != null && !whisper.running() && whisperModel.remove(context)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("startWhisper") { locale: String, id: String ->
      val context = appContext.reactContext
      val model = context?.let(whisperModel::installed)
      if (context == null || locale !in locales || model == null || teluguVoice.running()) false
      else {
        clear()
        whisper.start(context, model, locale, id)
      }
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("finishWhisper") { id: String -> whisper.finish(id) }
    AsyncFunction("cancelWhisper") { id: String -> whisper.cancel(id) }

    AsyncFunction("voiceAvailable") { language: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null || language !in locales) promise.resolve(false)
      else answerVoice.available(context, language, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("speakAnswer") { text: String, language: String, id: String ->
      language in locales && answerVoice.speak(text, language, id)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopAnswer") { answerVoice.stop() }.runOnQueue(Queues.MAIN)

    AsyncFunction("available") { language: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null || Build.VERSION.SDK_INT < 33 || language !in locales) {
        promise.resolve(false)
        return@AsyncFunction
      }
      var settled = false
      var probe: SpeechRecognizer? = null
      fun finish(installed: String?) {
        if (settled) return
        settled = true
        probe?.destroy()
        if (installed == null) installedRecognitionLocales.remove(language)
        else installedRecognitionLocales[language] = installed
        promise.resolve(installed != null)
      }
      fun check(target: String) {
        try {
          val candidate = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
          probe = candidate
          fun complete(installed: String?) {
            if (settled || probe !== candidate) return
            if (installed == null && target == "en-IN") {
              probe = null
              candidate.destroy()
              check("en-US")
            } else finish(installed)
          }
          candidate.checkRecognitionSupport(intent(target), context.mainExecutor, object : RecognitionSupportCallback {
            override fun onSupportResult(support: RecognitionSupport) {
              val installed = support.installedOnDeviceLanguages.map { Locale.forLanguageTag(it.replace('_', '-')) }
              val exact = installed.firstOrNull { it.toLanguageTag().equals(target, ignoreCase = true) }
              val englishFallback = if (language == "en-IN") installed.firstOrNull { it.language == "en" } else null
              complete((exact ?: englishFallback)?.toLanguageTag())
            }
            override fun onError(error: Int) = complete(null)
          })
          main.postDelayed({ complete(null) }, 2500)
        } catch (_: RuntimeException) {
          finish(null)
        }
      }
      try {
        if (SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) check(language) else finish(null)
      } catch (_: RuntimeException) {
        finish(null)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("start") { language: String, requestId: String ->
      start(language, requestId, emptyList())
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("startWithHints") { language: String, requestId: String, hints: List<String> ->
      start(language, requestId, hints)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("cancel") { requestId: String ->
      if (session == requestId) clear()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("finish") { requestId: String ->
      if (session == requestId) recognizer?.stopListening()
    }.runOnQueue(Queues.MAIN)

    OnDestroy { main.post { clear(); answerVoice.close(); teluguVoice.close(); whisper.close(); whisperModel.close() } }
  }

  private fun start(language: String, requestId: String, hints: List<String>): Boolean {
    val context = appContext.reactContext
    if (context == null || Build.VERSION.SDK_INT < 33 || language !in locales || teluguVoice.running()
      || ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
      || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
      return false
    }
    clear()
    return try {
      val current = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
      recognizer = current
      session = requestId
      current.setRecognitionListener(object : RecognitionListener {
        override fun onPartialResults(results: Bundle?) { publish(requestId, results) }
        override fun onResults(results: Bundle?) {
          finishSession(requestId, !publish(requestId, results))
        }
        override fun onError(error: Int) = finishSession(requestId, true)
        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
      })
      val request = intent(installedRecognitionLocales[language] ?: language)
      if (hints.isNotEmpty()) request.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(hints.take(40)))
      current.startListening(request)
      main.postDelayed({ finishSession(requestId, true) }, 20_000)
      true
    } catch (_: RuntimeException) {
      clear()
      false
    }
  }

  private fun intent(language: String) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
  }

  private fun publish(requestId: String, results: Bundle?): Boolean {
    if (session != requestId) return false
    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: return false
    val text = matches.firstOrNull()?.takeIf { it.isNotBlank() } ?: return false
    val confidences = results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
    val payload = mutableMapOf<String, Any>("requestId" to requestId, "text" to text)
    if (matches.size > 1) {
      payload["alternatives"] = matches
    }
    if (confidences != null && confidences.isNotEmpty() && confidences.first() in 0f..1f) {
      payload["confidence"] = confidences.first().toDouble()
    }
    sendEvent("onTranscript", payload)
    return true
  }

  private fun finishSession(requestId: String, failed: Boolean) {
    if (session != requestId) return
    clear()
    sendEvent("onEnd", mapOf("requestId" to requestId, "failed" to failed))
  }

  private fun clear() {
    session = null
    val previous = recognizer
    recognizer = null
    previous?.destroy()
  }
}
