package com.schoolims.speech

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.content.ContextCompat
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

internal class TeluguVoiceCapture(private val completed: (String, String?) -> Unit) {
  private class Session(val id: String) {
    val finished = AtomicBoolean(false)
    val cancelled = AtomicBoolean(false)
  }

  private val worker = Executors.newSingleThreadExecutor()
  private val identifier = Regex("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
  private var directory: File? = null
  private var active: Session? = null
  private var closed = false

  @Synchronized fun start(context: Context, id: String): Boolean {
    if (closed || active != null || !identifier.matches(id) ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false
    val session = Session(id)
    active = session
    val cache = directory ?: File(context.cacheDir, "sic-telugu-voice").also { directory = it }
    worker.execute { record(cache, session) }
    return true
  }

  @Synchronized fun finish(id: String) {
    active?.takeIf { it.id == id }?.finished?.set(true)
  }

  @Synchronized fun cancel(id: String, done: () -> Unit) {
    active?.takeIf { it.id == id }?.cancelled?.set(true)
    if (closed || !identifier.matches(id)) done()
    else worker.execute {
      try { directory?.let { File(it, "$id.wav").delete() } }
      finally { done() }
    }
  }

  @Synchronized fun running() = active != null

  @Synchronized fun close() {
    closed = true
    active?.cancelled?.set(true)
    worker.execute { directory?.deleteRecursively() }
    worker.shutdown()
  }

  private fun record(cache: File, session: Session) {
    val samples = ShortArray(speechSampleRate * 15)
    val file = File(cache, "${session.id}.wav")
    var uri: String? = null
    try {
      // Clean up a recording left by a previous process that died during upload.
      val staleBefore = System.currentTimeMillis() - 60_000
      cache.listFiles()?.filter { it.lastModified() < staleBefore }?.forEach { it.delete() }
      val count = capturePcm(samples, session.finished, session.cancelled)
      if (count == 0 || session.cancelled.get()) return
      if (!cache.isDirectory && !cache.mkdirs()) return
      writeWav(file, samples, count)
      uri = Uri.fromFile(file).toString()
    } catch (_: Exception) {
      // Permission loss and storage errors land in the ordinary microphone fallback.
    } finally {
      samples.fill(0)
      synchronized(this) {
        active = null
        if (session.cancelled.get() || uri == null) file.delete()
        if (!session.cancelled.get()) completed(session.id, uri)
      }
    }
  }

  private fun writeWav(file: File, samples: ShortArray, count: Int) {
    val dataBytes = count * 2
    val contents = ByteBuffer.allocate(44 + dataBytes).order(ByteOrder.LITTLE_ENDIAN)
    contents.put("RIFF".toByteArray(Charsets.US_ASCII)).putInt(36 + dataBytes)
    contents.put("WAVEfmt ".toByteArray(Charsets.US_ASCII)).putInt(16).putShort(1).putShort(1)
    contents.putInt(speechSampleRate).putInt(2 * speechSampleRate).putShort(2).putShort(16)
    contents.put("data".toByteArray(Charsets.US_ASCII)).putInt(dataBytes)
    contents.asShortBuffer().put(samples, 0, count)
    try { file.writeBytes(contents.array()) }
    finally { contents.array().fill(0) }
  }
}
