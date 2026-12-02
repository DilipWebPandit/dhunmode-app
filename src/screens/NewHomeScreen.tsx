import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';
import DhunModeLogo from '../components/DhunModeLogo';
import { googleLogin } from '../api/authApi';
import { ApiError } from '../api/http';
import { setSession } from '../api/session';
import { getGoogleIdToken } from '../native/googleAuth';

// The app's landing/welcome screen — the first thing anyone sees before signing in.
// Mirrors the website's landing page (focus-mode-web/components/landing/Hero.jsx) but
// for the mobile app: a logo, a decorative "what a session looks like" preview, the
// pitch, and the two ways in (Google or email). "Continue with Google" is real since
// 2026-11-21: Credential Manager (GoogleAuthModule.kt) → /api/auth/mobile-google — see
// DHUNMODE_STACK_AND_API.md §10.

const blockedPreview = ['youtube.com', 'instagram.com', 'reddit.com'];

type Props = NativeStackScreenProps<RootStackParamList, 'home'>;

function describeGoogleError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'no_account') return 'Add a Google account to this phone first, then try again.';
  if (err instanceof ApiError && err.code === 'network_error') {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (err instanceof ApiError && err.code === 'email_not_verified') return "Your Google email isn't verified yet.";
  return 'Google sign-in failed. Please try again.';
}

const NewHomeScreen = ({ navigation }: Props) => {
  const [googleBusy, setGoogleBusy] = useState(false);

  // Google account picker → ID token → backend verifies it → same { user, token } and
  // Keychain-backed session as an email login. Then Permissions, same as the email path:
  // a Google user still has to grant Accessibility etc. before anything can be blocked.
  async function handleGoogle() {
    if (googleBusy) return;
    setGoogleBusy(true);
    try {
      const idToken = await getGoogleIdToken();
      const { user, token } = await googleLogin(idToken);
      await setSession(user, token);
      // Logged in now, so the Welcome screen shouldn't be reachable with Back any more.
      navigation.reset({ index: 0, routes: [{ name: 'permissions' }] });
    } catch (err) {
      // Closing the picker is a choice, not an error — say nothing.
      if ((err as { code?: string } | null)?.code !== 'cancelled') {
        Alert.alert('Google sign-in failed', describeGoogleError(err));
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brandRow}>
          <DhunModeLogo size={36} />
          <Text style={styles.brand}>DhunMode</Text>
        </View>

        <View style={styles.previewCard}>
          <View style={styles.ringWrapper}>
            <View style={styles.ringArc} />
            <View style={styles.ringCenter}>
              <Text style={styles.ringTime}>25:00</Text>
              <Text style={styles.ringLabel}>focus time</Text>
            </View>
          </View>

          <View style={styles.chipRow}>
            {blockedPreview.map(item => (
              <View key={item} style={styles.chip}>
                <Text style={styles.chipLock}>🔒</Text>
                <Text style={styles.chipText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.headline}>Block the sites and apps that steal your day.</Text>

        <Text style={styles.subtext}>
          Pick what pulls you away, choose how long you want to focus, and DhunMode keeps it
          closed until the timer ends.
        </Text>

        <Pressable style={styles.googleButton} onPress={handleGoogle} disabled={googleBusy}>
          {googleBusy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <View style={styles.googleIcon}>
                <Text style={styles.googleIconText}>G</Text>
              </View>
              <Text style={styles.googleButtonText}>Continue with Google</Text>
            </>
          )}
        </Pressable>

        <Pressable style={styles.emailButton} onPress={() => navigation.navigate('permissions')}>
          <Text style={styles.emailButtonText}>Sign in with email</Text>
        </Pressable>

        <Text style={styles.footnote}>
          Already use DhunMode on Chrome? Sign in to sync your blocklist.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

export default NewHomeScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 12 },

  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  brand: { fontSize: 20, fontWeight: '800', color: colors.ink },

  previewCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 20,
    marginBottom: 28,
  },
  ringWrapper: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
  ringArc: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 10,
    borderColor: colors.brand500,
    borderLeftColor: colors.brand100,
    transform: [{ rotate: '-45deg' }],
  },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringTime: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -0.5 },
  ringLabel: { fontSize: 13, color: colors.muted, marginTop: 2 },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f1f5f9',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipLock: { fontSize: 12 },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.ink },

  headline: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.ink,
    lineHeight: 36,
    letterSpacing: -0.5,
    marginBottom: 12,
  },
  subtext: { fontSize: 15, color: colors.muted, lineHeight: 22, marginBottom: 28 },

  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.brand500,
    borderRadius: 999,
    paddingVertical: 16,
    marginBottom: 12,
  },
  googleIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconText: { fontSize: 13, fontWeight: '800', color: colors.brand600 },
  googleButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  emailButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingVertical: 16,
    marginBottom: 20,
  },
  emailButtonText: { color: colors.ink, fontSize: 16, fontWeight: '700' },

  footnote: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
  