package com.dhunmode

import android.Manifest
import android.app.AppOpsManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.view.ContextThemeWrapper
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import java.util.Locale

// App blocking WITHOUT Accessibility (2026-12-02). Payment apps like Google Pay refuse to work
// while a third-party accessibility service is on, so apps are now blocked through Usage Access
// instead: it only says which app is in front, it can't read the screen.
//
// Runs as a foreground service only while a focus session is active (started/stopped from
// DeviceAccessModule.setSessionActive), polling once a second. The ongoing notification doubles
// as the session timer. Stands down while DhunModeAccessibilityService is on — that one blocks
// instantly, this one takes up to ~1s. Websites still need Accessibility (Chrome's address bar).
//
// The block screen here is an OVERLAY WINDOW, not BlockScreenActivity (fixed 2026-12-03). From
// Android 15 (targetSdk 35+), holding "Display over other apps" no longer lets a background
// service start an Activity unless the app already has a visible overlay — so the Activity
// launch was silently refused and nothing appeared. Drawing the overlay directly needs no
// Activity start at all. (The Accessibility service is exempt, so it still uses the Activity.)
class FocusBlockerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var polling = false
  private var foregroundPackage: String? = null
  private var foregroundSince = 0L

  private var overlay: View? = null
  private var overlayCountdown: TextView? = null
  // After "Go back", the launcher's own resume event can take a moment to show up in usage
  // stats. Without this, the overlay would pop straight back over the home screen meanwhile.
  private var dismissedVisit = 0L
  private var dismissedAt = 0L

  private val poll = object : Runnable {
    override fun run() {
      if (checkForegroundApp()) handler.postDelayed(this, POLL_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!sessionStillRunning()) {
      stopSelf()
      return START_NOT_STICKY
    }
    // Called again on every setSessionActive(true) — re-posting the notification keeps its
    // countdown in step with the latest endsAt.
    startInForeground()
    if (!polling) {
      polling = true
      handler.post(poll)
    }
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(poll)
    polling = false
    hideOverlay()
    super.onDestroy()
  }

  private fun sessionStillRunning(): Boolean {
    if (!BlockingPrefs.isSessionActive(this)) return false
    val endsAt = BlockingPrefs.getSessionEndsAt(this)
    return endsAt == 0L || endsAt > System.currentTimeMillis()
  }

  // Returns false once the session is over, which ends the polling loop.
  private fun checkForegroundApp(): Boolean {
    if (!sessionStillRunning()) {
      stopSelf()
      return false
    }
    if (DhunModeAccessibilityService.isRunning) { // it already blocks apps, instantly
      hideOverlay()
      return true
    }

    val usageStats = getSystemService(UsageStatsManager::class.java) ?: return true
    val now = System.currentTimeMillis()
    // Real-phone bug (fixed 2026-12-03): if the phone's clock was ever ahead, Android keeps
    // filing new events into a daily bucket dated in the FUTURE, and only searches buckets that
    // start before the query's end. queryEvents(now - 10s, now) then returns nothing, ever, so
    // no app was blocked — while Accessibility (which doesn't use these stats) still worked.
    // So the query reaches a week ahead, and only events stamped up to "now" (plus a little
    // slack) are believed — a future-stamped event would otherwise look like the front app forever.
    val queryEnd = now + FUTURE_BUCKET_REACH_MS
    val latestTrusted = now + CLOCK_SLACK_MS
    var sawForegroundEvent = false
    // A small overlapping window each time, keeping the newest "came to front" event. If the
    // user simply stays in one app there are no new events, so the last known one is kept.
    val events = usageStats.queryEvents(now - LOOKBACK_MS, queryEnd)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      @Suppress("DEPRECATION") // same value (1) as ACTIVITY_RESUMED on API 29+, works on API 24+
      if (event.eventType != UsageEvents.Event.MOVE_TO_FOREGROUND || event.timeStamp > latestTrusted) continue
      sawForegroundEvent = true
      if (event.timeStamp >= foregroundSince) {
        foregroundPackage = event.packageName
        foregroundSince = event.timeStamp
      }
    }
    // Fallback when no event came back at all (some phones defer or drop them, e.g. under
    // Battery Saver): the aggregated stats' "last used" time, newest wins.
    if (!sawForegroundEvent) {
      usageStats.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - FALLBACK_LOOKBACK_MS, queryEnd)
        ?.filter { it.lastTimeUsed in 1..latestTrusted }
        ?.maxByOrNull { it.lastTimeUsed }
        ?.let {
          if (it.lastTimeUsed > foregroundSince) {
            foregroundPackage = it.packageName
            foregroundSince = it.lastTimeUsed
          }
        }
    }

    // The overlay stays up for as long as a blocked app is the one in front, and comes down as
    // soon as anything else is (home screen, DhunMode itself, an allowed app).
    val pkg = foregroundPackage
    val isBlocked = pkg != null && pkg != packageName && BlockingPrefs.getBlockedPackages(this).contains(pkg)
    val justDismissed = foregroundSince == dismissedVisit && now - dismissedAt < DISMISS_GRACE_MS
    if (isBlocked && !justDismissed) {
      showOverlay(BlockScreenActivity.appLabel(this, pkg!!))
    } else if (!isBlocked) {
      hideOverlay()
    }
    updateCountdown()
    return true
  }

  private fun showOverlay(label: String) {
    if (overlay != null || !Settings.canDrawOverlays(this)) return
    val view = LayoutInflater.from(ContextThemeWrapper(this, android.R.style.Theme_DeviceDefault))
      .inflate(R.layout.activity_block_screen, null)
    view.findViewById<TextView>(R.id.subtext).text = "$label is blocked until its timer runs out."
    overlayCountdown = view.findViewById(R.id.countdown)
    view.findViewById<Button>(R.id.goBackButton).setOnClickListener { goHome() }
    // Back on the overlay = "Go back", same as BlockScreenActivity, never back into the app.
    view.isFocusableInTouchMode = true
    view.setOnKeyListener { _, keyCode, event ->
      if (keyCode != KeyEvent.KEYCODE_BACK) return@setOnKeyListener false
      if (event.action == KeyEvent.ACTION_UP) goHome()
      true
    }
    @Suppress("DEPRECATION")
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      WindowManager.LayoutParams.TYPE_PHONE
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      type,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.OPAQUE,
    )
    try {
      getSystemService(WindowManager::class.java).addView(view, params)
      overlay = view
      view.requestFocus()
    } catch (e: Exception) {
      overlayCountdown = null // permission revoked mid-session, or the window was refused
    }
  }

  private fun hideOverlay() {
    val view = overlay ?: return
    overlay = null
    overlayCountdown = null
    try {
      getSystemService(WindowManager::class.java).removeView(view)
    } catch (e: Exception) {
      // already gone
    }
  }

  // Allowed from here because our overlay is visible at that moment.
  private fun goHome() {
    dismissedVisit = foregroundSince
    dismissedAt = System.currentTimeMillis()
    try {
      startActivity(
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    } catch (e: Exception) {
      // If home didn't open, the grace period ends and the overlay comes back over the app.
    }
    hideOverlay()
  }

  private fun updateCountdown() {
    val text = overlayCountdown ?: return
    val remainingMs = (BlockingPrefs.getSessionEndsAt(this) - System.currentTimeMillis()).coerceAtLeast(0)
    val totalSeconds = remainingMs / 1000
    text.text = String.format(Locale.US, "%02d:%02d", totalSeconds / 60, totalSeconds % 60)
  }

  private fun startInForeground() {
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Focus session", NotificationManager.IMPORTANCE_LOW),
      )
    }
    val openApp = PendingIntent.getActivity(
      this,
      0,
      Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      Notification.Builder(this)
    }
    builder
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setContentTitle("Focus session running")
      .setContentText("Blocked apps stay closed until the timer ends.")
      .setOngoing(true)
      .setContentIntent(openApp)
    val endsAt = BlockingPrefs.getSessionEndsAt(this)
    if (endsAt > 0) {
      builder.setWhen(endsAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
    }
    val notification = builder.build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  companion object {
    private const val POLL_MS = 1000L
    private const val LOOKBACK_MS = 10_000L
    private const val DISMISS_GRACE_MS = 3_000L
    private const val FUTURE_BUCKET_REACH_MS = 7L * 24 * 60 * 60 * 1000
    private const val CLOCK_SLACK_MS = 5_000L
    private const val FALLBACK_LOOKBACK_MS = 60 * 60 * 1000L
    private const val CHANNEL_ID = "focus_session"
    private const val NOTIFICATION_ID = 4101

    fun hasUsageAccess(context: Context): Boolean {
      val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
      }
      // MODE_DEFAULT means "fall back to the permission check" on some devices.
      return if (mode == AppOpsManager.MODE_DEFAULT) {
        context.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) ==
          PackageManager.PERMISSION_GRANTED
      } else {
        mode == AppOpsManager.MODE_ALLOWED
      }
    }

    // Only worth running when it can actually see the foreground app.
    fun start(context: Context) {
      if (!hasUsageAccess(context)) return
      val intent = Intent(context, FocusBlockerService::class.java)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
      } catch (e: Exception) {
        // Android 12+ refuses a foreground-service start from the background. setSessionActive
        // runs again whenever the app returns to the foreground, which retries this.
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, FocusBlockerService::class.java))
    }
  }
}
