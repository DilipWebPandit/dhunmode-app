package com.dhunmode

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.view.accessibility.AccessibilityEvent

// Phase 3b: package-name matching for apps. Phase 3e added website blocking by reading a
// browser's address bar — Chrome only for now (com.android.chrome's url_bar view). Both checks
// are independent of each other: blocking a site doesn't require blocking Chrome itself, and
// vice versa. canRetrieveWindowContent is "true" now (accessibility_service_config.xml) so the
// address bar can be read at all; the code below only ever reads that one node's text.
class DhunModeAccessibilityService : AccessibilityService() {
  // Mirrors focus-mode-backend's utils/domain.js normalizeDomain — same prefix list, same "only
  // strip when a real domain remains" rule — so a host read off Chrome's address bar matches
  // the exact same way a domain already stored via /api/sites would.
  private val displayPrefix = Regex("^(www|m|mobile)\\.")
  private val hasScheme = Regex("^[a-z][a-z0-9+.-]*://")

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val eventType = event?.eventType ?: return
    val foregroundPackage = event.packageName?.toString() ?: return
    if (foregroundPackage == packageName) return // never act on our own windows
    if (!BlockingPrefs.isSessionActive(this)) return

    if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      checkBlockedApp(foregroundPackage)
    }

    // Chrome's address bar text changes via content-changed events while the window itself
    // stays the same (navigating doesn't re-trigger a window-state-changed) — need both types,
    // but only for a known browser, so every other app's content-changed noise is ignored cheaply.
    if (foregroundPackage == CHROME_PACKAGE) {
      checkBlockedWebsite()
    }
  }

  // Apps are also blocked by FocusBlockerService (Usage Access) since 2026-12-02, so Accessibility
  // is optional. When this service IS on, it still blocks apps here — it's instant, where the
  // Usage Access poll takes ~1s — and FocusBlockerService stands down (see isRunning).
  private fun checkBlockedApp(foregroundPackage: String) {
    if (!BlockingPrefs.getBlockedPackages(this).contains(foregroundPackage)) return
    BlockScreenActivity.launch(this, BlockScreenActivity.appLabel(this, foregroundPackage))
  }

  private fun checkBlockedWebsite() {
    val blockedDomains = BlockingPrefs.getBlockedDomains(this)
    if (blockedDomains.isEmpty()) return
    val host = readChromeAddressBarHost() ?: return
    val matched = blockedDomains.firstOrNull { host == it || host.endsWith(".$it") } ?: return
    BlockScreenActivity.launch(this, matched)
  }

  // Only judges the address bar once the user has actually gone to a page (fixed 2026-12-03).
  // While they're typing, the bar has focus and its text includes Chrome's inline autocomplete —
  // typing "s" shows "studiotokri.com" — so reading it then blocked a site the user never opened.
  // After Enter (or tapping a suggestion) the bar loses focus and shows the real page's address.
  private fun readChromeAddressBarHost(): String? {
    val root = rootInActiveWindow ?: return null
    val addressBarText = try {
      val bar = root.findAccessibilityNodeInfosByViewId(CHROME_URL_BAR_ID)?.firstOrNull()
      if (bar == null || bar.isFocused) null else bar.text?.toString()
    } finally {
      root.recycle()
    }
    return addressBarText?.let { extractHost(it) }
  }

  private fun extractHost(addressBarText: String): String? {
    var value = addressBarText.trim().lowercase()
    if (value.isEmpty()) return null
    if (!hasScheme.containsMatchIn(value)) value = "https://$value"
    val host = try {
      Uri.parse(value).host
    } catch (e: Exception) {
      null
    } ?: return null
    if (host.isEmpty()) return null
    val stripped = displayPrefix.replace(host, "")
    return if (stripped.contains('.')) stripped else host
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
  }

  override fun onUnbind(intent: Intent?): Boolean {
    instance = null
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  override fun onInterrupt() {}

  companion object {
    private const val CHROME_PACKAGE = "com.android.chrome"
    private const val CHROME_URL_BAR_ID = "com.android.chrome:id/url_bar"

    // The live service, while Android has it bound. Lets the Permissions screen's "Turn off"
    // call disableSelf() — the one way an app may switch its own accessibility service off.
    @Volatile
    var instance: DhunModeAccessibilityService? = null
      private set

    val isRunning: Boolean get() = instance != null

    fun turnOff(): Boolean {
      val service = instance ?: return false
      service.disableSelf()
      return true
    }
  }
}
