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

// Neither settings screen can be deep-linked straight to DhunMode's own toggle from JS
// alone: ACTION_MANAGE_OVERLAY_PERMISSION's package-specific form needs an Intent `data`
// URI, which Linking.sendIntent has no parameter for (only action + extras) — so both land
// on a list the user picks DhunMode from, same UX limitation Android gives every app
// asking for Accessibility Service, not something specific to this one being skipped.
export function openAccessibilitySettings(): Promise<void> {
  return Linking.sendIntent('android.settings.ACCESSIBILITY_SETTINGS');
}

export function openOverlaySettings(): Promise<void> {
  return Linking.sendIntent('android.settings.action.MANAGE_OVERLAY_PERMISSION');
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
