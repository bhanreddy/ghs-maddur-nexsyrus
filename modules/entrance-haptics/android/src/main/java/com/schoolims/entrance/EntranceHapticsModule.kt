package com.schoolims.entrance

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EntranceHapticsModule : Module() {
  private val motor = EntranceMotor { appContext.currentActivity }

  override fun definition() = ModuleDefinition {
    Name("EntranceHaptics")
    AsyncFunction("prepare") { Unit }
    AsyncFunction("play") { times: List<Int>, strengths: List<Double> ->
      motor.play(times, strengths)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("glide") { milliseconds: Int ->
      motor.glide(milliseconds)
    }.runOnQueue(Queues.MAIN)
    AsyncFunction("cancel") { motor.cancel() }.runOnQueue(Queues.MAIN)
    OnActivityEntersBackground { motor.cancel() }
    OnDestroy { motor.cancel() }
  }
}
