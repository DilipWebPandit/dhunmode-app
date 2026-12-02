import { Linking, NativeModules, Platform } from 'react-native';

// Phase 3a (DHUNMODE_APP_PLAN.md). The two checks genuinely need native code — no
// cross-platform JS API reports whether a specific accessibility service is enabled or
// whether the app can draw overlays. Navigating TO the settings screens doesn't: that's
// plain Linking.sendIntent, already in RN core. See DeviceAccessModule.kt for the native
// side; see DHUNMODE_STACK_AND_API.md for why this is a hand-written module, not a package.
const { DeviceAccess } = NativeModules;

export async function isAccessibilityServiceEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return DeviceAccess.isAccessibilityServiceEnabled();
}

export async function canDrawOverlays(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return DeviceAccess.canDrawOverlays();
}

// Native since 2026-11-26 (DeviceAccessModule.kt). Overlay now opens DhunMode's own toggle
// directly (needs a package: data URI, which Linking.sendIntent can't send). Accessibility
// can't be opened per-app by a normal app — Android reserves that — so it opens the list and
// asks Settings to highlight DhunMode; PermissionsScreen also tells the user where to tap.
export function openAccessibilitySettings(): Promise<void> {
  if (Platform.OS !== 'android') return Linking.openSettings();
  return DeviceAccess.openAccessibilitySettings();
}

export function openOverlaySettings(): Promise<void> {
  if (Platform.OS !== 'android') return Linking.openSettings();
  return DeviceAccess.openOverlaySettings();
}

// 2026-12-02: apps are blocked through Usage Access (FocusBlockerService.kt), so Accessibility is
// only needed for websites. Payment apps like Google Pay refuse to work while it's on.
export async function hasUsageAccess(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return DeviceAccess.hasUsageAccess();
}

export function openUsageAccessSettings(): Promise<void> {
  if (Platform.OS !== 'android') return Linking.openSettings();
  return DeviceAccess.openUsageAccessSettings();
}

// Switches DhunMode's accessibility service off directly (disableSelf). Falls back to opening
// Accessibility settings if the service wasn't running to switch off.
export async function turnOffAccessibility(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const done: boolean = await DeviceAccess.turnOffAccessibility();
  if (!done) await openAccessibilitySettings();
}

export type InstalledApp = { packageName: string; label: string };

// Phase 3b. App blocking is on-device only for now (SharedPreferences via BlockingPrefs.kt on
// the native side) — there's no backend concept of "blocked apps" yet, only website domains via
// /api/sites. DhunModeAccessibilityService.kt reads the same prefs synchronously on every
// foreground-window change, so it keeps blocking even if this JS process gets killed.
export async function getInstalledApps(): Promise<InstalledApp[]> {
  if (Platform.OS !== 'android') return [];
  return DeviceAccess.getInstalledApps();
}

export async function getBlockedPackages(): Promise<string[]> {
  if (Platform.OS !== 'android') return [];
  return DeviceAccess.getBlockedPackages();
}

export async function setBlockedPackages(packages: string[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  return DeviceAccess.setBlockedPackages(packages);
}

// endsAtMillis is the clock-drift-corrected session end time (device-local epoch ms) — passed
// through to BlockScreenActivity's countdown. Only meaningful while active is true.
export async function setSessionActive(active: boolean, endsAtMillis = 0): Promise<void> {
  if (Platform.OS !== 'android') return;
  return DeviceAccess.setSessionActive(active, endsAtMillis);
}

// Phase 3e. domains must already be normalized the same way the backend normalizes
// /api/sites entries — DhunModeAccessibilityService.kt does the matching, not the stripping,
// so passing it already-clean domains (what fetchSites() already returns) is what makes the
// comparison correct. Chrome only for now; see DHUNMODE_APP_PLAN.md.
export async function setBlockedDomains(domains: string[]): Promise<void> {
  if (Platform.OS !== 'android') return;
  return DeviceAccess.setBlockedDomains(domains);
}
