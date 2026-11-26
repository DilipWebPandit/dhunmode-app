import React, { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';
import { canDrawOverlays, isAccessibilityServiceEnabled, openAccessibilitySettings, openOverlaySettings } from '../native/deviceAccess';
import { getUser } from '../api/session';

// Onboarding step 2 of 2 — real permission checks now (Phase 3a of DHUNMODE_APP_PLAN.md;
// see DHUNMODE_STACK_AND_API.md for the why). Accessibility and overlay both require
// leaving the app (Android's own restriction, no in-app dialog exists for either), so
// there's no callback for "granted" — re-checked via AppState whenever the app resumes,
// since the user grants it in Settings and then presses back. Notifications is a normal
// Android 13+ runtime permission, so it's the one row with a real in-app Allow dialog.

type PermissionKey = 'accessibility' | 'overlay' | 'notifications';

type PermissionRow = {
  key: PermissionKey;
  title: string;
  description: string;
  required: boolean;
  // Shown under the row until granted — for Accessibility, Android can't open DhunMode's own
  // page directly (see DeviceAccessModule.openAccessibilitySettings), so say where to tap.
  hint?: string;
};

const PERMISSION_ROWS: PermissionRow[] = [
  {
    key: 'accessibility',
    title: 'Accessibility service',
    description: 'Notices when a blocked site or app opens.',
    required: true,
    hint: 'In Settings, tap Downloaded apps (or Installed apps) → DhunMode → turn it on.',
  },
  {
    key: 'overlay',
    title: 'Display over other apps',
    description: 'Shows the block screen on top.',
    required: true,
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
    accessibility: false,
    overlay: false,
    notifications: !NEEDS_NOTIFICATION_PERMISSION,
  });

  const refreshStatus = useCallback(async () => {
    const [accessibility, overlay] = await Promise.all([isAccessibilityServiceEnabled(), canDrawOverlays()]);
    const notifications = NEEDS_NOTIFICATION_PERMISSION
      ? await PermissionsAndroid.check('android.permission.POST_NOTIFICATIONS' as never)
      : true;
    setGranted({ accessibility, overlay, notifications });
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
    if (key === 'accessibility') {
      openAccessibilitySettings();
      return;
    }
    if (key === 'overlay') {
      openOverlaySettings();
      return;
    }
    const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
    setGranted(prev => ({ ...prev, notifications: result === 'granted' }));
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <Text style={styles.stepText}>Step 2 of 2</Text>
        </View>

        <View style={styles.shieldBadge}>
          <Text style={styles.shieldGlyph}>🛡</Text>
        </View>

        <Text style={styles.headline}>Let DhunMode block distractions</Text>
        <Text style={styles.subtext}>
          Android needs these permissions so DhunMode can close blocked sites and apps during a
          focus session.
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
                {!!permission.hint && !granted[permission.key] && (
                  <Text style={styles.cardHint}>{permission.hint}</Text>
                )}
              </View>

              {granted[permission.key] ? (
                <View style={styles.allowedRow}>
                  <Text style={styles.allowedCheck}>✓</Text>
                  <Text style={styles.allowedText}>Allowed</Text>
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
          onPress={() => navigation.navigate(getUser() ? 'mainTabs' : 'registrationForm')}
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
  allowedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
