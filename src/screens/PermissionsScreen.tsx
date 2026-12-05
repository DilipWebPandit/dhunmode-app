import React, { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';
import {
  canDrawOverlays,
  hasUsageAccess,
  isAccessibilityServiceEnabled,
  openAccessibilitySettings,
  openOverlaySettings,
  openUsageAccessSettings,
  turnOffAccessibility,
} from '../native/deviceAccess';
import { getUser } from '../api/session';
import AccessibilityDisclosure from '../components/AccessibilityDisclosure';

// Onboarding step 2 of 2 (see DHUNMODE_STACK_AND_API.md §5 and §13). Usage access, overlay and
// Accessibility are all granted in the Settings app (no in-app dialog exists for them), so
// there's no "granted" callback — re-checked via AppState whenever the app resumes. Notifications
// is a normal Android 13+ runtime permission, the one row with a real in-app Allow dialog.
//
// Since 2026-12-02 apps are blocked through Usage access, so Accessibility is Optional: it's only
// for websites (Chrome's address bar). Payment apps like Google Pay refuse to work while it's on,
// so it gets a Turn off button once allowed.

type PermissionKey = 'usage' | 'overlay' | 'accessibility' | 'notifications';

type PermissionRow = {
  key: PermissionKey;
  title: string;
  description: string;
  required: boolean;
  // Always shown under the description.
  note?: string;
  // Shown only until granted — for Accessibility, Android can't open DhunMode's own page
  // directly (see DeviceAccessModule.openAccessibilitySettings), so say where to tap.
  hint?: string;
  // Once allowed, offer a way to switch it back off from here.
  canTurnOff?: boolean;
};

const PERMISSION_ROWS: PermissionRow[] = [
  {
    key: 'usage',
    title: 'Usage access',
    description: 'Notices when a blocked app opens. It can’t read your screen.',
    required: true,
  },
  {
    key: 'overlay',
    title: 'Display over other apps',
    description: 'Shows the block screen on top.',
    required: true,
  },
  {
    key: 'accessibility',
    title: 'Accessibility',
    description: 'Only needed if you want to block websites (in Chrome). Apps are blocked without it.',
    required: false,
    note: 'Some payment apps, like Google Pay, won’t work while this is on. You can turn it off here anytime.',
    hint: 'In Settings, tap Downloaded apps (or Installed apps) → DhunMode → turn it on.',
    canTurnOff: true,
  },
  {
    key: 'notifications',
    title: 'Notifications',
    description: 'Keeps the timer visible while you work.',
    required: false,
  },
];

// Notifications only exist as a revocable runtime permission from Android 13 (API 33) on —
// older Android has no dialog for it and always allows posting notifications.
const NEEDS_NOTIFICATION_PERMISSION = Platform.OS === 'android' && (Platform.Version as number) >= 33;

type Props = NativeStackScreenProps<RootStackParamList, 'permissions'>;

export default function PermissionsScreen({ navigation }: Props) {
  const [granted, setGranted] = useState<Record<PermissionKey, boolean>>({
    usage: false,
    overlay: false,
    accessibility: false,
    notifications: !NEEDS_NOTIFICATION_PERMISSION,
  });
  const [disclosureVisible, setDisclosureVisible] = useState(false);

  const refreshStatus = useCallback(async () => {
    const [usage, overlay, accessibility] = await Promise.all([
      hasUsageAccess(),
      canDrawOverlays(),
      isAccessibilityServiceEnabled(),
    ]);
    const notifications = NEEDS_NOTIFICATION_PERMISSION
      ? await PermissionsAndroid.check('android.permission.POST_NOTIFICATIONS' as never)
      : true;
    setGranted({ usage, overlay, accessibility, notifications });
  }, []);

  useEffect(() => {
    refreshStatus();
    // Accessibility/overlay are granted in the Settings app, not here — re-check whenever
    // this app comes back to the foreground, since there's no other signal that it happened.
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refreshStatus();
    });
    return () => sub.remove();
  }, [refreshStatus]);

  async function requestPermission(key: PermissionKey) {
    if (key === 'usage') {
      openUsageAccessSettings();
      return;
    }
    if (key === 'accessibility') {
      // Play's prominent disclosure first; Settings opens only after "Agree and continue".
      setDisclosureVisible(true);
      return;
    }
    if (key === 'overlay') {
      openOverlaySettings();
      return;
    }
    const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
    setGranted(prev => ({ ...prev, notifications: result === 'granted' }));
  }

  async function turnOff(key: PermissionKey) {
    if (key !== 'accessibility') return;
    await turnOffAccessibility().catch(() => {});
    // disableSelf() takes a moment to reach the secure setting the check reads.
    setTimeout(() => refreshStatus().catch(() => {}), 600);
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
        <View style={styles.topRow}>
          {/* After a Google sign-in this screen is the first in history (reset), so there's
              nothing to go back to — an empty spacer keeps "Step 2 of 2" on the right. */}
          {navigation.canGoBack() ? (
            <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
              <Text style={styles.backChevron}>‹</Text>
            </Pressable>
          ) : (
            <View style={styles.backButtonSpacer} />
          )}
          <Text style={styles.stepText}>Step 2 of 2</Text>
        </View>

        <View style={styles.shieldBadge}>
          <Text style={styles.shieldGlyph}>🛡</Text>
        </View>

        <Text style={styles.headline}>Let DhunMode block distractions</Text>
        <Text style={styles.subtext}>
          Android needs these permissions so DhunMode can close blocked apps during a focus
          session. Website blocking is optional.
        </Text>

        <View style={styles.cardList}>
          {PERMISSION_ROWS.map(permission => (
            <View key={permission.key} style={styles.card}>
              <View style={styles.cardText}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{permission.title}</Text>
                  <View style={[styles.badge, permission.required ? styles.badgeRequired : styles.badgeOptional]}>
                    <Text
                      style={[
                        styles.badgeText,
                        permission.required ? styles.badgeTextRequired : styles.badgeTextOptional,
                      ]}
                    >
                      {permission.required ? 'Required' : 'Optional'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardDescription}>{permission.description}</Text>
                {!!permission.note && <Text style={styles.cardNote}>{permission.note}</Text>}
                {!!permission.hint && !granted[permission.key] && (
                  <Text style={styles.cardHint}>{permission.hint}</Text>
                )}
              </View>

              {granted[permission.key] ? (
                <View style={styles.allowedColumn}>
                  <View style={styles.allowedRow}>
                    <Text style={styles.allowedCheck}>✓</Text>
                    <Text style={styles.allowedText}>Allowed</Text>
                  </View>
                  {permission.canTurnOff && (
                    <Pressable style={styles.turnOffButton} onPress={() => turnOff(permission.key)}>
                      <Text style={styles.turnOffText}>Turn off</Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <Pressable
                  style={[styles.allowButton, !permission.required && styles.allowButtonOutline]}
                  onPress={() => requestPermission(permission.key)}
                >
                  <Text
                    style={[
                      styles.allowButtonText,
                      !permission.required && styles.allowButtonTextOutline,
                    ]}
                  >
                    Allow
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>

        <View style={styles.privacyRow}>
          <Text style={styles.privacyLock}>🔒</Text>
          <Text style={styles.privacyText}>
            Only blocked attempts are counted — never your full browsing history, and only while
            a session is active.
          </Text>
        </View>

        {/* A Google sign-in reaches this screen already logged in (NewHomeScreen sets the
            session first), so it skips the email form; the email path still goes there. */}
        <Pressable
          style={styles.continueButton}
          onPress={() =>
            getUser()
              ? navigation.reset({ index: 0, routes: [{ name: 'mainTabs' }] }) // logged in: no way back
              : navigation.navigate('registrationForm')
          }
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 12 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonSpacer: { width: 40, height: 40 },
  backChevron: { fontSize: 22, color: colors.ink, marginTop: -2 },
  stepText: { fontSize: 14, color: colors.muted },

  shieldBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  shieldGlyph: { fontSize: 24 },

  headline: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
    lineHeight: 34,
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  subtext: { fontSize: 15, color: colors.muted, lineHeight: 21, marginBottom: 24 },

  cardList: { gap: 12, marginBottom: 20 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
  },
  cardText: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeRequired: { backgroundColor: colors.warn50 },
  badgeOptional: { backgroundColor: '#f1f5f9' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  badgeTextRequired: { color: colors.warn500 },
  badgeTextOptional: { color: colors.muted },
  cardDescription: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  cardNote: { fontSize: 12, color: colors.warn500, lineHeight: 17, marginTop: 6 },
  cardHint: { fontSize: 12, color: colors.brand700, lineHeight: 17, marginTop: 6, fontWeight: '600' },

  allowButton: {
    backgroundColor: colors.brand500,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  allowButtonOutline: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  allowButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  allowButtonTextOutline: { color: colors.ink },
  allowedColumn: { alignItems: 'flex-end', gap: 8 },
  allowedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  turnOffButton: {
    borderWidth: 1,
    borderColor: colors.danger500,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  turnOffText: { color: colors.danger500, fontWeight: '700', fontSize: 12 },
  allowedCheck: { color: colors.brand600, fontWeight: '800' },
  allowedText: { color: colors.brand600, fontWeight: '700', fontSize: 14 },

  privacyRow: { flexDirection: 'row', gap: 8, marginBottom: 24, paddingHorizontal: 2 },
  privacyLock: { fontSize: 13 },
  privacyText: { flex: 1, fontSize: 13, color: colors.muted, lineHeight: 18 },

  continueButton: {
    backgroundColor: colors.brand500,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  continueButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
