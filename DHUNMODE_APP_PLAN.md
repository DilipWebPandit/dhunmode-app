# DhunMode Mobile App — Phased Build Plan

## What this app actually is

The website and the extension already block **websites** (domains). A browser extension
can never reach a phone's native apps — it can't stop someone opening the Instagram app
or the YouTube app, because those aren't web pages. That's the one gap left in the
product, and it's the whole reason a mobile app exists (this was decided back in
`FOCUS_MODE_PLAN.md` at the very start of this project — not a new decision, just the
one finally being built).

**So: this app blocks native Android apps, not mobile web browsing.** If you also want
mobile *website* blocking later, that's a different, unrelated mechanism (a local VPN
filtering DNS/traffic) — worth keeping in mind as a possible separate feature, not part
of this plan.

Same account, same backend, same Focus Session concept as the website and extension —
you start one session (anywhere) and everything blocks everywhere, the same promise the
extension already keeps.

## Decisions this plan is built on, and why

1. **Android first, iOS later, as two genuinely separate efforts.** Android lets a
   third-party app watch the foreground app and intervene — iOS does not. Apple's only
   sanctioned path is the **Screen Time API** (`Family Controls` / `ManagedSettings` /
   `DeviceActivity`), which requires applying to Apple for a specific entitlement and
   gives you an *OS-drawn* app picker, not your own app list with icons/names — a
   genuinely different UI, not a port of the Android screens. Trying to reuse the
   Android approach on iOS gets rejected by App Review. iOS gets its own phase (5),
   designed around Screen Time from day one, once Android works.

2. **React Native was the right call, already made.** The scaffolded project
   (`dhunmode/`, RN 0.88, TypeScript, React 19.3) reuses your web/extension React
   knowledge for all the UI. The one thing RN can't give you — `UsageStatsManager`,
   Accessibility Service, foreground-app detection — needs a small **native Android
   module** written in Kotlin/Java and bridged into JS. That native module is the actual
   core engineering of this app; the RN screens around it are the easy part.

3. **The account and auth are shared with the website/backend — nothing new there
   conceptually**, but the *mechanism* needs to differ from both existing clients:
   - The **website** uses a cookie (works because it's a browser).
   - The **extension** gets a bearer token via a one-time code, specifically because it
     was designed to *never see your password*.
   - A **mobile app you also own** has no such restriction — it's as trusted as the
     website is. Simplest and most standard: a real login/sign-up screen that collects
     email + password directly and gets back a bearer token (same `createAuthSession`
     mechanism the extension already uses, just reached a different way). This needs a
     small backend addition — see Phase 1.

4. **Blocked apps need their own data, not a repurposed `BlockedSite`.** A website is a
   domain string (`youtube.com`); a native app is an Android package name
   (`com.google.android.youtube`) plus a display name and icon. Forcing that into the
   existing `domain` field would be a hack. Phase 2 adds a parallel `BlockedApp` model
   and `/api/apps` routes that mirror `BlockedSite`/`/api/sites` almost field-for-field
   — which also means that backend work is low-risk: it's adapting code that's already
   built, tested, and proven, not inventing a new pattern.

5. **One Focus Session blocks both.** `FocusSession` gets a new `appCount` alongside the
   existing `siteCount`, snapshotted at start the same way. Starting a strict or normal
   session from *any* surface — website, extension, or phone — blocks every enabled site
   *and* every enabled app, everywhere, for the same duration. No new session concept,
   just one more thing it counts.

## Phase 1 — Account shell: login, sign-up, and talking to the real backend

Goal: an app you can open, create an account in (or log into an existing DhunMode
account), and that shows your real name/email — no blocking yet.

**Status (2026-11-08): Login is real, sign-up and persistence are not yet.** Details,
why-decisions and exact endpoint shape now live in `DHUNMODE_STACK_AND_API.md` — keep
reading there instead of here for anything backend/API-shaped; this section stays the
plan, that file tracks what's actually built.

- **Backend (small, additive):** a mobile-reachable version of `register`/`login` that
  returns `{ user, token }` in the JSON body (no cookie) instead of setting a cookie —
  reusing `createAuthSession`, the exact mechanism `connectExtension` already uses, just
  triggered by email+password instead of a one-time code. Same validation, same
  rate-limiting, same `User`/`AuthSession` models — no new auth concept, one new code
  path through code that already exists.
- **App:** React Navigation set up; Login and Sign-up screens; store the returned token
  with `react-native-keychain` (OS-level secure storage — right tool for a long-lived
  credential, unlike `AsyncStorage`); a `GET /api/auth/me`-backed "logged in" check on
  launch, same idea as the website's `AuthBootstrap`; a Settings/Account screen with
  Logout.
- **Verify:** real signup and login against the real backend (an isolated instance while
  testing, same convention as every other feature so far), token persists across an app
  restart, logout clears it.

### Phase 1b — "Continue with Google" (website + app, one backend flow)

**Status (2026-11-21, later the same day): backend pushed; website and app code written,
reviewed, and compiling/building. Not yet tested with a real Google login. Waiting on the Android
client + SHA-1 in the Console.** Full detail is in `DHUNMODE_STACK_AND_API.md` §10 and §10b.

- **Console:** done. Web client created; it is the single Client ID for backend, website and app.
  Still needed: an Android client (package + SHA-1).
- **Backend:** done. `POST /api/auth/google` (cookie) and `POST /api/auth/mobile-google` (token),
  sharing one verify-and-find-or-link-or-create function, with 9 tests.
- **Website:** next. Google Identity Services button on login/register, posting to `/api/auth/google`.
- **App:** after that. A hand-written Kotlin module using Android Credential Manager, same choice
  as the other native modules here (no third-party RN package to fight autolinking with). It gets
  an ID token with the **Web** client ID as `serverClientId`, posts to `/api/auth/mobile-google`,
  then calls the existing Keychain-backed `setSession()`. Logout also clears Credential Manager's
  state, so the account picker shows again next time.
- **Verify:** new Google user, existing email user gets linked (not duplicated), cancel the picker,
  logout then sign in again, kill and reopen the app (still signed in), and the release APK on a
  real phone (release SHA-1).

## Phase 2 — Blocked Apps list (data only — nothing actually blocked yet)

Goal: see your installed apps, choose which ones count as distractions, toggle them on
and off — the mobile equivalent of the Blocked Websites page. Deliberately *no* real
enforcement in this phase, to keep the native-module risk isolated to Phase 3.

- **Backend:** new `BlockedApp` model (`userId, packageName, appName, enabled,
  categoryId?`) and `/api/apps` routes, mirroring `src/models/BlockedSite.js` and
  `src/controllers/sitesController.js` closely enough that most of it is adaptation, not
  new design. `FocusSession` gains `appCount`, computed the same way `siteCount` is.
- **App:** a small native bridge (or an existing community package, e.g.
  `react-native-installed-apps`/similar — evaluate at this phase, don't assume one yet)
  to list installed apps with their name/icon/package; a screen listing them with
  on/off toggles that call `/api/apps`, same optimistic-toggle pattern already proven in
  the website's `sitesSlice.js`.
- **Verify:** installed apps list populates on a real device/emulator, toggling
  persists to the backend and survives a reload.

## Phase 3 — The actual blocking engine (Android native module)

Goal: when a focus session is active, opening a blocked app is stopped — the real
feature, the reason this phase exists. Too large for one change; split into ordered,
independently-shippable sub-steps. Status/why-decisions for whichever sub-step is
in progress lives in `DHUNMODE_STACK_AND_API.md`, same split as every earlier phase.

**Detection mechanism — Accessibility Service, not polling `UsageStatsManager`.**
Settled early: polling has a real lag (the blocked app flashes open for a second
before you react); an Accessibility Service gets near-instant window-state-changed
events for the foreground package, which is what apps like Forest/One Sec/Opal
actually use. `PACKAGE_USAGE_STATS` (the polling approach's permission) is not
needed at all under this design.

**Own native module, not a third-party package.** The installed-apps library
attempt earlier (`react-native-my-app-list`) hit a real autolinking incompatibility
with RN 0.88 that cost real debugging time to even diagnose — see
`DHUNMODE_STACK_AND_API.md` §2b. Everything in Phase 3 (permission checks, the
Accessibility Service, eventually the installed-apps list too) lives in one
hand-written native module registered directly in `MainApplication.kt`, not an npm
dependency — sidesteps that whole class of problem, since there's no autolinking
step to go wrong for code that's part of the app itself.

- **3a. Real permissions (start here).** `PermissionsScreen.tsx` already exists but
  only flips local state — Phase 3a makes it real: a small native module exposing
  `isAccessibilityServiceEnabled()` and `canDrawOverlays()` (both need a native
  check, no cross-platform JS API covers them), `Linking.sendIntent(...)` (already
  in React Native core, no native code needed) to deep-link to the two system
  settings screens, and `AppState` to re-check permission state when the user
  returns from Settings (there's no callback — they flip a switch, then press
  back). Notifications is simpler: a normal Android 13+ runtime permission via
  `PermissionsAndroid.request(...)`, already built into React Native.
- **3b. The Accessibility Service itself.** The core native piece: a Kotlin
  `AccessibilityService` that gets a callback on every foreground-app change and
  checks it against the current blocklist. Initial block action: `performGlobalAction
  (GLOBAL_ACTION_HOME)` — simplest reliable thing that actually stops the blocked
  app being used. A nicer full-screen block screen (reusing `BlockedScreen.tsx`'s
  visual language) is a later polish step, not required for this to work.
- **3c. Foreground service + native session sync.** Android can kill the RN/JS
  process in the background, but a declared foreground service (required on
  Android 8+, meaning a persistent notification) keeps running. It polls
  `GET /api/focus/current` + the enabled-apps list on the same cadence the
  extension's `background.js` already uses, independently of whether JS is even
  running, and the Accessibility Service reads that cached state — same "poll +
  act on last-known-good state" shape already proven on the extension side.
- **3d. Real installed-apps list**, via the same native module from 3a/3b — not
  revisiting the third-party package.
- **3e. Mobile website blocking (decided 2026-11-12, after shipping 3a/3b).** Originally
  scoped out of this plan entirely (see "What this app actually is" above) in favor of a
  future local-VPN filter. Revisited because the Chrome extension turned out to be
  undownloadable on a phone — Android Chrome can't run extensions at all, on any site,
  by design, so the only way to get website blocking onto a phone is from this app
  itself. Two real options were on the table:
  - A VPN-based filter (`VpnService`, DNS + traffic inspection) — the more "correct"
    long-term answer, but a genuinely large native-networking undertaking (realistically
    500–1500+ lines, comparable to what NetGuard/DNS66 are built around), and a DNS-only
    version has a real bypass: Chrome defaults to DNS-over-HTTPS ("Secure DNS"), so a
    filter that only watches plain DNS traffic would silently fail against the one
    browser this most needs to work in.
  - Extending the existing Accessibility Service to also read a browser's address bar —
    chosen instead. Immune to the DNS-over-HTTPS problem (it reads the rendered URL
    directly off the browser's own UI, not the underlying resolution mechanism), and
    builds on infrastructure already shipped and proven (3a/3b), rather than standing up
    an entirely new native subsystem. Trade-off: browser-specific — starting with Chrome
    only (`com.android.chrome`'s `url_bar` view), other browsers (Firefox, Samsung
    Internet, etc.) are a later increment, not covered yet.
  - Needs `canRetrieveWindowContent="true"` now (was `false`) — a real, worth-naming
    change to the privacy stance from 3a/3b, which could get away with never reading
    screen content at all since app-blocking only needs a package name. Scoped narrowly
    in the code to reading only the address bar's own text, nothing else on screen.
- **Strict Mode:** needs no new backend work — the same `409 strict_mode` rule the
  backend already enforces applies here too (Pause/End refused server-side
  regardless of which client asks). Just make sure the app's UI respects it the
  same way the website/extension do (hide the controls, don't just disable them).
- **Verify:** this phase needs a real device/emulator with actual app installs at
  every sub-step, not just unit tests — permission state, the Accessibility
  Service actually firing, the foreground service staying alive, and
  battery-optimization interference are all real-device concerns that don't show
  up any other way.
- **Verify:** this phase needs testing on a real device or emulator with actual app
  installs, not just unit tests — the accessibility/usage-access permissions, the
  foreground service staying alive, and battery-optimization interference are all
  real-device concerns that don't show up any other way.

## Phase 4 — Polish and Android release readiness

- Clear onboarding for the two manual permission grants (usage access, accessibility) —
  these are the single biggest source of "it doesn't work" for this category of app,
  and both require explaining *why* before sending the user to a system settings screen.
- Guidance/flow for exempting the app from battery optimization (Android aggressively
  kills background services otherwise; this is the second-biggest failure mode).
- App icon, splash screen, basic Play Store listing content — not an actual submission
  yet, just not blocked on it later.
- Same DhunMode branding/visual language as the website and extension (color tokens,
  icon) for a consistent "one product" feel.

## Phase 5 — iOS (separate effort, Screen Time API from day one)

- A native Swift module wrapping `FamilyControls`/`ManagedSettings`/`DeviceActivity`.
- Apply to Apple for the Family Controls entitlement before writing UI around it — this
  can take real calendar time and should start early, not be discovered as a blocker
  late.
- UI adapts to Apple's OS-drawn app picker (no custom app list with your own icons —
  a hard Apple privacy restriction, not a design choice).
- Everything from Phase 1 (account/auth) and the backend from Phase 2/3 (BlockedApp,
  FocusSession, strict mode) is reused as-is — only the native blocking mechanism and
  its surrounding screens are iOS-specific new work.

## What's genuinely new vs. what's adapting proven code

| Piece | Status |
|---|---|
| Account/auth concept | Reused — same `User`/`AuthSession`, one new code path to return a token |
| Blocked-list concept | Adapted — `BlockedApp` mirrors `BlockedSite` closely |
| Focus Session concept | Reused — one new field (`appCount`), same one-session-blocks-everything model |
| Strict Mode | Reused as-is — already enforced server-side, nothing mobile-specific needed |
| Sync pattern (poll + cache + act) | Reused — same shape as the extension's `background.js` |
| Foreground-app detection | **New** — no equivalent anywhere else in this product |
| Accessibility Service / overlay | **New** — Android-specific, the core engineering risk |
| iOS Screen Time integration | **New**, and a separate skillset from everything above |

Phases 1–2 are mostly familiar ground (another client talking to the same backend, same
patterns as the extension). Phase 3 is where the real new work is — budget the most time
and the most hands-on device testing there.
