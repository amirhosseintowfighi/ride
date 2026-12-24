package app.rekab.ridetracker

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import java.util.Locale

/**
 * Writes GPS fixes to the ride's log while the notification is shown. Uses Android's own GPS, not
 * Google's location service, which many phones in Iran don't have.
 */
class RideService : Service(), LocationListener {
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private var wakeLock: PowerManager.WakeLock? = null
  private var path: String? = null
  private var listening = false

  /** where the bike was when it last really moved, to give up on a forgotten recording */
  private var anchor: Location? = null
  private var anchorAt = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    thread = HandlerThread("ride-gps").apply { start() }
    handler = Handler(thread.looper)
    running = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // without an intent Android has restarted the service after killing it: go on with the same ride
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    path = prefs.getString(PATH, null)
    if (path == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      val notice = notification(prefs.getString(TITLE, "")!!, prefs.getString(TEXT, "")!!)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(NOTICE_ID, notice, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      } else {
        startForeground(NOTICE_ID, notice)
      }
      if (intent != null) rest() // asked for by the open app: register again, now with its right to GPS
      listen()
    } catch (e: RuntimeException) {
      // newer Androids refuse a restart from the background; the app goes on when it is opened
      Log.w(TAG, "can't record now", e)
      stopSelf()
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  @SuppressLint("MissingPermission", "WakelockTimeout")
  private fun listen() {
    if (listening) return
    val gps = getSystemService(Context.LOCATION_SERVICE) as LocationManager
    gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, thread.looper)
    listening = true
    anchor = null
    anchorAt = SystemClock.elapsedRealtime()
    handler.postDelayed(giveUp, CHECK_MS)
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rekab:ride").apply { acquire() }
  }

  /** a pause: the notification stays, the GPS rests */
  fun rest() {
    if (!listening) return
    (getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeUpdates(this)
    listening = false
    handler.removeCallbacks(giveUp)
    wakeLock?.release()
    wakeLock = null
  }

  override fun onLocationChanged(location: Location) {
    val from = anchor
    if (from == null || from.distanceTo(location) > MOVED_M) {
      anchor = location
      anchorAt = SystemClock.elapsedRealtime()
    }
    // the moment of the fix on the phone's clock: GPS time can be off, and fixes can arrive late
    val age = (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000
    val t = System.currentTimeMillis() - maxOf(age, 0)
    val alt = if (location.hasAltitude()) number(location.altitude, 1) else "-"
    val acc = if (location.hasAccuracy()) number(location.accuracy.toDouble(), 1) else "-"
    val speed = if (location.hasSpeed()) number(location.speed.toDouble(), 2) else "-"
    val heading = if (location.hasBearing()) number(location.bearing.toDouble(), 1) else "-"
    val lat = number(location.latitude, 6)
    val lon = number(location.longitude, 6)
    path?.let { write(it, "F $t $lat $lon $alt $acc $speed $heading") }
  }

  // called by Android 9 and older; without these it crashes there
  @Deprecated("Deprecated in Java")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
  override fun onProviderEnabled(provider: String) {}
  override fun onProviderDisabled(provider: String) {}

  private val giveUp = object : Runnable {
    override fun run() {
      if (SystemClock.elapsedRealtime() - anchorAt > GIVE_UP_MS) {
        path?.let { write(it, "E ${System.currentTimeMillis()}") }
        forget(this@RideService)
        stopSelf()
      } else {
        handler.postDelayed(this, CHECK_MS)
      }
    }
  }

  private fun write(path: String, line: String) {
    try {
      RideLog.append(path, line)
    } catch (e: java.io.IOException) {
      Log.e(TAG, "ride log", e) // no space left: the ride so far is still there
    }
  }

  private fun notification(title: String, text: String): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val builder =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.createNotificationChannel(
          NotificationChannel(CHANNEL, title, NotificationManager.IMPORTANCE_LOW)
        )
        Notification.Builder(this, CHANNEL)
      } else {
        @Suppress("DEPRECATION") Notification.Builder(this)
      }
    val open = packageManager.getLaunchIntentForPackage(packageName)
    if (open != null) {
      builder.setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
    }
    return builder
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(android.R.drawable.ic_menu_mylocation)
      .setOngoing(true)
      .build()
  }

  override fun onDestroy() {
    rest()
    thread.quitSafely()
    running = null
    super.onDestroy()
  }

  companion object {
    private const val TAG = "RideService"
    private const val PREFS = "ride-tracker"
    private const val PATH = "path"
    private const val TITLE = "title"
    private const val TEXT = "text"
    private const val CHANNEL = "ride"
    private const val NOTICE_ID = 4201
    private const val MOVED_M = 100f
    private const val CHECK_MS = 5 * 60_000L
    /** a little after the hour that ends the ride in the app (GIVE_UP_MS in packages/ride) */
    private const val GIVE_UP_MS = 65 * 60_000L

    @Volatile
    var running: RideService? = null
      private set

    // always with a dot and Latin digits, also on a Persian phone
    private fun number(v: Double, digits: Int) = String.format(Locale.ROOT, "%.${digits}f", v)

    fun allowed(context: Context) =
      context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED

    fun start(context: Context, path: String, title: String, text: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString(PATH, path).putString(TITLE, title).putString(TEXT, text)
        .commit()
      val intent = Intent(context, RideService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      forget(context)
      context.stopService(Intent(context, RideService::class.java))
    }

    private fun forget(context: Context) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().commit()
    }
  }
}
