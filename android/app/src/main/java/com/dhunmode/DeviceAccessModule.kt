package com.dhunmode

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray

class DeviceAccessModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {
  override fun getName() = "DeviceAccess"

  @ReactMethod
  fun isAccessibilityServiceEnabled(promise: Promise) {
    val expected = "${reactApplicationContext.packageName}/${DhunModeAccessibilityService::class.java.name}"
    val enabledServices = Settings.Secure.getString(
      reactApplicationContext.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: ""
    val isEnabled = enabledServices.split(':').any { it.equals(expected, ignoreCase = true) }
    promise.resolve(isEnabled)
  }

  @ReactMethod
  fun canDrawOverlays(promise: Promise) {
    promise.resolve(Settings.canDrawOverlays(reactApplicationContext))
  }

  // Opens DhunMode's own "Display over other apps" toggle. The package: URI is what makes
  // Android skip the all-apps list; JS's Linking.sendIntent can't attach a data URI, hence native.
  // Falls back to the list if a phone's Settings app doesn't handle the per-app form.
  @ReactMethod
  fun openOverlaySettings(promise: Promise) {
    val perApp = Intent(
      Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
      Uri.parse("package:${reactApplicationContext.packageName}"),
    )
    if (!startSettings(perApp)) startSettings(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION))
    promise.resolve(null)
  }

  // Android gives normal apps no way to open their own Accessibility service page directly
  // (ACTION_ACCESSIBILITY_DETAILS_SETTINGS needs a system-only permission). Best effort: the
  // :settings: extras ask Settings to scroll to and highlight DhunMode — honoured by stock
  // Android/Pixel, ignored by some OEM skins, which then just show the normal list.
  @ReactMethod
  fun openAccessibilitySettings(promise: Promise) {
    val component = ComponentName(reactApplicationContext, DhunModeAccessibilityService::class.java)
      .flattenToString()
    val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
      putExtra(":settings:fragment_args_key", component)
      putExtra(":settings:show_fragment_args", Bundle().apply { putString(":settings:fragment_args_key", component) })
    }
    startSettings(intent)
    promise.resolve(null)
  }

  // From the current Activity when there is one (so Back returns to DhunMode), else as a new task.
  private fun startSettings(intent: Intent): Boolean = try {
    val activity = reactApplicationContext.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      reactApplicationContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    true
  } catch (e: Exception) {
    false
  }

  // Launcher-matching intent query is the Play-Store-safe way to list installed apps on Android
  // 11+ without QUERY_ALL_PACKAGES — paired with the <queries> declaration in AndroidManifest.xml.
  @ReactMethod
  fun getInstalledApps(promise: Promise) {
    val pm = reactApplicationContext.packageManager
    val launcherIntent = Intent(Intent.ACTION_MAIN, null).addCategory(Intent.CATEGORY_LAUNCHER)
    val selfPackage = reactApplicationContext.packageName
    val seen = HashSet<String>()
    val result = Arguments.createArray()
    for (info in pm.queryIntentActivities(launcherIntent, 0)) {
      val pkg = info.activityInfo.packageName
      if (pkg == selfPackage || !seen.add(pkg)) continue
      val map = Arguments.createMap()
      map.putString("packageName", pkg)
      map.putString("label", info.loadLabel(pm).toString())
      result.pushMap(map)
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun setBlockedPackages(packages: ReadableArray, promise: Promise) {
    val set = HashSet<String>()
    for (i in 0 until packages.size()) packages.getString(i)?.let { set.add(it) }
    BlockingPrefs.setBlockedPackages(reactApplicationContext, set)
    promise.resolve(null)
  }

  @ReactMethod
  fun getBlockedPackages(promise: Promise) {
    val result = Arguments.createArray()
    BlockingPrefs.getBlockedPackages(reactApplicationContext).forEach { result.pushString(it) }
    promise.resolve(result)
  }

  @ReactMethod
  fun setSessionActive(active: Boolean, endsAtMillis: Double, promise: Promise) {
    BlockingPrefs.setSessionActive(reactApplicationContext, active)
    BlockingPrefs.setSessionEndsAt(reactApplicationContext, endsAtMillis.toLong())
    // Usage Access app blocking runs only for the session's lifetime (FocusBlockerService).
    if (active) FocusBlockerService.start(reactApplicationContext) else FocusBlockerService.stop(reactApplicationContext)
    promise.resolve(null)
  }

  @ReactMethod
  fun hasUsageAccess(promise: Promise) {
    promise.resolve(FocusBlockerService.hasUsageAccess(reactApplicationContext))
  }

  // Same idea as openOverlaySettings: the package: URI asks for DhunMode's own toggle (honoured
  // on Android 10+ by most Settings apps); otherwise falls back to the Usage access list.
  @ReactMethod
  fun openUsageAccessSettings(promise: Promise) {
    val perApp = Intent(
      Settings.ACTION_USAGE_ACCESS_SETTINGS,
      Uri.parse("package:${reactApplicationContext.packageName}"),
    )
    if (!startSettings(perApp)) startSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    promise.resolve(null)
  }

  // "Turn off" on the Permissions screen. disableSelf() switches the service off directly, no
  // Settings trip; resolves false if it isn't running so JS can fall back to opening Settings.
  @ReactMethod
  fun turnOffAccessibility(promise: Promise) {
    promise.resolve(DhunModeAccessibilityService.turnOff())
  }

  @ReactMethod
  fun setBlockedDomains(domains: ReadableArray, promise: Promise) {
    val set = HashSet<String>()
    for (i in 0 until domains.size()) domains.getString(i)?.let { set.add(it) }
    BlockingPrefs.setBlockedDomains(reactApplicationContext, set)
    promise.resolve(null)
  }
}
