package com.dhunmode

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.TextView
import java.util.Locale

// Phase 3b polish. Deliberately a plain Activity, not tied to React Native or the app's own
// MainActivity — launched directly by DhunModeAccessibilityService, so it has to keep working
// even if the RN/JS instance in the same process has been torn down. excludeFromRecents +
// singleTask (manifest) keep repeated blocked-app opens from stacking duplicate instances.
class BlockScreenActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private var endsAtMillis = 0L
  private lateinit var countdownText: TextView

  private val tick = object : Runnable {
    override fun run() {
      val remainingMs = (endsAtMillis - System.currentTimeMillis()).coerceAtLeast(0)
      countdownText.text = formatCountdown(remainingMs)
      if (remainingMs <= 0) {
        goHome() // session ended while this screen was open — nothing left to block for
        return
      }
      handler.postDelayed(this, 1000)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(R.layout.activity_block_screen)

    val appLabel = intent.getStringExtra(EXTRA_APP_LABEL) ?: "This app"
    endsAtMillis = intent.getLongExtra(EXTRA_ENDS_AT, 0L)

    findViewById<TextView>(R.id.subtext).text = "$appLabel is blocked until its timer runs out."
    countdownText = findViewById(R.id.countdown)
    findViewById<Button>(R.id.goBackButton).setOnClickListener { goHome() }

    handler.post(tick)
  }

  override fun onDestroy() {
    super.onDestroy()
    handler.removeCallbacks(tick)
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    // Not calling super: the default behavior would reveal the blocked app's task underneath,
    // since this activity was launched as its own new task on top of it.
    goHome()
  }

  // Our own task is separate from the blocked app's (FLAG_ACTIVITY_NEW_TASK on launch), so
  // just finishing here would fall back to whatever task was on top before — the blocked app
  // itself. Explicitly going home is what actually gets the user away from it.
  private fun goHome() {
    val homeIntent = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    startActivity(homeIntent)
    finish()
  }

  private fun formatCountdown(ms: Long): String {
    val totalSeconds = ms / 1000
    val minutes = totalSeconds / 60
    val seconds = totalSeconds % 60
    return String.format(Locale.US, "%02d:%02d", minutes, seconds)
  }

  companion object {
    const val EXTRA_APP_LABEL = "app_label"
    const val EXTRA_ENDS_AT = "ends_at"

    // Shared by DhunModeAccessibilityService (instant, websites + apps) and FocusBlockerService
    // (Usage Access polling, apps only). Starting from the background is allowed because the
    // user granted "Display over other apps" — Android's exemption for exactly this case.
    fun launch(context: Context, label: String) {
      val intent = Intent(context, BlockScreenActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
        putExtra(EXTRA_APP_LABEL, label)
        putExtra(EXTRA_ENDS_AT, BlockingPrefs.getSessionEndsAt(context))
      }
      try {
        context.startActivity(intent)
      } catch (e: Exception) {
        // e.g. overlay permission revoked mid-session — nothing useful to do but skip this one.
      }
    }

    fun appLabel(context: Context, packageName: String): String = try {
      val pm = context.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    } catch (e: Exception) {
      packageName
    }
  }
}
