package app.rekab.ridetracker

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LocationNotAllowed : CodedException("ERR_LOCATION_NOT_ALLOWED", "no exact location permission", null)

class RideTrackerModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("RideTracker")

    AsyncFunction("start") { path: String, title: String, text: String ->
      if (!RideService.allowed(context)) throw LocationNotAllowed()
      RideLog.append(path, "R ${System.currentTimeMillis()}")
      RideService.start(context, path, title, text)
    }
    AsyncFunction("pause") { path: String ->
      RideLog.append(path, "P ${System.currentTimeMillis()}")
      RideService.running?.rest()
    }
    AsyncFunction("stop") { path: String ->
      RideLog.append(path, "E ${System.currentTimeMillis()}")
      RideService.stop(context)
    }
    AsyncFunction("isRunning") { RideService.running != null }
    AsyncFunction("read") { path: String, offset: Double ->
      val (text, next) = RideLog.read(path, offset.toLong())
      mapOf("text" to text, "next" to next.toDouble())
    }
  }
}
