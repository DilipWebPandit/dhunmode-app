import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';
import { deleteAccount } from '../api/authApi';
import { ApiError } from '../api/http';
import { clearSession, getUser } from '../api/session';
import { setBlockedDomains, setBlockedPackages, setSessionActive } from '../native/deviceAccess';
import { clearGoogleAccount } from '../native/googleAuth';

// Settings → Delete account (2026-12-03). Google Play requires apps that let people create an
// account to also let them delete it from inside the app. Calls POST /api/auth/delete-account,
// which removes the account and everything stored against it (focus-mode-backend
// services/accountDeletion.js), then wipes this phone's own copies too and returns to Welcome.
//
// The password field is always shown: the app doesn't know whether an account has a password.
// The server requires it only when one exists, so a Google-only account just leaves it empty.

type Props = NativeStackScreenProps<RootStackParamList, 'deleteAccount'>;

function describeError(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (err.code === 'network_error') return "Can't reach the server. Check your connection and try again.";
  if (err.code === 'invalid_password') return 'That password isn’t right. Signed in with Google only? Leave it empty.';
  return err.message || 'Something went wrong. Please try again.';
}

const DeleteAccountScreen = ({ navigation }: Props) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = getUser()?.email ?? '';

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account and all its data. It can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: runDelete },
      ],
    );
  }

  async function runDelete() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccount(password);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
      return;
    }
    // The account is gone server-side; clear everything this phone still holds for it — the
    // on-device app blocklist and synced website list included — so nothing keeps blocking.
    await setSessionActive(false, 0).catch(() => {});
    await setBlockedPackages([]).catch(() => {});
    await setBlockedDomains([]).catch(() => {});
    await clearGoogleAccount().catch(() => {});
    await clearSession();
    navigation.reset({ index: 0, routes: [{ name: 'home' }] });
    Alert.alert('Account deleted', 'Your DhunMode account and its data have been deleted.');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()} disabled={busy}>
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <Text style={styles.title}>Delete account</Text>
          <View style={styles.backButton} />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>This deletes, permanently:</Text>
          <Text style={styles.bullet}>• Your account{email ? ` (${email})` : ''}</Text>
          <Text style={styles.bullet}>• Your blocked websites list</Text>
          <Text style={styles.bullet}>• Your focus session history and stats</Text>
          <Text style={styles.bullet}>• Your blocked-attempt records</Text>
          <Text style={styles.bullet}>• This phone’s blocked apps list</Text>
          <Text style={styles.body}>
            You’ll be signed out on the website, the Chrome extension and this app. A running focus session ends
            now. This can’t be undone.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Confirm with your password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            editable={!busy}
          />
          <Text style={styles.hint}>Signed in with Google and never set a password? Leave this empty.</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>

        <Pressable style={[styles.deleteButton, busy && styles.disabled]} onPress={confirmDelete} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.deleteText}>Delete my account</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

export default DeleteAccountScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 12, paddingBottom: 32 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: { fontSize: 22, color: colors.ink, marginTop: -2 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },

  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginBottom: 14, gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, marginBottom: 2 },
  bullet: { fontSize: 14, color: colors.ink, lineHeight: 20 },
  body: { fontSize: 14, color: colors.muted, lineHeight: 20, marginTop: 6 },

  input: {
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  hint: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  error: { fontSize: 13, color: colors.danger500, lineHeight: 18 },

  deleteButton: {
    backgroundColor: colors.danger500,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  disabled: { opacity: 0.6 },
  deleteText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
