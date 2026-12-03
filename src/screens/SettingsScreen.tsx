import React, { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions } from '@react-navigation/native';
import { ChevronRight, LogOut, ShieldCheck } from 'lucide-react-native';
import { colors } from '../theme/colors';
import { version } from '../../package.json';
import type { MainTabScreenProps } from '../navigation/types';
import { logout as apiLogout } from '../api/authApi';
import { clearSession, getUser } from '../api/session';
import { setSessionActive } from '../native/deviceAccess';
import { clearGoogleAccount } from '../native/googleAuth';

// Tab 4 of MainTabNavigator. Same Phase 1 scoping as the other tabs (DHUNMODE_APP_PLAN.md):
// the two FOCUS toggles below, "Blocking is ready", and "Edit profile" are still placeholders.
// Profile info and logout are real (2026-11-10). Help & About is real now too (2026-11-13):
// FAQ/Contact us are native screens, Privacy policy/Terms open the live website pages instead
// of forking that content into the app — see FaqScreen.tsx/ContactUsScreen.tsx.

function comingSoon(title: string) {
  Alert.alert(title, "This isn't wired up yet — coming in a later update.");
}

// Opens the real website pages rather than forking Privacy/Terms as app content — legal text
// lives in one place (focus-mode-web/app/privacy, /terms), so it can't drift out of sync with
// what's actually published. Confirmed both resolve (200) before wiring this up.
const PRIVACY_URL = 'https://dhunmode.com/privacy';
const TERMS_URL = 'https://dhunmode.com/terms';

type Props = MainTabScreenProps<'settings'>;

const SettingsScreen = ({ navigation }: Props) => {
  const [strictByDefault, setStrictByDefault] = useState(false);
  const [timerNotification, setTimerNotification] = useState(true);
  const user = getUser() ?? { name: '—', email: '—' };

  const HELP_ITEMS = [
    { label: 'FAQ', onPress: () => navigation.navigate('faq') },
    { label: 'Privacy policy', onPress: () => Linking.openURL(PRIVACY_URL) },
    { label: 'Terms', onPress: () => Linking.openURL(TERMS_URL) },
    { label: 'Contact us', onPress: () => navigation.navigate('contactUs') },
  ];

  function handleLogout() {
    Alert.alert('Log out?', "You'll need to log in again to keep blocking in sync with your account.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiLogout();
          } catch {
            // best-effort — the server session may already be gone, or unreachable; either
            // way the user is done with this device, so log out locally regardless.
          }
          // Stops the accessibility service from continuing to enforce a block for a session
          // nobody's logged into anymore — the on-device blocked-apps list itself is left
          // alone, since that's a device setting, not an account one (see DHUNMODE_STACK_AND_API.md).
          await setSessionActive(false, 0).catch(() => {});
          // Forget the Google account choice too (no-op for an email login), so the next
          // "Continue with Google" shows the account picker instead of silently reusing it.
          await clearGoogleAccount().catch(() => {});
          await clearSession();
          // Reset the ROOT stack (this screen lives inside the tab navigator, hence getParent):
          // mainTabs is usually the first route now (app launch with a saved session, or the
          // reset after login), so navigate('home') would push Welcome on top and Back would
          // return a logged-out user to the main tabs.
          navigation.getParent()?.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'home' }] }));
        },
      },
    ]);
  }

  const timezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return '—';
    }
  })();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Settings</Text>

        <View style={[styles.card, styles.profileCard]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user.name.charAt(0)}</Text>
          </View>
          <View style={styles.profileText}>
            <Text style={styles.profileName}>{user.name}</Text>
            <Text style={styles.profileEmail}>{user.email}</Text>
          </View>
          <Pressable style={styles.editButton} onPress={() => comingSoon('Edit profile')}>
            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>
        </View>

        <View style={styles.blockingCard}>
          <View style={styles.blockingIconWrap}>
            <ShieldCheck color="#fff" size={20} />
          </View>
          <View style={styles.profileText}>
            <Text style={styles.blockingTitle}>Blocking is ready</Text>
            <Text style={styles.blockingSubtext}>All required permissions allowed</Text>
          </View>
          <Pressable onPress={() => comingSoon('Manage permissions')}>
            <Text style={styles.manageLink}>Manage</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionLabel}>FOCUS</Text>
        <View style={styles.listCard}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Strict Focus by default</Text>
              <Text style={styles.rowSubtext}>Sessions can&rsquo;t be ended early</Text>
            </View>
            <Switch
              value={strictByDefault}
              onValueChange={setStrictByDefault}
              trackColor={{ false: colors.line, true: colors.brand400 }}
              thumbColor="#fff"
            />
          </View>
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Timer notification</Text>
              <Text style={styles.rowSubtext}>Show time left in the notification bar</Text>
            </View>
            <Switch
              value={timerNotification}
              onValueChange={setTimerNotification}
              trackColor={{ false: colors.line, true: colors.brand400 }}
              thumbColor="#fff"
            />
          </View>
        </View>

        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.listCard}>
          <View style={styles.row}>
            <Text style={styles.rowTitle}>Timezone</Text>
            <Text style={styles.rowValue}>{timezone}</Text>
          </View>
          <View style={[styles.row, styles.rowBorder]}>
            <Text style={styles.rowTitle}>Web dashboard sync</Text>
            <View style={styles.syncValue}>
              <View style={styles.syncDot} />
              <Text style={styles.rowValue}>Automatic</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>HELP & ABOUT</Text>
        <View style={styles.listCard}>
          {HELP_ITEMS.map((item, index) => (
            <Pressable
              key={item.label}
              style={[styles.row, index > 0 && styles.rowBorder]}
              onPress={item.onPress}
            >
              <Text style={styles.rowTitle}>{item.label}</Text>
              <ChevronRight color={colors.muted} size={18} />
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.logoutButton} onPress={handleLogout}>
          <LogOut color={colors.danger500} size={16} />
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>

        {/* Google Play requires in-app account deletion; kept as a quiet text link under Log out. */}
        <Pressable style={styles.deleteAccountLink} onPress={() => navigation.navigate('deleteAccount')}>
          <Text style={styles.deleteAccountText}>Delete account</Text>
        </Pressable>

        <Text style={styles.footer}>DhunMode v{version}</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

export default SettingsScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 16, paddingBottom: 32 },

  title: { fontSize: 24, fontWeight: '800', color: colors.ink, marginBottom: 20 },

  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.brand100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.brand700 },
  profileText: { flex: 1, gap: 2 },
  profileName: { fontSize: 15, fontWeight: '800', color: colors.ink },
  profileEmail: { fontSize: 13, color: colors.muted },
  editButton: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  editButtonText: { fontSize: 13, fontWeight: '700', color: colors.brand600 },

  blockingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.brand700,
    borderRadius: 20,
    padding: 16,
    marginBottom: 24,
  },
  blockingIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockingTitle: { fontSize: 14, fontWeight: '800', color: '#fff' },
  blockingSubtext: { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  manageLink: { fontSize: 13, fontWeight: '700', color: colors.brand100 },

  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },

  listCard: { backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden', marginBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  rowSubtext: { fontSize: 12, color: colors.muted },
  rowValue: { fontSize: 13, color: colors.muted },

  syncValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  syncDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.brand500 },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.danger500,
    borderRadius: 999,
    paddingVertical: 16,
    marginBottom: 12,
  },
  logoutText: { color: colors.danger500, fontSize: 16, fontWeight: '700' },

  deleteAccountLink: { alignSelf: 'center', paddingVertical: 10, marginBottom: 8 },
  deleteAccountText: { color: colors.danger500, fontSize: 14, fontWeight: '600' },

  footer: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
