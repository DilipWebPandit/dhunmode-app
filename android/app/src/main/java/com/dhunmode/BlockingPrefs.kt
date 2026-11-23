package com.dhunmode

import android.content.Context

// Shared by DeviceAccessModule (JS writes here) and DhunModeAccessibilityService (reads here on
// every window-state-changed event). SharedPreferences, not a network/IPC call, because the
// service must be able to answer synchronously on its event-handling thread, and must keep
// working even if the JS/RN process has been killed by the OS — only the on-disk value matters.
object BlockingPrefs {
  private const val PREFS_NAME = "dhunmode_blocking"
  private const val KEY_BLOCKED_PACKAGES = "blocked_packages"
  private const val KEY_BLOCKED_DOMAINS = "blocked_domains"
  private const val KEY_SESSION_ACTIVE = "session_active"
  private const val KEY_SESSION_ENDS_AT = "session_ends_at"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun setBlockedPackages(context: Context, packages: Set<String>) {
    prefs(context).edit().putStringSet(KEY_BLOCKED_PACKAGES, packages).apply()
  }

  fun getBlockedPackages(context: Context): Set<String> =
    prefs(context).getStringSet(KEY_BLOCKED_PACKAGES, emptySet()) ?: emptySet()

  // Phase 3e — the enabled /api/sites domains, synced from FocusScreen.tsx the same way
  // setBlockedPackages already is. Already-normalized (lowercase, no scheme/path/www.) by the
  // backend, so the service can compare the address bar's extracted host directly, no further
  // cleanup needed on this side beyond what DhunModeAccessibilityService does to its own read.
  fun setBlockedDomains(context: Context, domains: Set<String>) {
    prefs(context).edit().putStringSet(KEY_BLOCKED_DOMAINS, domains).apply()
  }

  fun getBlockedDomains(context: Context): Set<String> =
    prefs(context).getStringSet(KEY_BLOCKED_DOMAINS, emptySet()) ?: emptySet()

  fun setSessionActive(context: Context, active: Boolean) {
    prefs(context).edit().putBoolean(KEY_SESSION_ACTIVE, active).apply()
  }

  fun isSessionActive(context: Context): Boolean = prefs(context).getBoolean(KEY_SESSION_ACTIVE, false)

  fun setSessionEndsAt(context: Context, endsAtMillis: Long) {
    prefs(context).edit().putLong(KEY_SESSION_ENDS_AT, endsAtMillis).apply()
  }

  fun getSessionEndsAt(context: Context): Long = prefs(context).getLong(KEY_SESSION_ENDS_AT, 0L)
}
