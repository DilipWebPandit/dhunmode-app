# DhunMode App — Stack & API Guide

What is installed and why, and what the app actually calls on the backend. Companion to
`DHUNMODE_APP_PLAN.md` (the phased roadmap) — this file tracks real, current state;
update it whenever a package or an API call is added, the same way
`focus-mode-backend/FOCUS_MODE_STACK_AND_API.md` tracks the backend.

---

## 1. Where things stand

```
 dhunmode (React Native) ──(bearer token: auth, sites, focus, stats, usage)──► Backend API ──► MongoDB
```

| Piece | Where | State |
|---|---|---|
| Account screens (Welcome/Login/Create account) | `src/screens/RegistrationForm.tsx` | Both tabs are real — Log in and Create account both call the backend. |
| Focus session | `src/screens/FocusScreen.tsx` | Real — reads/writes `/api/focus/*`, `/api/sites`, `/api/stats/today`, `/api/usage/blocked`. No mock data left. |
| Blocklist (Websites tab) | `src/screens/BlockList.tsx` | Real — reads/writes `/api/sites`. Apps tab is local placeholder (3 fake apps) — `react-native-my-app-list` is installed but doesn't actually link; see §2b. |
| History, Settings | `src/screens/*` | Still bare placeholders — no design/mockup exists for either yet, so there's nothing to wire. `GET /api/focus/history` is already callable whenever History gets built. |
| Backend | `focus-mode-backend/` | Two new routes added for this app: `POST /api/auth/mobile-login`, `POST /api/auth/mobile-register`. `/api/sites`, `/api/focus`, `/api/stats`, `/api/usage` needed no backend changes at all — they already worked for any Bearer-token client (the extension already proved that), the app just needed to start calling them. |

---

## 2. What we installed, and why

| Package | Why | Where used |
|---|---|---|
| **@react-navigation/native** + **native-stack** + **bottom-tabs** | Screen-to-screen navigation (onboarding stack) and the Focus/Blocklist/History/Settings tab bar. | `App.tsx`, `src/navigation/MainTabNavigator.tsx` |
| **react-native-screens**, **react-native-safe-area-context** | Required peers for React Navigation — native screen containers and safe-area insets. | pulled in by the navigators above |
| **lucide-react-native** | Real icons (tab bar, Play/Lock buttons, category icons on the Blocklist screen) instead of emoji placeholders. Chosen specifically because `focus-mode-web` already uses `lucide-react` — same icon set across the website and the app. | `MainTabNavigator.tsx`, `FocusScreen.tsx`, `BlockList.tsx` |
| **react-native-svg** | Peer dependency of `lucide-react-native`; also draws the real proportional countdown ring on the active Focus Session screen (`<Circle strokeDasharray/strokeDashoffset>`), not just icons. | `FocusScreen.tsx` |
| **react-native-my-app-list** | Installed to list real installed apps on the Blocklist's Apps tab. **Doesn't actually work — see §2b.** Currently dead weight; not imported anywhere. | not used — `BlockList.tsx` has a comment explicitly warning not to re-add the import until this is fixed |

### 2b. react-native-my-app-list doesn't link — root cause, precisely

`npx react-native config` shows this package's Android platform config resolving to `"android": null`, unlike every other installed native package (which all show a full config object). That means React Native's own autolinking never includes `MyAppListPackage` in the generated `PackageList.java` — confirmed directly by reading that generated file after a full clean rebuild (`.\gradlew.bat clean` + `installDebug`): `SafeAreaContextPackage`, `RNScreensPackage`, and `SvgPackage` are all there; `MyAppListPackage` is not, with no error anywhere in the build log.

Because `NativeMyAppList.js` calls `TurboModuleRegistry.getEnforcing('MyAppList')` as a top-level `export default` (at **import time**, not when `getInstalledApps()` is actually called), this crashes the instant `BlockList.tsx` is loaded — no try/catch around the function call can catch it, since the crash happens before that code ever runs. That's why the Blocklist tab was unusable, not a tap-coordinate or navigation problem (that's also what cost a lot of back-and-forth before this was pinned down — see the chat for the full trail).

I tried simplifying the library's own `react-native.config.js` (it had several explicit `null` fields that looked like stale `create-react-native-library` scaffolding) to match the shape of a working package's config — did not fix it; `android` still resolves to `null` after that change. This looks like a genuine incompatibility between this package and RN 0.88's config-resolution CLI, not a cache/build issue, and diagnosing further would mean reading `@react-native-community/cli-platform-android`'s own source.

**Current state:** reverted to local placeholder apps (3 fake entries) so the app doesn't crash. The import line is commented out of existence (not just unused) with a note explaining why.

**Options going forward, not yet decided:**
1. Try a different package — `react-native-get-app-list` was another candidate from the original search, not yet evaluated.
2. Defer entirely — Phase 3 (DHUNMODE_APP_PLAN.md) already requires writing a real custom native Android module (Kotlin, Accessibility Service) for actual app blocking. Installed-apps listing is a small addition to that same module once it exists, and writing it ourselves sidesteps depending on a third-party package that may not be reliably maintained for New Architecture.

**Not installed yet, deliberately:** a storage library (`@react-native-async-storage/async-storage` or `react-native-keychain`) for persisting the login token across app restarts. Right now `src/api/session.ts` holds it in memory only — gone on every restart. This needs your go-ahead before I install it (see §4).

---

## 3. API calls the app makes

### `POST /api/auth/mobile-login`

| | |
|---|---|
| **Body** | `{ email, password }` — same shape as the website's `/api/auth/login` |
| **Success** | `200 { user, token }` |
| **Failure** | `401 invalid_credentials` (wrong password or unknown email — identical response either way, so a caller can't tell which), `400 validation_error`, `429 rate_limited` |
| **Called from** | `src/api/authApi.ts` → `RegistrationForm.tsx`'s Log in button |
| **Auth for later requests** | `Authorization: Bearer <token>` header — `requireAuth` on the backend already accepts this (it was built for the Chrome extension's connected sessions), so every other existing endpoint (`/api/sites`, `/api/focus`, `/api/stats`, …) already works for this app the same way, the moment the app actually calls them |

### `POST /api/auth/mobile-register`

| | |
|---|---|
| **Body** | `{ name, email, password, timezone }` — `timezone` comes from `Intl.DateTimeFormat().resolvedOptions().timeZone` on-device, same as the website's `registerUser` thunk, so a mobile account's "today" stats aren't wrongly bucketed in UTC |
| **Success** | `201 { user, token }` |
| **Failure** | `409 email_taken`, `400 validation_error` (e.g. password under 8 characters, empty name), `429 rate_limited` |
| **Called from** | `src/api/authApi.ts` → `RegistrationForm.tsx`'s Create account button |

### Why these are separate endpoints from `/api/auth/login` and `/api/auth/register`, not the same ones

You asked specifically why `mobile-login`/`mobile-register` aren't just `login`/`register` — three reasons, in order of how much they mattered (applies identically to both pairs):

1. **A cookie has nowhere to go.** The website's `/login` and `/register` set an `HttpOnly` cookie scoped to the browser's cookie jar for that origin. React Native has no browser origin and no cookie jar in that sense — there is no "`document.cookie`" equivalent for a native app to even read the thing from, so returning a cookie would be useless to this app regardless.
2. **There's already a proven pattern for exactly this, in this same codebase.** The Chrome extension hit the identical problem (it also can't rely on a cookie) and it was already solved: `POST /api/auth/connect` checks credentials differently (a one-time code instead of a password) but ends the same way — `createAuthSession(...)` returns a raw token straight in the JSON body, no cookie set at all. The mobile routes reuse that exact mechanism, just triggered by email+password instead of a code. No new auth pattern was invented; the existing one got a new entry door.
3. **Changing `/login`/`/register` themselves would have been riskier for no benefit.** Their response shape is already depended on by the website's `authSlice.js`. Making them conditionally return a token based on some header or flag would mean one endpoint silently behaving two different ways depending on the caller — harder to reason about, harder to test, and the website gains nothing from it. A second, explicit route with its own name says exactly what it's for, and `requireAuth` (which checks Bearer-or-cookie already) means no backend code downstream needs to know or care which route a given request's token originally came from. (The two controllers do share a small `createUser`/`verifyCredentials` helper internally, so the actual account logic isn't duplicated — just the route-level response shape differs.)

---

## 3b. Sites, Focus, Stats, Usage — all pre-existing backend endpoints, just newly called

No backend changes for any of these — full reference already exists in `focus-mode-backend/FOCUS_MODE_STACK_AND_API.md`; this is just where the app calls them from.

| Endpoint | Client wrapper | Used by |
|---|---|---|
| `GET /api/sites` | `fetchSites()` in `sitesApi.ts` | `BlockList.tsx` (full list), `FocusScreen.tsx` (enabled count + "Blocking now" chips) |
| `POST /api/sites` | `addSite(domain, categoryId?)` | `BlockList.tsx` (manual add + quick-add by category) |
| `PATCH /api/sites/:id` | `toggleSite(id, enabled)` | `BlockList.tsx` (per-site and per-category-group toggle, optimistic with revert-on-failure) |
| `DELETE /api/sites/:id` | `removeSite(id)` | `BlockList.tsx` (per-site and per-category-group remove, with an `Alert.alert` confirm for groups) |
| `GET /api/focus/current` | `getCurrentSession()` | `FocusScreen.tsx` on load and after every mutating action, to re-sync with the server's own idea of session state |
| `POST /api/focus/start` | `startSession(minutes, strict)` | `FocusScreen.tsx` Start Focus / Start Strict Focus |
| `POST /api/focus/end` | `endSession()` | `FocusScreen.tsx` End session early |
| `GET /api/focus/history` | `getHistory(limit)` | `FocusScreen.tsx` (limit 1, for the "Last session" line) |
| `GET /api/stats/today` | `getTodayStats()` | `FocusScreen.tsx` Today card |
| `POST /api/usage/blocked` | `reportBlocked(domain)` | `FocusScreen.tsx`'s "Blocking now" chip tap, before opening the `BlockedScreen` preview |

**Not called yet:** `POST /api/focus/pause` / `/resume` — there are no Pause/Resume buttons in the mockup you gave me for the active session screen, only "End session early", so I didn't add UI for them. If a session is fetched in `paused` status (e.g. paused from the website instead), `FocusScreen.tsx` still displays it correctly (frozen ring, "Paused" badge, uses `remainingMs` instead of ticking) — it just doesn't have its own way to pause/resume one locally yet.

**Clock-drift correction:** every focus-related response includes the server's own `serverTime`. The app computes `offsetMs = serverTime − Date.now()` on each fetch and uses `endsAt − offsetMs` as the local countdown deadline, rather than trusting the device clock directly — same principle the backend itself is built on ("never trust the local clock alone"), just applied client-side too.

---

## 4b. Bug fixed this session: FocusScreen never refetched after the first load

React Navigation keeps tab screens mounted in the background — switching tabs doesn't unmount/remount them. `FocusScreen`'s data fetch was a plain `useEffect(() => { refresh() }, [])`, which only ever runs once, on first mount. Result: add a site on the Blocklist tab, switch back to Focus, and it still shows the site count from before you added anything — Start Focus stays correctly-disabled against stale data, which looks exactly like a broken button. Fixed by switching to `useFocusEffect` (from `@react-navigation/native`), which refetches every time the tab becomes focused again. Verified live: added a category on Blocklist, switched to Focus with no app restart, site count updated immediately.

## 4a. Bug fixed this session: SafeAreaView was imported from the wrong place, everywhere

Every screen (`NewHomeScreen`, `PermissionsScreen`, `RegistrationForm`, `FocusScreen`, `BlockList`, `BlockedScreen`, `History`, `SettingsScreen`) imported `SafeAreaView` from core `react-native` instead of `react-native-safe-area-context` (already installed, a React Navigation peer). Core `SafeAreaView` is deprecated — confirmed via `adb logcat`: `SafeAreaView has been deprecated and will be removed in a future release`. This wasn't just a console warning to ignore: the warning banner it produced sat directly over the bottom tab bar, and — more importantly — the whole screen's Android accessibility tree came back nearly empty while any screen used it (`uiautomator dump` showed almost no `clickable="true"` elements app-wide). After switching every screen to import `SafeAreaView` from `react-native-safe-area-context`, the accessibility tree populated fully and navigation became reliable. Fixed in all 8 files; no other changes needed.

## 5. Phase 3a — real permission checks (first piece of the native blocking engine)

Up to here, every bug fix and API wire-up was still "Phase 2": real data, but no actual blocking — `PermissionsScreen.tsx` just flipped local state when you tapped Allow, and the Apps tab on Blocklist showed three hardcoded placeholder names. Phase 3 is the part that makes DhunMode actually stop you opening a blocked site/app, and 3a is just the permissions layer underneath it.

**Why this needed native code at all, not just more JS:** there is no cross-platform RN API that answers "is DhunMode's Accessibility Service currently enabled?" or "can DhunMode draw over other apps right now?" — those are Android-only, OS-level checks. So this is the first hand-written native module in the app, deliberately *not* a third-party package — see the `react-native-my-app-list` postmortem below (§2b) for exactly why that route was rejected for this category of work.

**What was added:**
- `android/app/src/main/java/com/dhunmode/DeviceAccessModule.kt` — a native module with two `@ReactMethod`s: `isAccessibilityServiceEnabled()` (reads `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`, a colon-separated `"package/ServiceClass"` list, and checks whether DhunMode's own service is in it) and `canDrawOverlays()` (just `Settings.canDrawOverlays(context)`).
- `DeviceAccessPackage.kt` — registers it; added to `MainApplication.kt`'s `packageList`. Registered directly, no autolinking involved.
- `DhunModeAccessibilityService.kt` — currently an empty stub (`onAccessibilityEvent` does nothing). It has to exist and be declared in the manifest for the check above to have something real to find, but it doesn't *do* anything yet — that's Phase 3b.
- `AndroidManifest.xml` — added `SYSTEM_ALERT_WINDOW` and `POST_NOTIFICATIONS` permissions, plus the `<service>` block declaring the accessibility service (`BIND_ACCESSIBILITY_SERVICE`, `exported="true"` — required for any accessibility service, but safe since only the system holds that permission to bind with).
- `src/native/deviceAccess.ts` — the JS-facing wrapper: `isAccessibilityServiceEnabled()`, `canDrawOverlays()`, plus `openAccessibilitySettings()`/`openOverlaySettings()` via RN core's `Linking.sendIntent`.
- `PermissionsScreen.tsx` — rewired from the old local-only `grant()` stub to actually call the above. Accessibility and overlay rows: tapping Allow just opens the relevant Settings screen (Android gives no other way to grant either — confirmed by reading RN core's `Linking.js`, which only lets `sendIntent` set an action + extras, never a package-specific `data` URI, so the deep link lands on the general list, not a per-app toggle). Real state is re-read whenever the app returns to the foreground, via an `AppState` listener — that's the only signal available that the user went and granted something in Settings and came back. Notifications is different: Android 13+ treats it as a normal revocable runtime permission, so that row uses real `PermissionsAndroid.request()` and gets an actual in-app system dialog, no Settings trip needed. On pre-13 devices there's no such permission to request at all, so it's just treated as already-granted.

**Still stubs, by design, until the next sub-phases:** the accessibility service does nothing on events (3b), there's no foreground service keeping a session alive independent of the JS thread (3c), and the Apps tab still shows placeholder data, not a real installed-apps list (3d). Granting all three permissions in 3a does not yet make blocking happen — see `DHUNMODE_APP_PLAN.md` for the full breakdown.

## 6. Phase 3b — the Accessibility Service actually blocks something (apps, not websites yet)

`DhunModeAccessibilityService.onAccessibilityEvent` is no longer a stub. On every
`TYPE_WINDOW_STATE_CHANGED` event it reads the foreground app's package name straight off the
event (no `canRetrieveWindowContent` needed — that stays `false`, so the service still never
reads screen content), checks it against `BlockingPrefs` (a small shared object wrapping
SharedPreferences, read by both the service and `DeviceAccessModule`), and calls
`performGlobalAction(GLOBAL_ACTION_HOME)` if a session is active and that package is blocked.
Verified live: started a session with YouTube toggled on in Blocklist's Apps tab, launched
YouTube via `adb shell am start` — its activity held foreground focus for under 500ms before
getting bounced to the launcher. Ended the session and relaunched YouTube: stayed open, confirming
the gate is actually session-scoped and not a blanket block.

**Why apps before websites:** asked Dilip which to build first — package-name matching on a
window-state-changed event is reliable and simple, where website blocking means parsing a
specific browser's address bar through the accessibility tree (varies by browser, more fragile).
Websites stay on `/api/sites` + real backend sync either way; this just means app-blocking shipped
first.

**Why on-device only, not through the backend:** there's no "blocked apps" concept in the backend
at all, only website domains. Rather than design and migrate a new API for this, blocked package
names are written straight to SharedPreferences from `BlockList.tsx`'s Apps tab (whole-set
`setBlockedPackages()` call on every toggle) and read back on load via `getBlockedPackages()`.
This means: app-blocklist doesn't sync across devices or survive an uninstall, and does NOT show
up in the website or extension — all real gaps, not a hidden rug-pull, just scoped out for now.

**The installed-apps list is real now too** (`DeviceAccessModule.getInstalledApps()`), replacing
the old 3-item hardcoded placeholder in `BlockList.tsx`. It queries for apps that resolve
`ACTION_MAIN`/`CATEGORY_LAUNCHER` — the Play-Store-safe way to see other apps on Android 11+
without `QUERY_ALL_PACKAGES`, paired with a matching `<queries>` block in `AndroidManifest.xml`.
This was originally scoped as Phase 3d (after the accessibility service itself); pulled forward
because app blocking needs *some* real list to toggle, and the installed-apps piece turned out to
be the easy half — the `<queries>` declaration plus `queryIntentActivities` is maybe 15 lines,
nothing like the `react-native-my-app-list` autolinking failure from before.

**A real side effect worth knowing about:** since `BlockingPrefs` lives on disk, blocking keeps
working even if the JS/RN process gets killed by Android after the app is backgrounded — the
accessibility service reads the same SharedPreferences file regardless of whether React Native is
running. That's not full Phase 3c (a foreground service independently polling
`/api/focus/current`), so it can still drift out of sync with the backend's own idea of whether a
session is active (e.g. a session ending server-side, or naturally timing out, while the app's JS
isn't running to notice and flip the flag back) — but it's a meaningfully more durable floor than
"only blocks while the app is open," for free.

## 7. Phase 3b polish — a real "Stay focused" screen instead of silently going home

The original Phase 3b block action was `performGlobalAction(GLOBAL_ACTION_HOME)` — effective, but
silent: a blocked app would just vanish with no explanation. Dilip asked for an actual message,
matching the look of the extension's own block page. Asked him to pick an approach since it's a
real fork: reuse `BlockedScreen.tsx` by bringing DhunMode's own RN app to the foreground (fastest,
but depends on the RN/JS instance being alive), a true floating overlay window (closest to "a wall
in front of the blocked app," but fiddly touch/focus handling), or a new plain native Android
screen (no RN dependency at all). He picked native.

**`BlockScreenActivity.kt`** — deliberately `android.app.Activity`, not `AppCompatActivity` and not
touching React Native at all, so it keeps working even if the RN/JS instance in the shared process
has been torn down (the accessibility service and the RN engine share one process, but the JS
*instance* inside it isn't guaranteed to be alive just because the process is). `DhunModeAccessibilityService`
launches it directly via `startActivity` instead of calling `performGlobalAction` now, passing the
blocked app's real label (`PackageManager.getApplicationLabel`) and the session's end time as Intent
extras. `android:launchMode="singleTask"` + `excludeFromRecents="true"` in the manifest keep repeated
opens of the same blocked app from stacking duplicate instances or cluttering Recents.

**Countdown source:** `BlockingPrefs` gained a third value, `sessionEndsAt` (epoch ms), alongside the
existing `sessionActive` boolean — written from `FocusScreen.tsx`'s same sync effect, using the
identical clock-drift-corrected math (`endsAt − offsetMs`) the in-app countdown ring already uses.
The Activity ticks its own countdown via a plain `Handler.postDelayed` loop (no RN, no Compose) and
finishes itself (going home) the moment it hits zero, same as `BlockedScreen.tsx`'s equivalent effect.

**Why "Go back" and the hardware back button both avoid revealing the blocked app:** `BlockScreenActivity`
was launched as its own new task (`FLAG_ACTIVITY_NEW_TASK`, required since the launching context —
the accessibility service — isn't an Activity). Simply finishing it would reveal whatever task was on
top before it, which is the blocked app itself. Both the button and `onBackPressed()` instead
explicitly fire a `CATEGORY_HOME` intent before finishing. Verified live: launched YouTube during an
active session via `adb shell am start`, confirmed `BlockScreenActivity` held foreground focus (not
YouTube), captured a screenshot matching the intended design, then verified both exit paths — YouTube
never reappeared either way.

**Known gap carried over, not new:** same as Phase 3b's original note — this is on-device only, no
backend "blocked apps" concept exists, and it can drift from the backend's own session state if the
JS process dies before a session naturally ends (Phase 3c, not started).

## 8. Phase 3e — mobile website blocking, via the browser's own address bar

Added after discovering the Chrome extension can't be installed on a phone at all — Android
Chrome has no extension support, full stop, regardless of what the extension's own Chrome Web
Store listing status is. The only way website blocking reaches a phone is from this app itself.

**Chosen approach and why, over the record:** a VPN-based filter (`VpnService`, inspecting
DNS/traffic) was the other real option, and is probably the more "correct" long-term answer, but
was passed over for two reasons: it's a genuinely large native-networking undertaking (realistically
several hundred to 1000+ lines, closer to what NetGuard/DNS66 are built around than anything else
in this app), and a DNS-only version of it has a real, silent failure mode — Chrome defaults to
DNS-over-HTTPS ("Secure DNS"), so a filter watching only plain DNS traffic would *look* like it
works in casual testing while quietly doing nothing once Chrome's actual DNS queries are encrypted
and routed around it. Reading the address bar directly sidesteps that: it's the *rendered* URL,
not the resolution mechanism, so DoH is irrelevant to it.

**What changed, mechanically:**
- `accessibility_service_config.xml`: `canRetrieveWindowContent` flipped from `false` to `true`
  (a real change from 3a/3b's stance — app-blocking never needed to read screen content, this
  does), and `typeWindowContentChanged` added alongside `typeWindowStateChanged` — Chrome's
  address bar updates while navigating without necessarily firing a new window-state-changed
  event, since it's still the same window.
- `DhunModeAccessibilityService.kt`: for Chrome specifically (`com.android.chrome`), reads the
  `com.android.chrome:id/url_bar` node's text, extracts and normalizes its host (mirrors
  `focus-mode-backend`'s `normalizeDomain` — same `www.`/`m.`/`mobile.` prefix-stripping rule,
  same "only strip when a real domain remains" guard), and matches it against the synced blocked
  domains using the same subdomain-inclusive rule as the backend's `hostMatchesDomain`. On a
  match, launches the same `BlockScreenActivity` already built for app-blocking — no new UI
  needed, the label just happens to be a domain instead of an app name this time.
- `BlockingPrefs.kt` / `DeviceAccessModule.kt`: new `blockedDomains` set, same
  SharedPreferences/whole-set-replace pattern as `blockedPackages`.
- `FocusScreen.tsx`: syncs the enabled `/api/sites` domains to native (`setBlockedDomains`)
  alongside the existing session-active sync, whenever the fetched site list changes.

**Scope, deliberately narrow for now:** Chrome only. Firefox, Samsung Internet, Edge, Brave, etc.
each lay out their address bar differently (different view ids), so they're each their own
follow-up, not covered by this change.

**Verified live:** registered a fresh account, added `example.com` via Blocklist, granted
Accessibility, started a session, then opened `http://example.com` in Chrome via `adb` — the block
screen fired within about a second showing "example.com is blocked until its timer runs out." with
a live, correct countdown. Separately opened `http://wikipedia.org` (not on the blocklist) and
confirmed it loaded completely normally, `ChromeTabbedActivity` staying in the foreground the whole
time — proving this doesn't over-trigger on unrelated browsing.

## 9. Real session persistence — login survives closing the app

User-reported: "I log in, close the app, reopen it, and it asks me to log in again." Root cause was
exactly what §4 used to flag — `src/api/session.ts` held the token/user in plain JS variables,
which reset to nothing every time the app process restarted (Android kills backgrounded apps
freely; this isn't rare).

**`react-native-keychain`, not AsyncStorage** — the original plan's choice, now actually installed.
Verified it autolinks correctly first (`npx react-native config` shows a real populated `android`
block with a TurboModule spec, `RNKeychainSpec`) before writing anything against it, given
`react-native-my-app-list`'s autolinking failure earlier this same project. Stores the token in the
Android Keystore, not a plaintext file — the right tier of storage for a real credential, unlike
`BlockingPrefs.kt`'s SharedPreferences (fine for "which apps/sites are blocked," wrong for an
auth token).

**App.tsx now has a real bootstrap phase** before it decides whether to show Welcome or the main
app — `restoreSession()` reads Keychain, and if something was saved, `GET /api/auth/me` confirms
the token still actually works server-side (same reasoning as the website's own `AuthBootstrap`:
a token can be revoked — password reset, logged out elsewhere — without this device's local copy
knowing). Important distinction baked in: only an *explicit* rejection from that check clears the
session. A network error at launch does **not** sign the device out — it keeps the restored
session and lets a later real request fail if the token is genuinely bad. Logging someone out
just because they opened the app with no signal would be a worse bug than the one this fixes.

## 10. Google sign-in — backend done (2026-11-21), website + app still to wire up

"Continue with Google" on the Welcome screen (`NewHomeScreen.tsx`) has always been a dead button.
This is the first half of making it real, done so **one Google project and one backend flow serve
both the website and the app.**

**Google Cloud Console** (project `DhunMode`, set up 2026-11-20/21):
- Consent screen: External, Testing mode, scopes `openid` / `email` / `profile` only.
  **No logo uploaded on purpose:** a logo forces Google's verification review before the app can
  leave Testing, while those three basic scopes alone don't. A 120×120 logo is ready at
  `assets/branding/dhunmode-google-logo-120.png` for when verification is worth doing.
  While in Testing, only Gmail accounts added as **test users** can sign in.
- Clients: **"DhunMode Web (backend)"** (Web application),
  ID `55329247210-8rp06gsa279soucm7tvqhlbehb37lnmk.apps.googleusercontent.com`. That one ID is
  used by the backend, the website *and* the app (as Credential Manager's `serverClientId`). A
  Client ID is public, not a secret; the client secret is never used anywhere.
- An **Android** client (package `com.dhunmode` + SHA-1) is still needed before the app can sign
  in. Nothing is copied from it; it's how Google recognises the real APK. Debug and release
  builds have different SHA-1s, and a Play Store build adds a third (Play App Signing).

**New endpoints** (`focus-mode-backend` commit `6dc9372`):

| Endpoint | Body | Returns |
|---|---|---|
| `POST /api/auth/google` (website) | `{ idToken, timezone? }` | `{ user }` + session cookie, like `/login` |
| `POST /api/auth/mobile-google` (app) | `{ idToken, timezone? }` | `{ user, token }`, no cookie, like `/mobile-login` |

Errors: 401 `invalid_google_token` (Google wouldn't verify it), 401 `email_not_verified`,
400 for a missing `idToken` or an unknown timezone.

**Why two routes, not one with a flag:** the same split as `/login` vs `/mobile-login`. The
website authenticates with an httpOnly cookie, and the app has no browser origin for a cookie, so
it carries a Bearer token. Everything up to "here's the user" is one shared function
(`services/googleAuth.js`, `findOrCreateGoogleUser`), so web and mobile can't drift apart.

**How the backend decides who you are:**
1. `google-auth-library` verifies the ID token's signature **and** that its audience is
   `GOOGLE_WEB_CLIENT_ID`. A Google token minted for some other app is rejected.
2. The email must be `email_verified`, otherwise anyone could claim an address they don't own.
3. The user is found by `googleId` (Google's permanent `sub`, which survives a Gmail address
   change). Failing that, an existing account with the same email is **linked**, not duplicated:
   someone who signed up with a password can later use Google and lands in the same account,
   with the same blocked sites and history. Failing both, a new user is created. The name is cut
   to the model's 80-character limit, and the user's timezone comes from the device.

**Model change:** `User.passwordHash` is now required only when there's no `googleId`, because
a Google-only account has no password. Password login for such an account still gives the usual
401, since `verifyPassword` already returns false for a missing hash, so no extra check was needed.

**Tests:** `test/googleLogin.test.js`, 9 cases with Google stubbed (no network). Covers:
- new user via mobile (token, no cookie)
- web (cookie, no token)
- web + mobile give the same user
- linking an email account, whose password still works
- a Google-only account can't password-login
- an unverified email is rejected
- a forged token is rejected
- input validation
- a long name is cut to 80 characters

Full suite 135/135.

**Deploy note:** production needs `GOOGLE_WEB_CLIENT_ID` set on the `api.dhunmode.com` server,
or both routes 401 every request.

### 10b. Website + app wired up (2026-11-21), code-verified, not yet tested with a real Google login

Dilip wrote both halves following a step-by-step guide; I reviewed them and fixed what would
have broken. The fixes are listed per file so the reasoning isn't lost.

**Website (`focus-mode-web`):**
- **Console:** Web client → **Authorized JavaScript origins** = `http://localhost:3100` (the dev
  port in `package.json`) and `https://dhunmode.com`. **Redirect URIs stay empty**, because this
  is Google's button/popup flow, not the redirect flow. They were first entered under redirect
  URIs by mistake and moved.
- **`components/GoogleSignInButton.jsx`:** Google Identity Services' own button, loaded with
  `next/script`. It renders nothing if `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is unset.
- **`store/slices/authSlice.js` `loginWithGoogle`:** posts `{ idToken, timezone }` to
  `/api/auth/google`. It's a copy of `loginUser`'s shape on purpose, so AuthBootstrap, the
  dashboard and logout need no changes. Fixed in review:
  - the missing `return user`, which would have set `state.user` to undefined after a "successful" login
  - `catch (error)` vs the `err` it used, which crashed every failed login
  - `resolvedOptions().timezone` → `.timeZone`, and the body key `timeZone` → `timezone`. As
    written, every Google user would have silently become UTC.
- **`app/login/page.jsx`:** an "or" divider plus the button under the form, working in both login
  and sign-up modes. Fixed in review: a duplicate `authSlice` import (a compile error) and a
  second `react` import.
- **Env:** `NEXT_PUBLIC_GOOGLE_CLIENT_ID` goes in `.env.local` (gitignored) and is documented in
  `.env.example`. It is baked in **at build time**, so production needs it set before building,
  not just on restart.
- **Verified:** `next build` passes.

**App (`dhunmode`):**
- **`GoogleAuthModule.kt` + `GoogleAuthPackage.kt`:** hand-written, like `DeviceAccessModule`.
  It uses Credential Manager's `GetSignInWithGoogleOption`, the explicit button-tap flow, which
  also lets a phone with no Google account add one. `signIn(webClientId)` resolves with the ID
  token. It rejects with `cancelled` / `no_account` / `google_error` / `bad_credential` /
  `no_activity`. `signOut()` clears Credential Manager's state as a best effort. Gradle
  dependencies: `androidx.credentials:credentials` + `credentials-play-services-auth` 1.5.0, and
  `googleid` 1.1.1. Registered in `MainApplication.kt`.
- **`src/native/googleAuth.ts`:** `getGoogleIdToken()` / `clearGoogleAccount()`.
  **`src/api/config.ts`:** `GOOGLE_WEB_CLIENT_ID`. **`authApi.googleLogin(idToken)`** posts to
  `/auth/mobile-google` (same `postAuth` as login/register).
- **`NewHomeScreen.tsx`:** the button now runs picker → token → `googleLogin` → `setSession`
  (Keychain) → **Permissions**. Permissions comes next because a Google user still has to grant
  Accessibility etc. Cancelling the picker shows nothing; anything else shows an Alert. Fixed
  in review: `useState` and the handler had been placed **outside the component**, which crashes
  the app on launch ("Invalid hook call") and has no `navigation` in scope.
- **`PermissionsScreen.tsx`:** Continue now goes to `mainTabs` when already logged in (Google),
  and to `registrationForm` otherwise (email). Without this, a Google user would have been shown
  the email login form after granting permissions. Added in review; it was a missed step.
- **`SettingsScreen.tsx`:** logout also calls `clearGoogleAccount()`, so the next Google sign-in
  shows the picker again instead of silently reusing the last account. Also added in review.
- **Verified:** `tsc --noEmit` clean, eslint clean, `gradlew :app:compileDebugKotlin` BUILD
  SUCCESSFUL.

**Not yet verified, and needed before calling this done:**
- An **Android client** (`com.dhunmode` + debug SHA-1, plus release SHA-1 if different) in the
  Console. Without it the picker fails with a developer error.
- A real end-to-end sign-in on the website (localhost) and in the app. The app test needs an
  emulator with a Google Play image and a test-user Gmail.
- `GOOGLE_WEB_CLIENT_ID` on the production API, and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in the
  website's production build.
- Not pushed: the dhunmode repo is still local-only, and focus-mode-web is waiting on Dilip's go.

### 10c. Play internal test findings (2026-11-23 → 11-26)
- **Play-installed build needs its own Android client.** Play re-signs with the App signing key,
  so the debug SHA-1 client doesn't cover it. Added "DhunMode Android Play" (Classical key SHA-1
  `E7:A5:76:1B:…:F1:E6`) and "DhunMode Android Play old" (Previous app signing key).
- **Silent failure:** the account picker closed and nothing happened. Real cause: the phone's
  Gmail wasn't in **Audience → Test users** (Testing mode). Google's refusal arrives as a
  `GetCredentialCancellationException`, which `NewHomeScreen` deliberately doesn't alert on — so a
  config error looks like the user cancelling. Worth surfacing non-user cancellations later.

## 11. App-only focus sessions (2026-11-26)
**Bug:** blocking only apps (Blocklist → Apps) left Start Focus disabled with "0 sites ready to
block". Two causes: `FocusScreen.canStart` only counted enabled websites, and the backend's
`POST /api/focus/start` returned `422 no_sites` with no enabled site.

**Fix:**
- **App:** `FocusScreen` also reads `getBlockedPackages()` (on-device list) on every tab focus.
  Start is enabled if there's an enabled site **or** a blocked app. Headline is now
  "1 site · 2 apps ready to block" (also fixes "1 sites"). The live session card says
  "N apps blocked on this phone"; "See all {siteCount}" became "See all" (siteCount is 0 for an
  app-only session).
- `focusApi.startSession(minutes, strict, appCount)` sends `appCount`.
- **Backend:** `/api/focus/start` accepts optional `appCount` (int 0–1000, default 0) and only
  refuses when sites **and** apps are both 0. Website/extension don't send it, so unchanged.
  2 new tests; full suite 137/137.

**Deploy order matters:** deploy the backend first. A new app build against the old API still
works for websites (zod strips the unknown `appCount`), but an app-only start would still 422.

## 12. Permission "Allow" buttons open the right page (2026-11-26)
**Bug:** tapping Allow on "Display over other apps" opened Android's list of *all* apps; the user
had to find DhunMode. Accessibility likewise opened the general page.

**Fix:** both now go through native `DeviceAccessModule` instead of `Linking.sendIntent`:
- `openOverlaySettings()` sends `ACTION_MANAGE_OVERLAY_PERMISSION` with `package:com.dhunmode`,
  which opens DhunMode's own toggle directly. Falls back to the list if a phone rejects it.
- `openAccessibilitySettings()` **can't** open DhunMode's own page: Android reserves
  `ACTION_ACCESSIBILITY_DETAILS_SETTINGS` for system apps. It opens the list with the
  `:settings:fragment_args_key` extras, which stock Android/Pixel uses to scroll to and highlight
  DhunMode; OEM skins (Realme/ColorOS) may ignore it. So PermissionsScreen now shows a hint under
  Accessibility until granted: "tap Downloaded apps (or Installed apps) → DhunMode → turn it on".
- Settings are started from the current Activity, so Back returns to DhunMode.
- Verified: tsc, eslint, `:app:compileDebugKotlin`. Not yet tested on a phone.

## 13. App blocking without Accessibility: Usage Access (2026-12-02)
**Why:** Google Pay (and other payment/bank apps) refuse to work while a third-party
accessibility service is on. With Accessibility as the only blocking engine, every DhunMode user
hit this.

**What changed:**
- **New `FocusBlockerService.kt`:** a foreground service that runs only while a session is
  active. It's started and stopped by `DeviceAccessModule.setSessionActive` and also stops itself
  once `endsAt` passes. Every 1s it reads `UsageStatsManager.queryEvents` (10s window), keeps the
  newest MOVE_TO_FOREGROUND package, and calls `BlockScreenActivity.launch` if that app is in the
  blocked list. It blocks once per visit (`blockedVisit` = that resume event's timestamp).
  - Its ongoing notification shows the session countdown.
  - It stands down while the Accessibility service is running, because that one blocks
    instantly; this one takes up to ~1s.
- **Usage Access** (`PACKAGE_USAGE_STATS`) is user-granted in Settings and only says which app is
  in front, never screen content. `hasUsageAccess` uses AppOps; `openUsageAccessSettings` asks
  for DhunMode's own toggle and falls back to the list.
- **Accessibility is Optional**, used only for websites in Chrome. It still blocks apps instantly
  when on.
  - `DhunModeAccessibilityService.instance` / `isRunning` / `turnOff()` (`disableSelf`) power a
    **Turn off** button.
  - The service description now says honestly that it reads Chrome's address bar. The old text
    said "does not read anything on your screen", which wasn't true after §8.
- **PermissionsScreen**, in this order:
  1. Usage access (Required)
  2. Display over other apps (Required)
  3. Accessibility (Optional): note "only needed to block websites", a Google Pay warning, the
     Downloaded apps hint, and **Turn off** once allowed
  4. Notifications (Optional)
- **FocusScreen (home)** shows two notes:
  - "App blocking is off" (warning) when neither Usage access nor Accessibility is on.
  - "Block websites too" with Allow / Not now when Accessibility is off. If the user already has
    websites, it says they won't be blocked on this phone.
- Block-screen launching is shared via `BlockScreenActivity.launch/appLabel`. Background start
  works because "Display over other apps" is granted.
- **Manifest:** `PACKAGE_USAGE_STATS` (`tools:ignore="ProtectedPermissions"`),
  `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, and the service with
  `foregroundServiceType="specialUse"` plus a subtype property.

**Play Console impact:** a **Foreground service (special use)** declaration is now needed. The
Accessibility declaration is still needed because the service exists, but it is now plainly
optional and website-only.

**Verified:** tsc, eslint, full `bundleRelease` (incl. lint). **Not yet tested on a phone**,
including whether Google Pay works with Accessibility off and how fast blocking is on Realme.

**Fix 2026-12-03 (v4 on the phone didn't block without Accessibility):** the service called
`BlockScreenActivity.launch`. Since Android 15 (targetSdk 35+ — we target 36), "Display over
other apps" only exempts a background Activity start if the app *already has a visible overlay
window*, so the launch was silently refused. The Accessibility service is exempt as a
system-bound service, which is why blocking used to work. `FocusBlockerService` now draws the
block screen itself as a `TYPE_APPLICATION_OVERLAY` window (same layout, countdown updated each
poll, Back/Go back → home). The overlay stays up while a blocked app is in front and comes down
when anything else is. There's a 3s grace after Go back so it doesn't flash over the launcher.

**End-to-end verified on the Android 16 emulator (2026-12-03).** Setup:
- debug build pointed at a local backend with a throwaway `dhunmode_e2e_test` DB, dropped afterwards
- Accessibility OFF; Usage access, overlay and notifications granted
- Clock toggled on in Blocklist → Apps

Results:
- Home showed "1 app ready to block" and the "Block websites too" note.
- Start Focus started `FocusBlockerService` as a foreground service. The notification
  "Focus session running" showed a live countdown, under "Silent" (IMPORTANCE_LOW).
- Opening Clock brought up the APPLICATION_OVERLAY block screen ("Clock is blocked…", 14:25 left).
- Go back went to the launcher. Reopening Clock blocked it again.
- The live session card showed "1 app blocked on this phone".
- End session early stopped the service, removed the notification, and Clock opened freely.
- Back on the main tabs went to the launcher; relaunching opened the logged-in home (§14).

Also fixed the Blocklist → Apps note, which still said apps need Accessibility.
Not verified: Realme/ColorOS specifics, and Google Pay with Accessibility off.

**Fix 2026-12-03 (Realme still didn't block with Usage access; with Accessibility it did):**
- **Research:** a known real-phone failure (andronaft, dev.to / proandroiddev). If the phone's
  clock was ever ahead, Android files new usage events into a daily bucket dated in the future,
  and only searches buckets that start before the query end. Our `queryEvents(now - 10s, now)`
  therefore always came back empty, so no foreground app was ever known and nothing was
  blocked. Accessibility doesn't use these stats, which matches what Dilip saw.
- **Fix:**
  - query up to `now + 7 days` to reach a future-dated bucket
  - trust only events stamped up to `now + 5s`
  - if no foreground event came back, fall back to
    `queryUsageStats(INTERVAL_DAILY, now - 1h, …)` and take the newest `lastTimeUsed`
- **Verified:** re-ran the full emulator E2E with Accessibility off. Blocking, Go back,
  re-blocking, the notification and End session all still pass.
- **Not reproduced:** the root bug itself. The emulator has no root, so its clock can't be pushed
  ahead to create the future bucket. Battery Saver also defers usage events, per the same
  research, so blocking can lag under it.

## 14. Back button took a logged-in user back to login (2026-12-03)
**Cause:** after login every screen used `navigate`, which stacks pages. The history was
Welcome → Permissions → login form → main tabs, so Back walked back into the login screens.

**Fix:** login is a one-way door now, done with `navigation.reset`.
- **Email login/register** (`RegistrationForm`): reset to `[mainTabs]`.
- **Google sign-in** (`NewHomeScreen`): reset to `[permissions]`. Its Back chevron only shows when
  `canGoBack()`.
- **Permissions → Continue** when logged in: reset to `[mainTabs]`.
- **Logout** (`SettingsScreen`): resets the root stack to `[home]` via
  `getParent()` + `CommonActions.reset`. The old `navigate('home')` relied on Welcome being the
  root, which stopped being true once mainTabs became the first route.

Back on the main tabs now leaves the app, as on launch with a saved session.

## 15. Chrome blocked a site while the user was still typing (2026-12-03)
**Bug:** with Accessibility on, typing a single letter in Chrome's address bar blocked a site
the user hadn't opened. Chrome's inline autocomplete fills the bar as you type ("s" →
"studiotokri.com"), and `readChromeAddressBarHost()` read that text on every content change.

**Fix:** skip the address bar while it has focus, i.e. while the user is editing it. After
Enter, or tapping a suggestion or link, the bar loses focus and shows the real page's address,
and that is what gets checked.

**Verified on the emulator:** with studiotokri.com in Chrome history and in the blocklist, and a
session running:
- typing "s" made the bar read `studiotokri.com` (autocomplete) and nothing was blocked
- typing the rest and pressing Enter showed the block screen

## 16. In-app account deletion + Privacy Policy/Terms update (2026-12-03)
**Why:** Google Play requires any app that lets people create an account to let them delete it
from inside the app, plus a web link that explains how. The Privacy Policy also had wrong or
missing statements:
- it said the app blocklist syncs to the account (it never leaves the phone)
- Google sign-in wasn't mentioned
- Android permissions weren't mentioned
- it said deletion wasn't built

**Backend:** `POST /api/auth/delete-account` takes `{ password? }`.
- An account with a password must confirm it; a Google-only account needs none.
- It works with a Bearer token and with the website cookie.
- `services/accountDeletion.js` removes every collection holding the `userId`, then the user.
- 6 tests; suite 143/143.

**App:**
- **Settings → Delete account** (a red text link under Log out) opens `DeleteAccountScreen`. It
  lists what gets deleted and asks for the password, with "leave empty if Google-only".
- Delete asks for confirmation. On success it wipes this phone's copies too: session flag,
  blocked apps, synced domains, Google account choice, Keychain session. Then it resets to
  Welcome and shows "Account deleted".
- The Contact screen's text is updated.

**Website:**
- **Settings → Delete account** card: password form, `deleteAccount` thunk.
- New public page **`/delete-account`**, the URL to give Play Console: how to delete, what's
  deleted, and email if you can't sign in.
- Contact page text updated.
- **Privacy Policy rewritten** to match the code: Google sign-in data, apps blocklist on-device,
  an Android permissions section, "who else is involved", self-service deletion.
- **Terms:** blocking depends on permissions and battery settings, and deletion is in Settings.

**Verified on the emulator** (local backend, throwaway DB):
- wrong password showed "That password isn't right…"
- the right password showed "Account deleted" over the Welcome screen
- the backend refused that email/password afterwards (401)
- website `next build` passes

## 17. Accessibility prominent disclosure (2026-12-05)
**Why:** Google Play's Accessibility API policy requires a disclosure *inside the app*, shown
before the user is sent to Accessibility settings, plus an explicit agree step. These don't
count on their own: the Privacy Policy, the Settings description (`strings.xml`), or the small
note on the Permissions card. Without the disclosure the Accessibility declaration gets rejected.

**What:** `src/components/AccessibilityDisclosure.tsx`, a full-screen `Modal`.
- **What it reads:** which app is open, and Chrome's address bar. Both only during a focus
  session.
- **What it never does:** read anything else, store or send what it reads, act outside a session.
- **It's optional:** apps are blocked without it, Google Pay may not work, and how to turn it off.
- **Buttons:** "Agree and continue" and "No thanks" are pinned below the scroll, so both are
  always on screen. The phone's Back button counts as No thanks.

Every Accessibility "Allow" now opens this first. Settings opens only on Agree:
- the Permissions screen's Accessibility row
- the Focus (home) screen's "Block websites too" note

The text must stay in step with `DhunModeAccessibilityService.kt` and the Privacy Policy, which
already says the same thing. If the service ever reads more, change the disclosure first.

**Verified on the emulator:** both entry points open the disclosure. No thanks and Back close it
and stay in the app. Agree opens `AccessibilitySettingsActivity`. tsc and eslint are clean.

**Play Console video** for the Accessibility declaration (30–60 s screen recording). It shows:
1. tap Allow
2. the disclosure appears
3. tap Agree, and Settings opens
4. DhunMode is turned on
5. a blocked site in Chrome gets blocked during a session
6. the No thanks path

## 4. Known gaps (next steps, not done yet)

- ~~Token doesn't survive an app restart~~ / ~~no "am I already logged in?" check on launch~~ — resolved 2026-11-14, same fix for both (they were really one problem). See §9 below.
- ~~No logout.~~ — resolved 2026-11-10, `SettingsScreen.tsx`'s Log out button.
- ~~The app currently points at your local backend~~ — resolved 2026-11-09. `/mobile-login`/`/mobile-register` are deployed to `api.dhunmode.com` now; `src/api/config.ts` points there.
- **No client-side password/name validation** — the form relies entirely on the server's validation errors (surfaced via the one shared error text), rather than duplicating "at least 8 characters" etc. client-side. Works fine, just means one extra round trip for the most obvious mistakes.
