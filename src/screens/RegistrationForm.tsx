import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';
import { login, register } from '../api/authApi';
import { ApiError } from '../api/http';
import { setSession } from '../api/session';
import DhunModeLogo from '../components/DhunModeLogo';

// Reached after Permissions (Phase 1 of DHUNMODE_APP_PLAN.md). Both Log in and Create account call
// the real backend now (mobile-login / mobile-register — see DHUNMODE_STACK_AND_API.md for why
// those are separate routes from the website's /login and /register).

type Tab = 'login' | 'create';
type Props = NativeStackScreenProps<RootStackParamList, 'registrationForm'>;

function describeAuthError(err: unknown): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (err.code === 'invalid_credentials') return 'Invalid email or password.';
  if (err.code === 'email_taken') return 'An account with this email already exists.';
  if (err.code === 'rate_limited') return 'Too many attempts. Please wait a moment and try again.';
  if (err.code === 'network_error') return "Can't reach the server. Check your connection and try again.";
  if (err.code === 'validation_error' && err.details?.length) return err.details[0].message;
  return err.message || 'Something went wrong. Please try again.';
}

const RegistrationForm = ({navigation}: Props) => {
  const [tab, setTab] = useState<Tab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isLogin = tab === 'login';

  async function handleSubmit() {
    if (isSubmitting) return;
    setFormError('');
    setIsSubmitting(true);
    try {
      const result = isLogin
        ? await login(email.trim().toLowerCase(), password)
        : await register(name.trim(), email.trim().toLowerCase(), password);
      await setSession(result.user, result.token);
      // reset, not navigate: drop Welcome/Permissions/this form from the history, so Back on the
      // main tabs leaves the app instead of returning a logged-in user to the login screens.
      navigation.reset({ index: 0, routes: [{ name: 'mainTabs' }] });
    } catch (err) {
      setFormError(describeAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.headerBlock}>
            <DhunModeLogo size={56} />
            <Text style={styles.headline}>{isLogin ? 'Welcome back' : 'Create your account'}</Text>
            <Text style={styles.subtext}>
              {isLogin ? 'Log in to sync your blocked websites.' : 'Sign up to sync your blocked websites.'}
            </Text>
          </View>

          <View style={styles.tabRow}>
            <Pressable
              style={[styles.tabButton, isLogin && styles.tabButtonActive]}
              onPress={() => {
                setTab('login');
                setFormError('');
              }}
            >
              <Text style={[styles.tabButtonText, isLogin && styles.tabButtonTextActive]}>Log in</Text>
            </Pressable>
            <Pressable
              style={[styles.tabButton, !isLogin && styles.tabButtonActive]}
              onPress={() => {
                setTab('create');
                setFormError('');
              }}
            >
              <Text style={[styles.tabButtonText, !isLogin && styles.tabButtonTextActive]}>
                Create account
              </Text>
            </Pressable>
          </View>

          {!isLogin && (
            <View style={styles.field}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Alex"
                placeholderTextColor={colors.muted}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="alex@email.com"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordWrapper}>
              <TextInput
                style={styles.passwordInput}
                value={password}
                onChangeText={setPassword}
                placeholder="········"
                placeholderTextColor={colors.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword(v => !v)} hitSlop={8}>
                <Text style={[styles.eyeGlyph, !showPassword && styles.eyeGlyphMuted]}>👁</Text>
              </Pressable>
            </View>
          </View>

          {isLogin && (
            <Pressable style={styles.forgotRow}>
              <Text style={styles.forgotText}>Forgot password?</Text>
            </Pressable>
          )}

          {!!formError && (
            <Text style={styles.formError} role="alert">
              {formError}
            </Text>
          )}

          <Pressable
            style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={isSubmitting}
          >
            <Text style={styles.submitButtonText}>
              {isSubmitting ? (isLogin ? 'Logging in…' : 'Creating account…') : isLogin ? 'Log in' : 'Create account'}
            </Text>
          </Pressable>

          <View style={styles.infoBanner}>
            <View style={styles.infoIconWrap}>
              <Text style={styles.infoIconText}>→</Text>
            </View>
            <View style={styles.infoTextWrap}>
              <Text style={styles.infoTitle}>Connecting your Chrome extension</Text>
              <Text style={styles.infoSubtitle}>Log in, then allow this browser to connect.</Text>
            </View>
          </View>

          <Text style={styles.privacyFootnote}>Your password is never shared with the extension.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default RegistrationForm;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 32, paddingBottom: 40 },

  headerBlock: { alignItems: 'center', gap: 16, marginBottom: 24 },
  headline: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 6, textAlign: 'center' },
  subtext: { fontSize: 14, color: colors.muted, textAlign: 'center' },

  tabRow: { flexDirection: 'row', backgroundColor: '#eef1f6', borderRadius: 999, padding: 4, marginBottom: 24 },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 999 },
  tabButtonActive: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.brand500 },
  tabButtonText: { fontSize: 14, fontWeight: '700', color: colors.muted },
  tabButtonTextActive: { color: colors.ink },

  field: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 8 },
  input: {
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.ink,
  },

  passwordWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  passwordInput: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.ink },
  eyeButton: { paddingLeft: 10, paddingVertical: 10 },
  eyeGlyph: { fontSize: 18 },
  eyeGlyphMuted: { opacity: 0.45 },

  forgotRow: { alignSelf: 'flex-end', marginTop: -4, marginBottom: 20 },
  forgotText: { fontSize: 13, fontWeight: '700', color: colors.brand600 },

  formError: { fontSize: 13, color: colors.danger500, marginBottom: 12 },

  submitButton: { backgroundColor: colors.brand600, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  submitButtonDisabled: { opacity: 0.6 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  infoBanner: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#e8f0fe',
    borderRadius: 16,
    padding: 14,
    marginTop: 24,
    alignItems: 'flex-start',
  },
  infoIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconText: { color: '#2f5bd6', fontSize: 16, fontWeight: '700' },
  infoTextWrap: { flex: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: '#2f5bd6', marginBottom: 2 },
  infoSubtitle: { fontSize: 13, color: colors.muted, lineHeight: 18 },

  privacyFootnote: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 16 },
});
