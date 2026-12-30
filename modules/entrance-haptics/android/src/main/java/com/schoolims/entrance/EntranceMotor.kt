package com.schoolims.entrance

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.VibrationEffect.Composition
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.annotation.TargetApi
import kotlin.math.roundToInt

internal class EntranceMotor(private val currentActivity: () -> android.app.Activity?) {
  private val main = Handler(Looper.getMainLooper())
  private var playing: Vibrator? = null
  private var until = 0L
  private val click = Runnable {
    val view = currentActivity()?.window?.decorView
    if (view?.hasWindowFocus() == true) view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
  }

  fun cancel() {
    main.removeCallbacks(click)
    // Never cancel an unrelated vibration after this short pattern has ended.
    if (SystemClock.uptimeMillis() < until) runCatching { playing?.cancel() }
    playing = null
  }

  fun glide(milliseconds: Int) {
    if (milliseconds in 150..450) play(listOf(0, milliseconds), listOf(0.1, 0.1), true)
  }

  @Suppress("DEPRECATION")
  fun play(times: List<Int>, strengths: List<Double>, smooth: Boolean = false) {
    val activity = currentActivity() ?: return
    val view = activity.window.decorView
    if (!view.hasWindowFocus() || !view.isHapticFeedbackEnabled ||
        Settings.System.getInt(activity.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0 ||
        !validTimeline(times, strengths)) return
    cancel()
    val motor = if (Build.VERSION.SDK_INT >= 31) {
      activity.getSystemService(VibratorManager::class.java)?.defaultVibrator
    } else activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    if (motor == null || !motor.hasVibrator()) return

    // Only amplitude-capable motors can produce a continuous soft ramp.
    // On a fixed-power motor use a single system tick instead of a long buzz.
    val effect = if (smooth && Build.VERSION.SDK_INT >= 26 && motor.hasAmplitudeControl()) {
      val levels = intArrayOf(12, 24, 38, 48, 44, 37, 30, 23, 17, 12, 8, 4)
      val lengths = LongArray(levels.size) { i ->
        ((i + 1) * times.last() / levels.size - i * times.last() / levels.size).toLong()
      }
      VibrationEffect.createWaveform(lengths, levels, -1)
    } else if (!smooth && Build.VERSION.SDK_INT >= 31) {
      runCatching { compose(motor, times, strengths) }.getOrNull()
    } else null
    val pattern = effect ?: if (Build.VERSION.SDK_INT >= 26 && motor.hasAmplitudeControl()) {
      val wave = waveform(times, strengths)
      VibrationEffect.createWaveform(wave.first, wave.second, -1)
    } else null
    if (pattern == null) {
      // An on/off motor would play every grain at full power. Use just the system detent.
      main.postDelayed(click, if (smooth) 0L else times.last().toLong())
      return
    }
    if (Build.VERSION.SDK_INT >= 33) {
      motor.vibrate(pattern, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
    } else {
      motor.vibrate(pattern, AudioAttributes.Builder()
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build())
    }
    playing = motor
    until = SystemClock.uptimeMillis() + times.last() + 25
  }

  @TargetApi(31)
  private fun compose(motor: Vibrator, times: List<Int>, gains: List<Double>): VibrationEffect? {
    val tick = Composition.PRIMITIVE_TICK
    val low = Composition.PRIMITIVE_LOW_TICK
    val snap = Composition.PRIMITIVE_CLICK
    // A zero duration means unsupported. Do not issue a partially supported composition.
    val durations = motor.getPrimitiveDurations(tick, low, snap)
    val gap = times.zipWithNext { a, b -> b - a }.min()
    val index = (0..1).firstOrNull { durations[it] in 1 until gap } ?: return null
    val grain = if (index == 0) tick else low
    val composition = VibrationEffect.startComposition()
    times.forEachIndexed { i, ms ->
      val end = i == times.lastIndex
      // Android adds delay AFTER the previous primitive, not from its onset.
      val delay = if (i == 0) ms else ms - times[i - 1] - durations[index]
      val primitive = if (end && durations[2] in 1..24) snap else grain
      composition.addPrimitive(primitive, gains[i].toFloat(), delay)
    }
    return composition.compose()
  }
}

internal fun validTimeline(times: List<Int>, strengths: List<Double>): Boolean =
  times.size in 2..16 && times.size == strengths.size && times.first() >= 0 &&
    times.last() <= 500 && times.zipWithNext().all { (a, b) -> b - a >= 18 } &&
    strengths.all { it in 0.0..0.5 }

// Brief pulses, explicitly silent gaps, no repeat. The last pulse has a sharper leading edge.
internal fun waveform(times: List<Int>, strengths: List<Double>): Pair<LongArray, IntArray> {
  val lengths = LongArray(times.size * 3)
  val amplitudes = IntArray(lengths.size)
  var cursor = 0L
  times.forEachIndexed { i, ms ->
    val base = i * 3
    val attack = if (i == times.lastIndex) 7L else 5L
    lengths[base] = ms - cursor
    lengths[base + 1] = attack
    lengths[base + 2] = 3L
    amplitudes[base + 1] = (255 * strengths[i]).roundToInt()
    amplitudes[base + 2] = amplitudes[base + 1] / 3
    cursor = ms + attack + 3L
  }
  return lengths to amplitudes
}
