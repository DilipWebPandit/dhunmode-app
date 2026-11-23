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

  private fun checkBlockedApp(foregroundPackage: String) {
    if (!BlockingPrefs.getBlockedPackages(this).contains(foregroundPackage)) return
    val label = try {
      packageManager.getApplicationLabel(packageManager.getApplicationInfo(foregroundPackage, 0)).toString()
    } catch (e: Exception) {
      foregroundPackage
    }
    launchBlockScreen(label)
  }

  private fun checkBlockedWebsite() {
    val blockedDomains = BlockingPrefs.getBlockedDomains(this)
    if (blockedDomains.isEmpty()) return
    val host = readChromeAddressBarHost() ?: return
    val matched = blockedDomains.firstOrNull { host == it || host.endsWith(".$it") } ?: return
    launchBlockScreen(matched)
  }

  private fun readChromeAddressBarHost(): String? {
    val root = rootInActiveWindow ?: return null
    val addressBarText = try {
      root.findAccessibilityNodeInfosByViewId(CHROME_URL_BAR_ID)?.firstOrNull()?.text?.toString()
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

  private fun launchBlockScreen(label: String) {
    val intent = Intent(this, BlockScreenActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
      putExtra(BlockScreenActivity.EXTRA_APP_LABEL, label)
      putExtra(BlockScreenActivity.EXTRA_ENDS_AT, BlockingPrefs.getSessionEndsAt(this@DhunModeAccessibilityService))
    }
    startActivity(intent)
  }

  override fun onInterrupt() {}

  companion object {
    private const val CHROME_PACKAGE = "com.android.chrome"
    private const val CHROME_URL_BAR_ID = "com.android.chrome:id/url_bar"
  }
}
