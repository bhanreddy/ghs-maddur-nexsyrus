package com.schoolims.speech

import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.util.concurrent.atomic.AtomicBoolean

internal const val speechSampleRate = 16_000

internal fun capturePcm(samples: ShortArray, finished: AtomicBoolean, cancelled: AtomicBoolean): Int {
  val minimum = AudioRecord.getMinBufferSize(speechSampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
  if (minimum <= 0 || cancelled.get()) return 0
  val recorder = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, speechSampleRate,
    AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minimum * 2, 6400))
  var count = 0
  var power = 0.0
  try {
    if (recorder.state != AudioRecord.STATE_INITIALIZED) return 0
    recorder.startRecording()
    while (count < samples.size && !cancelled.get() && !finished.get()) {
      val length = recorder.read(samples, count, minOf(640, samples.size - count))
      if (length <= 0) return 0
      for (index in count until count + length) {
        val value = samples[index] / 32768f
        power += value * value
      }
      count += length
    }
    if (cancelled.get() || count < 4000 || power / count < 0.000009) return 0
    return count
  } finally {
    runCatching { recorder.stop() }
    recorder.release()
  }
}
