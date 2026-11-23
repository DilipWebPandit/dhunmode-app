package com.dhunmode

import android.content.Intent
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
    promise.resolve(null)
  }

  @ReactMethod
  fun setBlockedDomains(domains: ReadableArray, promise: Promise) {
    val set = HashSet<String>()
    for (i in 0 until domains.size()) domains.getString(i)?.let { set.add(it) }
    BlockingPrefs.setBlockedDomains(reactApplicationContext, set)
    promise.resolve(null)
  }
}
