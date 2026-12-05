import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Circle } from 'react-native-svg';
import { Lock, Play } from 'lucide-react-native';
import { colors } from '../theme/colors';
import { formatClockTime, formatCountdown } from '../lib/time';
import type { MainTabScreenProps } from '../navigation/types';
import { type ApiFocusSession, endSession, getCurrentSession, getHistory, startSession } from '../api/focusApi';
import { type ApiSite, fetchSites } from '../api/sitesApi';
import { getTodayStats, type TodayStats } from '../api/statsApi';
import { reportBlocked } from '../api/usageApi';
import { ApiError } from '../api/http';
import { getUser } from '../api/session';
import {
  getBlockedPackages,
  hasUsageAccess,
  isAccessibilityServiceEnabled,
  openAccessibilitySettings,
  openUsageAccessSettings,
  setBlockedDomains,
  setSessionActive,
} from '../native/deviceAccess';
import { pluralize } from '../lib/text';
import AccessibilityDisclosure from '../components/AccessibilityDisclosure';

// Tab 1 of MainTabNavigator. Real backend data now (sites/focus/stats/usage) — see
// DHUNMODE_STACK_AND_API.md. The countdown is corrected for clock drift against the
// server's own serverTime on every fetch, same "never trust the local clock alone"
// principle the backend itself is built on (see focusApi.ts / FOCUS_MODE_STACK_AND_API.md).
// What's still missing is the native side (Phase 3): nothing here can actually detect a
// blocked app opening yet — the Blocking Now chips are a manual preview, not real detection.

type DurationKey = '15' | '25' | '45' | '60' | 'custom';

const DURATIONS: { key: DurationKey; label: string; minutes: number | null }[] = [
  { key: '15', label: '15m', minutes: 15 },
  { key: '25', label: '25m', minutes: 25 },
  { key: '45', label: '45m', minutes: 45 },
  { key: '60', label: '1h', minutes: 60 },
  { key: 'custom', label: 'Custom', minutes: null },
];

// Matches focus-mode-web's DurationPicker.jsx and the backend's own MAX_MINUTES
// (focus-mode-backend's services/focus.js) exactly — same bound, same "invalid text parses to
// 0, which just means no valid duration yet" behavior, not an error to show.
const MAX_CUSTOM_MINUTES = 480;

function parseCustomMinutes(text: string): number {
  const minutes = Number.parseInt(text, 10);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_CUSTOM_MINUTES ? minutes : 0;
}

const RING_SIZE = 220;
const STROKE_WIDTH = 14;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function minutesLabel(ms: number) {
  return `${Math.round(ms / 60000)}m`;
}

function describeFocusError(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (err.code === 'network_error') return "Can't reach the server. Check your connection and try again.";
  return err.message || 'Something went wrong. Please try again.';
}

const FocusScreen = ({ navigation }: MainTabScreenProps<'focusScreen'>) => {
  const [duration, setDuration] = useState<DurationKey>('25');
  const [customMinutesText, setCustomMinutesText] = useState('');
  const [pageStatus, setPageStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [session, setSession] = useState<ApiFocusSession | null>(null);
  const [offsetMs, setOffsetMs] = useState(0); // serverTime - Date.now(), at last fetch
  const [sites, setSites] = useState<ApiSite[]>([]);
  // Apps toggled on in Blocklist → Apps. Stored on-device only (BlockingPrefs), so read from
  // native, not the API — before this, an app-only blocklist left Start disabled.
  const [blockedAppCount, setBlockedAppCount] = useState(0);
  // Which blocking permissions are on, for the home-screen notes (2026-12-02). Default true so
  // the notes don't flash before the first check comes back.
  const [access, setAccess] = useState({ usage: true, accessibility: true });
  const [websiteNoteHidden, setWebsiteNoteHidden] = useState(false);
  // Play's prominent disclosure, shown before Accessibility settings open.
  const [disclosureVisible, setDisclosureVisible] = useState(false);

  const checkAccess = useCallback(async () => {
    const [usage, accessibility] = await Promise.all([hasUsageAccess(), isAccessibilityServiceEnabled()]);
    setAccess({ usage, accessibility });
  }, []);
  const [today, setToday] = useState<TodayStats | null>(null);
  const [lastSession, setLastSession] = useState<ApiFocusSession | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [actionError, setActionError] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const settledRef = useRef(false);

  const userName = getUser()?.name ?? 'there';
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const refresh = useCallback(async () => {
    const [currentRes, sitesRes, todayRes, historyRes, blockedPackages] = await Promise.all([
      getCurrentSession(),
      fetchSites(),
      getTodayStats(),
      getHistory(1),
      getBlockedPackages().catch(() => [] as string[]),
    ]);
    setSession(currentRes.session);
    setOffsetMs(new Date(currentRes.serverTime).getTime() - Date.now());
    setSites(sitesRes);
    setBlockedAppCount(blockedPackages.length);
    setToday(todayRes);
    setLastSession(historyRes.sessions[0] ?? null);
    settledRef.current = false;
  }, []);

  // Refetches every time this tab becomes focused, not just on first mount — React
  // Navigation keeps tab screens alive in the background, so switching to Blocklist,
  // adding a site, and coming back needs this to notice the change. A plain useEffect
  // with [] deps only fires once, ever, which is the bug this replaces (sites added on
  // the Blocklist tab never showed up here without a full app restart).
  useFocusEffect(
    useCallback(() => {
      refresh()
        .then(() => setPageStatus('loaded'))
        .catch(() => setPageStatus(prev => (prev === 'loading' ? 'error' : prev)));
      checkAccess().catch(() => {});
    }, [refresh, checkAccess]),
  );

  // Permissions are granted in the Settings app — re-check when the user comes back from it.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') checkAccess().catch(() => {});
    });
    return () => sub.remove();
  }, [checkAccess]);

  const isLive = session?.status === 'active' || session?.status === 'paused';

  // Mirrors session status into the native side (DhunModeAccessibilityService reads it) on
  // every change — start, end, natural completion via refresh(), and the tab-focus refetch.
  // Paused doesn't block: the user explicitly paused, same as the website's own treatment.
  // endsAt is clock-drift-corrected the same way the countdown ring below is, since
  // BlockScreenActivity's own countdown uses it directly against the device clock.
  useEffect(() => {
    const active = session?.status === 'active';
    const endsAtMs = active && session?.endsAt ? new Date(session.endsAt).getTime() - offsetMs : 0;
    setSessionActive(active, endsAtMs).catch(() => {});
  }, [session?.status, session?.endsAt, offsetMs]);

  // Phase 3e — mirrors the enabled /api/sites domains into the native side the same way
  // session status already is, so DhunModeAccessibilityService can match Chrome's address bar
  // against them without a network call. Re-syncs whenever the fetched site list changes
  // (added/removed/toggled), same refresh() that already keeps this screen's own data current.
  useEffect(() => {
    setBlockedDomains(sites.filter(s => s.enabled).map(s => s.domain)).catch(() => {});
  }, [sites]);

  // Tick once a second while a session is active, so the countdown/ring stay live.
  useEffect(() => {
    if (session?.status !== 'active') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [session?.status]);

  const remainingMs = (() => {
    if (!session) return 0;
    if (session.status === 'paused') return session.remainingMs ?? 0;
    if (session.status === 'active' && session.endsAt) return Math.max(0, new Date(session.endsAt).getTime() - offsetMs - now);
    return 0;
  })();

  // Natural completion — the timer ran out on its own, not "End session early". The server is
  // the only source of truth for *when* it actually settles, so this just asks it again once.
  useEffect(() => {
    if (session?.status === 'active' && remainingMs === 0 && !settledRef.current) {
      settledRef.current = true;
      refresh().catch(() => {});
    }
  }, [session?.status, remainingMs, refresh]);

  const enabledSites = sites.filter(s => s.enabled);
  const selected = DURATIONS.find(d => d.key === duration);
  const effectiveMinutes = duration === 'custom' ? parseCustomMinutes(customMinutesText) : selected?.minutes ?? 0;
  const hasSomethingToBlock = enabledSites.length > 0 || blockedAppCount > 0;
  const canStart = effectiveMinutes > 0 && hasSomethingToBlock && !isStarting;
  // "1 site · 2 apps ready to block" — singular/plural handled by pluralize ("1 sites" before).
  const readyParts = [
    enabledSites.length > 0 && pluralize(enabledSites.length, 'site'),
    blockedAppCount > 0 && pluralize(blockedAppCount, 'app'),
  ].filter(Boolean);
  const readyHeadline = readyParts.length ? `${readyParts.join(' · ')} ready to block` : 'Nothing to block yet';

  async function handleStart(strict: boolean) {
    if (effectiveMinutes <= 0 || isStarting) return;
    setActionError('');
    setIsStarting(true);
    try {
      const res = await startSession(effectiveMinutes, strict, blockedAppCount);
      setSession(res.session);
      setOffsetMs(new Date(res.serverTime).getTime() - Date.now());
      settledRef.current = false;
    } catch (err) {
      setActionError(describeFocusError(err));
    } finally {
      setIsStarting(false);
    }
  }

  async function handleEndEarly() {
    if (isEnding) return;
    setIsEnding(true);
    try {
      await endSession();
      await refresh();
    } catch (err) {
      setActionError(describeFocusError(err));
    } finally {
      setIsEnding(false);
    }
  }

  async function previewBlocked(domain: string) {
    if (!session || session.status !== 'active' || !session.endsAt) return;
    try {
      await reportBlocked(domain);
    } catch {
      // best-effort — still show the preview even if the report call failed
    }
    const current = await getCurrentSession().catch(() => null);
    const liveSession = current?.session ?? session;
    const liveOffset = current ? new Date(current.serverTime).getTime() - Date.now() : offsetMs;
    if (liveSession?.endsAt) setSession(liveSession);
    const correctedEndsAt = new Date((liveSession?.endsAt ?? session.endsAt)!).getTime() - liveOffset;
    navigation.navigate('blocked', { domain, endsAt: correctedEndsAt, attemptCount: liveSession?.blockedAttempts ?? 0 });
  }

  if (pageStatus === 'loading') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerFill}>
          <ActivityIndicator color={colors.brand600} />
        </View>
      </SafeAreaView>
    );
  }

  if (pageStatus === 'error') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerFill}>
          <Text style={styles.emptyText}>Couldn&rsquo;t load your focus data.</Text>
          <Pressable onPress={() => refresh().then(() => setPageStatus('loaded')).catch(() => setPageStatus('error'))}>
            <Text style={styles.retryLink}>Try again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (isLive && session) {
    const fractionRemaining = session.durationMs ? remainingMs / session.durationMs : 0;
    const dashOffset = CIRCUMFERENCE * (1 - fractionRemaining);
    const totalMinutes = Math.round(session.durationMs / 60000);
    const blockedDomains = enabledSites.slice(0, 4).map(s => s.domain);
    const correctedEndsAtMs = session.endsAt ? new Date(session.endsAt).getTime() - offsetMs : null;

    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.headerRow}>
            <Text style={styles.greeting}>Focus session</Text>
            <View style={styles.activeBadge}>
              <View style={[styles.statusDot, styles.statusDotActive]} />
              <Text style={styles.activeBadgeText}>{session.status === 'paused' ? 'Paused' : 'Focusing'}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.ringWrap}>
              <Svg width={RING_SIZE} height={RING_SIZE}>
                <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RADIUS} stroke={colors.brand100} strokeWidth={STROKE_WIDTH} fill="none" />
                <Circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RADIUS}
                  stroke={colors.brand500}
                  strokeWidth={STROKE_WIDTH}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${CIRCUMFERENCE}, ${CIRCUMFERENCE}`}
                  strokeDashoffset={dashOffset}
                  rotation="-90"
                  origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
                />
              </Svg>
              <View style={styles.ringCenter}>
                <Text style={styles.ringTime}>{formatCountdown(remainingMs)}</Text>
                <Text style={styles.ringLabel}>left of {totalMinutes} min</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoBox}>
                <Text style={styles.infoLabel}>Ends at</Text>
                <Text style={styles.infoValue}>{correctedEndsAtMs ? formatClockTime(correctedEndsAtMs) : '—'}</Text>
              </View>
              <View style={styles.infoBox}>
                <Text style={styles.infoLabel}>Blocked attempts</Text>
                <Text style={styles.infoValue}>{session.blockedAttempts}</Text>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.blockingHeaderRow}>
              <Text style={styles.sectionTitleInline}>Blocking now</Text>
              <Pressable onPress={() => navigation.navigate('blocklist')}>
                <Text style={styles.seeAllLink}>See all</Text>
              </Pressable>
            </View>
            {blockedAppCount > 0 && (
              <Text style={[styles.statusSubtext, blockedDomains.length > 0 && styles.appsLine]}>
                {pluralize(blockedAppCount, 'app')} blocked on this phone
              </Text>
            )}
            {blockedDomains.length === 0 ? (
              blockedAppCount === 0 && <Text style={styles.statusSubtext}>No enabled websites right now.</Text>
            ) : (
              <View style={styles.chipRow}>
                {blockedDomains.map(domain => (
                  <Pressable key={domain} style={styles.chip} onPress={() => previewBlocked(domain)}>
                    <Text style={styles.chipText}>{domain}</Text>
                  </Pressable>
                ))}
                {session.siteCount > blockedDomains.length && (
                  <View style={styles.chipMore}>
                    <Text style={styles.chipMoreText}>+{session.siteCount - blockedDomains.length} more</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {!!actionError && <Text style={styles.actionError}>{actionError}</Text>}

          {!session.strict && (
            <Pressable style={[styles.endButton, isEnding && styles.buttonDisabled]} onPress={handleEndEarly} disabled={isEnding}>
              <Text style={styles.endButtonText}>{isEnding ? 'Ending…' : 'End session early'}</Text>
            </Pressable>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <AccessibilityDisclosure
        visible={disclosureVisible}
        onAgree={() => {
          setDisclosureVisible(false);
          openAccessibilitySettings().catch(() => {});
        }}
        onDecline={() => setDisclosureVisible(false)}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>
              {greeting}, {userName}
            </Text>
            <Text style={styles.subtext}>Stay focused. Build the life you want.</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{userName.charAt(0).toUpperCase()}</Text>
          </View>
        </View>

        {/* Neither blocking permission on: apps can't be closed at all. */}
        {!access.usage && !access.accessibility && (
          <View style={[styles.noteCard, styles.noteCardWarn]}>
            <Text style={styles.noteTitle}>App blocking is off</Text>
            <Text style={styles.noteText}>Allow Usage access so DhunMode can close blocked apps during a session.</Text>
            <View style={styles.noteActions}>
              <Pressable style={styles.noteButton} onPress={() => openUsageAccessSettings().catch(() => {})}>
                <Text style={styles.noteButtonText}>Allow</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Accessibility is optional now — only websites need it. Stronger wording if the user
            already has websites that won't actually be blocked on this phone. */}
        {!access.accessibility && !websiteNoteHidden && (
          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>Block websites too</Text>
            <Text style={styles.noteText}>
              {enabledSites.length > 0
                ? `Your ${pluralize(enabledSites.length, 'website')} won’t be blocked on this phone until you allow Accessibility (works in Chrome).`
                : 'Allow Accessibility to block websites in Chrome. Apps are blocked without it.'}
            </Text>
            <Text style={styles.noteSmall}>Some payment apps, like Google Pay, won’t work while it’s on.</Text>
            <View style={styles.noteActions}>
              <Pressable style={styles.noteButton} onPress={() => setDisclosureVisible(true)}>
                <Text style={styles.noteButtonText}>Allow</Text>
              </Pressable>
              <Pressable onPress={() => setWebsiteNoteHidden(true)}>
                <Text style={styles.noteDismiss}>Not now</Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View style={styles.readyRing}>
              <Text style={styles.readyRingText}>Ready</Text>
            </View>
            <View style={styles.statusText}>
              <View style={styles.statusBadge}>
                <View style={styles.statusDot} />
                <Text style={styles.statusBadgeText}>Not focusing</Text>
              </View>
              <Text style={styles.statusHeadline}>{readyHeadline}</Text>
              <Text style={styles.statusSubtext}>
                {hasSomethingToBlock
                  ? 'Pick a duration and press Start Focus.'
                  : 'Add a website or turn on an app in Blocklist first.'}
              </Text>
            </View>
          </View>

          <View style={styles.pillRow}>
            {DURATIONS.map(option => {
              const active = option.key === duration;
              return (
                <Pressable key={option.key} style={[styles.pill, active && styles.pillActive]} onPress={() => setDuration(option.key)}>
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {duration === 'custom' && (
            <View style={styles.customRow}>
              <TextInput
                style={styles.customInput}
                value={customMinutesText}
                onChangeText={text => setCustomMinutesText(text.replace(/[^0-9]/g, ''))}
                placeholder="30"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                maxLength={3}
                autoFocus
              />
              <Text style={styles.customSuffix}>minutes (1–{MAX_CUSTOM_MINUTES})</Text>
            </View>
          )}

          {!!actionError && <Text style={styles.actionError}>{actionError}</Text>}

          <Pressable style={[styles.startButton, !canStart && styles.buttonDisabled]} onPress={() => handleStart(false)} disabled={!canStart}>
            {isStarting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Play color="#fff" size={16} fill="#fff" />
                <Text style={styles.startButtonText}>Start Focus{effectiveMinutes ? ` · ${effectiveMinutes}m` : ''}</Text>
              </>
            )}
          </Pressable>

          <Pressable style={[styles.strictButton, !canStart && styles.buttonDisabled]} onPress={() => handleStart(true)} disabled={!canStart}>
            <Lock color={colors.ink} size={16} />
            <Text style={styles.strictButtonText}>Start Strict Focus</Text>
          </Pressable>

          <Text style={styles.strictCaption}>Strict can&rsquo;t be paused or ended early — only the timer can stop it.</Text>
        </View>

        <Text style={styles.sectionTitle}>Today</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Focus time</Text>
            <Text style={styles.statValue}>{today ? minutesLabel(today.focusMs) : '0m'}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Sessions</Text>
            <Text style={styles.statValue}>{today?.sessions ?? 0}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Blocked</Text>
            <Text style={styles.statValue}>{today?.blockedAttempts ?? 0}</Text>
          </View>
        </View>

        {lastSession && (
          <Text style={styles.lastSession}>
            Last session: {minutesLabel(lastSession.durationMs)} ·{' '}
            <Text style={[styles.lastSessionStatus, lastSession.status === 'completed' && styles.lastSessionStatusCompleted]}>
              {lastSession.status === 'completed' ? 'Completed' : 'Cancelled'}
            </Text>
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default FocusScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 16, paddingBottom: 32 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyText: { fontSize: 13, color: colors.muted },
  retryLink: { fontSize: 13, fontWeight: '700', color: colors.brand600 },

  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  greeting: { fontSize: 24, fontWeight: '800', color: colors.ink },
  subtext: { fontSize: 14, color: colors.muted, marginTop: 4 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800', color: colors.brand700 },

  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brand50,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeBadgeText: { fontSize: 13, fontWeight: '700', color: colors.brand700 },

  card: { backgroundColor: colors.surface, borderRadius: 24, padding: 18, marginBottom: 20 },

  noteCard: {
    backgroundColor: colors.brand50,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    gap: 6,
  },
  noteCardWarn: { backgroundColor: colors.warn50 },
  noteTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  noteText: { fontSize: 13, color: colors.ink, lineHeight: 19 },
  noteSmall: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  noteActions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 6 },
  noteButton: { backgroundColor: colors.brand600, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9 },
  noteButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  noteDismiss: { color: colors.muted, fontWeight: '700', fontSize: 14 },

  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  readyRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 8,
    borderColor: colors.brand100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyRingText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  statusText: { flex: 1, gap: 6 },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#eef1f6',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.muted },
  statusDotActive: { backgroundColor: colors.brand600 },
  statusBadgeText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  statusHeadline: { fontSize: 16, fontWeight: '800', color: colors.ink },
  statusSubtext: { fontSize: 13, color: colors.muted, lineHeight: 18 },

  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  pill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  pillActive: { backgroundColor: colors.brand50, borderColor: colors.brand500 },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  pillTextActive: { color: colors.brand700, fontWeight: '800' },

  customRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  customInput: {
    width: 72,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  customSuffix: { fontSize: 13, color: colors.muted },

  actionError: { fontSize: 13, color: colors.danger500, marginBottom: 12 },

  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.brand600,
    borderRadius: 999,
    paddingVertical: 16,
    marginBottom: 10,
  },
  buttonDisabled: { opacity: 0.45 },
  startButtonText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  strictButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingVertical: 16,
    marginBottom: 10,
  },
  strictButtonText: { color: colors.ink, fontSize: 16, fontWeight: '700' },

  strictCaption: { fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 17 },

  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 12 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 4 },
  statLabel: { fontSize: 13, color: colors.muted },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.ink },

  lastSession: { fontSize: 13, color: colors.muted },
  lastSessionStatus: { color: colors.danger500, fontWeight: '700' },
  lastSessionStatusCompleted: { color: colors.brand600 },

  // Active session view
  ringWrap: { alignSelf: 'center', width: RING_SIZE, height: RING_SIZE, marginBottom: 20 },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTime: { fontSize: 44, fontWeight: '800', color: colors.ink, letterSpacing: -1 },
  ringLabel: { fontSize: 14, color: colors.muted, marginTop: 4 },

  infoRow: { flexDirection: 'row', gap: 12 },
  infoBox: { flex: 1, backgroundColor: '#eef1f6', borderRadius: 16, padding: 14, gap: 4 },
  infoLabel: { fontSize: 13, color: colors.muted },
  infoValue: { fontSize: 18, fontWeight: '800', color: colors.ink },

  blockingHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitleInline: { fontSize: 16, fontWeight: '800', color: colors.ink },
  seeAllLink: { fontSize: 13, fontWeight: '700', color: colors.brand600 },
  appsLine: { marginBottom: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: '#eef1f6', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  chipMore: { backgroundColor: colors.brand50, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipMoreText: { fontSize: 13, fontWeight: '700', color: colors.brand700 },

  endButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.danger500,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  endButtonText: { color: colors.danger500, fontSize: 16, fontWeight: '700' },
});
