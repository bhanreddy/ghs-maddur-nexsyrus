package com.schoolims.speech

import android.content.Context
import android.os.SystemClock
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

internal class WhisperModel(private val emit: (Map<String, Any>) -> Unit) {
  companion object {
    private const val BYTES = 59_707_625L
    private const val MODEL = "ggml-base-q5_1.bin"
    private const val ASSET_DIRECTORY = "sic-models"
    private const val DOWNLOAD = "https://huggingface.co/ggerganov/whisper.cpp/resolve/f281eb4/ggml-base-q5_1.bin"
    private const val SHA256 = "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898"
  }

  private val executor = Executors.newSingleThreadExecutor()
  private val installing = AtomicBoolean(false)
  private val cancelled = AtomicBoolean(false)
  private var closed = false
  @Volatile private var downloaded = 0L
  @Volatile private var connection: HttpURLConnection? = null
  @Volatile private var failure: String? = null

  private fun directory(context: Context) = File(context.noBackupFilesDir, "sic-whisper-base-q5-v1")
  fun installed(context: Context): File? = File(directory(context), MODEL).takeIf { it.isFile && it.length() == BYTES }

  private fun isBundled(context: Context): Boolean = runCatching {
    context.assets.list(ASSET_DIRECTORY)?.contains(MODEL) == true
  }.getOrDefault(false)

  fun prepareBundled(context: Context): Boolean {
    if (!WhisperNative.supported || !isBundled(context)) return false
    if (installed(context) == null) start(context)
    return true
  }

  fun status(context: Context): Map<String, Any> {
    val state = when {
      !WhisperNative.supported -> "unavailable"
      installing.get() -> "downloading"
      installed(context) != null -> "ready"
      failure != null -> "failed"
      else -> "missing"
    }
    return buildMap {
      put("state", state)
      put("bytes", BYTES.toDouble())
      put("downloaded", if (state == "ready") BYTES.toDouble() else downloaded.toDouble())
      failure?.let { put("error", it) }
    }
  }

  @Synchronized fun start(context: Context): Boolean {
    if (closed || !WhisperNative.supported || installed(context) != null || !installing.compareAndSet(false, true)) return false
    val app = context.applicationContext
    cancelled.set(false)
    failure = null
    downloaded = 0L
    emit(status(app))
    executor.execute { install(app) }
    return true
  }

  private fun install(context: Context) {
    val dir = directory(context)
    val file = File(dir, MODEL)
    val partial = File(dir, "model.part")
    try {
      if (!dir.isDirectory && !dir.mkdirs()) throw IOException("storage")
      partial.delete()
      if (dir.usableSpace < BYTES + 8_388_608) throw IOException("space")
      val digest = MessageDigest.getInstance("SHA-256")
      if (cancelled.get()) return
      val modelInput = if (isBundled(context)) context.assets.open("$ASSET_DIRECTORY/$MODEL") else {
        val current = (URL(DOWNLOAD).openConnection() as HttpURLConnection).apply {
          connectTimeout = 15_000
          readTimeout = 20_000
          instanceFollowRedirects = true
          setRequestProperty("Accept-Encoding", "identity")
        }
        connection = current
        if (current.responseCode != HttpURLConnection.HTTP_OK || current.url.protocol != "https") throw IOException("network")
        current.inputStream
      }
      modelInput.use { input ->
        partial.outputStream().use { output ->
          val buffer = ByteArray(64 * 1024)
          var previousUpdate = 0L
          while (!cancelled.get()) {
            val read = input.read(buffer)
            if (read < 0) break
            if (downloaded + read > BYTES) throw IOException("integrity")
            output.write(buffer, 0, read)
            digest.update(buffer, 0, read)
            downloaded += read
            val now = SystemClock.elapsedRealtime()
            if (now - previousUpdate >= 250) {
              emit(status(context))
              previousUpdate = now
            }
          }
          if (!cancelled.get()) output.fd.sync()
        }
      }
      if (cancelled.get()) return
      val hash = digest.digest().joinToString("") { "%02x".format(it) }
      if (downloaded != BYTES || hash != SHA256) throw IOException("integrity")
      synchronized(this) {
        if (!cancelled.get() && !partial.renameTo(file)) throw IOException("storage")
      }
    } catch (error: IOException) {
      if (!cancelled.get()) {
        failure = error.message?.takeIf { it in setOf("space", "storage", "integrity") } ?: "network"
      }
    } catch (_: RuntimeException) {
      if (!cancelled.get()) failure = "storage"
    } finally {
      connection?.disconnect()
      connection = null
      partial.delete()
      downloaded = 0L
      installing.set(false)
      emit(status(context))
    }
  }

  @Synchronized fun cancel() {
    cancelled.set(true)
    // Read timeout bounds cleanup even if the download is stalled.
  }

  @Synchronized fun remove(context: Context): Boolean {
    if (installing.get()) return false
    failure = null
    return installed(context)?.delete() ?: true
  }

  @Synchronized fun close() {
    closed = true
    cancel()
    executor.shutdown()
  }
}
